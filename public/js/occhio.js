/*
 * EyeCash · public/js/occhio.js
 *
 * The Eye: one place to talk with your data. You ask anything about your money,
 * tell it an expense to record, or ask whether you can afford something.
 *
 * What the model sees depends on where it runs:
 * - local model (Ollama at home, `ai_local`): a real agent. It calls tools that
 *   run on this device on the decrypted data and reads their results; nothing
 *   leaves home. The server refuses this mode for external models.
 * - external API: blind. Only the question leaves (plus category names and
 *   account types). The AI answers with a recipe (queries, or events and rules)
 *   and the device computes every number. Amounts never leave.
 * - no AI, or offline: quick questions, the purchase simulator and expense
 *   entry, all understood on the device.
 */

const OCC_STEPS = 6; // tool rounds per question (local agent)
const OCC_KEEP = 40; // messages kept in the encrypted history

let occBusy = false,
  occStatus = '',
  occReach = null, // local model reachable? null = not checked yet
  occPingAt = 0,
  occFlushing = false;

/** How the Eye answers right now: 'local' agent, 'blind' recipes, or 'device' only. */
function occMode() {
  if (!AI || OFFLINE) return 'device';
  if (STATUS && STATUS.ai_local && perm('chat')) return 'local';
  return perm('ask') ? 'blind' : 'device';
}
const OCC_MODE_TXT = {
  local: [
    'AI locale',
    'Il modello gira in casa tua e legge i tuoi dati per rispondere: nulla esce verso servizi esterni.'
  ],
  blind: [
    'AI esterna, alla cieca',
    "All'AI arriva solo la domanda: risponde con un calcolo che il dispositivo esegue sui tuoi dati. Importi e movimenti non escono."
  ],
  off: [
    'AI locale spenta',
    'Il modello di casa non risponde (PC spento o non raggiungibile). Rispondo sul telefono a quello che posso; il resto lo metto in coda e lo mando appena torna disponibile.'
  ],
  device: [
    'Sul dispositivo',
    'Senza AI capisco le domande rapide, le simulazioni di acquisto («posso permettermi un’auto da 20.000 €?») e le spese da registrare («ho speso 12 € al bar»).'
  ]
};

/* ---------- tools for the local agent: they run here, on the decrypted data ---------- */

