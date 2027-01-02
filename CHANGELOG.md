# EyeCash · Novità

## 1.6.4
- **setup-ai.sh, la chiave non veniva salvata:** in un terminale vero lo script scriveva in `.env` l'altezza della finestra (per esempio `52`) al posto delle impostazioni dell'AI, perché usava una variabile di bash riservata (`LINES`). Per questo l'AI restava spenta anche con la chiave giusta. Adesso le impostazioni vengono salvate davvero, e lo script toglie da `.env` le righe lasciate dalle versioni precedenti.
- **setup-ai.sh:** dopo aver scelto l'AI ricrea il container dell'app. Prima Docker lo lasciava acceso con le impostazioni vecchie e lo script diceva "The app does not report the AI as active" anche con la chiave giusta. Nella guida c'è anche il comando da usare quando si modifica `.env` a mano.

## 1.6.3
- **Saldi nascosti anche in Statistiche**, oltre a report e obiettivi.
- **Nessuna cifra scoperta:** nelle viste oscurate anche gli importi e le percentuali scritti dentro il testo ora sono sfocati, per esempio "Attività 354.383 € · debiti …", "+14.676 € in 12 mesi", il guadagno del portafoglio, "Servono ~272 €/mese". Prima restavano leggibili.

## 1.6.2
- **Saldi nascosti anche nel report e negli obiettivi:** con l'occhio sbarrato il report mostrava tutto, anche patrimonio, liquidità, saldi dei conti e investimenti. Ora cifre e grafici sono oscurati come in Patrimonio e Investimenti. Lo stesso vale per gli Obiettivi, dove si vede quanto hai messo da parte. Se premi *Stampa / Salva PDF* con i saldi nascosti, l'app ti chiede prima Face ID o password: altrimenti il PDF uscirebbe sfocato.

## 1.6.1
- **Torta del portafoglio:** in *Investimenti* la torta ora mostra il peso di ogni titolo. Prima raggruppava per tipo di strumento, e con soli ETF veniva un unico colore. Con il selettore *Titoli · Classi · Tipo* cambi vista, e ogni posizione della lista prende il colore della sua fetta.
- **Report:** la sezione Investimenti ha la torta con i pesi di ogni titolo e una tabella con valore, peso e, se l'hai impostato, l'obiettivo di allocazione. Esce anche nel PDF e nella versione *Solo sintesi*.

## 1.6.0
- **Fondo pensione:** in *Patrimonio* c'è una nuova sezione. Inserisci quote e valore quota, oppure il valore dell'estratto conto. Per aggiornarlo basta cambiare il valore quota, e l'app tiene lo storico. Con il versato vedi il guadagno; con i contributi annui, l'anno di iscrizione e l'età in cui lo userai, vedi una stima in euro di oggi, al netto della tassa sul capitale (dal 15% fino al 9%).
- Il fondo conta nel patrimonio netto (segnato come vincolato), nel report e nei dati che l'Occhio può leggere.
- Nel **FIRE** entra come capitale all'età in cui potrai usarlo. Si può escludere.

## 1.5.9
- **Rimborsi:** nel movimento c'è una nuova scelta, *Rimborso*, accanto a Uscita, Entrata e Trasferimento. È per i soldi che ti tornano per una spesa: la parte degli amici di una cena pagata da te, un reso, uno sconto sul canone. Scegli la categoria della spesa: il rimborso la riduce e non conta più come entrata. Prima spese ed entrate risultavano entrambe gonfiate. I rimborsi valgono ovunque: statistiche, budget, report, FIRE, domande all'Occhio. Nella lista sono segnati come "rimborso" e il report mostra il totale ricevuto.
- **Regole:** quando segni come rimborso il bonifico di un amico, l'app lo ricorda. I bonifici successivi dello stesso amico, anche importati, diventano rimborsi della stessa categoria. Le regole automatiche dell'app invece non creano mai rimborsi da sole.
- La mappa dei giorni di spesa conta solo le spese, non più giroconti e investimenti.

## 1.5.8
- **Giroconto verso un conto già importato:** se trasformi in giroconto una spesa scritta a mano (per esempio un bonifico a Revolut segnato come "Assicurazione auto") e scegli come conto di arrivo un conto di cui hai già importato l'estratto, l'app collega la ricarica che c'è già (stesso importo, date vicine) invece di crearne una seconda. Prima il saldo di arrivo risultava più alto e la spesa contava due volte.
- **Categorie:** riconosciuti altri esercenti frequenti negli estratti (carburante e gomme, GetYourGuide, traghetti, rifugi e Gasthaus, TradingView, AliExpress e Alipay). Per applicarle ai movimenti già importati usa *Impostazioni → Ricategorizza i movimenti in "Altro"*.

