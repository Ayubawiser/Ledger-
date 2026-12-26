/* Adding imported data to what's already in the app, without deleting anything, and flagging likely duplicates. */
import { uid, r2, migrate, calcSale } from "./logic.js";

export const norm = (s) => String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim();
const digits = (s) => String(s == null ? "" : s).replace(/\D/g, "");

const sameProduct = (a, b) => norm(a.name) === norm(b.name);
const sameCustomer = (a, b) => {
  const pa = digits(a.phone), pb = digits(b.phone);
  if (pa.length >= 6 && pb.length >= 6) return pa === pb;
  return norm(a.name) === norm(b.name) && (!pa || !pb || pa === pb);
};
const sameSupplier = (a, b) => norm(a.name) === norm(b.name);
// A sale match must include the actual products, quantities and prices. Date + total
// alone is not enough: two customers can make different purchases for the same total.
const saleFingerprint = (s) => (s.items || []).map((i) => [i.pid || i.productId || norm(i.name), r2(i.qty), r2(i.price), r2(i.discount || 0)].join(":" )).sort().join("|");
const sameSale = (a, b) => !!a.date && a.date === b.date &&
  (a.time || "") === (b.time || "") && norm(a.customerName) === norm(b.customerName) &&
  saleFingerprint(a) === saleFingerprint(b) && (a.items || []).length > 0 &&
  r2(calcSale(a).total) === r2(calcSale(b).total);
const sameExpense = (a, b) => a.date === b.date && r2(a.amount) === r2(b.amount) && norm(a.category) === norm(b.category) && norm(a.note) === norm(b.note);

export const DUP_KINDS = ["products", "customers", "suppliers", "sales", "expenses"];
const MATCH = { products: sameProduct, customers: sameCustomer, suppliers: sameSupplier, sales: sameSale, expenses: sameExpense };
const AUTO = ["purchases", "ledger", "custLedger", "stockLog", "notes", "activity", "cashbook", "reconciliations"];
const ALL = [...DUP_KINDS, ...AUTO];

/* Looks at the incoming data and the current data; changes nothing. */
export function planMerge(cur, incomingRaw) {
  const inc = migrate(incomingRaw);
  const counts = {}, dups = [];
  ALL.forEach((k) => { counts[k] = { total: inc[k].length, fresh: 0, same: 0, dup: 0 }; });
  DUP_KINDS.forEach((k) => {
    const ids = new Set(cur[k].map((x) => x.id));
    const incomingFingerprints = new Set();
    inc[k].forEach((x) => {
      if (ids.has(x.id)) { counts[k].same++; return; }
      // Repeated rows inside one file should not be imported twice.
      const fingerprint = k === "sales" ? saleFingerprint(x) + "|" + x.date + "|" + (x.time || "") + "|" + norm(x.customerName) :
        k === "expenses" ? [x.date, r2(x.amount), norm(x.category), norm(x.note)].join("|") : "";
      if (fingerprint && incomingFingerprints.has(fingerprint)) { counts[k].same++; ids.add(x.id); return; }
      if (fingerprint) incomingFingerprints.add(fingerprint);
      const mine = cur[k].find((y) => MATCH[k](y, x));
      if (mine) { counts[k].dup++; dups.push({ key: `${k}:${x.id}`, kind: k, inc: x, mine }); }
      else counts[k].fresh++;
      ids.add(x.id);
    });
  });
  AUTO.forEach((k) => {
    const ids = new Set(cur[k].map((x) => x.id));
    inc[k].forEach((x) => { if (ids.has(x.id)) counts[k].same++; else counts[k].fresh++; ids.add(x.id); });
  });
  const addable = ALL.reduce((a, k) => a + counts[k].fresh, 0);
  return { inc, counts, dups, addable };
}