/** Months YYYY-MM from either the last N complete months or a from/to range. */
function occMonths(a) {
  if (a && (a.from || a.to)) {
    const from = /^\d{4}-\d{2}/.test(a.from || '') ? a.from.slice(0, 7) : null;
    const to = /^\d{4}-\d{2}/.test(a.to || '') ? a.to.slice(0, 7) : ym(today());
    const out = [];
    let k = from || EN.ymAdd(to, -11);
    for (let i = 0; i < 120 && k <= to; i++, k = EN.ymAdd(k, 1)) out.push(k);
    return out;
  }
  const n = Math.min(60, Math.max(1, Math.round(+(a && a.months) || 12)));
  return lastMonths(n + 1).slice(0, n);
}
const OCC_RUN = {
  get_overview() {
    const b = adviceBase();
    return {
      today: today(),
      months_of_data: b.months,
      avg_monthly_income: r2(b.income),
      avg_monthly_spending: r2(b.spending),
      avg_monthly_saving: r2(b.income - b.spending),
      saving_rate_pct: b.income ? r2(((b.income - b.spending) / b.income) * 100) : null,
      cash: r2(b.cash),
      credit_cards_to_be_debited: r2(b.cardDebt),
      investments_value: r2(b.investments),
      investments_gain: r2(b.investments - b.invCost),
      assets_value: r2(b.assets),
      debts_residual: r2(b.debtResidual),
      loan_payments_monthly: r2(b.debtPayments),
      fixed_costs_monthly: r2(b.fixedCosts),
      net_worth: r2(b.cash + b.investments + b.assets - b.debtResidual - b.cardDebt),
      emergency_fund_months_covered: b.spending ? r2(b.cash / b.spending) : null,
      goals_missing: r2(b.goalsMissing),
      this_month_spending_so_far: r2(monthTot(ym(today())).out),
      this_month_income_so_far: r2(monthTot(ym(today())).inc)
    };
  },
  spending_by_category(a) {
    const ms = occMonths(a);
    const tot = {};
    let inc = 0;
    for (const k of ms) {
      for (const [c, v] of Object.entries(catSpend(k))) tot[c] = (tot[c] || 0) + v;
      inc += monthTot(k).inc;
    }
    const rows = Object.entries(tot)
      .sort((x, y) => y[1] - x[1])
      .map(([category, v]) => ({ category, total: r2(v), monthly_avg: r2(v / ms.length) }));
    return {
      period: ms[0] + ' → ' + ms[ms.length - 1],
      months: ms.length,
      total_spending: r2(rows.reduce((s, r) => s + r.total, 0)),
      total_income: r2(inc),
      categories: rows
    };
  },
  monthly_trend(a) {
    return occMonths(a).map(k => {
      const x = monthTot(k);
      return { month: k, income: r2(x.inc), spending: r2(x.out), saving: r2(x.inc - x.out) };
    });
  },
  search_transactions(a = {}) {
    const lim = Math.min(50, Math.max(1, Math.round(+a.limit || 25)));
    const hit = EN.txFilter(S.tx, a, { neutral: NEUTRAL_CATS, income: IN_CATS, accountName: accName }).sort(
      (x, y) => (x.date < y.date ? 1 : -1)
    );
    return {
      count: hit.length,
      total: r2(hit.reduce((s, t) => s + t.amount, 0)),
      shown: Math.min(lim, hit.length),
      items: hit.slice(0, lim).map(t => ({
        date: t.date,
        weekday: EN.weekdayOf(t.date),
        description: t.note || '',
        amount: r2(t.amount),
        category: t.cat,
        account: accName(t.accountId)
      }))
    };
  },
  aggregate_transactions(a = {}) {
    return EN.txAggregate(S.tx, a, { neutral: NEUTRAL_CATS, income: IN_CATS, accountName: accName });
  },
  list_recurring() {
    return S.recurring.map(r => ({
      name: r.name,
      type: r.type === 'in' ? 'income' : 'cost',
      amount: r2(r.amount),
      frequency: r.freq,
      monthly: r2(r.amount * (FREQM[r.freq] || 1)),
      category: r.cat,
      next: r.next
    }));
  },
  list_goals() {
    return (S.goals || []).map(g => {
      const left = Math.max(0, (+g.target || 0) - (+g.saved || 0));
      const months = g.deadline
        ? Math.max(
            1,
            (+g.deadline.slice(0, 4) - +today().slice(0, 4)) * 12 +
              (+g.deadline.slice(5, 7) - +today().slice(5, 7))
          )
        : null;
      return {
        name: g.name,
        target: r2(g.target),
        saved: r2(g.saved),
        missing: r2(left),
        deadline: g.deadline || null,
        monthly_needed: months ? r2(left / months) : null
      };
    });
  },
  get_portfolio() {
    const tot = invVal();
    return {
      total_value: r2(tot),
      total_cost: r2(invCost()),
      gain: r2(tot - invCost()),
      positions: S.holdings
        .map(h => ({
          name: h.name,
          ticker: h.ticker || null,
          type: h.type || null,
          value: r2(h.qty * h.price),
          weight_pct: tot ? r2(((h.qty * h.price) / tot) * 100) : 0,
          gain_pct: h.avg ? r2((h.price / h.avg - 1) * 100) : null
        }))
        .sort((a, b) => b.value - a.value),
      target_allocation_pct: (S.target && S.target.weights) || null
    };
  },
  assets_and_debts() {
    return {
      assets: (S.assets || []).map(a => ({ name: a.name, kind: a.kind, value: r2(assetValue(a)) })),
      pension_funds: (S.pensions || []).map(f => ({
        name: f.name,
        line: f.line || '',
        value: r2(pensionValue(f)),
        paid_in: f.paid ? r2(+f.paid) : null,
        yearly_contributions: f.yearly ? r2(+f.yearly) : null,
        access_age: +f.age || 67
      })),
      debts: (S.debts || []).map(d => ({
        name: d.name,
        kind: d.kind,
        residual: r2(loanResidual(d)),
        monthly_payment: r2(+d.payment || loanPayment(+d.principal, +d.rate, +d.months)),
        rate_pct: d.rate,
        ends: loanEnd(d)
      }))
    };
  },
  simulate_cashflow(a = {}) {
    const recipe = EN.sanitizeAdvice({
      events: a.events || [],
      target: a.target_index,
      emergencyMonths: a.emergency_months,
      checks: []
    });
    if (!recipe || !recipe.events.length) return { error: 'no valid events' };
    const x = EN.runAdvice(recipe, adviceBase());
    const V = x.vars,
      mon = m => (m == null ? null : EN.ymAdd(ym(today()), m));
    const out = {
      months_simulated: V.horizon,
      monthly_saving_used: r2(V.saving),
      emergency_fund_target: r2(V.emergency_target),
      cash_lowest: r2(V.cash_min),
      cash_lowest_month: mon(V.cash_min_month),
      cash_at_end: r2(V.cash_end),
      first_month_in_red: mon(V.first_negative_month),
      months_below_emergency_fund: V.below_emergency_months,
      verdict:
        x.verdict === 'yes'
          ? 'safe'
          : x.verdict === 'careful'
            ? 'below emergency fund at some point'
            : 'goes into the red',
      cash_every_3_months: x.path
        .filter((_, i) => i % 3 === 0)
        .map((v, i) => ({ month: mon(i * 3), cash: r2(v) }))
    };
    if (recipe.target >= 0)
      Object.assign(out, {
        target_event: recipe.events[recipe.target].label,
        target_monthly_payment: r2(V.target_payment),
        cash_in_target_month_without_it: r2(V.cash_before_target),
        cash_in_target_month_with_it: r2(V.cash_after_target),
        payments_to_income_after_pct: V.dti_after == null ? null : r2(V.dti_after * 100),
        earliest_safe_month_for_target: mon(V.best_month)
      });
    return out;
  },
  loan_payment(a = {}) {
    const n = Math.max(1, Math.round(+a.months || 1)),
      p = loanPayment(+a.amount || 0, +a.rate_pct || 0, n);
    return { monthly_payment: r2(p), total_paid: r2(p * n), total_interest: r2(p * n - (+a.amount || 0)) };
  }
};
/** Runs one tool; errors become a short message for the model instead of breaking the chat. */
function occTool(name, args) {
  try {
    if (!Object.prototype.hasOwnProperty.call(OCC_RUN, name)) return { error: 'unknown tool ' + name };
    return OCC_RUN[name](args && typeof args === 'object' ? args : {});
  } catch (e) {
    return { error: e.message };
  }
}
const OCC_STEP = {
  get_overview: 'Quadro generale',
  spending_by_category: 'Spese per categoria',
  monthly_trend: 'Andamento mese per mese',
  search_transactions: 'Ricerca nei movimenti',
  aggregate_transactions: 'Totali dei movimenti',
  list_recurring: 'Spese e entrate ricorrenti',
  list_goals: 'Obiettivi',
  get_portfolio: 'Portafoglio',
  assets_and_debts: 'Beni e debiti',
  simulate_cashflow: 'Simulazione della liquidità',
  loan_payment: 'Calcolo della rata'
};
function occStepLabel(s) {
  const a = s.args || {};
  const extra =
    s.name === 'search_transactions' || s.name === 'aggregate_transactions'
      ? [
          a.text && '«' + a.text + '»',
          a.category,
          a.weekday && [].concat(a.weekday).join(', '),
          a.group_by && a.group_by !== 'none' && t('per {0}', [a.group_by]),
          a.from && a.from + (a.to ? ' → ' + a.to : '')
        ]
          .filter(Boolean)
          .join(' · ')
      : (s.name === 'spending_by_category' || s.name === 'monthly_trend') && a.months
        ? t('ultimi {0} mesi', [a.months])
        : '';
  return t(OCC_STEP[s.name] || s.name) + (extra ? ' · ' + extra : '');
}

/* ---------- understanding a message ---------- */

/** "ho speso 12 € al bar", "ricevuto 300 rimborso", "segna 40 benzina": something to record. */
const isEntryQ = q =>
  !/\?\s*$/.test(q) &&
  /\d/.test(q) &&
  /^\s*(oggi |ieri |stamattina |stasera )?(ho |abbiamo )?(speso|pagato|comprato|preso|incassato|ricevuto|segna|aggiungi|registra|spent|paid|bought|received|log|add)\b/i.test(
    q
  );

/** Without AI: the closest quick question by shared words, if close enough. */
function occQuickMatch(q) {
  const words = s =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^\p{L}\d ]/gu, ' ')
        .split(/\s+/)
        .filter(w => w.length > 3)
    );
  const W = words(q);
  let best = null,
    bs = 0;
  for (const x of quickAsks()) {
    const L = words(t(x[0]));
    let n = 0;
    for (const w of L) if (W.has(w)) n++;
    const sc = n / Math.max(3, L.size);
    if (sc > bs) {
      bs = sc;
      best = x;
    }
  }
  return bs >= 0.5 ? best : null;
}

