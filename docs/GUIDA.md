# EyeCash: guida completa

Questa guida porta da zero a EyeCash funzionante sul telefono, su un server Linux di casa (Ubuntu o Debian). Per una panoramica del progetto vedi il [README](../README.it.md).

## Come è protetto
- **Niente porte aperte su internet.** L'app ascolta solo su `127.0.0.1`; da fuori si entra con **Tailscale**, una VPN privata. La vedono solo i tuoi dispositivi.
- **Dati cifrati nel browser** (AES-256-GCM) con una chiave derivata dalla tua password (PBKDF2, 600.000 iterazioni). Il server conserva solo testo cifrato: anche chi ruba il disco o un backup non legge nulla.
- **La password non arriva mai al server.** ⚠️ Se la perdi, i dati non sono recuperabili: salvala in un password manager.
- **AI facoltativa e anche locale.** Saldi, conti, investimenti e obiettivi non vengono mai inviati. Ogni invio si può spegnere ed è registrato (*Impostazioni → Privacy*). Con un modello locale (Ollama) non esce nulla dalla tua rete.
- **MCP solo in scrittura.** Claude può aggiungere spese ma non leggerle. Le spese arrivano cifrate con la chiave pubblica dell'app.
- Nessuna libreria esterna: solo Node.js e Docker. Il container gira in sola lettura e senza privilegi.

## 1. Prerequisiti (una volta)
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades     # aggiornamenti di sicurezza automatici
sudo usermod -aG docker $USER && newgrp docker
```
Firewall: blocca tutto in ingresso (SSH solo se ti serve).
```bash
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow OpenSSH        # facoltativo
sudo ufw enable
```

## 2. Installa EyeCash
```bash
git clone https://github.com/CrisBilli/eyecash.git
cd eyecash
bash install.sh
```
`install.sh` crea il file di configurazione `.env` e la cartella `data/`, avvia l'app e verifica che risponda. Si può rilanciare quando vuoi: non tocca mai dati e impostazioni esistenti.

## 3. Accesso dal telefono e da fuori casa (Tailscale)
1. Sul server: `curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up`
2. Nella console di Tailscale (login.tailscale.com) → **DNS**: attiva **MagicDNS** e **HTTPS Certificates**.
3. Sul server: `sudo tailscale serve --bg 8080`. Ti dà un indirizzo del tipo `https://nomeserver.tuo-tailnet.ts.net`.
4. Installa l'app **Tailscale** sul telefono e sul computer, con lo stesso account.
5. Apri l'indirizzo, crea la password, poi installa l'app:
   - **iPhone/iPad:** Safari → Condividi → *Aggiungi alla schermata Home*
   - **Android:** Chrome → menu ⋮ → *Installa app*
   - **Computer:** Chrome o Edge → icona di installazione nella barra dell'indirizzo; Safari su Mac → *File → Aggiungi al Dock*

Per verificare che l'app non sia esposta su internet: `sudo ss -tlnp | grep 8080` deve mostrare solo `127.0.0.1:8080`.

## 4. AI (facoltativa)
Il modo più semplice è lo script guidato:
```bash
bash setup-ai.sh
```
Puoi scegliere tra:
- **Modello locale con Ollama** (gratis, non esce nulla dalla tua rete). Lo script lo avvia con Docker e scarica il modello (alcuni GB, solo la prima volta). Serve un server con almeno 8 GB di RAM.
- **Ollama, LM Studio o altri server locali** già installati.
- **Anthropic Claude** con chiave API: la qualità migliore, e legge anche gli estratti conto in PDF.
- **Altre API compatibili OpenAI** (OpenAI, OpenRouter, Mistral…).

Cosa fa l'AI (ogni voce si accende o spegne in *Impostazioni → Privacy*):

