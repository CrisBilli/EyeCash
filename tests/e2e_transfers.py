"""
EyeCash – test end-to-end: giroconti tra due conti collegati, contropartita automatica,
conti non seguiti, etichette dei grafici su schermo largo.
Richiede un server avviato su POC_URL. Uso interno di sviluppo.
"""
import os
from playwright.sync_api import sync_playwright

B = os.environ.get('POC_URL', 'http://localhost:8091')
PW = 'Prova-Sicura-2026!'
results = []; errs = []

def check(name, cond, info=''):
    results.append((name, bool(cond), info)); print(('PASS ' if cond else 'FAIL ') + name + (('  · ' + str(info)) if info else ''), flush=True)

def unlocked(pg, t=30000):
    pg.wait_for_selector('#lock.hidden', state='attached', timeout=t); pg.wait_for_timeout(300)

def login(pg):
    pg.goto(B); pg.wait_for_selector('#pw1', timeout=15000)
    if pg.locator('#pw2').count(): pg.fill('#pw1', PW); pg.fill('#pw2', PW)
    else: pg.fill('#pw1', PW)
    pg.click('#lockbtn'); unlocked(pg)

def S(pg, expr): return pg.evaluate(expr)
def settle(pg, ms=1200):
    pg.wait_for_timeout(ms); pg.evaluate("flushNow()"); pg.wait_for_timeout(300)

def new_transfer(pg, amount, frm, to, note='Giroconto prova'):
    pg.click('[data-act=quick]'); pg.click('[data-act=manual-tx]')
    pg.click('#frm .seg[data-seg=kind] button[data-val=tr]')
    pg.fill('#frm input[name=amount]', amount); pg.fill('#frm input[name=note]', note)
    pg.select_option('#frm select[name=from]', frm); pg.select_option('#frm select[name=to]', to)
    pg.click('#frm button[type=submit]'); settle(pg)