/* words that point to a category, Italian and English */
const OCC_CAT_WORDS = [
  [/ristorant|pizzer|sushi|trattori|bar\b|caff|aperitiv|restaurant|takeaway/, 'Ristoranti'],
  [/supermercat|spesa alimentar|alimentari|grocer/, 'Spesa'],
  [
    /benzin|carburant|diesel|trasport|treno|autobus|metro|taxi|parchegg|autostrad|fuel|petrol|transport|train/,
    'Trasporti'
  ],
  [/bollett|utenz|luce|gas\b|acqua|internet|telefon|utilit|bill/, 'Utenze'],
  [/affitt|condomin|casa\b|rent\b|home\b/, 'Casa'],
  [/abbonament|subscript|streaming/, 'Abbonamenti'],
  [/farmaci|medic|salute|dentist|visita|health|pharma/, 'Salute'],
  [/vestit|abbigliament|shopping|scarpe|cloth/, 'Shopping'],
  [/viagg|vacanz|hotel|volo|voli|travel|holiday|flight/, 'Viaggi'],
  [/svago|cinema|concert|palestra|sport|hobby|leisure|gym/, 'Svago'],
  [/stipend|salary|paycheck/, 'Stipendio'],
  [/tasse|commission|imposte|tax|fee/, 'Tasse e commissioni']
];
const OCC_MONTHS = [
  ['gennaio', 'january'],
  ['febbraio', 'february'],
  ['marzo', 'march'],
  ['aprile', 'april'],
  ['maggio', 'may'],
  ['giugno', 'june'],
  ['luglio', 'july'],
  ['agosto', 'august'],
  ['settembre', 'september'],
  ['ottobre', 'october'],
  ['novembre', 'november'],
  ['dicembre', 'december']
];
/**
 * Without AI: "quanto ho speso in ristoranti quest'anno?", "how much on fuel last month?",
 * "entrate di ottobre", "spese da Esselunga". Category, merchant, period and direction are
 * recognised on the device; returns a recipe in the same format the AI writes, or null.
 */
