/*
 * EyeCash · public/js/report.js
 *
 * Printable report for a month, a calendar year or the last 12 months: summary,
 * financial-health indicators an advisor would look at, net worth composition,
 * income and spending, categories, investments and (optionally) every transaction.
 * Everything is computed on the device; "Stampa / Salva PDF" uses the browser.
 * The "summary only" detail level leaves out merchants and single transactions,
 * so the report can be shared with an advisor without exposing them.
 */

/** Report settings chosen on screen: period type, period key and detail level. */
const REP = { mode: 'month', key: '', detail: 'full' };

/* ---------- periods ---------- */

/** Months (YYYY-MM) that have at least one transaction, plus the current month, newest first. */
function monthsWithData() {
  return [...new Set(S.tx.map(t => ym(t.date)).concat(today().slice(0, 7)))].sort().reverse();
}

/** The months covered by the chosen period, oldest first, with labels for the header. */
function reportPeriod() {
  const cur = today().slice(0, 7);
  if (REP.mode === 'year') {
    const years = [...new Set(monthsWithData().map(m => m.slice(0, 4)))];
    const y = years.includes(REP.key) ? REP.key : years[0];
    const months = [];
    for (let k = y + '-01'; k <= y + '-12' && k <= cur; k = EN.ymAdd(k, 1)) months.push(k);
    return {
      mode: 'year',
      key: y,
      months,
      title: 'Anno ' + y,
      kind: 'REPORT ANNUALE',
      options: years.map(x => [x, x])
    };
  }
  if (REP.mode === '12m') {
    const last = EN.ymAdd(cur, -1);
    const months = [];
    for (let i = 11; i >= 0; i--) months.push(EN.ymAdd(last, -i));
    return {
      mode: '12m',
      key: last,
      months,
      title: `${ymLabel(months[0])} – ${ymLabel(last)}`,
      kind: 'ULTIMI 12 MESI',
      options: []
    };
  }
  const all = monthsWithData();
  // by default the last complete month: the current one is still partial
  const lastComplete = all.find(m => m < cur);
  const k = all.includes(REP.key) ? REP.key : lastComplete || all[0];
  return {
    mode: 'month',
    key: k,
    months: [k],
    title: ymLabel(k),
    kind: 'REPORT MENSILE',
    options: all.map(m => [m, ymLabel(m)])
  };
}

/* ---------- data ---------- */

/** Monthly loan payments still running today. */
function debtPaymentsMonthly() {
  return (S.debts || []).reduce((s, d) => {
    if (loanResidual(d, today()) <= 0) return s;
    return s + (+d.payment || loanPayment(+d.principal || 0, +d.rate || 0, +d.months || 0));
  }, 0);
}

/** Everything the report shows, computed once. */
function reportData(P) {
  const tot = P.months.map(k => ({ k, ...monthTot(k) }));
  const inc = tot.reduce((s, x) => s + x.inc, 0),
    out = tot.reduce((s, x) => s + x.out, 0);
  const cats = {};
  for (const k of P.months) for (const [c, v] of Object.entries(catSpend(k))) cats[c] = (cats[c] || 0) + v;
  // reference for the indicators: the last 12 complete months, so a single month is not misleading
  const ref = lastMonths(13)
    .slice(0, 12)
    .map(k => monthTot(k));
  const refCats = {};
  const refMonths = lastMonths(13).slice(0, 12);
  for (const k of refMonths)
    for (const [c, v] of Object.entries(catSpend(k))) refCats[c] = (refCats[c] || 0) + v;
  const refN = Math.max(1, ref.filter(x => x.inc > 0 || x.out > 0).length);

  const investments = invVal(),
    hs = S.holdings.filter(h => h.qty * h.price > 0);
  const topWeight = investments ? Math.max(0, ...hs.map(h => h.qty * h.price)) / investments : 0;
  const terCost = S.holdings.reduce((s, h) => s + (h.qty * h.price * (+h.ter || 0)) / 100, 0);
  const trades = histScope(null);
  const irr = trades.length ? histSummary(trades, null).irr : null;
  const first = P.months[0],
    last = P.months[P.months.length - 1];
  const health = EN.healthIndicators({
    months: ref,
    cash: cash(),
    cardDebt: cardDebt(),
    investments,
    invCost: invCost(),
    assets: assetsVal(),
    debts: debtsVal(),
    fixedMonthly: recMonthly(),
    debtPayments: debtPaymentsMonthly(),
    terCost,
    topWeight,
    xirr: irr,
    netStart: netAt(EN.ymAdd(first, -1)),
    netEnd: netAt(last)
  });
  const tx = S.tx
    .filter(t => P.months.includes(ym(t.date)))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { tot, inc, out, cats, refCats, refN, health, tx, hs, investments };
}