with sync_playwright() as p:
    br = p.chromium.launch(executable_path=os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None))
    ctx = br.new_context(viewport={'width': 1400, 'height': 900})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    login(pg)
    S(pg, """(()=>{S.accounts=[{id:'fin',name:'Conto corrente',type:'Conto',balance0:1000},{id:'all',name:'Conto deposito',type:'Conto',balance0:50000}];S.tx=[];save();render()})()""")
    settle(pg)
    bal = "Object.fromEntries(S.accounts.map(a=>[a.id,accBal(a)]))"

    # ---- form: the "from" and "to" fields appear only for a transfer ----
    pg.click('[data-act=quick]'); pg.click('[data-act=manual-tx]')
    check('form: Da/A nascosti per una spesa', not pg.locator('#frm select[name=from]').is_visible() and pg.locator('#frm select[name=accountId]').is_visible())
    pg.click('#frm .seg[data-seg=kind] button[data-val=tr]')
    check('form: Da/A visibili per un trasferimento', pg.locator('#frm select[name=from]').is_visible() and not pg.locator('#frm select[name=accountId]').is_visible())
    pg.click('[data-act=close]')

    # ---- transfer between two followed accounts: both sides, linked ----
    new_transfer(pg, '42000', 'all', 'fin')
    tx = S(pg, "S.tx.map(t=>({id:t.id,acc:t.accountId,amt:t.amount,cat:t.cat,pair:t.pair}))")
    check('giroconto: due movimenti, uno per conto', len(tx) == 2 and {t['acc'] for t in tx} == {'fin', 'all'}, tx)
    check('giroconto: segni giusti', any(t['acc'] == 'all' and t['amt'] == -42000 for t in tx) and any(t['acc'] == 'fin' and t['amt'] == 42000 for t in tx), tx)
    check('giroconto: collegati tra loro', len(tx) == 2 and tx[0]['pair'] == tx[1]['id'] and tx[1]['pair'] == tx[0]['id'], tx)
    check('giroconto: categoria Giroconti', all(t['cat'] == 'Giroconti' for t in tx))
    b = S(pg, bal)
    check('giroconto: saldi spostati, totale invariato', b == {'fin': 43000, 'all': 8000}, b)
    check('giroconto: non è né entrata né spesa', S(pg, "(()=>{const m=monthTot(today().slice(0,7));return m.inc===0&&m.out===0})()"))
    pg.goto(B + '/#movimenti'); unlocked(pg); pg.wait_for_timeout(400)
    check('lista: mostra Conto deposito → Conto corrente', 'Conto deposito → Conto corrente' in pg.inner_text('#txlist'), pg.inner_text('#txlist')[:200])

    # ---- editing one side updates the other ----
    fid = S(pg, "S.tx.find(t=>t.accountId==='fin').id")
    pg.click(f'[data-act=edit-tx][data-id="{fid}"]'); pg.wait_for_selector('#frm')
    check('modifica: il form riconosce Da e A', pg.input_value('#frm select[name=from]') == 'all' and pg.input_value('#frm select[name=to]') == 'fin')
    pg.fill('#frm input[name=amount]', '40000'); pg.click('#frm button[type=submit]'); settle(pg)
    b = S(pg, bal)
    check('modifica: importo aggiornato su entrambi i conti', b == {'fin': 41000, 'all': 10000} and S(pg, "S.tx.length") == 2, b)

    # ---- turning it into a transfer to an account EyeCash does not follow ----
    pg.click(f'[data-act=edit-tx][data-id="{fid}"]'); pg.wait_for_selector('#frm')
    pg.select_option('#frm select[name=from]', ''); pg.click('#frm button[type=submit]'); settle(pg)
    tx = S(pg, "S.tx.map(t=>({acc:t.accountId,amt:t.amount,pair:t.pair||null,ext:!!t.ext}))")
    check('conto non seguito: resta solo il lato sul conto corrente', tx == [{'acc': 'fin', 'amt': 40000, 'pair': None, 'ext': True}], tx)
    pg.goto(B + '/#movimenti'); unlocked(pg); pg.wait_for_timeout(400)
    check('lista: mostra "fuori da EyeCash"', 'fuori da EyeCash → Conto corrente' in pg.inner_text('#txlist'))

    # ---- deleting a transfer deletes both sides (none came from a bank file) ----
    S(pg, "S.tx=[];save()"); settle(pg)
    new_transfer(pg, '17000', 'fin', 'all')
    fid = S(pg, "S.tx.find(t=>t.accountId==='fin').id")
    pg.goto(B + '/#movimenti'); unlocked(pg); pg.wait_for_timeout(300)
    pg.click(f'[data-act=edit-tx][data-id="{fid}"]'); pg.wait_for_selector('#frm')
    pg.click('[data-act=form-del]'); settle(pg)
    check('elimina: spariscono entrambi i lati', S(pg, "S.tx.length") == 0)

    # ---- a transfer read from a bank file is never deleted for its linked side ----
    S(pg, """(()=>{S.tx=[{id:'i1',date:today(),amount:42000,cat:'Giroconti',accountId:'fin',note:'GIROCONTO',src:'imp'},
      {id:'m1',date:today(),amount:-42000,cat:'Giroconti',accountId:'all',note:'a mano'}];save()})()""")
    check('collegamento automatico delle coppie già presenti', S(pg, "EN.linkTransfers(S.tx)") == 1 and S(pg, "S.tx.find(t=>t.id==='i1').pair") == 'm1')
    S(pg, "save()"); settle(pg); S(pg, "go('movimenti')"); pg.wait_for_timeout(300)
    pg.click('[data-act=edit-tx][data-id="m1"]'); pg.wait_for_selector('#frm'); pg.click('[data-act=form-del]'); settle(pg)
    left = S(pg, "S.tx.map(t=>[t.id,t.pair||null])")
    check('elimina il lato a mano: quello della banca resta, scollegato', left == [['i1', None]], left)
    S(pg, "go('movimenti')"); pg.wait_for_timeout(300)
    check('lista: avvisa "solo su questo conto"', 'solo su questo conto' in pg.inner_text('#txlist'))

    # ---- import rule: "giro conto" with a space is a transfer too ----
    check('regola: "giro conto" → Giroconti', S(pg, "autoCat('Bonifico Istantaneo Causale: giro conto',-17000)") == 'Giroconti')

    # ---- a refund on the credit card stays on the card ----
    rows = S(pg, """(()=>{const H=['Data_Operazione','Data_Valuta','Entrate','Uscite','Descrizione','Descrizione_Completa'];
      const r=importRows([H,
        ['13/11/2026','16/11/2026','','-103','MONOFUNZIONE CONTACTLESS CHIP 4000 **** **** 0001','OPENAI CHATGPT'],
        ['14/11/2026','17/11/2026','103','','MONOFUNZIONE CONTACTLESS CHIP 4000 **** **** 0001','OPENAI CHATGPT'],
        ['15/11/2026','17/11/2026','','-40','MONOFUNZIONE CONTACTLESS CHIP 4000 **** **** 0001','ENI'],
        ['10/12/2026','10/12/2026','','-40','Utilizzo carta di credito','ESTRATTO CONTO AL 30/11/26 CARTA DI CREDITO']]);
      return (r.items||r).map(i=>[i.amount,i.acc||'',i.cat])})()""")
    check('carta: il rimborso resta sulla carta', [103, 'card'] in [x[:2] for x in rows] and [-40, 'main', 'Giroconti'] in rows, rows)

    # ---- a card purchase typed in by hand on the current account is the same purchase ----
    m = S(pg, """(()=>{const d=today();S.accounts=[{id:'fin',name:'Conto corrente',type:'Conto',balance0:0},{id:'cc',name:'Carta di credito',type:'Carta',balance0:0}];
      S.tx=[{id:'man1',date:d,amount:-21.9,cat:'Ristoranti',accountId:'fin',note:'Sushi'},{id:'man2',date:d,amount:-50,cat:'Spesa',accountId:'fin',note:'Coop'}];
      const r=matchExisting([{date:d,amount:-21.9,note:'LINGERON SUSHI',cat:'Ristoranti',accountId:'cc'},{date:d,amount:50,note:'Rimborso',cat:'Altre entrate',accountId:'cc'},{date:d,amount:-50,note:'COOP',cat:'Spesa',accountId:'fin'}],'fin');
      return r.map(x=>x&&[x.t.id,!!x.cross])})()""")
    check('carta: spesa scritta a mano sul conto riconosciuta come la stessa', m[0] == ['man1', True], m)
    check('carta: un rimborso non si aggancia a una spesa a mano', m[1] is None, m)
    check('conto: la spesa a mano sullo stesso conto resta riconosciuta', m[2] == ['man2', False], m)

    # ---- Revolut statement: completed EUR rows of the main balance, fee included, top-ups are transfers ----
    rv = S(pg, """(()=>{const H=['Type','Product','Started Date','Completed Date','Description','Amount','Fee','Currency','State','Balance'];
      const r=importRows([H,
        ['TOPUP','Current','2026-11-21 09:00:00','2026-11-21 09:00:05','Top-Up by *0001','300.00','0.00','EUR','COMPLETED','300.00'],
        ['CARD_PAYMENT','Current','2026-11-22 20:10:00','2026-11-23 08:00:00','Pizzeria Da Gino','-12.50','0.00','EUR','COMPLETED','287.50'],
        ['TRANSFER','Current','2026-11-24 10:00:00','2026-11-24 10:00:00','To Mario Rossi','-100.00','0.50','EUR','COMPLETED','187.00'],
        ['CARD_PAYMENT','Current','2026-11-25 10:00:00','','Amazon','-40.00','0.00','EUR','REVERTED','187.00'],
        ['CARD_PAYMENT','Current','2026-11-26 10:00:00','2026-11-26 10:00:00','Shop NYC','-20.00','0.00','USD','COMPLETED','80.00'],
        ['TRANSFER','Savings','2026-11-27 10:00:00','2026-11-27 10:00:00','To pocket EUR Vacanze','50.00','0.00','EUR','COMPLETED','50.00']]);
      return {items:r.items.map(i=>[i.date,i.amount,i.cat]),skipped:r.skipped,revolut:r.revolut}})()""")
    check('Revolut: riconosciuto, righe non completate o in altra valuta saltate', rv['revolut'] and rv['skipped'] == 3, rv)
    check('Revolut: ricarica = giroconto, data di completamento, commissione compresa',
          rv['items'][:3] == [['2026-11-21', 300, 'Giroconti'], ['2026-11-23', -12.5, rv['items'][1][2]], ['2026-11-24', -100.5, rv['items'][2][2]]], rv['items'])
    rvit = S(pg, """(()=>{const H=['Tipo','Prodotto','Data di inizio','Data di completamento','Descrizione','Importo','Costo','Valuta','Stato','Saldo'];
      const r=importRows([H,['Ricarica','Corrente','2026-11-21 09:00:00','2026-11-21 09:00:05','Ricarica da *0001','300.00','0.00','EUR','COMPLETATO','300.00']]);
      return r.items.map(i=>[i.date,i.amount,i.cat,i.vd||null])})()""")
    own = S(pg, "(()=>{S.ownerNames=['ROSSI MARIO'];return [autoCat('To Mario Rossi',-400),autoCat('Transfer to Luca Bianchi',-20),autoCat('Payment from ROSSI MARIO',50)]})()")
    check('Revolut: bonifico verso sé stessi = giroconto, verso un amico no', own[0] == 'Giroconti' and own[1] != 'Giroconti' and own[2] == 'Giroconti', own)
    cats = S(pg, "['De Ca Petrol','Adtyreseu','Getyourguide','Traghettiline','Gasthaus Schlern','Schafstallhuette','Tradingview','Alipay','Bar Sport'].map(n=>autoCat(n,-10))")
    check('Esercenti frequenti negli estratti Revolut categorizzati', cats == ['Trasporti', 'Trasporti', 'Viaggi', 'Viaggi', 'Ristoranti', 'Ristoranti', 'Abbonamenti', 'Shopping', 'Ristoranti'], cats)
    check('Revolut in italiano: "Valuta" è la moneta, non la data valuta', rvit == [['2026-11-21', 300, 'Giroconti', None]], rvit)
    S(pg, """(()=>{S.accounts=[{id:'fin',name:'Conto corrente',type:'Conto',balance0:0},{id:'rev',name:'Revolut',type:'Conto',balance0:0}];
      S.tx=[{id:'f1',date:'2026-11-21',amount:-300,cat:'Giroconti',accountId:'fin',note:'Bonifico · recharge',src:'imp'},{id:'r1',date:'2026-11-21',amount:300,cat:'Giroconti',accountId:'rev',note:'Top-Up',src:'imp'}]})()""")
    check('Revolut: la ricarica si collega al bonifico dal conto', S(pg, "EN.linkTransfers(S.tx)") == 1 and S(pg, "S.tx[0].pair") == 'r1')
    # a manual expense on the current account that was really a top-up: making it a transfer
    # links the top-up already read from the Revolut statement, it does not add a second one
    S(pg, """(()=>{S.tx.push({id:'f2',date:'2026-06-10',amount:-1200,cat:'Trasporti',accountId:'fin',note:'Assicurazione auto'},
      {id:'r2',date:'2026-06-11',amount:1200,cat:'Giroconti',accountId:'rev',note:'Top-Up',src:'imp'});save();go('movimenti')})()"""); settle(pg, 400)
    pg.evaluate("txForm(S.tx.find(t=>t.id==='f2'))"); pg.wait_for_timeout(300)
    pg.click('#frm .seg[data-seg=kind] button[data-val=tr]')
    pg.select_option('#frm select[name=from]', 'fin'); pg.select_option('#frm select[name=to]', 'rev')
    pg.click('#frm button[type=submit]'); settle(pg, 400)
    st = S(pg, "(()=>({n:S.tx.filter(t=>t.accountId==='rev'&&t.amount===1200).length,f2:S.tx.find(t=>t.id==='f2'),r2:S.tx.find(t=>t.id==='r2'),bal:accBal(S.accounts[1])}))()")
    check('giroconto verso un conto con la ricarica già importata: nessun doppione', st['n'] == 1 and st['f2']['pair'] == 'r2' and st['r2']['pair'] == 'f2' and st['f2']['cat'] == 'Giroconti', st)
    check('giroconto collegato: la ricarica importata tiene data e descrizione', st['r2']['date'] == '2026-06-11' and st['r2']['note'] == 'Top-Up')
    # refunds: a friend's share of a dinner lowers the dinner's category, it is not income
    S(pg, """(()=>{S.tx.push({id:'rf1',date:'2026-05-10',amount:-120,cat:'Ristoranti',accountId:'rev',note:'Pizzeria Bella'},
      {id:'rf2',date:'2026-05-11',amount:90,cat:'Altre entrate',accountId:'rev',note:'Transfer From Luca Neri'},
      {id:'rf3',date:'2026-05-20',amount:40,cat:'Altre entrate',accountId:'rev',note:'Transfer From Luca Neri'});save();go('movimenti')})()"""); settle(pg, 300)
    m0 = S(pg, "({t:monthTot('2026-05'),c:catSpend('2026-05').Ristoranti||0})")
    pg.evaluate("txForm(S.tx.find(t=>t.id==='rf2'))"); pg.wait_for_timeout(300)
    pg.click('#frm .seg[data-seg=kind] button[data-val=rf]')
    vis = pg.evaluate("[...document.querySelectorAll('#frm .cgrid button')].filter(b=>b.offsetParent).map(b=>b.dataset.c)")
    check('Rimborso: si sceglie tra le categorie di spesa, con la spiegazione', 'Ristoranti' in vis and 'Stipendio' not in vis and pg.is_visible('#frm .only-rf'), vis[:4])
    pg.click('#frm .cgrid button[data-c=Ristoranti]')
    pg.click('#frm button[type=submit]'); settle(pg, 400)
    m1 = S(pg, "({t:monthTot('2026-05'),c:catSpend('2026-05').Ristoranti||0,x:S.tx.find(t=>t.id==='rf2'),y:S.tx.find(t=>t.id==='rf3')})")
    check('Rimborso salvato: importo positivo in Ristoranti', m1['x']['amount'] == 90 and m1['x']['cat'] == 'Ristoranti')
    check('Rimborso: la spesa di Ristoranti scende, le entrate no', round(m1['c'], 2) == round(m0['c'] - 90 - 40, 2) and round(m1['t']['inc'], 2) == round(m0['t']['inc'] - 130, 2) and round(m1['t']['out'], 2) == round(m0['t']['out'] - 130, 2), (m0, m1['t'], m1['c']))
    check('Rimborso: regola imparata per gli altri bonifici dello stesso amico', m1['y']['cat'] == 'Ristoranti' and S(pg, "autoCat('Transfer From Luca Neri', 25)") == 'Ristoranti')
    check('Rimborso: regola non usata per le spese automatiche di altri', S(pg, "autoCat('Transfer From Sconosciuto', 25)") == 'Altre entrate')
    pg.evaluate("fM='2026-05';go('movimenti')"); settle(pg, 400)
    row = pg.inner_text('#txlist')
    check('Rimborso nella lista: segnato come rimborso, con il +', 'rimborso' in row and '+90' in row.replace('\u00a0', ''), row[:300])
    q = S(pg, "EN.runQuery(EN.sanitizeSpec({queries:[{id:'a',type:'uscite',categories:['Ristoranti'],from:'2026-05-01',to:'2026-05-31'}]},{categories:ALL_CATS(),accounts:[]}).queries[0],askCtx()).value")
    check("Rimborso anche per l'Occhio: spese di Ristoranti al netto", round(q, 2) == round(m1['c'], 2), (q, m1['c']))

    # ---- chart labels keep their size on a wide screen ----
    S(pg, """(()=>{const m=lastMonths(13);S.tx=m.map((k,i)=>({id:'s'+i,date:k+'-05',amount:-(100+i*20),cat:'Spesa',accountId:'fin',note:'Coop'}));save()})()""")
    pg.goto(B + '/#statistiche'); unlocked(pg); pg.wait_for_timeout(800)
    info = S(pg, """(()=>{const s=document.querySelector('svg.monthbars');if(!s)return null;const t=s.querySelector('text:not(.avglbl)');
      const r=t.getBoundingClientRect(), k=s.viewBox.baseVal.width/s.getBoundingClientRect().width;return {k, h:r.height, w:r.width, tr:t.getAttribute('transform')}})()""")
    check('grafico: etichette non stirate su schermo largo', info and info['k'] < 0.9 and info['tr'] and 'scale(' in info['tr'] and info['w'] < 40, info)

    if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'], clip={'x': 0, 'y': 0, 'width': 1400, 'height': 520})
    check('nessun errore JavaScript', not errs, errs[:3])
    br.close()
print(f"\n{sum(1 for r in results if r[1])}/{len(results)} superati")