| Funzione | Cosa viene inviato |
|---|---|
| Inserimento rapido | solo la frase che scrivi o detti |
| Occhio con AI esterna: cifre | la domanda, i nomi delle categorie e il tipo dei conti: i numeri li calcola il telefono |
| Occhio con AI esterna: "conviene…?", "posso…?" (stesso interruttore) | la domanda, e per le domande di seguito quella precedente con la sua ricetta: l'AI restituisce eventi e regole, i numeri li calcola il telefono |
| Occhio con AI esterna: simulazione d'acquisto (stesso interruttore) | solo la frase: l'AI ne ricava prezzo, anticipo, tasso e durata; entrate, spese e saldi restano sul telefono |
| Occhio con AI **locale** (interruttore a parte) | la conversazione e i risultati dei calcoli sui tuoi dati, solo verso il modello in casa: con un'AI esterna il server rifiuta |
| Categorizzazione | descrizione e importo dei soli movimenti nuovi senza categoria |
| Formato banca nuovo | intestazioni e al massimo 12 righe, con le cifre degli importi mascherate; una volta per banca, poi il formato viene memorizzato |
| Stima di auto e casa | solo le caratteristiche del bene (mai l'indirizzo) |
| PDF (spento di default) | il PDF intero |

Dettagli, modelli consigliati e configurazione manuale: [AI.md](AI.md) (in inglese).

## 5. Importare i dati della banca
*Movimenti → Importa estratto conto* accetta CSV, Excel e vecchi `.xls`. L'app è stata provata con gli export di **Fineco**:
- movimenti del conto e delle carte;
- *Portafoglio di sintesi*;
- *Movimenti Dossier Titoli*.

Anche l'estratto CSV di **Revolut** (in italiano o in inglese) viene riconosciuto: entrano solo i movimenti completati in euro del conto principale, con le commissioni comprese. Le ricariche diventano giroconti e si collegano da sole ai trasferimenti verso Revolut che hai sul conto di partenza. Crea prima un conto "Revolut" e importa l'estratto su quel conto.

Le altre banche passano dal riconoscimento automatico delle colonne. Se un formato non viene riconosciuto, l'AI lo impara una volta guardando poche righe con gli importi mascherati. Prima di salvare vedi sempre un'anteprima con i movimenti nuovi e quelli che avevi già segnato a mano.

**Rimborsi (la parte degli amici, i resi).** Se paghi tu la cena per tutti e poi gli amici ti mandano la loro parte, apri il loro bonifico e scegli **Rimborso** con la categoria della spesa, per esempio *Ristoranti*. Quei soldi riducono la spesa di *Ristoranti* e non contano come entrata, così vedi quanto hai speso davvero per te. Vale anche per un reso di un negozio. L'app impara la scelta: i bonifici successivi dello stesso amico diventano rimborsi della stessa categoria, anche alle prossime importazioni. Nel report c'è il totale dei rimborsi ricevuti.

Tutti i dettagli sono in [IMPORT.md](IMPORT.md) (in inglese).

## 5a. Fondo pensione
In *Patrimonio → + Fondo pensione* inserisci il tuo fondo: le **quote possedute** e il **valore della quota**, che trovi nell'area riservata del fondo (il valore quota di solito è pubblicato ogni mese). In alternativa puoi mettere il valore totale dell'estratto conto. Per aggiornarlo tocca il fondo e cambia il valore quota: l'app tiene lo storico.

Se aggiungi quanto hai **versato finora**, vedi il guadagno. Con i **contributi all'anno** (i tuoi, quelli del datore e il TFR), l'anno di iscrizione e l'età in cui pensi di usarlo, l'app stima quanto varrà in euro di oggi, al netto della tassa sul capitale: 15%, che scende di 0,3 punti per ogni anno di iscrizione oltre il 15°, fino al 9%.

Il fondo conta nel patrimonio netto, ma come vincolato. Nel piano FIRE entra come capitale all'età in cui potrai usarlo; se preferisci, lo puoi escludere. È una stima per pianificare, non la proiezione ufficiale del fondo: di solito almeno metà del capitale diventa una rendita.

## 5b. Report per te o per il consulente
*Menu → Report* (su iPhone in *Altro*). Scegli **mese**, **anno** o **ultimi 12 mesi**, poi *Stampa / Salva PDF*. Il report contiene:
- entrate, uscite, risparmio e patrimonio netto;
- gli **indicatori di salute finanziaria**: tasso di risparmio, fondo di emergenza, spese fisse e rate sul reddito, rata aggiuntiva sostenibile, debiti sul patrimonio, rendimento e costi degli investimenti;
- la composizione del patrimonio, le spese per categoria confrontate con la media e, nella versione completa, tutti i movimenti.

Con **Solo sintesi** esercenti e singoli movimenti spariscono: è la versione da mandare a un consulente. Gli indicatori sono riferimenti orientativi, non una consulenza.

**730 (spese detraibili).** Nel report annuale c'è una sezione per le spese sanitarie e veterinarie. Puoi segnare una spesa come detraibile dal movimento (*Detraibile nel 730*) oppure direttamente nel report, dove l'app ti propone quelle che sembrano mediche (categoria Salute, farmacia, dentista, veterinario…). Vedi il totale, la franchigia di 129,11 €, la detrazione stimata al 19% (le veterinarie contano fino a 550 €) e puoi esportare un CSV da portare al CAF. È una stima: la detrazione piena vale fino a 120.000 € di reddito e serve un pagamento tracciabile, tranne per farmaci, dispositivi medici e strutture pubbliche o accreditate. Puoi chiederlo anche all'Occhio: *"quanto posso detrarre nel 730?"*.

## 5b-bis. L'Occhio: parla con i tuoi dati
Tocca l'occhio al centro della barra in basso (su computer è in cima al menu). In alto trovi cosa c'è di nuovo da leggere, sotto la conversazione. Puoi:
- **chiedere cifre**: *"quanto ho speso in ristoranti negli ultimi 6 mesi?"*, *"spese da Esselunga questo mese"*;
- **chiedere un parere**: *"tra un mese spendo 15.000 €, il prossimo anno vorrei un PC da 3.000: conviene?"*. Ottieni un verdetto (sì / sì, ma / no) con i motivi, i numeri principali e il grafico della liquidità. Puoi continuare con *"e se lo prendo a rate?"*;
- **simulare un acquisto**: *"posso permettermi un'auto da 20.000 €?"*. Il risultato compare nella conversazione, con *Modifica nel simulatore* per cambiare anticipo, tasso e durata;
- **registrare una spesa**: *"ho speso 12,50 € al bar"*. L'Occhio la propone e tu la registri con un tocco, la modifichi o la annulli. Funziona anche con il microfono;
- **correggere o cancellare un movimento**: *"cancella la spesa del sushi del 19"*, *"correggi la spesa da 14 € del 25 in 12 €"*, *"… in Ristoranti"*. L'Occhio trova il movimento e chiede conferma prima di cambiare qualcosa; se ne trova più di uno ti fa scegliere;
- **registrare un acquisto o una vendita di titoli**: *"ho comprato 3 quote di VWCE a 120 €"*. Aggiorna quote e prezzo medio della posizione e, se vuoi, segna l'uscita sul conto.

Queste ultime tre cose vengono capite sul telefono, senza mandare nulla al modello.

**Da Siri o dai Comandi Rapidi (iPhone).** Crea un comando con due azioni: *Detta testo* e poi *Apri URL* con `https://<indirizzo del tuo server>/#occhio?q=` seguito dal *Testo dettato*. Dici "ho speso 20 euro di benzina", si apre l'Occhio con la frase già inviata e tu confermi. Lo stesso link funziona anche da un segnalibro o da un'altra app.

L'occhio ha tre stati:
- respira quando è a riposo;
- diventa arancione e sbatte le palpebre quando c'è qualcosa da leggere;
- guarda a destra e a sinistra mentre pensa.

Come risponde dipende dall'AI, ed è scritto sotto l'occhio:
- **AI locale** (Ollama in casa): il modello consulta i tuoi dati con degli strumenti che girano sul telefono e ragiona sui numeri veri. Nulla esce di casa. Serve un modello che sappia usare gli strumenti, ad esempio `qwen3:8b`.
- **AI esterna**: esce solo la domanda, i numeri li calcola il telefono.
- **Senza AI o offline**: domande rapide, cifre semplici, simulazioni e spese vengono capite sul telefono.

In alto vedi sempre chi sta rispondendo, e sotto ogni risposta c'è *Risposto da*. Se usi l'AI locale e il PC di casa è spento, l'Occhio lo dice. Quello che può (cifre, simulazioni, spese) lo risponde sul telefono; le domande che richiedono il modello restano **in coda** e partono da sole quando il PC si riaccende.

La conversazione è salvata cifrata insieme agli altri dati. *Nuova conversazione* la cancella.

## 5c. Posso permettermelo?
Si apre dall'Occhio (*Modifica nel simulatore*) o dal pulsante *Simula un acquisto* nel report.
1. Scegli **Casa (mutuo)**, **Auto** o **Altro acquisto**, oppure scrivi la domanda a parole, ad esempio *"posso permettermi una casa da 250.000 € con 50.000 di anticipo in 25 anni?"*.
2. Controlla i campi. L'affitto viene preso dai costi ricorrenti, entrate e spese dalla media degli ultimi 12 mesi completi.
3. Leggi il verdetto e i controlli. Il risultato si aggiorna mentre scrivi.

È una simulazione orientativa, non una consulenza né un'offerta di finanziamento.

## 6. Claude Desktop via MCP (aggiungere spese a voce o per testo)
1. Nell'app: **Impostazioni → Claude via MCP → Attiva e genera token**. Copia la configurazione mostrata.
2. Sul computer dove usi Claude Desktop (serve Node.js 18+): copia `mcp/eyecash-mcp.js` in una cartella a tua scelta.
3. In Claude Desktop vai su *Impostazioni → Sviluppatore → Modifica configurazione*: incolla il blocco, sostituisci `/PERCORSO/` con il percorso reale e riavvia Claude Desktop.
4. Di' o scrivi a Claude: *"segna 12 euro di benzina con la carta"*. La spesa compare alla prossima apertura dell'app.

Il computer deve avere Tailscale attivo. Per bloccare tutto: **Revoca** nell'app.
Sul telefono usa il tasto **+ → 🎙️ Detta** dentro l'app.

## 7. Backup
Il server salva da solo una copia al giorno in `data/backups/` e la conserva 90 giorni. **Le copie sono già cifrate con la tua password**: senza quella non le legge nessuno. Finché stanno solo sul server, però, si perdono se si rompe il disco. Portale fuori in uno di questi modi:

**A) Copiale sul tuo computer, ogni tanto.**
```bash
scp -r <utente>@<ip-del-server>:~/eyecash/data/backups ./EyeCash-backup
```
Essendo cifrate, puoi tenerle anche su un cloud o su una chiavetta.