/* choices: { "products:<id>": "skip" | "both" | "use" } for flagged duplicates (default skip). */
export function applyMerge(cur, plan, choices = {}, opts = {}) {
  const inc = plan.inc;
  const db = { ...cur, settings: { ...cur.settings } };
  ALL.forEach((k) => { db[k] = [...cur[k]]; });
  const idMap = { products: {}, customers: {}, suppliers: {}, sales: {}, expenses: {}, purchases: {}, ledger: {}, cashbook: {} };
  const out = {};
  ALL.forEach((k) => { out[k] = { added: 0, same: 0, skipped: 0, replaced: 0 }; });
  const taken = new Set();
  ALL.forEach((k) => cur[k].forEach((x) => taken.add(x.id)));
  const fresh = (id) => { let n = id; while (taken.has(n)) n = uid(); taken.add(n); return n; };
  const choice = (k, id) => choices[`${k}:${id}`] || "skip";

  /* products, customers, suppliers */
  const simple = {
    products: { replace: (x, p) => ({ ...x, name: p.name, cat: p.cat, photo: p.photo || x.photo, cost: p.cost, qty: p.qty, reorder: p.reorder, units: p.units }), both: (p) => ({ name: p.name + " (2)" }) },
    customers: { replace: (x, p) => ({ ...x, name: p.name, phone: p.phone || x.phone, note: p.note || x.note }), both: () => ({}) },
    suppliers: { replace: (x, p) => ({ ...x, name: p.name, phone: p.phone || x.phone }), both: () => ({}) },
  };
  Object.keys(simple).forEach((k) => {
    const ids = new Set(cur[k].map((x) => x.id));
    inc[k].forEach((p) => {
      if (ids.has(p.id)) { idMap[k][p.id] = p.id; out[k].same++; return; }
      ids.add(p.id);
      const mine = cur[k].find((y) => MATCH[k](y, p));
      if (mine) {
        const ch = choice(k, p.id);
        if (ch === "use") { db[k] = db[k].map((x) => (x.id === mine.id ? simple[k].replace(x, p) : x)); idMap[k][p.id] = mine.id; out[k].replaced++; return; }
        if (ch !== "both") { idMap[k][p.id] = mine.id; out[k].skipped++; return; }
        const np = { ...p, ...simple[k].both(p), id: fresh(p.id) }; db[k].push(np); idMap[k][p.id] = np.id; out[k].added++; return;
      }
      const np = { ...p, id: fresh(p.id) }; db[k].push(np); idMap[k][p.id] = np.id; out[k].added++;
    });
  });
  const mapId = (kind, id) => (idMap[kind][id] !== undefined ? idMap[kind][id] : id);

  /* sales: new receipt numbers, stock is never touched */
  const sid = new Set(cur.sales.map((s) => s.id));
  let seq = cur.seq;
  const chrono = [...inc.sales].sort((a, b) => ((a.date || "") + (a.time || "")).localeCompare((b.date || "") + (b.time || "")));
  const remap = (s) => ({ ...s, cid: s.cid && (idMap.customers[s.cid] !== undefined || db.customers.some((c) => c.id === s.cid)) ? mapId("customers", s.cid) : "", fromDeposit: 0, items: s.items.map((i) => ({ ...i, pid: mapId("products", i.pid) })) });
  const importedSaleKeys = new Map();
  chrono.forEach((s) => {
    if (sid.has(s.id)) { idMap.sales[s.id] = s.id; out.sales.same++; return; }
    sid.add(s.id);
    const saleKey = saleFingerprint(s) + "|" + s.date + "|" + (s.time || "") + "|" + norm(s.customerName);
    if (importedSaleKeys.has(saleKey)) { idMap.sales[s.id] = importedSaleKeys.get(saleKey); out.sales.same++; return; }
    const mine = cur.sales.find((y) => sameSale(y, s));
    if (mine) {
      const ch = choice("sales", s.id);
      if (ch === "use") { db.sales = db.sales.map((x) => (x.id === mine.id ? { ...remap(s), id: mine.id, no: mine.no } : x)); idMap.sales[s.id] = mine.id; importedSaleKeys.set(saleKey, mine.id); out.sales.replaced++; return; }
      if (ch !== "both") { idMap.sales[s.id] = mine.id; importedSaleKeys.set(saleKey, mine.id); out.sales.skipped++; return; }
    }
    const newSaleId = fresh(s.id);
    const ns = { ...remap(s), id: newSaleId, origNo: s.no, no: "INV-" + String(seq++).padStart(4, "0") };
    idMap.sales[s.id] = newSaleId;
    importedSaleKeys.set(saleKey, newSaleId);
    db.sales.push(ns); out.sales.added++;
  });
  db.sales.sort((a, b) => ((b.date || "") + (b.time || "")).localeCompare((a.date || "") + (a.time || "")));
  db.seq = seq;

  /* expenses */
  const eid = new Set(cur.expenses.map((e) => e.id));
  const importedExpenseKeys = new Map();
  inc.expenses.forEach((e) => {
    if (eid.has(e.id)) { idMap.expenses[e.id] = e.id; out.expenses.same++; return; }
    eid.add(e.id);
    const expenseKey = [e.date, r2(e.amount), norm(e.category), norm(e.note)].join("|");
    if (importedExpenseKeys.has(expenseKey)) { idMap.expenses[e.id] = importedExpenseKeys.get(expenseKey); out.expenses.same++; return; }
    const mine = cur.expenses.find((y) => sameExpense(y, e));
    if (mine) {
      const ch = choice("expenses", e.id);
      if (ch === "use") { db.expenses = db.expenses.map((x) => (x.id === mine.id ? { ...e, id: mine.id } : x)); idMap.expenses[e.id] = mine.id; importedExpenseKeys.set(expenseKey, mine.id); out.expenses.replaced++; return; }
      if (ch !== "both") { idMap.expenses[e.id] = mine.id; importedExpenseKeys.set(expenseKey, mine.id); out.expenses.skipped++; return; }
    }
    const newExpenseId = fresh(e.id);
    db.expenses.push({ ...e, id: newExpenseId }); idMap.expenses[e.id] = newExpenseId; importedExpenseKeys.set(expenseKey, newExpenseId); out.expenses.added++;
  });
  db.expenses.sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  /* history records: added unless already here */
  const auto = {
    purchases: { map: (x) => ({ ...x, pid: mapId("products", x.pid), sid: x.sid ? mapId("suppliers", x.sid) : x.sid }), key: (x) => [x.date, x.pid, x.qty, r2(x.total)].join("|") },
    ledger: { map: (x) => ({ ...x, sid: mapId("suppliers", x.sid), purchaseId: x.purchaseId ? mapId("purchases", x.purchaseId) : x.purchaseId }), key: (x) => [x.sid, x.date, x.type, r2(x.amount), norm(x.note)].join("|") },
    custLedger: { map: (x) => ({ ...x, cid: mapId("customers", x.cid) }), key: (x) => [x.cid, x.date, r2(x.amount), x.method, norm(x.note)].join("|") },
    stockLog: { map: (x) => ({ ...x, pid: mapId("products", x.pid) }), key: (x) => [x.date, x.pid, x.qty, x.reason, r2(x.cost)].join("|") },
    notes: { map: (x) => x, key: (x) => [x.date, norm(x.text)].join("|") },
    activity: { map: (x) => x, key: (x) => [x.date, x.time, x.title, norm(x.detail)].join("|") },
    cashbook: { map: (x) => ({ ...x, refId: x.kind === "sale" || x.kind === "sale_payment" ? mapId("sales", x.refId) : x.kind === "expense" ? mapId("expenses", x.refId) : x.kind === "stock_purchase_payment" ? mapId("purchases", x.refId) : x.kind === "supplier_payment" ? mapId("ledger", x.refId) : x.refId }), key: (x) => [x.date, x.time, x.direction, r2(x.amount), x.method, x.kind, x.refId, norm(x.note)].join("|") },
    reconciliations: { map: (x) => ({ ...x, movementId: x.movementId ? mapId("cashbook", x.movementId) : x.movementId }), key: (x) => [x.date, x.time, x.method, r2(x.expected), r2(x.counted), r2(x.difference), norm(x.reason)].join("|") },
  };
  AUTO.forEach((k) => {
    // Financial/history rows are deduplicated by stable ID only. Two identical
    // payments on the same day can be two real payments; fingerprint dedupe is unsafe.
    const ids = new Set(cur[k].map((x) => x.id));
    inc[k].forEach((x) => {
      if (ids.has(x.id)) { if (idMap[k]) idMap[k][x.id] = x.id; out[k].same++; return; }
      ids.add(x.id);
      const m = auto[k].map(x), newId = fresh(x.id);
      if (idMap[k]) idMap[k][x.id] = newId;
      db[k].push({ ...m, id: newId }); out[k].added++;
    });
  });

  /* categories always combine; shop settings only if asked, and never the PIN */
  const cats = [...(cur.settings.categories || []), ...(inc.settings.categories || []), ...db.products.map((p) => p.cat).filter(Boolean)];
  db.settings.categories = [...new Set(cats)];
  if (opts.useSettings) ["shop", "phone", "address", "cur", "curCode", "saleTax", "incomeTax", "receiptColor", "footer", "bizType", "logo"].forEach((f) => { if (inc.settings[f] !== undefined && inc.settings[f] !== "") db.settings[f] = inc.settings[f]; });
  const summary = ALL.reduce((a, k) => ({ added: a.added + out[k].added, replaced: a.replaced + out[k].replaced, skipped: a.skipped + out[k].skipped, same: a.same + out[k].same }), { added: 0, replaced: 0, skipped: 0, same: 0 });
  return { db, out, summary };
}