function occLocalSpec(q) {
  const l = ' ' + q.toLowerCase().replace(/[’']/g, "'") + ' ';
  if (!/quant|how much|spes|speso|spent|spend|entrat|incass|guadagn|income|earn|uscit|totale|total/.test(l))
    return null;
  const inc = /entrat|incass|guadagn|income|earn|ricevut|stipend|salary/.test(l);
  let cat = ALL_CATS().find(c => l.includes(' ' + c.toLowerCase()) || l.includes(' ' + t(c).toLowerCase()));
  if (!cat) {
    const w = OCC_CAT_WORDS.find(([re]) => re.test(l));
    if (w) cat = w[1];
  }
  // a merchant: a word of the question found in the descriptions of the transactions
  let text = '';
  if (!cat) {
    const notes = S.tx.map(x => (x.note || '').toLowerCase());
    const STOP =
      /^(quanto|quanti|quante|speso|spesa|spese|spent|spend|ultimi|ultime|scorso|scorsa|anno|mese|mesi|questo|questa|quest|month|year|last|this|much|have|nel|negli|dall|alla|presso)$/;
    const w = (l.match(/[\p{L}\d]{4,}/gu) || []).find(x => !STOP.test(x) && notes.some(n => n.includes(x)));
    if (w) text = w;
  }
  const td = today(),
    cur = td.slice(0, 7),
    y = +td.slice(0, 4);
  const endOf = k => ds(new Date(+k.slice(0, 4), +k.slice(5), 0));
  let from, to, per;
  const mi = OCC_MONTHS.findIndex(ns => ns.some(n => l.includes(' ' + n)));
  const nm = l.match(/ultim[ie] (\d{1,2}) mesi|last (\d{1,2}) months/);
  if (/questo mese|this month/.test(l)) [from, to, per] = [cur + '-01', td, t('questo mese')];
  else if (/mese scorso|scorso mese|last month/.test(l)) {
    const k = EN.ymAdd(cur, -1);
    [from, to, per] = [k + '-01', endOf(k), t('il mese scorso')];
  } else if (/anno scorso|scorso anno|last year/.test(l))
    [from, to, per] = [y - 1 + '-01-01', y - 1 + '-12-31', String(y - 1)];
  else if (/quest'anno|questo anno|this year/.test(l)) [from, to, per] = [y + '-01-01', td, t("quest'anno")];
  else if (nm) {
    const n = Math.min(60, +(nm[1] || nm[2]));
    [from, to, per] = [EN.ymAdd(cur, -n) + '-01', endOf(EN.ymAdd(cur, -1)), t('negli ultimi {0} mesi', [n])];
  } else if (mi >= 0) {
    const k = (mi + 1 > +cur.slice(5) ? y - 1 : y) + '-' + pad(mi + 1);
    [from, to, per] = [k + '-01', k === cur ? td : endOf(k), MESIL[mi].toLowerCase()];
  } else [from, to, per] = [EN.ymAdd(cur, -12) + '-01', endOf(EN.ymAdd(cur, -1)), t('negli ultimi 12 mesi')];
  const Q = o => ({
    id: 'a',
    source: 'movimenti',
    measure: 'totale',
    type: inc ? 'entrate' : 'uscite',
    group: 'nessuno',
    categories: cat ? [cat] : [],
    accounts: [],
    text,
    from,
    to,
    limit: 12,
    order: 'desc',
    ...o
  });
  const what = cat ? t(cat) : text ? '«' + text + '»' : '';
  const months = (new Date(to) - new Date(from)) / 2.6e9;
  const queries = [Q({}), Q({ id: 'b', measure: 'conteggio' })];
  if (months > 2.5) queries.push(Q({ id: 'c', group: 'mese' }));
  else if (!cat && !text) queries.push(Q({ id: 'c', group: 'categoria', limit: 6 }));
  return {
    title: (inc ? t('Entrate') : t('Spese')) + (what ? ' · ' + what : '') + ' · ' + per,
    queries,
    answer:
      (inc ? t('Entrate') : t('Spese')) +
      (what ? ' ' + (inc ? t('da') : t('per')) + ' ' + what : '') +
      ' ' +
      per +
      ': {a} ' +
      t('in {0} movimenti.', ['{b}']),
    chart: queries[2] ? { query: 'c', kind: months > 2.5 ? 'linea' : 'barre' } : null
  };
}

/** The purchase simulator, from a sentence: returns a snapshot of its inputs and what was understood. */
async function occAfford(q) {
  let p = null,
    viaAI = false;
  if (perm('ask') && !OFFLINE) {
    try {
      logAI('afford', `Domanda: «${q.slice(0, 200)}». Nessun importo, saldo o movimento.`);
      p = await api('POST', '/api/ai/afford', { question: anon(q), lang: LANG });
      viaAI = true;
    } catch (e) {
      p = null;
    }
  }
  const loc = EN.parseAffordText(anon(q));
  if (!p || (!p.price && !p.loanAmount && (loc.price || loc.loanAmount))) {
    p = { ...(p || {}), ...loc };
    viaAI = false;
  }
  if (!affMine().months)
    return {
      kind: 'note',
      text: t(
        'Serve almeno un mese di movimenti per conoscere entrate e spese: importa un estratto conto o aggiungi i movimenti.'
      )
    };
  if (p.price || p.loanAmount) affApply(p, viaAI);
  else if (p.kind !== 'purchase' || /quant|qual|che |massim|how much|what|max/i.test(q)) affGeneral(p, viaAI);
  else
    return {
      kind: 'note',
      text: t('Non ho trovato un prezzo nella domanda: scrivilo, ad esempio «auto da 20.000 €».')
    };
  return { kind: 'afford', F: { ...S.afford }, note: affNote };
}

/** The local agent: the model calls the tools above and reads their results. */
async function occAgent(q, upto) {
  const msgs = S.chat
    .slice(0, upto == null ? S.chat.length : upto)
    .filter(m => m.role === 'user' || m.kind === 'md')
    .slice(-12)
    .map(m => ({ role: m.role, content: m.role === 'user' ? m.content : m.text }));
  const steps = [];
  let answer = '';
  for (let i = 0; i <= OCC_STEPS && !answer; i++) {
    const r = await api('POST', '/api/ai/chat', { messages: msgs, lang: LANG, final: i === OCC_STEPS });
    if (r.tool_calls && r.tool_calls.length && i < OCC_STEPS) {
      msgs.push({ role: 'assistant', content: r.content || '', tool_calls: r.tool_calls });
      for (const c of r.tool_calls) {
        steps.push({ name: c.name, args: c.arguments });
        occStatus = occStepLabel(steps[steps.length - 1]) + '…';
        const el = $('#occstatus');
        if (el) el.textContent = occStatus;
        msgs.push({
          role: 'tool',
          tool_call_id: c.id,
          name: c.name,
          content: JSON.stringify(occTool(c.name, c.arguments))
        });
      }
    } else answer = (r.content || '').trim();
  }
  if (!answer) throw new Error(t('Il modello non ha dato una risposta: riprova o riformula la domanda.'));
  logAI(
    'chat',
    `Domanda: «${q.slice(0, 160)}» · con ${steps.length} risultati di calcolo, al modello locale (${STATUS.ai_model || 'Ollama'}). Nulla verso servizi esterni.`
  );
  return { kind: 'md', text: answer, steps };
}

/** Checks whether the home model answers. Only with a local model; nothing is contacted otherwise. */
async function occPing(force) {
  if (!(AI && !OFFLINE && STATUS && STATUS.ai_local && perm('chat'))) return;
  if (!force && Date.now() - occPingAt < 30000) return;
  occPingAt = Date.now();
  const was = occReach;
  try {
    occReach = !!(await api('GET', '/api/ai/ping')).ok;
  } catch (e) {
    occReach = false;
  }
  if (was !== occReach && view === 'occhio' && !occBusy) renderView();
  if (occReach) occFlush();
}
/** What the header says: [state, label, explanation, chip class]. */
function occState() {
  const mode = occMode();
  if (mode === 'local' && occReach === false) return ['off', ...OCC_MODE_TXT.off, 'c-warn'];
  return [mode, ...OCC_MODE_TXT[mode], mode === 'local' ? 'c-good' : mode === 'blind' ? 'c-info' : 'c-mut'];
}
const OCC_PROV = { anthropic: 'Claude', openai: 'API OpenAI-compatibile' };
/** Who answered a message, shown under it. */
function occVia(v) {
  if (v === 'local') return t('AI locale') + (STATUS.ai_model ? ' · ' + STATUS.ai_model : '');
  if (v === 'blind')
    return t('AI esterna') + ' · ' + t(OCC_PROV[STATUS.ai_provider] || 'API') + ' · ' + t('solo la domanda');
  if (v === 'fallback') return t('Sul telefono · AI di casa spenta');
  if (v === 'device') return t('Sul telefono, senza AI');
  return '';
}

/** What the device can answer by itself; null if it needs a model. */
async function occDevice(q) {
  if (isAffordQ(q) || EN.parseAffordText(anon(q)).price) return occAfford(q);
  // a category or a merchant in the question: the local recipe; otherwise the closest quick question
  const sp = occLocalSpec(q);
  if (sp && (sp.queries[0].categories.length || sp.queries[0].text))
    return { kind: 'ask', q, spec: sp, ai: false };
  const m = occQuickMatch(q);
  if (m) return { kind: 'ask', q: m[0], spec: m[1], ai: false };
  if (sp) return { kind: 'ask', q, spec: sp, ai: false };
  return null;
}

/* ---------- changing the data by words, on the device: delete or correct a movement, record a trade ----------
 * These never go to a model: the phone reads the sentence, finds the movements and asks before touching anything. */
const isChangeQ = q => /^\s*(cancella|elimina|togli|rimuovi|correggi|modifica|cambia)\b/i.test(q);
const OCC_STOP =
  /^(cancella|elimina|togli|rimuovi|correggi|modifica|cambia|la|il|lo|le|gli|i|un|una|uno|spesa|spese|movimento|movimenti|entrata|uscita|di|del|della|dello|dei|delle|da|dal|in|a|al|con|per|su|che|ho|fatto|fatta|messo|messa|scritto|scritta|segnato|segnata|importo|euro|eur|oggi|ieri|ultima|ultimo|questa|questo|quella|quello|categoria|come|diventa|sono|mese|scorso|scorsa|doppia|doppio|sbagliata|sbagliato)$/i;
function parseChangeText(q) {
  const s = ' ' + String(q).replace(/€/g, ' € ') + ' ';
  const op = /\b(correggi|modifica|cambia)\b/i.test(s) ? 'edit' : 'del';
  const out = { op, tokens: [], day: null, month: null, amount: null, patch: {} };
  const dm = s.match(/\b(?:del|il)\s+(\d{1,2})(?:[\/.](\d{1,2}))?\b(?!\s*€)/i);
  if (dm) {
    out.day = +dm[1];
    if (dm[2]) out.month = +dm[2];
  }
  if (/\bieri\b/i.test(s)) out.date = ds(new Date(Date.now() - 864e5));
  else if (/\boggi\b/i.test(s)) out.date = today();
  out.last = /\b(ultima|ultimo)\b/i.test(s);
  // "... in 25 €" / "... a 25" at the end: the new amount; "da 14 €" or "14 €" elsewhere: the one to find
  const na = op === 'edit' && s.match(/\b(?:in|a|diventa|sono)\s+(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro)?\s*$/i);
  if (na) out.patch.amount = num(na[1]);
  const amts = [...s.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro)/gi)].map(m => num(m[1]));
  const find = amts.find(a => a !== out.patch.amount);
  if (find) out.amount = find;
  if (op === 'edit') {
    const cats = [...OUT_CATS, ...IN_CATS].sort((a, b) => b.length - a.length);
    const cm = cats.find(c =>
      new RegExp('\\b(?:in|come|categoria)\\s+' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(
        s
      )
    );
    if (cm) out.patch.cat = cm;
  }
  const catNames = [...OUT_CATS, ...IN_CATS].map(c => c.toLowerCase());
  out.tokens = normKey(s.replace(/\d+(?:[.,]\d+)?/g, ' '))
    ? String(s)
        .toLowerCase()
        .replace(/[^a-zà-ú0-9' ]+/gi, ' ')
        .split(/\s+/)
        .map(w => w.replace(/^[ld]'/, ''))
        .filter(
          w =>
            w.length >= 3 &&
            !/^\d/.test(w) &&
            !OCC_STOP.test(w) &&
            !catNames.includes(w) &&
            !(out.patch.cat && w === out.patch.cat.toLowerCase())
        )
    : [];
  return out;
}
/** The movements a sentence like "cancella la spesa del sushi del 19" points at, newest first. */
function changeCandidates(p) {
  const hay = t => (t.note + ' ' + (t.bankNote || '') + ' ' + t.cat).toLowerCase();
  let l = S.tx.filter(t => {
    if (p.tokens.length && !p.tokens.every(w => hay(t).includes(w))) return false;
    if (p.amount && Math.round(Math.abs(t.amount) * 100) !== Math.round(p.amount * 100)) return false;
    if (p.date && t.date !== p.date) return false;
    if (p.day && +t.date.slice(8) !== p.day) return false;
    if (p.month && +t.date.slice(5, 7) !== p.month) return false;
    return true;
  });
  if (!p.tokens.length && !p.amount && !p.date && !p.day) l = [];
  l.sort((a, b) => (a.date < b.date ? 1 : -1));
  return p.last ? l.slice(0, 1) : l.slice(0, 5);
}
function occChange(q) {
  const p = parseChangeText(q);
  const c = changeCandidates(p);
  if (p.op === 'edit' && p.patch.amount == null && !p.patch.cat)
    return {
      kind: 'note',
      text: t(
        'Dimmi cosa cambiare, ad esempio «correggi la spesa del sushi del 19 in 25 €» o «… in Ristoranti».'
      )
    };
  if (!c.length)
    return {
      kind: 'note',
      text: t(
        'Non trovo un movimento che corrisponda. Prova con il nome, la data o l’importo, ad esempio «cancella la spesa da 14 € del 25».'
      )
    };
  return { kind: 'change', op: p.op, ids: c.map(t => t.id), patch: p.patch, state: 'new' };
}

/** "ho comprato 3 quote di VWCE a 120 €": side, quantity, price and the position it refers to. */
function parseTradeText(q) {
  const s = ' ' + String(q).replace(/€/g, ' € ') + ' ';
  const side = /\bvendut/i.test(s) ? 'sell' : /\b(comprat|acquistat)/i.test(s) ? 'buy' : null;
  if (!side) return null;
  const qm =
    s.match(/(\d+(?:[.,]\d+)?)\s*(?:quote|azioni|pezzi|titoli|x|×)\b/i) ||
    s.match(/\b(?:comprato|acquistato|venduto)\s+(\d+(?:[.,]\d+)?)\s+(?!€)/i);
  const pm = s.match(/\b(?:a|al prezzo di|prezzo|@)\s*(\d+(?:[.,]\d+)?)\s*(?:€|euro)?/i);
  if (!qm || !pm) return null;
  const qty = num(qm[1]),
    price = num(pm[1]);
  if (!(qty > 0) || !(price > 0)) return null;
  const words = s
    .replace(qm[0], ' ')
    .replace(pm[0], ' ')
    .split(/[\s,]+/)
    .filter(
      w =>
        w &&
        !/^(ho|comprato|acquistato|venduto|quote|azioni|pezzi|titoli|di|del|dell'|della|etf|oggi|ieri|€|euro|x|×|a|al|e)$/i.test(
          w
        )
    );
  const key = w => String(w || '').toLowerCase();
  let h = null;
  for (const w of words) {
    const k = key(w).replace(/[^a-z0-9.]/g, '');
    if (k.length < 2) continue;
    h =
      (S.holdings || []).find(
        x =>
          key(x.ticker) === k ||
          key(x.ticker).split('.')[0] === k ||
          key(x.isin) === k ||
          key(x.qSym).split('.')[0] === k
      ) || (k.length >= 4 ? (S.holdings || []).find(x => key(x.name).includes(k)) : null);
    if (h) break;
  }
  // without a known position it must say it is a security, or "2 pizze a 8 €" would become a trade
  if (!h && !/\b(quote|azioni|titoli|etf)\b/i.test(s)) return null;
  const name = h ? h.name : words.find(w => /[a-z0-9]{2,}/i.test(w)) || '';
  if (!h && !name) return null;
  const date = /\bieri\b/i.test(s) ? ds(new Date(Date.now() - 864e5)) : today();
  return { side, qty, price, hid: h ? h.id : null, name: h ? h.name : name.toUpperCase(), date };
}
function occTrade(q) {
  const x = parseTradeText(q);
  const cashAcc = S.accounts.find(a => !isCard(a));
  return {
    kind: 'trade',
    x: { ...x, accountId: cashAcc ? cashAcc.id : null, cash: !!cashAcc },
    state: 'new'
  };
}
/** Applies a confirmed trade: the position's quantity and average cost, the trade history, and the money on the account. */
function occApplyTrade(x) {
  let h = x.hid && S.holdings.find(y => y.id === x.hid);
  const amt = r2(x.qty * x.price);
  if (x.side === 'sell' && !h) return false;
  if (!h) {
    h = { id: uid(), name: x.name, ticker: x.name.slice(0, 12), type: 'ETF', qty: 0, avg: 0, price: x.price };
    S.holdings.push(h);
  }
  const q0 = +h.qty || 0;
  if (x.side === 'buy') {
    h.avg = Math.round(((q0 * (+h.avg || 0) + amt) / (q0 + x.qty)) * 1e5) / 1e5;
    h.qty = q0 + x.qty;
  } else h.qty = Math.max(0, q0 - x.qty);
  S.trades = S.trades || [];
  S.trades.push({
    id: 'tm_' + uid(),
    date: x.date,
    side: x.side,
    qty: x.qty,
    amount: amt,
    name: h.name,
    isin: h.isin,
    price: x.price,
    src: 'manual'
  });
  if (x.cash && x.accountId)
    S.tx.push({
      id: uid(),
      date: x.date,
      amount: x.side === 'buy' ? -amt : amt,
      cat: 'Investimenti',
      accountId: x.accountId,
      note: `${x.side === 'buy' ? 'Acquisto' : 'Vendita'} ${x.qty} ${h.ticker || h.name}`
    });
  return true;
}
function occChangeCard(m) {
  const tx = m.ids.map(id => S.tx.find(t => t.id === id)).filter(Boolean);
  if (m.state === 'done')
    return `<div class="occ-a"><span class="chip c-good">✓</span> ${esc(m.doneText || '')}</div>`;
  if (m.state === 'dropped') return `<div class="occ-a hint">${t('Annullato')}</div>`;
  if (!tx.length) return `<div class="occ-a hint">${t('Il movimento non c’è più.')}</div>`;
  const what =
    m.op === 'del'
      ? tx.length === 1
        ? t('Vuoi eliminare questo movimento?')
        : t('Quale vuoi eliminare?')
      : t('Vuoi correggerlo così: {0}?', [
          [m.patch.amount != null ? eur(m.patch.amount) : '', m.patch.cat ? t(m.patch.cat) : '']
            .filter(Boolean)
            .join(' · ')
        ]);
  return `<div class="card occ-card"><div class="hint" style="margin-bottom:8px">${what}</div>
    ${tx
      .map(
        x => `<div class="row" style="cursor:default;padding:4px 0">${catAv(x.cat)}<div class="main"><div class="t1">${esc(x.note || x.cat)}</div><div class="t2">${esc(t(x.cat))} · ${dLabel(x.date)} · ${esc(accName(x.accountId))}</div></div><div class="amt num ${x.amount < 0 ? 'down' : 'up'}">${eur(x.amount)}</div>
        <button class="btn sm ${m.op === 'del' ? 'ghost' : 'pri'}" style="margin-left:8px" data-act="occ-ch-ok" data-id="${m.id}" data-tx="${x.id}">${m.op === 'del' ? t('Elimina') : t('Correggi')}</button></div>`
      )
      .join('')}
    <div style="margin-top:8px"><button class="btn sm ghost" data-act="occ-ch-no" data-id="${m.id}">${t('Annulla')}</button></div></div>`;
}
function occTradeCard(m) {
  const x = m.x;
  if (m.state === 'done')
    return `<div class="occ-a"><span class="chip c-good">✓</span> ${esc(m.doneText || '')}</div>`;
  if (m.state === 'dropped') return `<div class="occ-a hint">${t('Annullato')}</div>`;
  const h = x.hid && S.holdings.find(y => y.id === x.hid);
  const amt = x.qty * x.price;
  return `<div class="card occ-card"><div class="hint" style="margin-bottom:8px">${x.side === 'buy' ? t('Vuoi registrare questo acquisto?') : t('Vuoi registrare questa vendita?')}</div>
    <div class="row" style="cursor:default;padding:4px 0"><div class="main"><div class="t1">${esc(h ? h.name : x.name)}</div><div class="t2">${h ? esc(t('Posizione: {0} quote → {1}', [h.qty, x.side === 'buy' ? +h.qty + x.qty : Math.max(0, +h.qty - x.qty)])) : esc(t('Nuova posizione'))} · ${dLabel(x.date)}</div></div><div class="amt num">${x.qty} × ${eur(x.price)}<div class="hint">${eur(amt)}</div></div></div>
    ${x.cash ? `<div class="hint" style="margin-top:6px">${esc(t(x.side === 'buy' ? 'Tolgo {0} da {1} (categoria Investimenti).' : 'Aggiungo {0} a {1} (categoria Investimenti).', [eur(amt), accName(x.accountId)]))}</div>` : ''}
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm pri" data-act="occ-tr-ok" data-id="${m.id}">${t('Registra')}</button>${x.cash ? `<button class="btn sm" data-act="occ-tr-nocash" data-id="${m.id}">${t('Solo la posizione')}</button>` : ''}<button class="btn sm ghost" data-act="occ-tr-no" data-id="${m.id}">${t('Annulla')}</button></div></div>`;
}

/** Answers one message, choosing the path by what it is and by the mode. */
/* ---------- 730: deductible expenses, answered here (no model, nothing leaves the phone) ---------- */
const isTaxQ = q => /\b730\b|detra(?:rr|z|ib)|deducib|deductib|tax return/i.test(q);
function occTax(q) {
  const y0 = +today().slice(0, 4);
  const ym = String(q).match(/\b(20\d\d)\b/);
  // before the summer the 730 is about last year's expenses
  const y = ym ? ym[1] : String(+today().slice(5, 7) <= 9 ? y0 - 1 : y0);
  const inY = S.tx.filter(x => x.date.slice(0, 4) === y && x.amount < 0);
  const marked = inY.filter(x => x.ded);
  const cand = inY.filter(
    x => !x.ded && (x.cat === 'Salute' || DED_RE.test(x.note + ' ' + (x.bankNote || '')))
  );
  const r = EN.tax730(marked);
  const lines = [t('**Spese detraibili {0}** (730 del {1})', [y, +y + 1])];
  if (marked.length) {
    lines.push(
      '- ' + t('Sanitarie: {0} → detrazione stimata {1}', [eur(r.san), eur(r.sanDed)]),
      ...(r.vet ? ['- ' + t('Veterinarie: {0} → detrazione stimata {1}', [eur(r.vet), eur(r.vetDed)])] : []),
      '- ' + t('**Totale stimato: {0}**', [eur(r.total)])
    );
  } else lines.push(t('Nessuna spesa segnata come detraibile.'));
  if (cand.length)
    lines.push(
      '',
      t('Ne ho trovate altre {0} da controllare (Salute, farmacia, visite): segnale nel report annuale.', [
        cand.length
      ])
    );
  lines.push(
    '',
    t(
      'Calcolo: 19% sulla parte oltre {0}; veterinarie fino a {1}. Pagamenti tracciabili, detrazione piena fino a 120.000 € di reddito.',
      [eur(EN.TAX730.allowance), eur(EN.TAX730.vetCap)]
    )
  );
  return { kind: 'md', text: lines.join('\n'), steps: [], year: y };
}

async function occAnswer(q) {
  const mode = occMode();
  // changes to the data are read and confirmed on the phone, in every mode
  if (isChangeQ(q)) return { ...occChange(q), via: 'device' };
  if (parseTradeText(q)) return { ...occTrade(q), via: 'device' };
  if (isTaxQ(q) && !/\d+(?:[.,]\d+)?\s*(?:€|euro)/i.test(q)) return { ...occTax(q), via: 'device' };
  if (isEntryQ(q)) {
    const viaAI = perm('quick') && !OFFLINE && !(mode === 'local' && occReach === false);
    return {
      kind: 'tx',
      tx: await entryFromText(q, !viaAI),
      state: 'new',
      via: viaAI ? (STATUS.ai_local ? 'local' : 'blind') : 'device'
    };
  }
  if (mode === 'local') {
    // a PC that is off may not even refuse the connection: check first rather than wait
    if (occReach === null || Date.now() - occPingAt > 120000) await occPing(true);
    if (occReach !== false) {
      try {
        return { ...(await occAgent(q)), via: 'local' };
      } catch (e) {
        if (e.status === 403) throw e;
        await occPing(true);
        if (occReach !== false) throw e;
      }
    }
    // the home model is off: answer here if possible, otherwise queue it
    const d = await occDevice(q);
    return d ? { ...d, via: 'fallback' } : { kind: 'queued', q, via: 'fallback' };
  }
  if (mode === 'blind') {
    const prev = [...S.chat].reverse().find(m => m.role === 'assistant' && m.kind === 'advice');
    const r = await askCompute(q, prev ? { q: prev.q, advice: prev.advice } : null);
    return r.advice
      ? { kind: 'advice', q, advice: r.advice, via: 'blind' }
      : { kind: 'ask', q, spec: r.spec, ai: true, via: 'blind' };
  }
  const d = await occDevice(q);
  return { ...(d || { kind: 'note', text: t(OCC_MODE_TXT.device[1]) }), via: 'device' };
}

/** Sends the queued questions to the home model, in order, once it is back. */
async function occFlush() {
  if (occFlushing || occBusy || occMode() !== 'local' || occReach !== true) return;
  const waiting = (S.chat || []).filter(m => m.kind === 'queued');
  if (!waiting.length) return;
  occFlushing = true;
  try {
    for (const m of waiting) {
      const at = S.chat.indexOf(m);
      if (at < 0) continue;
      try {
        const a = await occAgent(m.q, at);
        Object.assign(m, a, { via: 'local', late: true });
        delete m.q;
        m.kind = a.kind;
      } catch (e) {
        if (e.status !== 403) occReach = false;
        break;
      }
      save();
      if (view === 'occhio') renderView();
    }
  } finally {
    occFlushing = false;
  }
  if (view === 'occhio') renderView();
}
setInterval(() => {
  if (S && KEY && (S.chat || []).some(m => m.kind === 'queued')) occPing();
}, 60000);

/** Sends a message and shows the answer. */
async function occSend(text) {
  const q = String(text || '').trim();
  if (!q || occBusy) return;
  S.chat = S.chat || [];
  S.chat.push({ id: uid(), role: 'user', content: q, t: Date.now() });
  occBusy = true;
  occStatus = t('Sto pensando…');
  renderView();
  occScroll();
  let a;
  try {
    a = await occAnswer(q);
  } catch (e) {
    a = { kind: 'err', text: e.message };
  }
  S.chat.push({ id: uid(), role: 'assistant', t: Date.now(), ...a });
  S.chat = S.chat.slice(-OCC_KEEP);
  occBusy = false;
  occStatus = '';
  save();
  renderView();
  occScroll();
}
function occScroll() {
  const end = $('#occend');
  if (end) end.scrollIntoView({ block: 'end', behavior: 'smooth' });
}

/* ---------- rendering ---------- */

/** Minimal, safe markdown: escapes everything, then **bold**, *italic*, lists, headings. */
function occMd(s) {
  const lines = esc(
    String(s || '')
      .replace(/<think>[\s\S]*?<\/think>/g, '')
      // no emoji in a finance app, even if the model adds them
      .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
      .replace(/^\s*\**(risposta|answer)\**:?\**\s*$/gim, '')
  ).split('\n');
  let html = '',
    list = null;
  const inline = x =>
    x
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  const close = () => {
    if (list) html += `</${list}>`;
    list = null;
  };
  for (const raw of lines) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^\s*[-*•]\s+(.*)/))) {
      if (list !== 'ul') {
        close();
        html += '<ul>';
        list = 'ul';
      }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
      if (list !== 'ol') {
        close();
        html += '<ol>';
        list = 'ol';
      }
      html += `<li>${inline(m[1])}</li>`;
    } else {
      close();
      if ((m = l.match(/^#{1,4}\s+(.*)/))) html += `<p><b>${inline(m[1])}</b></p>`;
      else if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
  }
  close();
  return html;
}

/** The simulator result, compact: verdict, payment, cash chart, a way to change the inputs. */
function occAffordCard(m) {
  const M = affMine(),
    F = m.F;
  if (!(+F.price > 0)) return `<div class="occ-a">${esc(m.note || '')}</div>`;
  const r = affCompute(F, M);
  const [cls, ic, title, sub] = AFF_VERDICT[r.verdict];
  const loan = r.loan > 0;
  return `<div class="card occ-card sens"><div class="aff-verdict ${cls}"><div class="aff-ic"><b>${ic}</b></div><div><h3>${title}</h3><div class="hint">${sub}</div></div></div>
    ${m.note ? `<div class="hint" style="margin-top:10px;line-height:1.5" translate="no">${esc(m.note)}</div>` : ''}
    <div class="grid g2k" style="margin-top:12px">
      <div class="kpi"><div class="lbl">${loan ? 'Rata mensile' : 'Pagamento'}</div><div class="val num" style="font-size:22px">${loan ? eur0(r.payment) : eur0(+F.price)}</div></div>
      <div class="kpi"><div class="lbl">Prezzo massimo consigliato</div><div class="val num" style="font-size:22px">${eur0(r.maxPrice)}</div></div>
    </div>
    <div style="margin-top:10px">${affChart(r)}</div>
    <button class="btn sm" style="margin-top:10px" data-act="occ-sim" data-id="${m.id}">Modifica nel simulatore</button></div>`;
}

/** An expense or income to record: confirm, edit or drop. */
function occTxCard(m) {
  const x = m.tx;
  if (m.state === 'saved')
    return `<div class="occ-a"><span class="chip c-good">✓</span> ${t('Registrato: {0} · {1}', [esc(x.note || x.cat), eur(x.amount)])}</div>`;
  if (m.state === 'dropped') return `<div class="occ-a hint">${t('Annullato')}</div>`;
  if (!x.amount)
    return `<div class="occ-a">${t('Non ho trovato l’importo: scrivilo, ad esempio «ho speso 12,50 € al bar».')}</div>`;
  return `<div class="card occ-card"><div class="hint" style="margin-bottom:8px">${t('Vuoi registrare questo movimento?')}</div>
    <div class="row" style="cursor:default;padding:4px 0">${catAv(x.cat)}<div class="main"><div class="t1">${esc(x.note || x.cat)}</div><div class="t2">${esc(t(x.cat))} · ${dLabel(x.date)} · ${esc(accName(x.accountId))}</div></div><div class="amt num ${x.amount < 0 ? 'down' : 'up'}">${eur(x.amount)}</div></div>
    <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm pri" data-act="occ-tx-ok" data-id="${m.id}">Registra</button><button class="btn sm" data-act="occ-tx-edit" data-id="${m.id}">Modifica</button><button class="btn sm ghost" data-act="occ-tx-no" data-id="${m.id}">Annulla</button></div></div>`;
}

function occMsg(m) {
  if (m.role === 'user') return `<div class="occ-u" translate="no">${esc(m.content)}</div>`;
  const v = m.kind === 'queued' ? '' : occVia(m.via);
  return (
    occBody(m) +
    (v
      ? `<div class="occ-via">${t('Risposto da')}: ${esc(v)}${m.late ? ' · ' + t('dalla coda') : ''}</div>`
      : '')
  );
}
function occBody(m) {
  if (m.kind === 'queued')
    return `<div class="occ-a occ-q">${svgI('clock')}<span>${t('In coda: la mando al modello di casa appena torna disponibile. Intanto puoi chiudere l’app.')}</span><button class="btn sm ghost" data-act="occ-unqueue" data-id="${m.id}">${t('Annulla')}</button></div>`;
  if (m.kind === 'ask') return `<div class="occ-card-w">${askRender(m)}</div>`;
  if (m.kind === 'advice') return `<div class="occ-card-w">${adviceRender(m)}</div>`;
  if (m.kind === 'afford') return occAffordCard(m);
  if (m.kind === 'tx') return occTxCard(m);
  if (m.kind === 'change') return occChangeCard(m);
  if (m.kind === 'trade') return occTradeCard(m);
  if (m.kind === 'err') return `<div class="occ-a" style="color:var(--crit)">${esc(m.text)}</div>`;
  if (m.kind === 'md')
    return `<div class="occ-a sens"><div class="occ-md" translate="no">${occMd(m.text)}</div>${
      m.year
        ? `<button class="btn sm" style="margin-top:8px" data-act="occ-730" data-k="${esc(m.year)}">${t('Apri il report {0}', [esc(m.year)])}</button>`
        : ''
    }${
      m.steps && m.steps.length
        ? `<details class="hint" style="margin-top:8px"><summary style="cursor:pointer">${t('Dati consultati: {0}', [m.steps.length])}</summary><ul style="margin:6px 0 0 18px;line-height:1.6">${m.steps.map(s => `<li>${esc(occStepLabel(s))}</li>`).join('')}</ul></details>`
        : ''
    }</div>`;
  return `<div class="occ-a">${esc(m.text || '')}</div>`;
}

const OCC_SUGGEST = [
  'Come sto andando questo mese?',
  'Dove posso risparmiare?',
  "Posso permettermi un'auto da 20.000 € a marzo?",
  'Ho speso 12,50 € al bar',
  'Cancella la spesa del sushi del 19',
  'Ho comprato 3 quote di VWCE a 120 €',
  'Quanto posso detrarre nel 730?'
];

/** The message bar, fixed at the bottom while the Eye is open. */
function occBar() {
  return view === 'occhio' && S
    ? `<form id="occform" class="occ-in"><button type="button" class="icon-btn" data-act="mic" id="micbtn" aria-label="Detta">${svgI('mic')}<span class="sr">Detta</span></button><input class="inp" id="occq" maxlength="600" autocomplete="off" placeholder="${t('Chiedi o racconta una spesa…')}" ${occBusy ? 'disabled' : ''}><button class="btn pri" type="submit" ${occBusy ? 'disabled' : ''}>${t('Invia')}</button></form>`
    : '';
}
/** The Eye: what is new, then the conversation. */
/** A sentence passed in the link (#occhio?q=…), e.g. from an iPhone Shortcut: sent once the Eye is open. */
let OCC_PENDING = null;
/** Takes the sentence out of the link, if there is one; true when it found one. */
function occTakeLink() {
  const m = location.hash.match(/^#occhio\?(?:.*&)?q=([^&]*)/);
  if (!m) return false;
  try {
    OCC_PENDING = decodeURIComponent(m[1].replace(/\+/g, ' ')).slice(0, 300);
  } catch {
    OCC_PENDING = null;
  }
  history.replaceState(null, '', '#occhio');
  return true;
}
occTakeLink();
function vOcchio() {
  if (OCC_PENDING && S && !occBusy) {
    const q = OCC_PENDING;
    OCC_PENDING = null;
    setTimeout(() => occSend(q), 50);
  }
  const [st, stLabel, stText, stCls] = occState(),
    news = orbNews(),
    msgs = S.chat || [];
  const all = S ? insights() : [];
  const rest = all.filter(i => !news.some(n => n.t === i.t));
  const item = i =>
    `<div class="row" style="cursor:default">${tile(...i.ic)}<div class="main"><div class="t1" style="white-space:normal">${esc(i.t)}</div><div class="t2" style="white-space:normal">${esc(i.d)}</div></div></div>`;
  const quick = quickAsks();
  const chip = `<span class="chip occ-state ${stCls}" data-tip="${esc(t(stText))}"><i class="dot"></i>${t(stLabel)}${(st === 'local' || st === 'off') && STATUS.ai_model ? ' · ' + esc(STATUS.ai_model) : st === 'blind' ? ' · ' + esc(t(OCC_PROV[STATUS.ai_provider] || 'API')) : ''}</span>`;
  const head = msgs.length
    ? `<div class="occ-head small"><div class="orb-sm">${orbHTML()}</div><div class="occ-mode">${chip}</div></div>${st === 'off' ? `<div class="hint occ-modetxt">${t(stText)}</div>` : ''}`
    : `<div class="occ-head"><div class="orb-big">${orbHTML()}</div><div class="occ-mode">${chip}</div>
    <div class="hint occ-modetxt">${t(stText)}</div></div>`;
  const reads =
    news.length || rest.length
      ? `<div class="card occ-news"><div class="card-h"><div><h3>${news.length ? 'Da leggere' : 'Spunti'}</h3><div class="hint">Calcolati sul dispositivo</div></div></div><div class="list">${[
          ...news,
          ...rest
        ]
          .slice(0, msgs.length ? 2 : 5)
          .map(item)
          .join('')}</div></div>`
      : '';
  const sugg = `<div class="occ-sugg">${OCC_SUGGEST.map((s, i) => `<button class="btn sm" data-act="occ-suggest" data-i="${i}">${esc(t(s))}</button>`).join('')}${quick
    .slice(0, msgs.length ? 0 : 6)
    .map(([l], i) => `<button class="btn sm" data-act="ask-quick" data-i="${i}">${esc(t(l))}</button>`)
    .join('')}</div>`;
  occPing();
  return `<div class="occ">
    ${head}
    ${reads}
    <div class="occ-log">${msgs.map(occMsg).join('')}
      ${occBusy ? `<div class="occ-a occ-busy"><span class="spin"></span> <span id="occstatus">${esc(occStatus)}</span></div>` : ''}
      <div id="occend"></div></div>
    ${msgs.length ? '' : sugg}

    <div class="occ-foot">${msgs.length ? `<button class="btn sm ghost" data-act="occ-new">${t('Nuova conversazione')}</button>` : ''}<span class="hint">${t('Strumento di supporto: non è una consulenza finanziaria.')}</span></div>
  </div>`;
}
