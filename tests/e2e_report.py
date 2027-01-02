"""EyeCash – browser tests for the report: periods, financial-health indicators,
'summary only' detail level (no merchants, no transactions) and printing."""
import os
from playwright.sync_api import sync_playwright
B = os.environ.get('POC_URL', 'http://localhost:8091'); PW = 'Prova-Sicura-2026!'
res = []
def check(n, c, i=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (('  · ' + str(i)) if i else ''), flush=True)
def unlocked(pg): pg.wait_for_selector('#lock.hidden', state='attached', timeout=30000); pg.wait_for_timeout(400)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None))
    pg = br.new_page(viewport={'width': 1280, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B); pg.wait_for_selector('#pw1')
    if pg.locator('#pw2').count(): pg.fill('#pw1', PW); pg.fill('#pw2', PW)
    else: pg.fill('#pw1', PW)
    pg.click('#lockbtn'); unlocked(pg)
    # fictional sample data, saved as real data so balances are not masked
    pg.evaluate("(()=>{S=Object.assign(demoState(),{privacy:S.privacy});normState();processRecurring();S.demo=false;S.hideBal=false;balShown=true;save();applyBalMask();go('report')})()")
    pg.wait_for_timeout(700)
    v = pg.inner_text('#view')
    prev = pg.evaluate("EN.ymAdd(today().slice(0,7),-1)")
    check('Il report mensile parte dall\'ultimo mese completo', pg.evaluate("reportPeriod().key") == prev, pg.evaluate("reportPeriod().key"))
    for lbl in ['Tasso di risparmio', 'Fondo di emergenza', 'Rata su reddito', 'Rata aggiuntiva sostenibile', 'Debiti sul patrimonio', 'Costi annui dei fondi', 'Composizione del patrimonio']:
        check(f'Indicatore presente: {lbl}', lbl in v)
    check('Elenco completo dei movimenti nel report mensile', 'Tutti i movimenti' in v)
    # the indicators match the engine on the same inputs
    em = pg.evaluate("reportData(reportPeriod()).health.find(x=>x.k==='emergency').value")
    exp = pg.evaluate("(()=>{const m=lastMonths(13).slice(0,12).map(monthTot).filter(x=>x.inc>0||x.out>0);return cash()/(m.reduce((s,x)=>s+x.out,0)/m.length)})()")
    check('Fondo di emergenza = liquidità / spesa media mensile', abs(em - exp) < 1e-9, round(em, 2))
    pg.click('[data-act=rep-mode][data-k="12m"]'); pg.wait_for_timeout(400)
    v = pg.inner_text('#view')
    check('Report ultimi 12 mesi con tabella mese per mese', 'ULTIMI 12 MESI' in v and 'Entrate e uscite mese per mese' in v)
    pg.click('[data-act=rep-mode][data-k="year"]'); pg.wait_for_timeout(400)
    check('Report annuale', 'REPORT ANNUALE' in pg.inner_text('#view'))
    pg.click('[data-act=rep-mode][data-k="month"]'); pg.wait_for_timeout(300)
    pg.click('[data-act=rep-detail][data-k="summary"]'); pg.wait_for_timeout(400)
    v = pg.inner_text('.report')
    merchants = pg.evaluate("[...new Set(S.tx.map(t=>t.note).filter(n=>n&&!/^(Stipendio)$/.test(n)))]")
    leaked = [m for m in merchants if m in v]
    check('"Solo sintesi": nessun esercente né movimento nel report', 'Tutti i movimenti' not in v and not leaked, leaked[:3])
    # full vs summary, over a year: the full report adds merchants and every transaction
    pg.evaluate("S.tx.push({id:'gx1',date:lastMonths(2)[0]+'-10',amount:-300,cat:'Giroconti',accountId:S.accounts[0].id,note:'Ricarica'});REP.mode='12m';REP.detail='full';go('report')"); pg.wait_for_timeout(400)
    vf = pg.inner_text('.report')
    check('Report: sezione Entrate con stipendio medio', 'Stipendio medio' in vf and 'Mese tipico' in vf, vf[vf.find('Entrate'):][:120] if 'Entrate' in vf else '')
    check('Report: soldi esclusi dai totali spiegati', 'Esclusi da entrate e uscite' in vf and 'Verso conti non seguiti in EyeCash (1)' in vf)
    check('Report completo (12 mesi): esercenti e tutti i movimenti', 'Dove spendi di più' in vf and 'Tutti i movimenti' in vf)
    check('Report: entrate da lavoro anno per anno', 'Entrate da lavoro negli anni' in vf and 'vs anno prima' in vf)
    accs = pg.evaluate("S.accounts.filter(a=>!isCard(a)).map(a=>a.name)")
    comp = vf[vf.find('Composizione del patrimonio'):][:600]
    check('Report: saldo di ogni conto nel patrimonio', all(a in comp for a in accs), comp[:200])
    check('Menu a tendina scuri con il tema scuro', pg.evaluate("getComputedStyle(document.documentElement).colorScheme") == 'dark')
    pg.evaluate("REP.detail='summary';go('report')"); pg.wait_for_timeout(400)
    vs = pg.inner_text('.report')
    check('Solo sintesi (12 mesi): niente esercenti né movimenti, entrate sì', 'Dove spendi di più' not in vs and 'Tutti i movimenti' not in vs and 'Stipendio medio' in vs)
    # 730: deductible medical and vet expenses, with allowance and 19%
    pg.evaluate("""(()=>{const y=today().slice(0,4), a=S.accounts.find(x=>!isCard(x)).id;
      S.tx.push({id:'d1',date:y+'-01-02',amount:-400,cat:'Salute',accountId:a,note:'Dentista'},
                {id:'d2',date:y+'-01-02',amount:-38.5,cat:'Altro',accountId:a,note:'Farmacia Centrale'},
                {id:'d3',date:y+'-01-02',amount:-700,cat:'Animali',accountId:a,note:'Clinica veterinaria'});
      REP.mode='year';REP.key=y;REP.detail='full';go('report')})()"""); pg.wait_for_timeout(400)
    v7 = pg.inner_text('.report')
    n7 = pg.evaluate("document.querySelectorAll('[data-act=rep-ded]').length")
    ids7 = pg.evaluate("[...document.querySelectorAll('[data-act=rep-ded]')].map(b=>b.dataset.id)")
    check('730: spese possibili suggerite (Salute, farmacia, veterinario)', 'Possibili spese detraibili non segnate' in v7 and all(i in ids7 for i in ['d1', 'd2', 'd3']), n7)
    pg.click('[data-act=rep-ded-all]'); pg.wait_for_timeout(400)
    ded = pg.evaluate("Object.fromEntries(['d1','d2','d3'].map(i=>[i,S.tx.find(t=>t.id===i).ded]))")
    check('730: «Segna tutte» sceglie sanitaria o veterinaria', ded == {'d1': 'san', 'd2': 'san', 'd3': 'vet'}, ded)
    r = pg.evaluate("EN.tax730(S.tx.filter(t=>t.ded&&t.date.startsWith(today().slice(0,4))))")
    san = pg.evaluate("-S.tx.filter(t=>t.ded==='san'&&t.date.startsWith(today().slice(0,4))).reduce((a,t)=>a+t.amount,0)")
    check('730: detrazione = 19% oltre la franchigia, veterinarie max 550 €', san >= 438.5 and r['sanDed'] == round((san - 129.11) * 0.19, 2) and r['vetDed'] == 79.97, r)
    v7 = pg.inner_text('.report')
    check('730: riepilogo e elenco nel report annuale', 'Detrazione totale stimata' in v7 and 'Clinica veterinaria' in v7 and 'contano al massimo' in v7)
    with pg.expect_download() as dl:
        pg.click('[data-act=rep-730-csv]')
    csv = open(dl.value.path(), encoding='utf-8-sig').read()
    check('730: esportazione CSV', 'Dentista' in csv and 'Veterinaria' in csv and 'Detrazione stimata' in csv and '38,50' in csv, csv.splitlines()[:2])
    pg.evaluate("txForm(S.tx.find(t=>t.id==='d1'))"); pg.wait_for_timeout(300)
    check('730: nel movimento si sceglie «Detraibile nel 730»', pg.evaluate("document.querySelector('#frm [name=ded]').value") == 'san' and pg.is_visible('#frm [name=ded]'))
    pg.evaluate("closeForm()"); pg.wait_for_timeout(200)
    pg.evaluate("REP.detail='summary';go('report')"); pg.wait_for_timeout(300)
    vs7 = pg.inner_text('.report')
    check('730 in «Solo sintesi»: totali sì, elenco no', 'Detrazione totale stimata' in vs7 and 'Clinica veterinaria' not in vs7)
    # portfolio ring: weights of each holding, with the target when set, in the report and in the app
    pg.evaluate("""(()=>{const hs=[...S.holdings].sort((a,b)=>b.qty*b.price-a.qty*a.price);const w={};hs.forEach((h,i)=>w[h.id]=i?10:60);
      S.target={mode:'asset',aw:{all:w}};REP.detail='summary';go('report')})()"""); pg.wait_for_timeout(400)
    inv = pg.locator('.rep-sec', has=pg.locator('svg.ring'))
    arcs = inv.locator('svg.ring .ringarcs circle').count()
    nh = pg.evaluate("S.holdings.filter(h=>h.qty*h.price>0).length")
    check('Report: torta del portafoglio con un arco per titolo', arcs == min(nh, 6) and arcs >= 2, (arcs, nh))
    it = inv.inner_text()
    top = pg.evaluate("(()=>{const h=[...S.holdings].sort((a,b)=>b.qty*b.price-a.qty*a.price)[0];return h.name})()")
    check('Report: pesi e obiettivo per titolo', 'Obiettivo' in it and top in it and '60%' in it, it[:200].replace('\n', ' | '))
    pg.evaluate("go('investimenti')"); pg.wait_for_timeout(400)
    ring = pg.locator('.card', has_text='Portafoglio').first
    check('App: la torta mostra i titoli', 'peso di ogni titolo' in ring.inner_text() and ring.locator('svg.ring .ringarcs circle').count() == min(nh, 6))
    pg.click('[data-act=inv-ring][data-k=cls]'); pg.wait_for_timeout(300)
    ncls = pg.evaluate("new Set(S.holdings.filter(h=>h.qty*h.price>0).map(h=>hCls(h))).size")
    check('App: la torta si può vedere per classe', 'per classe di attivo' in ring.inner_text() and ring.locator('svg.ring .ringarcs circle').count() == ncls)
    pg.click('[data-act=inv-ring][data-k=hold]'); pg.evaluate("delete S.target;REP.detail='full';go('report')"); pg.wait_for_timeout(300)
    pg.emulate_media(media='print')
    # on paper every big number must be dark, readable text (the dark theme draws them as a white gradient)
    ink = pg.evaluate("""[...document.querySelectorAll('.report .kpi .val:not(.up):not(.down), .report .hval')].map(e=>{const c=getComputedStyle(e);
      return [c.color, c.webkitTextFillColor, c.backgroundClip || c.webkitBackgroundClip]})""")
    def dark(rgb):
        import re
        n = [int(x) for x in re.findall(r'\d+', rgb)[:3]]
        return len(n) == 3 and sum(n) < 200 and 'rgba(0, 0, 0, 0)' not in rgb
    check('Stampa: numeri scuri e leggibili su carta bianca', ink and all(dark(c) and dark(f) and b != 'text' for c, f, b in ink), ink[:3])
    pdf = pg.pdf(format='A4'); pg.emulate_media(media='screen')
    check('Stampa / PDF generato', len(pdf) > 20000, len(pdf))
    pg.set_viewport_size({'width': 390, 'height': 844})  # iPhone width, same session
    for mode in ['month', '12m', 'year']:
        pg.evaluate(f"REP.mode='{mode}';REP.detail='full';go('report')"); pg.wait_for_timeout(300)
        check(f'Report {mode} su iPhone senza scorrimento orizzontale', pg.evaluate("document.documentElement.scrollWidth") <= 392, pg.evaluate("document.documentElement.scrollWidth"))
    check('Nessun errore JavaScript', not errs, errs[:3])
    br.close()
print(f'\n{sum(res)}/{len(res)} superati')