/* ---------- formatting ---------- */

const HEALTH_CHIP = {
  good: '<span class="chip c-good">✓ Bene</span>',
  warn: '<span class="chip c-warn">! Da migliorare</span>',
  crit: '<span class="chip c-crit">✕ Attenzione</span>',
  info: ''
};

/** Formats an indicator value by its unit. */
function healthValue(x) {
  if (x.unit === 'pct') return (Math.round(x.value * 1000) / 10).toLocaleString(LOCALE) + '%';
  if (x.unit === 'months') return (Math.round(x.value * 10) / 10).toLocaleString(LOCALE) + ' mesi';
  if (x.unit === 'eurm') return eur0(x.value) + ' / mese';
  return (x.value > 0 ? '+' : '') + eur0(x.value);
}

/* ---------- sections ---------- */

function repControls(P) {
  const modes = [
    ['month', 'Mese'],
    ['year', 'Anno'],
    ['12m', 'Ultimi 12 mesi']
  ];
  const select = P.options.length
    ? `<select class="inp" id="repm">${P.options.map(([v, l]) => `<option value="${v}" ${v === P.key ? 'selected' : ''}>${l}</option>`).join('')}</select>`
    : '';
  return `<div class="tools noprint rep-tools">
    ${segmented('rep-mode', modes, P.mode, 300)}${select}
    ${segmented(
      'rep-detail',
      [
        ['full', 'Completo'],
        ['summary', 'Solo sintesi']
      ],
      REP.detail,
      200
    )}
    <button class="btn pri" data-act="print">${svgI('print')}Stampa / Salva PDF</button>
    <span class="hint">“Completo” aggiunge gli esercenti principali, le spese più alte e l'elenco di tutti i movimenti del periodo. “Solo sintesi” li toglie: utile da condividere con un consulente.</span></div>`;
}

function repSummary(D) {
  const sv = D.inc - D.out;
  const net = D.health.find(x => x.k === 'networth');
  const kpi = (lbl, val, cls = '') =>
    `<div class="card kpi"><div class="lbl">${lbl}</div><div class="val num ${cls}">${val}</div></div>`;
  return `<div class="grid g4 rep-kpi">
    ${kpi('Entrate', eur(D.inc))}
    ${kpi('Uscite', eur(D.out))}
    ${kpi('Risparmio', eur(sv), sv >= 0 ? 'up' : 'down')}
    ${kpi('Tasso di risparmio', D.inc ? Math.round((sv / D.inc) * 100) + '%' : '—')}
  </div>
  <div class="grid g4 rep-kpi" style="margin-top:10px">
    ${kpi('Patrimonio netto', eur0(cash() + D.investments + assetsVal() + pensionsVal() - debtsVal() - cardDebt()))}
    ${kpi('Variazione nel periodo', net ? healthValue(net) : '—', net && net.value < 0 ? 'down' : 'up')}
    ${kpi('Liquidità', eur0(cash()))}
    ${kpi('Investimenti', eur0(D.investments))}
  </div>`;
}

function repHealth(D) {
  if (!D.health.length) return '';
  const rows = D.health
    .filter(x => x.k !== 'networth')
    .map(
      x => `<div class="hcell"><div class="hhead"><span>${x.label}</span>${HEALTH_CHIP[x.status]}</div>
        <div class="hval num">${healthValue(x)}</div>
        <div class="hint">${x.note}${x.target ? ' · <i>' + x.target + '</i>' : ''}</div>${x.k === 'afford' ? '<button class="btn sm noprint" style="margin-top:8px" data-act="go" data-v="permettermelo">Simula un acquisto</button>' : ''}</div>`
    )
    .join('');
  return `<div class="card rep-sec"><div class="card-h"><div><h3>Indicatori di salute finanziaria</h3><div class="hint">Calcolati sugli ultimi 12 mesi completi · riferimenti usati dai consulenti, solo orientativi</div></div></div>
    <div class="hgrid">${rows}</div></div>`;
}

