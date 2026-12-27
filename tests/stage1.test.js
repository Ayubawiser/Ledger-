import test from "node:test";
import assert from "node:assert/strict";
import { freshDb, migrate, hashPin, verifyPin, calcSale, allocatePayment, supplierBalance, LEDGER_TYPES, summarize, bestPack, cashAccountSummary, statementRows } from "../logic.js";
import { planMerge, applyMerge } from "../merge.js";

test("new PIN hashes are salted PBKDF2 and legacy hashes remain verifiable", async () => {
  const a = await hashPin("1234");
  const b = await hashPin("1234");
  assert.match(a, /^pbkdf2\$150000\$/);
  assert.notEqual(a, b);
  assert.equal(await verifyPin("1234", a), true);
  assert.equal(await verifyPin("1235", a), false);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("retail-ledger:5678"));
  const legacy = Array.from(new Uint8Array(digest)).map((x) => x.toString(16).padStart(2, "0")).join("");
  assert.equal(await verifyPin("5678", legacy), true);
  assert.equal(await verifyPin("5678", "plain:5678"), true);
});

test("sale totals respect returns and voided sales are excluded from counts", () => {
  const sale = { id: "s1", date: "2026-11-11", paid: 50, discount: 0, other: 0, taxRate: 0,
    items: [{ pid: "p1", qty: 2, pcs: 1, price: 30, cost: 10 }], returns: [{ items: [{ idx: 0, qty: 1 }], amount: 0 }] };
  assert.equal(calcSale(sale).total, 30);
  const overReturned = { ...sale, returns: [{ items: [{ idx: 0, qty: 99 }], amount: -10 }] };
  assert.equal(calcSale(overReturned).total, 0);
  assert.equal(calcSale(overReturned).refunded, 0);
  const report = summarize([sale, { ...sale, id: "s2", voided: true }], [{ amount: 5 }], [], 0);
  assert.equal(report.count, 1);
  assert.equal(report.revenue, 30);
  assert.equal(report.cogs, 10);
  assert.equal(report.net, 15);
});

test("customer payments allocate to oldest unpaid sales", () => {
  const sales = [
    { id: "new", cid: "c", date: "2026-11-02", time: "10:00", paid: 0, items: [{ qty: 1, pcs: 1, price: 40, cost: 2 }] },
    { id: "old", cid: "c", date: "2026-11-01", time: "10:00", paid: 0, items: [{ qty: 1, pcs: 1, price: 30, cost: 2 }] },
  ];
  const r = allocatePayment(sales, "c", 50);
  assert.equal(r.sales.find((s) => s.id === "old").paid, 30);
  assert.equal(r.sales.find((s) => s.id === "new").paid, 20);
  assert.equal(r.leftover, 0);
});

test("supplier balances ignore voided and malformed ledger rows", () => {
  const ledger = [
    { sid: "s", type: "bought", amount: 100 },
    { sid: "s", type: "paid", amount: 20, voided: true },
    { sid: "s", type: "unknown", amount: 500 },
  ];
  assert.equal(supplierBalance(ledger, "s", LEDGER_TYPES), 100);
});

test("migration adds cashbook without losing older records", () => {
  const db = migrate({ v: 2, products: [], sales: [], expenses: [], activity: [{ id: "a" }] });
  assert.deepEqual(db.activity, [{ id: "a" }]);
  assert.deepEqual(db.cashbook, []);
});