## 1.5.7
- **Revolut:** l'estratto CSV di Revolut (in italiano o in inglese) viene riconosciuto da solo. Entrano solo i movimenti completati in euro del conto principale, con la commissione compresa nell'importo e la data in cui l'operazione si è conclusa. Quelli in sospeso o annullati, le altre valute e i salvadanai vengono saltati, e l'anteprima dice quanti sono. Le ricariche diventano giroconti e si collegano da sole al trasferimento sul conto da cui partono, così la spesa conta una volta sola, su Revolut. I bonifici a te stesso sono giroconti, quelli ad amici no.
- **L'Occhio cambia i dati, non solo li aggiunge:**
  - *"cancella la spesa del sushi del 19"* o *"correggi la spesa da 14 € del 25 in 12 €"* (oppure *"… in Ristoranti"*): trova il movimento e chiede conferma. Se ne trova più di uno ti fa scegliere. Se è un giroconto collegato, cambia anche l'altro lato;
  - *"ho comprato 3 quote di VWCE a 120 €"*: aggiorna quote e prezzo medio, aggiunge l'operazione allo storico e, se vuoi, segna l'uscita sul conto. Funziona anche per le vendite;
  - tutto questo viene capito sul telefono, senza mandare nulla al modello.
- **Siri e Comandi Rapidi:** il link `#occhio?q=…` apre l'Occhio e gli manda la frase. Con un Comando Rapido (*Detta testo* → *Apri URL*) registri una spesa a voce. Le istruzioni sono nella guida.
- **730, spese detraibili:** nel movimento puoi scegliere *Detraibile nel 730* (spesa sanitaria o veterinaria). Nel report annuale una nuova sezione mostra il totale, la franchigia di 129,11 €, la detrazione stimata al 19% (le veterinarie contano fino a 550 €) e l'elenco, con un avviso per quelle pagate in contanti. Ti propone le spese che sembrano mediche (categoria Salute, farmacia, dentista, veterinario…) da segnare con un tocco, ed esporta un CSV da portare al CAF. Puoi chiederlo anche all'Occhio: *"quanto posso detrarre nel 730?"*. È una stima, non una consulenza fiscale.

## 1.5.6
- **Importazione, spese con la carta scritte a mano:** se avevi segnato a mano sul conto corrente una spesa pagata con la carta di credito, importando l'estratto la stessa spesa compariva due volte, una sul conto e una sulla carta, e il saldo del conto risultava più basso. Ora l'app la riconosce come la stessa spesa (stesso importo, date vicine): tiene la tua descrizione e la tua categoria e la sposta sulla carta.

## 1.5.5
- **Report stampato o salvato in PDF:** con il tema scuro i numeri grandi (entrate, uscite, patrimonio, indicatori) uscivano bianchi su fondo bianco e non si leggevano. Ora su carta sono scuri e nitidi.
- **Report più completo:**
  - nuova sezione **Entrate**: fonti, stipendio medio, mese tipico (non risente di tredicesima e premi), mese più alto;
  - nuova sezione **Entrate da lavoro negli anni**: totale e media al mese per anno, con la variazione rispetto all'anno prima. Un anno incompleto non sembra un calo;
  - **Composizione del patrimonio** con il saldo di ogni conto, e la carta sotto i debiti;
  - nuova sezione **Esclusi da entrate e uscite**: investito, spostato tra i tuoi conti e mandato a conti che EyeCash non segue, con un avviso se quella cifra è grande rispetto alle spese;
  - **Completo** adesso aggiunge gli esercenti principali e l'elenco di tutti i movimenti anche per l'anno e per gli ultimi 12 mesi; **Solo sintesi** li toglie.
- **Menu a tendina sul computer:** con il tema scuro l'elenco delle opzioni era bianco e si leggeva male. Ora segue il tema.