function repWealth(D) {
  const parts = [
    ['Liquidità', cash(), 'var(--s-blue)'],
    ['Investimenti', D.investments, 'var(--s-aqua)'],
    ...(pensionsVal() ? [['Fondo pensione', pensionsVal(), 'var(--s-yellow, #F59E0B)']] : []),
    ['Beni (casa, auto…)', assetsVal(), 'var(--s-orange)']
  ];
  const debts = debtsVal() + cardDebt();
  const total = parts.reduce((s, p) => s + Math.max(0, p[1]), 0) || 1;
  const bar = parts
    .map(
      ([l, v, c]) => `<i style="width:${(Math.max(0, v) / total) * 100}%;background:${c}" title="${l}"></i>`
    )
    .join('');
  const rows = parts
    .map(
      ([l, v, c]) =>
        `<tr><td><span class="dot" style="background:${c}"></span>${l}</td><td class="r num">${eur0(v)}</td><td class="r num">${Math.round((Math.max(0, v) / total) * 100)}%</td></tr>`
    )
    .join('');
  const sub = (a, v, note) =>
    `<tr><td class="hint" style="padding-left:22px">${esc(a.name)}${note}</td><td class="r num hint">${eur(v)}</td><td></td></tr>`;
  const accRows = S.accounts
    .filter(a => !isCard(a))
    .map(a => sub(a, accBal(a), ''))
    .join('');
  const cardRows = S.accounts
    .filter(a => isCard(a) && accBal(a) < -0.005)
    .map(a => sub(a, accBal(a), ' · da addebitare'))
    .join('');
  return `<div class="card rep-sec"><h3>Composizione del patrimonio</h3>
    <div class="stackbar">${bar}</div>
    <table class="tbl"><tbody>${rows.replace('</tr>', '</tr>' + accRows)}
      <tr><td><span class="dot" style="background:var(--crit)"></span>Debiti (mutui, prestiti, carte)</td><td class="r num down">−${eur0(debts)}</td><td></td></tr>${cardRows}
    </tbody><tfoot><tr><td><b>Patrimonio netto</b></td><td class="r num"><b>${eur0(total - debts)}</b></td><td></td></tr></tfoot></table></div>`;
}

function repMonths(P, D) {
  if (P.mode === 'month') {
    const sav = savingsBars(12, P.key);
    return `<div class="card rep-sec"><div class="card-h"><div><h3>Risparmio mensile</h3><div class="hint">Ultimi 12 mesi fino a ${monthInText(ymLabel(P.key))}</div></div><div class="legend"><span><i style="background:var(--tx)"></i>Migliore</span><span><i style="background:var(--crit)"></i>Peggiore</span></div></div>${sav.svg}</div>`;
  }
  const rows = D.tot
    .filter(x => x.inc > 0 || x.out > 0)
    .map(x => {
      const s = x.inc - x.out;
      return `<tr><td>${ymLabel(x.k)}</td><td class="r num">${eur0(x.inc)}</td><td class="r num">${eur0(x.out)}</td><td class="r num ${s >= 0 ? 'up' : 'down'}">${eur0(s)}</td><td class="r num">${x.inc ? Math.round((s / x.inc) * 100) + '%' : '—'}</td></tr>`;
    })
    .join('');
  return `<div class="card rep-sec"><h3>Entrate e uscite mese per mese</h3>
    <table class="tbl"><thead><tr><th>Mese</th><th class="r">Entrate</th><th class="r">Uscite</th><th class="r">Risparmio</th><th class="r">Tasso</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td><b>Totale</b></td><td class="r num"><b>${eur0(D.inc)}</b></td><td class="r num"><b>${eur0(D.out)}</b></td><td class="r num"><b>${eur0(D.inc - D.out)}</b></td><td class="r num"><b>${D.inc ? Math.round(((D.inc - D.out) / D.inc) * 100) + '%' : '—'}</b></td></tr></tfoot></table></div>`;
}