test("backup merge carries cashbook and activity while remapping linked IDs", () => {
  const current = freshDb();
  const incoming = freshDb();
  incoming.products = [{ id: "p-old", name: "Tea", qty: 10, cost: 2, reorder: 2, units: [{ id: "u", name: "pcs", pcs: 1, price: 3, show: 3 }] }];
  incoming.customers = [{ id: "c-old", name: "Customer A", deposit: 0 }];
  incoming.suppliers = [{ id: "sup-old", name: "Supplier A" }];
  incoming.sales = [{ id: "s-old", no: "INV-1", date: "2026-11-11", time: "10:00", cid: "c-old", customerName: "Customer A", paid: 10, discount: 0, other: 0, taxRate: 0, items: [{ pid: "p-old", name: "Tea", qty: 5, pcs: 1, price: 3, cost: 2 }], returns: [] }];
  incoming.expenses = [{ id: "e-old", date: "2026-11-11", category: "Rent", amount: 5 }];
  incoming.purchases = [{ id: "pur-old", date: "2026-11-11", pid: "p-old", sid: "sup-old", qty: 10, total: 20 }];
  incoming.ledger = [{ id: "l-old", purchaseId: "pur-old", sid: "sup-old", date: "2026-11-11", type: "bought", amount: 20, note: "purchase" }, { id: "l-pay", sid: "sup-old", date: "2026-11-11", type: "paid", amount: 10, note: "supplier payment" }, { id: "l-pay-2", sid: "sup-old", date: "2026-11-11", type: "paid", amount: 10, note: "supplier payment" }];
  incoming.cashbook = [
    { id: "cb-sale", date: "2026-11-11", time: "10:00", direction: "in", amount: 10, kind: "sale", refId: "s-old", note: "Sale" },
    { id: "cb-exp", date: "2026-11-11", direction: "out", amount: 5, kind: "expense", refId: "e-old", note: "Rent" },
    { id: "cb-pur", date: "2026-11-11", direction: "out", amount: 10, kind: "stock_purchase_payment", refId: "pur-old", note: "Purchase" },
    { id: "cb-ledger", date: "2026-11-11", direction: "out", amount: 10, kind: "supplier_payment", refId: "l-pay", note: "Supplier payment" },
  ];
  incoming.activity = [{ id: "a-old", date: "2026-11-11", time: "10:00", title: "Sale", detail: "INV-1" }];
  incoming.reconciliations = [{ id: "rec-old", date: "2026-11-11", time: "11:00", method: "Cash", expected: 10, counted: 10, difference: 0, reason: "Counted", movementId: "cb-sale" }];
  const first = applyMerge(current, planMerge(current, incoming), {}, {});
  const sale = first.db.sales[0], purchase = first.db.purchases[0], expense = first.db.expenses[0];
  assert.equal(first.db.cashbook.length, 4);
  assert.equal(first.db.activity.length, 1);
  assert.equal(first.db.reconciliations.length, 1);
  assert.equal(first.db.reconciliations[0].movementId, first.db.cashbook.find((x) => x.kind === "sale").id);
  assert.equal(first.db.cashbook.find((x) => x.kind === "sale").refId, sale.id);
  assert.equal(first.db.cashbook.find((x) => x.kind === "expense").refId, expense.id);
  assert.equal(first.db.cashbook.find((x) => x.kind === "stock_purchase_payment").refId, purchase.id);
  assert.equal(first.db.cashbook.find((x) => x.kind === "supplier_payment").refId, first.db.ledger.find((x) => x.type === "paid").id);
  assert.equal(first.db.ledger.find((x) => x.type === "bought").purchaseId, purchase.id);
  assert.equal(first.db.ledger.filter((x) => x.type === "paid").length, 2, "identical same-day payments remain separate records");
  const second = applyMerge(first.db, planMerge(first.db, incoming), {}, {});
  assert.equal(second.db.cashbook.length, 4);
  assert.equal(second.db.activity.length, 1);
});

test("tiered pack pricing remains intact", () => {
  const result = bestPack([{ id: "pcs", pcs: 1, price: 3 }, { id: "dozen", pcs: 12, price: 30 }], 12);
  assert.equal(result.price, 30);
  assert.equal(result.parts[0].unitId, "dozen");
});


test("cash account summary includes opening balance and signed movements", () => {
  const rows = [
    { method: "Cash", kind: "sale", direction: "in", amount: 999, date: "2025-12-31" },
    { method: "Cash", kind: "opening_balance", direction: "in", amount: 100, date: "2026-01-01" },
    { method: "Cash", kind: "sale", direction: "in", amount: 50, date: "2026-01-02" },
    { method: "Cash", kind: "expense", direction: "out", amount: 20, date: "2026-01-03" },
    { method: "Bank", kind: "sale", direction: "in", amount: 500 },
  ];
  assert.deepEqual(cashAccountSummary(rows, "Cash"), { opening: 100, movement: 30, balance: 130, openingDate: "2026-01-01" });
});

test("statement rows produce stable running balances in chronological order", () => {
  const rows = statementRows([
    { id: "b", date: "2026-01-02", amount: -5 },
    { id: "a", date: "2026-01-01", amount: 20 },
  ], 10, (x) => x.amount);
  assert.equal(rows[0].runningBalance, 30);
  assert.equal(rows[1].runningBalance, 25);
});


test("payment allocation returns exact sale allocations and leftover deposit", () => {
  const sales = [{ id: "s1", cid: "c", date: "2026-01-01", time: "09:00", paid: 0, items: [{ qty: 1, pcs: 1, price: 30, cost: 2 }] }];
  const result = allocatePayment(sales, "c", 40);
  assert.deepEqual(result.allocations, [{ saleId: "s1", amount: 30 }]);
  assert.equal(result.leftover, 10);
});