## 1.5.4
- **Giroconti tra i tuoi conti, collegati.** Un trasferimento ora ha un conto di partenza e uno di arrivo. Se segui tutti e due i conti in EyeCash, l'app crea il movimento anche sull'altro conto e li tiene collegati: se cambi importo o data si aggiorna anche l'altro, se lo elimini spariscono tutti e due. Così il saldo di entrambi i conti torna giusto. Per un conto che non segui (per esempio una carta prepagata) scegli "Fuori da EyeCash".
- I giroconti che hai già, uno su ciascun conto, vengono collegati da soli (stesso importo con segno opposto, date vicine). Nella lista movimenti vedi per esempio "Conto corrente → Conto deposito"; un giroconto presente su un conto solo è segnato con "solo su questo conto".
- Un movimento letto da un estratto conto non viene mai cancellato per "trascinamento": se elimini il suo gemello, resta e viene solo scollegato.
- **Importazione:** riconosce anche "giro conto" scritto con lo spazio. I rimborsi sulla carta di credito restano sulla carta, così il debito della carta non risulta più alto del vero.
- **Grafici sul computer:** su schermo largo le etichette (mesi, media) non sono più stirate e si leggono bene, anche nel report.
- **L'Occhio, a gennaio:** la domanda rapida sugli esercenti guarda gli ultimi 12 mesi invece dell'anno appena iniziato, che è ancora vuoto.
- Corretto: modificando un trasferimento in entrata, l'importo diventava in uscita.