function repCategories(P, D) {
  // months of the period that have data: empty months before the first import are not counted
  const n = Math.max(1, D.tot.filter(x => x.inc > 0 || x.out > 0).length);
  const rows = Object.entries(D.cats)
    .sort((a, b) => b[1] - a[1])
    .map(([c, v]) => {
      const perMonth = v / n,
        avg = (D.refCats[c] || 0) / D.refN;
      const diff = avg ? (perMonth - avg) / avg : 0;
      const b = S.budgets[c];
      const budget = b
        ? statusChip(perMonth, b) + ' <span class="num hint">' + eur0(b) + '</span>'
        : '<span class="hint">—</span>';
      const trend =
        avg && Math.abs(diff) >= 0.1
          ? `<span class="num ${diff > 0 ? 'down' : 'up'}">${diff > 0 ? '+' : ''}${Math.round(diff * 100)}%</span>`
          : '<span class="hint">=</span>';
      return `<tr><td>${catIc(c)} ${esc(c)}</td><td class="r num">${eur(v)}</td><td class="r num hide-m">${D.out ? Math.round((v / D.out) * 100) : 0}%</td><td class="r">${trend}</td><td class="r">${budget}</td></tr>`;
    })
    .join('');
  return `<div class="card rep-sec"><h3>Spese per categoria</h3><div class="hint" style="margin-bottom:6px">“vs media”: confronto con la media mensile degli ultimi 12 mesi${n > 1 ? ' · budget e confronto sono al mese' : ''}</div>
    <table class="tbl"><thead><tr><th>Categoria</th><th class="r">Speso</th><th class="r hide-m">%</th><th class="r">vs media</th><th class="r">Budget</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="hint">Nessuna spesa</td></tr>'}</tbody></table></div>`;
}

/** Income by category, and the salary month by month: average, number of payments, highest month. */
function repIncome(P, D) {
  const inc = D.tx.filter(x => incAmt(x) > 0);
  const refunds = D.tx.filter(isRefund);
  const back = refunds.reduce((s, x) => s + x.amount, 0);
  const refundNote = refunds.length
    ? `<div class="hint" style="margin-top:8px">${t('Rimborsi ricevuti: {0} in {1} movimenti (la parte degli amici, resi). Non sono entrate: sono già tolti dalle spese delle loro categorie.', [eur(back), refunds.length])}</div>`
    : '';
  if (!inc.length) return refundNote ? `<div class="card rep-sec"><h3>Entrate</h3>${refundNote}</div>` : '';
  const byCat = {};
  for (const x of inc) byCat[x.cat] = (byCat[x.cat] || 0) + x.amount;
  const n = Math.max(1, D.tot.filter(x => x.inc > 0 || x.out > 0).length);
  const rows = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([c, v]) =>
        `<tr><td>${catIc(c)} ${esc(c)}</td><td class="r num">${eur(v)}</td><td class="r num hide-m">${D.inc ? Math.round((v / D.inc) * 100) : 0}%</td><td class="r num">${eur0(v / n)}</td></tr>`
    )
    .join('');
  const sal = inc.filter(x => x.cat === 'Stipendio');
  let salary = '';
  if (sal.length) {
    const byM = {};
    for (const x of sal) byM[ym(x.date)] = (byM[ym(x.date)] || 0) + x.amount;
    const ms = Object.entries(byM).sort((a, b) => b[1] - a[1]);
    const tot = sal.reduce((t, x) => t + x.amount, 0);
    const vals = Object.values(byM).sort((a, b) => a - b);
    const mid = vals[Math.floor(vals.length / 2)];
    salary = `<div class="grid g4" style="margin-top:10px">
      <div class="hcell"><div class="hhead"><span>Stipendio medio</span></div><div class="hval num">${eur0(tot / ms.length)}</div><div class="hint">al mese, su ${ms.length} ${ms.length === 1 ? 'mese' : 'mesi'} con stipendio</div></div>
      <div class="hcell"><div class="hhead"><span>Mese tipico</span></div><div class="hval num">${eur0(mid)}</div><div class="hint">valore centrale: non risente di tredicesima e premi</div></div>
      <div class="hcell"><div class="hhead"><span>Mese più alto</span></div><div class="hval num">${eur0(ms[0][1])}</div><div class="hint">${ymLabel(ms[0][0])}</div></div>
      <div class="hcell"><div class="hhead"><span>Accrediti</span></div><div class="hval num">${sal.length}</div><div class="hint">stipendio, tredicesima e altri accrediti</div></div>
    </div>`;
  }
  return `<div class="card rep-sec"><h3>Entrate</h3>
    <table class="tbl"><thead><tr><th>Fonte</th><th class="r">Totale</th><th class="r hide-m">%</th><th class="r">Al mese</th></tr></thead><tbody>${rows}</tbody></table>${refundNote}${salary}</div>`;
}