**B) Copia automatica ogni notte** su un disco USB, un NAS o un'altra cartella:
```bash
sudo apt install -y rsync
bash ~/eyecash/backup-copy.sh /media/usb/eyecash-backups      # prova una volta
crontab -e     # e aggiungi:
0 3 * * * bash $HOME/eyecash/backup-copy.sh /media/usb/eyecash-backups >> $HOME/eyecash-backup.log 2>&1
```

**C) Dall'app:** *Impostazioni → Dati e sicurezza → ⬇️ Scarica backup cifrato*. È illeggibile senza la tua password e si ripristina da *Ripristina da JSON*, oppure dal server con il comando qui sotto. C'è anche *Esporta copia leggibile*, che però **non è cifrata**: usala solo se ti serve leggere i dati con un altro programma.

**Ripristino** (cambia la data con quella del file che vuoi):
```bash
cd ~/eyecash
docker compose exec eyecash node server.js restore /data/backups/pointofcash-AAAA-MM-GG.json
```
Dopo il ripristino serve comunque la tua password per aprire i dati.

## 8. Aggiornare
```bash
cd ~/eyecash && bash update.sh
```
`update.sh` scarica la nuova versione e ferma l'app. Poi fa una copia di sicurezza del database, ricostruisce, riavvia e verifica che tutto funzioni. Se qualcosa va storto ti mostra il comando per tornare indietro.