## 1.5.3
- **Nuova pagina del progetto** con una demo di 65 secondi in italiano e in inglese, con musica originale e una scena che mostra come tutto resta in casa (telefono, server, PC con l'AI): le risposte dell'Occhio sono quelle vere di un modello locale (qwen3:8b su una scheda da 8 GB), i dati sono di una persona inventata.
- **Quanto costa un'AI privata in casa:** una tabella con tre fasce di scheda video (8, 24 e 48 GB), il costo indicativo, il modello consigliato e il livello atteso per cifre, pareri e consigli. Cosa è misurato e cosa è atteso è scritto chiaramente, con le fonti.
- **Patrimonio:** il riquadro degli investimenti mostrava "0 posizioni" anche con il portafoglio pieno. Ora conta le posizioni giuste.
- **Banco di prova:** salva i risultati dopo ogni domanda. Se il PC si spegne o si interrompe, `--resume` riprende da dove si era fermato; `--pause 5` aspetta qualche secondo tra una domanda e l'altra, per non scaldare troppo la scheda.

## 1.5.2
- **L'Occhio legge i dati come serve.** Con l'AI locale ha un nuovo strumento: totali con qualsiasi filtro (testo o esercente, categoria, date, giorno della settimana, importi, conto) e raggruppati per categoria, mese, giorno della settimana, giorno, esercente o conto. Ad esempio: "quanto ho speso di martedì nell'ultimo mese?", "in che giorno spendo di più?", "quanto nei weekend di ottobre?". Anche la ricerca dei movimenti accetta giorno della settimana e conto.
- **Istruzioni più chiare al modello:**
  - sa che giorno è oggi e cosa vuol dire "ultimo mese" (30 giorni), "mese scorso" e "quest'anno";
  - risponde sempre nella lingua dell'app;
  - va dritto alla conclusione, senza emoji né "Risposta:" (le emoji vengono comunque tolte).
- **Simulazioni più giuste:** i versamenti periodici negli investimenti (ad esempio un PAC) escono dai conti ma non sono spese. Il miglior mese per un acquisto ora si cerca fino a 5 anni avanti.
- **Banco di prova:** sono nel repository le 104 domande su una persona inventata, per misurare quanto è bravo un modello come Occhio (`bench/`, istruzioni in `bench/README.md`). Si possono lanciare anche dal server, con un container usa e getta.
- **Barra in basso:** su telefono l'occhio è esattamente al centro, tra Home e Movimenti a sinistra e Patrimonio e Investimenti a destra. "Altro" passa in alto, al posto dell'ingranaggio, e contiene anche Impostazioni.

## 1.5.1
- **Si vede sempre chi risponde.**
  - In alto nell'Occhio c'è lo stato, con un pallino colorato: AI locale con il nome del modello, AI esterna con il servizio, oppure "Sul dispositivo".
  - Sotto ogni risposta c'è "Risposto da", che può essere AI locale, AI esterna (solo la domanda), il telefono senza AI, oppure il telefono con l'AI di casa spenta.
- **AI locale spenta:**
  - l'Occhio controlla se il modello di casa risponde (al server basta un controllo rapido, senza contattare servizi esterni) e lo dice in alto;
  - cifre, simulazioni e spese vengono risposte comunque sul telefono;
  - le domande che richiedono il modello restano in coda, salvate cifrate, e partono da sole quando il PC si riaccende;
  - una domanda in coda si può annullare.
- **Barra in basso:** l'occhio è più piccolo e c'è anche Investimenti.
- **Anello delle spese:** le categorie molto piccole (ad esempio 4 € su 1.700 €) si sovrapponevano alle vicine. Ora ogni fetta ha una lunghezza minima visibile e lo spazio viene preso dalle più grandi.
- **"% della media"** si calcola solo sui mesi precedenti che hanno movimenti. Con pochi mesi importati, i mesi vuoti abbassavano la media e il confronto usciva gonfiato (ad esempio "310%").

## 1.5.0 · L'Occhio
- **Tutta l'interazione con i dati è nell'Occhio.** Toccando il logo al centro della barra si apre un'unica conversazione, che prende il posto di "Chiedi ai tuoi dati" e di "Posso permettermelo?". Puoi:
  - chiedere cifre;
  - chiedere un parere ("conviene…?");
  - simulare un acquisto: il verdetto e il grafico della liquidità compaiono nella risposta, con *Modifica nel simulatore* per i dettagli;
  - raccontare una spesa ("ho speso 12,50 € al bar"): l'Occhio la propone e tu la registri, la modifichi o la annulli. C'è anche il microfono.

  In alto trovi cosa c'è di nuovo da leggere. La conversazione è salvata cifrata.
- **Risponde in modo diverso a seconda dell'AI**, e lo dice sotto l'occhio:
  - **AI locale:** è un vero agente. Il modello usa strumenti che girano sul dispositivo (quadro generale, spese per categoria, ricerca nei movimenti, ricorrenti, obiettivi, portafoglio, beni e debiti, simulazione della liquidità, rata) e ragiona sui numeri veri. Nulla esce di casa, e il server rifiuta questa modalità se l'AI configurata è esterna.
  - **AI esterna:** alla cieca, come prima. Esce solo la domanda e i numeri li calcola il dispositivo.
  - **Senza AI od offline:** sul dispositivo vengono capite le domande rapide, le cifre semplici (categoria, esercente e periodo, ad esempio "quanto ho speso in ristoranti negli ultimi 6 mesi?"), le simulazioni d'acquisto e le spese.
- **Menu più semplice:** spariscono le voci "Chiedi" e "Posso permettermelo?".
- **Modello locale predefinito:** `qwen3:8b`, che sa usare gli strumenti e sta in una GPU da 8 GB. Chi ha già impostato `AI_MODEL` non deve cambiare nulla.
- Corretto il riconoscimento di frasi come "12,50 € bar": il simbolo € non finisce più nella descrizione.

## 1.4.0 · Nuovo stile
- **Nuovo logo:** un occhio con la palpebra inferiore che è un grafico in salita. Nuove icone dell'app, nuova favicon e nuova schermata di sblocco.
- **Nuovo tema scuro, ora predefinito:**
  - sfondo profondo con due bagliori colorati, diversi per ogni sezione;
  - card con profondità;
  - pulsanti a pillola;
  - icone delle categorie in tessere colorate sfumate;
  - cifre grandi in Inter Display.

  Il tema chiaro resta disponibile in Impostazioni, rivisto con lo stesso sistema.
- **Font inclusi nell'app:** Inter e Inter Display sono serviti dal tuo server. Nessuna richiesta a servizi esterni (licenza OFL in `public/fonts`).
- **Meno emoji:** spunti, beni, debiti, "Lo sapevi?", impostazioni e pulsanti usano icone disegnate, coerenti con le categorie.
- **Il consulente è l'occhio:**
  - **su telefono** sta al centro di una barra in basso fluttuante in vetro;
  - **su computer** è in cima al menu laterale.

  L'occhio ha tre stati:
  - **a riposo** respira piano;
  - **quando c'è qualcosa da leggere** (una spesa che corre più della media, una scadenza vicina) il grafico diventa arancione e l'occhio sbatte le palpebre, finché non lo apri;
  - **mentre l'AI elabora una richiesta** l'occhio guarda a destra e a sinistra.

  Toccandolo vedi cosa c'è di nuovo, gli spunti e le scorciatoie per "Chiedi ai tuoi dati", "Posso permettermelo?" e FIRE. Tutto è calcolato sul dispositivo. Per ricordare cosa hai già letto, l'app salva solo un numero, mai il testo.
- **Menu riordinato** in tre aree: Finanze, Pianifica, Analisi. Su telefono Investimenti si trova in *Altro*.
- **Home nuova:**
  - in cima c'è l'anello delle spese del mese diviso per categoria, con il totale al centro e quanto hai speso rispetto alla media;
  - sotto, le categorie con il numero di movimenti, l'importo, la percentuale e una barretta colorata;
  - quando c'è qualcosa da leggere, compare una scheda arancione del consulente;
  - nuovo grafico **Giorno per giorno**, con le uscite di ogni giorno e la linea della media.
- **Patrimonio:**
  - in cima c'è il patrimonio netto in grande, con l'andamento degli ultimi 12 mesi e quanto è cambiato;
  - accanto c'è "Da cosa è fatto", con una barra di composizione e le righe Conti, Carta, Investimenti, Beni e Debiti.
- **Investimenti:**
  - un anello mostra la ripartizione per tipo di strumento, con al centro il valore del portafoglio e il guadagno;
  - una card Rendimento mostra capitale investito, valore attuale e guadagno o perdita;
  - i ticker sono colorati per tipo.
- **Statistiche:**
  - puoi scegliere una categoria (o tutte le spese) e vedere la media al mese, le barre mese per mese con la linea della media (il mese in corso è tratteggiato) e i principali esercenti;
  - sotto restano i dettagli: KPI, tabelle e mappa di calore.
- **Movimenti:** in cima c'è un riepilogo con uscite ed entrate del mese e le barre per giorno. Segue i filtri di mese, categoria e ricerca. "Importa estratto conto" diventa un pulsante più discreto.

## 1.3.0 · Il consulente
- **Chiedi un parere, non solo una cifra.** In "Chiedi ai tuoi dati" puoi scrivere *"Tra un mese spendo 15.000 €, il prossimo anno vorrei un PC da 3.000: conviene?"*. La risposta contiene:
  - un verdetto chiaro (Sì / Sì, ma da… / No);
  - i motivi con i tuoi numeri veri;
  - i valori principali e il grafico della liquidità mese per mese, con le spese segnate.
- **Funziona senza far uscire i tuoi dati.** L'AI riceve solo la domanda e restituisce una "ricetta": le spese future (anche a rate, mensili o entrate) e le regole da verificare. Il telefono simula sui dati reali e scrive la risposta. In *Come è stato calcolato* vedi eventi e regole usati.
- **Domande di seguito:** *"e se lo prendo a rate?"*, *"e tra sei mesi?"*.
- **Collegato al simulatore:** le domande su un acquisto mostrano anche *Apri nel simulatore*.
- **AI locale più affidabile:** con Ollama il server del modello è obbligato a restituire JSON valido, e il prompt contiene un esempio completo. Consigliati modelli da 7–8B.

## 1.2.1 · Domande più libere
- **"Posso permettermelo?" capisce più domande:**
  - *"Posso fare un mutuo da 200k in 20 anni?"*: 200.000 € è l'importo del mutuo, non il prezzo della casa; anche "in 20" senza "anni" vale come durata;
  - domande generali come *"che mutuo posso permettermi?"* o *"quanto posso spendere per un'auto?"*: trova il prezzo più alto che supera i controlli con i tuoi numeri, usando come anticipo la liquidità oltre il fondo emergenza.
- Da "Chiedi ai tuoi dati" anche "posso fare un mutuo…", "un finanziamento da…" e simili portano al simulatore. Le domande sulle spese ("quanto pago di rata del mutuo?") restano in "Chiedi".
- **Tema chiaro:** gli interruttori accesi tornano verdi (prima sembravano tutti spenti).
- Un IBAN scritto nella domanda non viene più scambiato per un prezzo.

## 1.2.0 · Posso permettermelo?
- **Nuova schermata "Posso permettermelo?"** per mutuo, auto o qualsiasi grande acquisto, simulati sulle tue entrate, spese, risparmi e rate reali. Mostra:
  - un verdetto chiaro: sì, con attenzione, non ancora;
  - la rata mensile e gli interessi totali;
  - i controlli che farebbe una banca: rate sul reddito, mutuo sul prezzo, fondo di emergenza che resta, risparmio dopo l'acquisto;
  - il prezzo massimo consigliato e tra quanti mesi avresti anticipo e fondo pronti;
  - la liquidità dei prossimi 3 anni, con e senza l'acquisto.
- Il calcolo si aggiorna mentre scrivi. L'affitto viene preso dai costi ricorrenti: con il mutuo smetteresti di pagarlo.
- **Domande a parole**, anche senza AI: *"posso permettermi un'auto da 25.000 € a rate in 5 anni?"*. Con l'AI attiva esce solo la frase; entrate, spese e saldi restano sul dispositivo.
- Ci arrivi dal menu, dal report (*Simula un acquisto*, accanto alla rata sostenibile) e da "Chiedi ai tuoi dati".
- In italiano e in inglese.
- Correzione privacy: il filtro che maschera gli IBAN prima di chiamare l'AI scambiava per IBAN alcune frasi normali con numeri (es. "da 30000 a rate in 4 anni") e le cancellava. Ora riconosce gli IBAN anche scritti in minuscolo e con gli spazi.

## 1.1.0 · Interfaccia in inglese
- **Cambio lingua:** l'app parte nella lingua del telefono (italiano o inglese) e si cambia in *Impostazioni → Dati e sicurezza → 🌐 Lingua*.
- In inglese importi, numeri e mesi seguono il formato inglese (€1,234.56, "January 2026").
- "Chiedi ai tuoi dati" risponde nella lingua scelta, anche quando la risposta la scrive l'AI.
- L'inserimento rapido capisce anche l'inglese ("12.50 pizza yesterday card").
- Cambiando lingua i dati non cambiano: le categorie restano salvate allo stesso modo.
- Nuove schermate e nuovi video di presentazione, in inglese e in italiano, con l'app nella lingua giusta.
- Correzioni: due testi sulle quotazioni automatiche erano stati modificati per errore; i mesi dentro le frasi hanno ora le maiuscole corrette.

## 1.0.0 · Prima versione pubblica
EyeCash è un'app di finanza personale che gira sul tuo server di casa, con i dati cifrati sul dispositivo dalla tua password.

**Ogni giorno**
- Conti, carte di credito, risparmio e contanti con saldi aggiornati; inserimento veloce con importo e icona della categoria, oppure a voce o per testo.
- Movimenti giorno per giorno, spese ricorrenti, budget con quanto puoi spendere al giorno, obiettivi.
- Importazione degli estratti conto (CSV, Excel, vecchi .xls, PDF con AI): formati ricordati per banca, categorie automatiche, doppioni riconosciuti anche rispetto alle spese segnate a mano, gestione delle carte di credito. Provata con gli export Fineco.

**Il quadro generale**
- Patrimonio netto con beni (auto con deprezzamento, case) e debiti (mutui con piano di ammortamento).
- Investimenti: più portafogli, prezzi automatici da fonti pubbliche, allocazione obiettivo e ribilanciamento, fiscalità italiana, storico delle operazioni con rendimento annuo (XIRR).
- Statistiche, simulatore FIRE Monte Carlo e "Chiedi ai tuoi dati": l'AI scrive solo la ricetta, i conti li fa il telefono.
- Report per te o per il consulente (mese, anno, ultimi 12 mesi) con gli indicatori di salute finanziaria, compresa la rata aggiuntiva sostenibile; versione "solo sintesi" senza esercenti né movimenti.

**Privacy**
- Cifratura end-to-end (PBKDF2 + AES-256-GCM): il server conserva solo dati cifrati e non riceve mai la password.
- Backup giornalieri cifrati e backup cifrato scaricabile dall'app.
- Sblocco con Face ID / Touch ID / Windows Hello, blocco automatico, saldi oscurati, contenuto nascosto nel multitasking, dati cifrati arrotondati a blocchi di 16 KB.
- AI facoltativa e anche locale (Ollama, LM Studio, llama.cpp, vLLM): ogni funzione ha il suo interruttore e ogni invio è registrato.
- Accesso MCP (Claude Desktop) solo in scrittura.
- Modalità offline con copia cifrata sul dispositivo.

**Progetto**
- Zero dipendenze, nessuna compilazione; installazione con `bash install.sh`, AI con `bash setup-ai.sh`, aggiornamento con `bash update.sh`.
- Test automatici di server, motore di calcolo e browser, controllo ESLint e Prettier a ogni modifica.
- Licenza Apache 2.0 con credito all'autore (file NOTICE).
