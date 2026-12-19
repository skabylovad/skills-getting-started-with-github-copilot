// Генераторы задач по финансам: числа случайные, но детерминированы сидом (дата + урок + попытка).

export function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Формулы ----
export const F = {
  fv: (pv, r, n) => pv * (1 + r) ** n,
  pv: (fv, r, n) => fv / (1 + r) ** n,
  ear: (apr, m) => (1 + apr / m) ** m - 1,
  annuity: (pmt, r, n) => pmt * (1 - (1 + r) ** -n) / r,
  gordon: (c1, r, g) => c1 / (r - g),
  npv: (r, cfs) => cfs.reduce((a, c, t) => a + c / (1 + r) ** t, 0),
  irr(cfs) {
    let lo = -0.99, hi = 10;
    for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (F.npv(m, cfs) > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
  },
  wacc: (e, d, re, rd, t) => (e / (e + d)) * re + (d / (e + d)) * rd * (1 - t),
  capm: (rf, beta, mrp) => rf + beta * mrp,
  cagr: (multiple, years) => multiple ** (1 / years) - 1,
};

const r2 = x => Math.round(x * 100) / 100;
export function fmt(x) {
  const neg = x < 0, v = Math.abs(x);
  const [i, d] = (Number.isInteger(v) ? String(v) : r2(v).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')).split('.');
  return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (d ? ',' + d : '');
}
export const yrs = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'год' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'года' : 'лет');
const pc = x => fmt(r2(x * 100)) + '%';

const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const stp = (r, a, b, s) => r2(a + s * Math.floor(r() * (Math.floor((b - a) / s) + 1)));
const P = (q, a, unit, hint) => ({ q, a: r2(a), unit, hint });

// Каждый генератор: (r) → { q, a, unit, hint }. Деньги — в млн ₸, если не сказано иначе.
export const DRILLS = {
  fv(r) { const pv = int(r, 1, 20) * 100, i = stp(r, 0.05, 0.18, 0.01), n = int(r, 2, 8);
    return P(`Вложили ${fmt(pv)} млн ₸ под ${pc(i)} годовых на ${yrs(n)} (сложный процент). Сколько будет в конце? (млн ₸)`, F.fv(pv, i, n), 'млн ₸', 'FV = PV × (1 + r)^n'); },
  pv(r) { const fv = int(r, 5, 50) * 100, i = stp(r, 0.06, 0.2, 0.01), n = int(r, 2, 7);
    return P(`Через ${yrs(n)} фонд получит ${fmt(fv)} млн ₸. Ставка дисконтирования ${pc(i)}. Сколько это стоит сегодня? (млн ₸)`, F.pv(fv, i, n), 'млн ₸', 'PV = FV / (1 + r)^n'); },
  ear(r) { const apr = stp(r, 0.08, 0.24, 0.01), m = [2, 4, 12][int(r, 0, 2)];
    return P(`Банк даёт ${pc(apr)} годовых с начислением ${m} ${m === 12 ? 'раз' : 'раза'} в год. Какая эффективная годовая ставка? (%)`, F.ear(apr, m) * 100, '%', 'EAR = (1 + APR/m)^m − 1'); },
  annuity(r) { const pmt = int(r, 5, 40) * 10, i = stp(r, 0.05, 0.16, 0.01), n = int(r, 3, 10);
    return P(`Проект платит ${fmt(pmt)} млн ₸ в конце каждого года ${yrs(n)}. Ставка ${pc(i)}. Какова PV этих платежей? (млн ₸)`, F.annuity(pmt, i, n), 'млн ₸', 'PV = PMT × (1 − (1 + r)^−n) / r'); },
  perp(r) { const c = int(r, 2, 30) * 10, i = stp(r, 0.05, 0.15, 0.01);
    return P(`Актив платит ${fmt(c)} млн ₸ в год бесконечно. Ставка ${pc(i)}. Сколько он стоит? (млн ₸)`, c / i, 'млн ₸', 'PV = C / r'); },
  gperp(r) { const c = int(r, 2, 30) * 10, i = stp(r, 0.09, 0.16, 0.01), g = stp(r, 0.01, 0.05, 0.01);
    return P(`Через год актив заплатит ${fmt(c)} млн ₸, дальше выплата растёт на ${pc(g)} в год бесконечно. Ставка ${pc(i)}. Стоимость? (млн ₸)`, F.gordon(c, i, g), 'млн ₸', 'PV = C₁ / (r − g)'); },
  npv(r) { const inv = int(r, 10, 40) * 10, i = stp(r, 0.08, 0.16, 0.01), cfs = [1, 2, 3].map(() => int(r, 3, 20) * 10);
    return P(`Инвестиция сегодня ${fmt(inv)} млн ₸, потоки по годам: ${cfs.map(fmt).join(', ')} млн ₸. Ставка ${pc(i)}. NPV? (млн ₸, может быть отрицательным)`, F.npv(i, [-inv, ...cfs]), 'млн ₸', 'NPV = −I + Σ CFₜ / (1 + r)^t'); },
  irr(r) { const inv = int(r, 10, 50) * 10, n = int(r, 3, 5), target = stp(r, 0.06, 0.25, 0.01);
    const pmt = Math.round(inv * target / (1 - (1 + target) ** -n));
    const cfs = [-inv, ...Array(n).fill(pmt)];
    return P(`Вкладываем ${fmt(inv)} млн ₸, получаем ${fmt(pmt)} млн ₸ в конце каждого года ${yrs(n)}. IRR? (%)`, F.irr(cfs) * 100, '%', 'IRR — ставка, при которой NPV = 0. Подбери ставку или используй =IRR() в Excel'); },
  payback(r) { const inv = int(r, 10, 60) * 10, cf = int(r, 3, 15) * 10;
    return P(`Проект стоит ${fmt(inv)} млн ₸ и приносит ровно ${fmt(cf)} млн ₸ в год. Простой срок окупаемости? (лет)`, inv / cf, 'лет', 'Срок = I / годовой поток'); },
  ebitda(r) { const rev = int(r, 50, 500) * 10, cogs = Math.round(rev * stp(r, 0.4, 0.65, 0.01)), opex = Math.round(rev * stp(r, 0.1, 0.25, 0.01));
    return P(`Выручка ${fmt(rev)}, себестоимость ${fmt(cogs)}, операционные расходы без амортизации ${fmt(opex)} млн ₸. EBITDA? (млн ₸)`, rev - cogs - opex, 'млн ₸', 'EBITDA = выручка − себестоимость − opex (без D&A)'); },
  netincome(r) { const ebitda = int(r, 20, 200) * 10, da = Math.round(ebitda * stp(r, 0.1, 0.3, 0.01)), int_ = Math.round(ebitda * stp(r, 0.05, 0.2, 0.01)), t = 0.2;
    return P(`EBITDA ${fmt(ebitda)}, амортизация ${fmt(da)}, проценты ${fmt(int_)} млн ₸, налог 20%. Чистая прибыль? (млн ₸)`, (ebitda - da - int_) * (1 - t), 'млн ₸', 'EBIT = EBITDA − D&A; EBT = EBIT − проценты; NI = EBT × (1 − t)'); },
  equity(r) { const a = int(r, 100, 900) * 10, l = Math.round(a * stp(r, 0.3, 0.8, 0.01));
    return P(`Активы компании ${fmt(a)} млн ₸, обязательства ${fmt(l)} млн ₸. Собственный капитал? (млн ₸)`, a - l, 'млн ₸', 'Активы = Обязательства + Капитал'); },
  fcf(r) { const cfo = int(r, 20, 300) * 10, capex = Math.round(cfo * stp(r, 0.2, 0.8, 0.01));
    return P(`Операционный денежный поток (CFO) ${fmt(cfo)} млн ₸, капзатраты (capex) ${fmt(capex)} млн ₸. Свободный денежный поток? (млн ₸)`, cfo - capex, 'млн ₸', 'FCF = CFO − Capex'); },
  nwc(r) { const ar = int(r, 10, 200) * 5, inv = int(r, 10, 200) * 5, ap = int(r, 10, 150) * 5;
    return P(`Дебиторка ${fmt(ar)}, запасы ${fmt(inv)}, кредиторка ${fmt(ap)} млн ₸. Чистый оборотный капитал (NWC)? (млн ₸)`, ar + inv - ap, 'млн ₸', 'NWC = дебиторка + запасы − кредиторка'); },
  margin(r) { const rev = int(r, 50, 500) * 10, e = Math.round(rev * stp(r, 0.08, 0.45, 0.01) + int(r, 0, 9));
    return P(`Выручка ${fmt(rev)} млн ₸, EBITDA ${fmt(e)} млн ₸. Маржа EBITDA? (%)`, e / rev * 100, '%', 'Маржа = EBITDA / выручка'); },
  roe(r) { const ni = int(r, 5, 120) * 5, eq = int(r, 50, 900) * 5;
    return P(`Чистая прибыль ${fmt(ni)} млн ₸, средний собственный капитал ${fmt(eq)} млн ₸. ROE? (%)`, ni / eq * 100, '%', 'ROE = NI / капитал'); },
  dupont(r) { const m = stp(r, 0.04, 0.2, 0.01), t = stp(r, 0.5, 2, 0.1), lev = stp(r, 1.5, 4, 0.1);
    return P(`Чистая маржа ${pc(m)}, оборачиваемость активов ${fmt(t)}, финансовый рычаг (активы/капитал) ${fmt(lev)}. ROE по DuPont? (%)`, m * t * lev * 100, '%', 'ROE = маржа × оборачиваемость × рычаг'); },
  current(r) { const ca = int(r, 20, 400) * 5, cl = int(r, 20, 300) * 5;
    return P(`Оборотные активы ${fmt(ca)} млн ₸, краткосрочные обязательства ${fmt(cl)} млн ₸. Коэффициент текущей ликвидности? (раз)`, ca / cl, 'x', 'Current ratio = оборотные активы / краткоср. обязательства'); },
  leverage(r) { const debt = int(r, 50, 900) * 5, cash = int(r, 5, 150) * 5, e = int(r, 20, 300) * 5;
    return P(`Долг ${fmt(debt)}, денежные средства ${fmt(cash)}, EBITDA ${fmt(e)} млн ₸. Net debt / EBITDA? (x)`, (debt - cash) / e, 'x', 'Чистый долг = долг − кэш; делим на EBITDA'); },
  coverage(r) { const ebit = int(r, 20, 400) * 5, i = int(r, 4, 80) * 5;
    return P(`EBIT ${fmt(ebit)} млн ₸, процентные расходы ${fmt(i)} млн ₸. Покрытие процентов (interest coverage)? (x)`, ebit / i, 'x', 'Coverage = EBIT / проценты'); },
  capm(r) { const rf = stp(r, 0.03, 0.12, 0.005), b = stp(r, 0.6, 1.8, 0.1), mrp = stp(r, 0.04, 0.08, 0.005);
    return P(`Безрисковая ставка ${pc(rf)}, бета ${fmt(b)}, рыночная премия ${pc(mrp)}. Стоимость капитала по CAPM? (%)`, F.capm(rf, b, mrp) * 100, '%', 'Re = Rf + β × (Rm − Rf)'); },
  wacc(r) { const e = int(r, 3, 8) * 100, d = int(r, 1, 6) * 100, re = stp(r, 0.1, 0.2, 0.005), rd = stp(r, 0.06, 0.14, 0.005), t = 0.2;
    return P(`Капитал ${fmt(e)}, долг ${fmt(d)} млн ₸ (по рынку). Re ${pc(re)}, Rd ${pc(rd)}, налог 20%. WACC? (%)`, F.wacc(e, d, re, rd, t) * 100, '%', 'WACC = E/V × Re + D/V × Rd × (1 − t)'); },
  tv(r) { const fcf = int(r, 10, 200) * 5, w = stp(r, 0.09, 0.15, 0.005), g = stp(r, 0.02, 0.05, 0.005);
    return P(`FCF последнего года прогноза ${fmt(fcf)} млн ₸, рост дальше ${pc(g)}, WACC ${pc(w)}. Terminal value по Гордону на конец прогноза? (млн ₸)`, fcf * (1 + g) / (w - g), 'млн ₸', 'TV = FCFₙ × (1 + g) / (WACC − g)'); },
  dcf(r) { const f = [1, 2, 3].map(() => int(r, 10, 60) * 5), w = stp(r, 0.1, 0.15, 0.005), tv = int(r, 50, 200) * 10;
    return P(`FCF по годам: ${f.map(fmt).join(', ')} млн ₸; terminal value в конце 3-го года ${fmt(tv)} млн ₸; WACC ${pc(w)}. Стоимость компании (EV)? (млн ₸)`, F.npv(w, [0, f[0], f[1], f[2] + tv]), 'млн ₸', 'EV = Σ FCFₜ/(1+WACC)^t + TV/(1+WACC)³'); },
  bridge(r) { const ev = int(r, 100, 900) * 10, debt = int(r, 20, 400) * 5, cash = int(r, 5, 100) * 5;
    return P(`EV компании ${fmt(ev)} млн ₸, долг ${fmt(debt)}, кэш ${fmt(cash)} млн ₸. Стоимость акционерного капитала (equity value)? (млн ₸)`, ev - debt + cash, 'млн ₸', 'Equity = EV − долг + кэш'); },
  multiple(r) { const e = int(r, 20, 300) * 5, m = stp(r, 4, 12, 0.5);
    return P(`EBITDA ${fmt(e)} млн ₸, аналоги торгуются по EV/EBITDA ${fmt(m)}x. Оценка EV? (млн ₸)`, e * m, 'млн ₸', 'EV = EBITDA × мультипликатор'); },
  moic(r) { const inv = int(r, 10, 100) * 10, m = stp(r, 1.2, 4, 0.1);
    const out = Math.round(inv * m);
    return P(`Фонд вложил ${fmt(inv)} млн ₸, на выходе получил ${fmt(out)} млн ₸. MOIC? (x)`, out / inv, 'x', 'MOIC = полученные деньги / вложенные'); },
  fundirr(r) { const m = stp(r, 1.3, 4, 0.1), n = int(r, 3, 7);
    return P(`Сделка дала MOIC ${fmt(m)}x за ${yrs(n)} (один вход, один выход). Какой IRR? (%)`, F.cagr(m, n) * 100, '%', 'IRR = MOIC^(1/n) − 1'); },
  lbo(r) { const e0 = int(r, 20, 100) * 5, m0 = stp(r, 5, 9, 0.5), ds = stp(r, 0.4, 0.65, 0.05), g = stp(r, 0.03, 0.12, 0.01), n = 5, m1 = m0, repay = stp(r, 0.3, 0.7, 0.05);
    const ev0 = e0 * m0, debt0 = ev0 * ds, eq0 = ev0 - debt0, e1 = e0 * (1 + g) ** n, debt1 = debt0 * (1 - repay), eq1 = e1 * m1 - debt1;
    return P(`LBO: EBITDA ${fmt(e0)} млн ₸, вход по ${fmt(m0)}x, долг ${pc(ds)} цены. EBITDA растёт на ${pc(g)} в год, через ${yrs(n)} выход по тому же мультипликатору, к выходу погашено ${pc(repay)} долга. MOIC фонда? (x)`, eq1 / eq0, 'x', 'Equity вход = EV − долг; equity выход = EBITDA₅ × мульт. − остаток долга; MOIC = выход / вход'); },
  tvpi(r) { const paid = int(r, 50, 300) * 10, dist = Math.round(paid * stp(r, 0.1, 1.2, 0.05)), nav = Math.round(paid * stp(r, 0.2, 1.5, 0.05));
    return P(`LP внесли (paid-in) ${fmt(paid)} млн $, фонд распределил ${fmt(dist)} млн $, текущий NAV ${fmt(nav)} млн $. TVPI? (x)`, (dist + nav) / paid, 'x', 'TVPI = (распределения + NAV) / paid-in = DPI + RVPI'); },
  dpi(r) { const paid = int(r, 50, 300) * 10, dist = Math.round(paid * stp(r, 0.1, 1.6, 0.05));
    return P(`Paid-in ${fmt(paid)} млн $, распределено LP ${fmt(dist)} млн $. DPI? (x)`, dist / paid, 'x', 'DPI = распределения / paid-in — «реальные» деньги'); },
};

export function make(id, seed) {
  const p = DRILLS[id](rng(id + '|' + seed));
  return { id, ...p };
}

export function parseNum(s) {
  let t = String(s ?? '').replace(/[\s\u00a0$₸%xх]/gi, '').replace(/млн|лет|года|год/gi, '').replace(/[−–]/g, '-');
  const c = t.lastIndexOf(','), d = t.lastIndexOf('.');
  if (c >= 0 && d >= 0) t = c > d ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, ''); // 1.250,75 или 1,000.5
  else if (/^-?[1-9]\d{0,2}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');                      // 1,331 — тысячи
  else t = t.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN;
  return Number(t);
}

export function check(p, input) {
  const x = parseNum(input);
  if (!Number.isFinite(x)) return false;
  // Для «во сколько раз» и лет прощаем округление до десятых.
  const floor = p.unit === 'x' || p.unit === 'лет' ? 0.05 : 0.01;
  return Math.abs(x - p.a) <= Math.max(floor, Math.abs(p.a) * 0.01) + 1e-9;
}