Facoltativo: `bash test.sh` esegue i test automatici del server in un container a parte, senza toccare i tuoi dati.

## 9. Quotazioni automatiche: verifica con i dati reali
Prima di fidarti, controlla un tuo titolo direttamente dal server e confrontalo con il broker:
```bash
cd ~/eyecash
docker compose exec eyecash node server.js search IE00B4L5Y983     # elenca i listini con borsa, valuta e prezzo
docker compose exec eyecash node server.js quote SWDA.MI           # prezzo, fonte, ora, controllo incrociato
docker compose exec eyecash node server.js quote BTC Crypto
```
Nell'app: **Investimenti → 🔎 Cerca titolo** (meglio con l'ISIN). Scegli il listino con la stessa borsa e valuta del tuo broker e conferma il prezzo.
Obbligazioni e BTP spesso non hanno una quotazione pubblica affidabile: lasciali con il prezzo inserito a mano.

## 9a. Lingua
L'app si apre nella lingua del telefono: italiano o inglese. Per cambiarla vai in *Impostazioni → Dati e sicurezza → 🌐 Lingua*. Vale per quel dispositivo e i dati non cambiano: per esempio una spesa in "Ristoranti" appare come "Restaurants" in inglese.

## 9b. Privacy sul telefono
In *Impostazioni → Dati e sicurezza*:
- **Blocco automatico:** dopo quanto tempo fuori dall'app serve di nuovo la password (o Face ID). Si sceglie per ogni dispositivo.
- **Sblocco con Face ID / impronta**, **Saldi oscurati** e **Copia offline**.

In più, quando passi a un'altra app il contenuto di EyeCash viene sfocato, così nel multitasking non si vedono i saldi.

## 10. Manutenzione
- Log: `docker compose logs -f eyecash`
- Riavvio: `docker compose restart`
- Dopo aver cambiato il file `.env` a mano: `docker compose up -d --force-recreate eyecash`. Un semplice riavvio non rilegge le impostazioni.
- Password dimenticata: non si recupera. `docker compose exec eyecash node server.js reset --yes` cancella tutto. Poi puoi ripristinare un backup e reimpostare **la stessa password di allora**.

## Installazioni precedenti alla versione pubblica
Le installazioni create prima della versione pubblica 1.0 (quando il progetto si chiamava PointofCash) hanno il container chiamato `pointofcash`. `update.sh` lo sostituisce da solo con il nuovo `eyecash`: dati e impostazioni restano dove sono. Nei comandi, usa `eyecash` al posto di `pointofcash`.