/** Income from work (salary and freelance) year by year, over all the data: is it growing, and by how much. */
function repWorkYears() {
  const W = ['Stipendio', 'Freelance'];
  const byY = {};
  for (const t of S.tx)
    if (t.amount > 0 && W.includes(t.cat)) {
      const y = t.date.slice(0, 4),
        o = (byY[y] = byY[y] || { tot: 0, months: new Set() });
      o.tot += t.amount;
      o.months.add(ym(t.date));
    }
  const years = Object.keys(byY).sort();
  if (!years.length) return '';
  const cur = today().slice(0, 4);
  let prev = null;
  const max = Math.max(...years.map(y => byY[y].tot / byY[y].months.size));
  const rows = years
    .map(y => {
      const o = byY[y],
        n = o.months.size,
        avg = o.tot / n;
      const d = prev ? (avg - prev) / prev : null;
      prev = avg;
      const part =
        n < 12
          ? `<div class="hint">${y === cur ? 'anno in corso' : 'anno parziale'}: ${n} ${n === 1 ? 'mese' : 'mesi'}</div>`
          : '';
      return `<tr><td>${y}${part}</td><td class="r num">${eur0(o.tot)}</td><td class="r num">${eur0(avg)}</td>
        <td class="hide-m" style="width:30%"><div class="stackbar" style="margin:0"><i style="width:${(avg / max) * 100}%;background:var(--s-blue)"></i></div></td>
        <td class="r num ${d == null ? '' : d >= 0 ? 'up' : 'down'}">${d == null ? '—' : (d >= 0 ? '+' : '') + String(Math.round(d * 1000) / 10).replace('.', DEC) + '%'}</td></tr>`;
    })
    .join('');
  const f = byY[years[0]],
    l = byY[years[years.length - 1]];
  const all =
    years.length > 1 ? (l.tot / l.months.size - f.tot / f.months.size) / (f.tot / f.months.size) : null;
  return `<div class="card rep-sec"><h3>Entrate da lavoro negli anni</h3><div class="hint" style="margin-bottom:6px">Stipendio e lavoro autonomo, su tutti i dati. La variazione confronta la media al mese, così un anno incompleto non sembra un calo${all != null ? ` · dal ${years[0]} al ${years[years.length - 1]}: <b>${all >= 0 ? '+' : ''}${Math.round(all * 100)}%</b> al mese` : ''}.</div>
    <table class="tbl"><thead><tr><th>Anno</th><th class="r">Totale</th><th class="r">Al mese</th><th class="hide-m"></th><th class="r">vs anno prima</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Possible deductible expenses not marked yet: health category or words that usually mean a medical or vet bill. */
const DED_RE =
  /farmac|veterinar|dentist|odontoiatr|medic|ottic|ticket|analisi|laborator|visita|fisioterap|ospedal|poliambulat|asl\b|sanitar/i;
const dedGuess = t => (/veterinar/i.test(t.note + ' ' + (t.bankNote || '')) ? 'vet' : 'san');
function repTax730(P, D) {
  if (P.mode !== 'year') return '';
  const full = REP.detail !== 'summary';
  const marked = D.tx.filter(t => t.ded && t.amount < 0);
  const cand = D.tx.filter(
    t => t.amount < 0 && !t.ded && (t.cat === 'Salute' || DED_RE.test(t.note + ' ' + (t.bankNote || '')))
  );
  const r = EN.tax730(marked);
  const cash = marked.filter(t => S.accounts.some(a => a.id === t.accountId && a.type === 'Contanti'));
  const row = (l, v, cls, hint) =>
    `<tr><td>${l}${hint ? `<div class="hint">${hint}</div>` : ''}</td><td class="r num ${cls || ''}">${v}</td></tr>`;
  const table = marked.length
    ? `<table class="tbl"><tbody>
      ${row('Spese sanitarie', eur(r.san))}
      ${row('Franchigia', '−' + eur(EN.TAX730.allowance), '', 'la detrazione del 19% vale solo sulla parte che la supera')}
      ${row('Detrazione sanitaria stimata', eur(r.sanDed), 'up')}
      ${r.vet ? row('Spese veterinarie', eur(r.vet), '', r.vet > EN.TAX730.vetCap ? t('contano al massimo {0}', [eur(EN.TAX730.vetCap)]) : '') + row('Detrazione veterinaria stimata', eur(r.vetDed), 'up', 'stessa franchigia, calcolata a parte') : ''}
      <tr><td><b>Detrazione totale stimata</b></td><td class="r num up"><b>${eur(r.total)}</b></td></tr>
      </tbody></table>`
    : `<div class="hint">${t('Nessuna spesa segnata come detraibile nel {0}. Nel movimento scegli «Detraibile nel 730».', [esc(P.key)])}${cand.length ? ' ' + t('Oppure segna qui sotto quelle trovate.') : ''}</div>`;
  const warn = cash.length
    ? `<div class="hint" style="margin-top:8px;color:var(--warn)">${t('{0} pagate in contanti: sono detraibili solo farmaci, dispositivi medici e prestazioni di strutture pubbliche o accreditate.', [cash.length])}</div>`
    : '';
  const list =
    full && marked.length
      ? `<table class="tbl" style="margin-top:10px"><thead><tr><th>Data</th><th>Descrizione</th><th class="hide-m">Tipo</th><th class="r">Importo</th></tr></thead><tbody>${marked
          .map(
            x =>
              `<tr><td class="num">${x.date.slice(8)}/${x.date.slice(5, 7)}</td><td>${esc(x.note || x.cat)}<div class="hint">${esc(accName(x.accountId))}</div></td><td class="hide-m">${x.ded === 'vet' ? 'Veterinaria' : 'Sanitaria'}</td><td class="r num">${eur(-x.amount)}</td></tr>`
          )
          .join('')}</tbody></table>`
      : '';
  const sugg = cand.length
    ? `<div class="noprint" style="margin-top:12px"><div class="hint" style="margin-bottom:6px">${t('Possibili spese detraibili non segnate: {0}', [cand.length])}</div>${cand
        .slice(0, 12)
        .map(
          x =>
            `<div class="row" style="cursor:default;padding:4px 0"><div class="main"><div class="t1">${esc(x.note || x.cat)}</div><div class="t2">${dLabel(x.date)} · ${esc(accName(x.accountId))}</div></div><div class="amt num">${eur(x.amount)}</div><button class="btn sm" style="margin-left:8px" data-act="rep-ded" data-id="${x.id}" data-k="${dedGuess(x)}">${dedGuess(x) === 'vet' ? t('Veterinaria') : t('Sanitaria')}</button></div>`
        )
        .join(
          ''
        )}${cand.length > 1 ? `<button class="btn sm ghost" style="margin-top:6px" data-act="rep-ded-all">${t('Segna tutte')}</button>` : ''}</div>`
    : '';
  return `<div class="card rep-sec"><h3>${t('730 · spese detraibili {0}', [esc(P.key)])}</h3>${table}${warn}${list}${sugg}
    ${marked.length ? `<button class="btn sm noprint" style="margin-top:10px" data-act="rep-730-csv">${t('Esporta CSV per il 730')}</button>` : ''}
    <div class="hint" style="margin-top:10px">Stima indicativa: detrazione piena fino a 120.000 € di reddito, pagamenti tracciabili (carta o bonifico). Molte spese sanitarie sono già nella precompilata: qui puoi controllarle. Per i casi particolari chiedi al CAF o al commercialista.</div></div>`;
}

/** Money that moved but is not income or spending: investments, own accounts, accounts not followed. */
function repExcluded(D) {
  const tr = D.tx.filter(x => isNeutral(x.cat));
  if (!tr.length) return '';
  const sum = f => tr.filter(f).reduce((t, x) => t + x.amount, 0);
  const card = x => S.accounts.some(a => a.id === x.accountId && isCard(a));
  const invested = -sum(x => x.cat === 'Investimenti');
  const own = tr
    .filter(x => x.cat === 'Giroconti' && x.pair && x.amount > 0 && !card(x))
    .reduce((t, x) => t + x.amount, 0);
  const outside = tr.filter(x => x.cat === 'Giroconti' && !x.pair && x.amount < 0);
  const inside = tr.filter(x => x.cat === 'Giroconti' && !x.pair && x.amount > 0);
  const row = (l, v, hint) =>
    v
      ? `<tr><td>${l}${hint ? `<div class="hint">${hint}</div>` : ''}</td><td class="r num">${eur(v)}</td></tr>`
      : '';
  const out = -outside.reduce((t, x) => t + x.amount, 0),
    inn = inside.reduce((t, x) => t + x.amount, 0);
  return `<div class="card rep-sec"><h3>Esclusi da entrate e uscite</h3><div class="hint" style="margin-bottom:6px">Soldi che si sono spostati ma non sono né guadagnati né spesi.</div>
    <table class="tbl"><tbody>
    ${row('Investito (acquisti meno vendite)', invested)}
    ${row('Tra i tuoi conti seguiti', own)}
    ${row(`Verso conti non seguiti in EyeCash (${outside.length})`, out, out > (D.out || 0) * 0.1 ? 'se con quei conti paghi delle spese, le uscite vere sono più alte: aggiungi il conto in EyeCash e importane i movimenti' : '')}
    ${row(`Da conti non seguiti (${inside.length})`, inn)}
    </tbody></table></div>`;
}

/** Where the money went, by merchant or payee (full report only). */
function repMerchants(D) {
  const by = {};
  for (const x of D.tx)
    if (x.amount < 0 && !isNeutral(x.cat)) {
      const k = (x.note || x.cat).trim();
      const o = (by[k] = by[k] || { v: 0, n: 0, cat: x.cat });
      o.v -= x.amount;
      o.n++;
    }
  const top = Object.entries(by)
    .sort((a, b) => b[1].v - a[1].v)
    .slice(0, 10);
  if (!top.length) return '';
  return `<div class="card rep-sec"><h3>Dove spendi di più</h3><table class="tbl"><thead><tr><th>Esercente o beneficiario</th><th class="r hide-m">Volte</th><th class="r">Totale</th></tr></thead><tbody>${top
    .map(
      ([k, o]) =>
        `<tr><td>${esc(k)}<div class="hint">${esc(o.cat)}</div></td><td class="r num hide-m">${o.n}</td><td class="r num">${eur(o.v)}</td></tr>`
    )
    .join('')}</tbody></table></div>`;
}

function repTopExpenses(D) {
  const top = D.tx
    .filter(x => x.amount < 0 && !isNeutral(x.cat))
    .sort((a, b) => a.amount - b.amount)
    .slice(0, 8)
    .map(
      x =>
        `<tr><td class="num hint">${x.date.slice(8)}/${x.date.slice(5, 7)}</td><td>${esc(x.note || x.cat)}<div class="hint">${esc(x.cat)}</div></td><td class="r num">${eur(x.amount)}</td></tr>`
    )
    .join('');
  return `<div class="card rep-sec"><h3>Spese più alte</h3><table class="tbl"><tbody>${top || '<tr><td class="hint">Nessuna spesa</td></tr>'}</tbody></table></div>`;
}

function repInvestments(D) {
  if (!D.investments) return '';
  const T = S.target || {};
  // target weights, when set: per holding (all portfolios) or per asset class
  const W = T.mode === 'class' ? {} : (T.aw || {}).all || {};
  const hasW = Object.values(W).some(v => +v > 0);
  const CW = hasW ? {} : T.weights || {};
  const hasCW = Object.values(CW).some(v => +v > 0);
  const tot = D.investments;
  const sl = invSlices(D.hs, 'hold');
  const colOf = h => (sl.find(p => p.n === (h.ticker || h.name)) || {}).c || INVCOL[6];
  const pctS = v => (Math.round(v * 10) / 10).toString().replace('.', DEC) + '%';
  const hs = D.hs.filter(h => h.qty * h.price > 0).sort((a, b) => b.qty * b.price - a.qty * a.price);
  const hRows = hs
    .map(h => {
      const v = h.qty * h.price,
        w = (v / tot) * 100,
        tw = +W[h.id] || 0;
      return `<tr><td><span class="dot" style="background:${colOf(h)}"></span>${esc(h.name)}${h.ticker ? ` <span class="hint">${esc(h.ticker)}</span>` : ''}</td><td class="r num">${eur0(v)}</td><td class="r num">${pctS(w)}</td>${hasW ? `<td class="r num hide-m">${tw ? pctS(tw) : '—'}</td>` : ''}</tr>`;
    })
    .join('');
  const by = {};
  for (const h of D.hs) by[hCls(h)] = (by[hCls(h)] || 0) + h.qty * h.price;
  const cost = invCost(),
    gain = tot - cost;
  const rows = Object.entries(by)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([k, v]) =>
        `<tr><td>${esc(clsLabel(k))}</td><td class="r num">${eur0(v)}</td><td class="r num">${Math.round((v / tot) * 100)}%</td>${hasCW ? `<td class="r num hide-m">${+CW[k] ? Math.round(+CW[k]) + '%' : '—'}</td>` : ''}</tr>`
    )
    .join('');
  const ring = `<div class="ringwrap" style="width:170px;height:170px;margin:6px auto 12px">${spendRing(
    sl.map(p => ({ c: p.n, v: p.v, col: p.c })),
    tot,
    170
  )}<div class="ringmid"><div class="lbl">Valore</div><div class="big num" style="font-size:22px">${eur0(tot)}</div></div></div>`;
  return `<div class="card rep-sec"><h3>Investimenti</h3>
    <div class="hint" style="margin-bottom:8px">Valore ${eur0(tot)} · prezzo di carico ${eur0(cost)} · <span class="${gain >= 0 ? 'up' : 'down'}">${gain >= 0 ? '+' : ''}${eur0(gain)}</span></div>
    ${ring}
    <table class="tbl"><thead><tr><th>Titolo</th><th class="r">Valore</th><th class="r">Peso</th>${hasW ? '<th class="r hide-m">Obiettivo</th>' : ''}</tr></thead><tbody>${hRows}</tbody></table>
    <table class="tbl" style="margin-top:10px"><thead><tr><th>Classe</th><th class="r">Valore</th><th class="r">Peso</th>${hasCW ? '<th class="r hide-m">Obiettivo</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function repTransactions(D) {
  // over more than one year the day and month alone would be ambiguous
  const yrs = D.tx.length && D.tx[0].date.slice(0, 4) !== D.tx[D.tx.length - 1].date.slice(0, 4);
  const rows = D.tx
    .map(
      x =>
        `<tr><td class="num">${x.date.slice(8)}/${x.date.slice(5, 7)}${yrs ? '/' + x.date.slice(2, 4) : ''}</td><td>${esc(x.note || '')}</td><td>${esc(x.cat)}</td><td class="hide-m">${esc(accName(x.accountId))}</td><td class="r num ${x.amount > 0 ? 'up' : ''}">${x.amount > 0 ? '+' : ''}${eur(x.amount)}</td></tr>`
    )
    .join('');
  return `<div class="card rep-sec"><h3>Tutti i movimenti (${D.tx.length})</h3>
    <table class="tbl"><thead><tr><th>Data</th><th>Descrizione</th><th>Categoria</th><th class="hide-m">Conto</th><th class="r">Importo</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="hint">Nessun movimento</td></tr>'}</tbody>
    <tfoot><tr><td colspan="3"><b>Saldo del periodo</b></td><td class="hide-m"></td><td class="r num"><b>${eur(D.inc - D.out)}</b></td></tr></tfoot></table></div>`;
}

/** Report screen. */
function vReport() {
  const P = reportPeriod(),
    D = reportData(P),
    full = REP.detail === 'full';
  return `${repControls(P)}
  <div class="report">
    <div class="rep-h"><div><div class="hint" style="font-weight:600;letter-spacing:.04em">EYECASH · ${P.kind}</div><h2>${P.title}</h2></div>
      <div class="hint" style="text-align:right">Generato il ${dLabel(today())}<br>Calcolato sul tuo dispositivo</div></div>
    ${repSummary(D)}
    ${repHealth(D)}
    <div class="grid g2">${repWealth(D)}${repInvestments(D) || (full ? repTopExpenses(D) : '')}</div>
    ${repMonths(P, D)}
    ${repIncome(P, D)}
    ${repWorkYears()}
    ${repCategories(P, D)}
    ${repExcluded(D)}
    ${repTax730(P, D)}
    ${full ? `<div class="grid g2">${repMerchants(D)}${D.investments ? repTopExpenses(D) : ''}</div>` : ''}
    ${full ? repTransactions(D) : ''}
    <p class="hint rep-foot">Indicatori calcolati da EyeCash sui dati inseriti, come riferimento orientativo: non sono una consulenza finanziaria.</p>
  </div>`;
}
