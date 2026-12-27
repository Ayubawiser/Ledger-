import { useState, useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { Home, ShoppingBag, Package, Users, MoreHorizontal, MoreVertical, ChevronLeft, Lock, Settings, ShieldCheck, BarChart3, Plus, Tags, Upload, Download } from "lucide-react";
import { CSS, Sheet, Gate, Field, Chip, Chips } from "./ui";
import {
  uid, num, r2, todayISO, nowTime, makeMoney, migrate, freshDb, stockUse, allocatePayment, addUnitCostPerPcs, receiveCost, calcSale, groupItems, BUSINESS_TYPES, cashAccountSummary,
} from "./logic";
import { loadBusiness as loadDb, saveBusiness as saveDb, createSafetyCopy as safetyCopy } from "./data/repository";
import { readWorkspaces, upsertWorkspace, setActiveWorkspace } from "./workspace";
import { receiptModel, receiptText, receiptPNG, receiptPDF, thankYouPNG, shareFile, shareText, pdfSymbol } from "./receipt";
import SellFlow from "./SellFlow";
import { ProductForm, ReceiveForm, AdjustForm, CustomerForm, ExpenseForm, SupplierForm, NoteForm, ReturnForm } from "./Forms";
import { HomePage, SalesPage, ReceiptSheet, ShareSheet, ProductsPage, CustomersPage, CustomerSheet, MorePage, ExpensesPage, SuppliersPage, SupplierSheet, NotesPage, CategoriesSheet, ActivityPage, CashbookPage, BusinessesPage, AlertsPage } from "./Pages";
import PerfPage from "./Reports";
import { SettingsPage, BackupPage } from "./Settings";
import { ImportSheet, ExportSheet } from "./Transfer";
import CloudAccount from "./CloudAccount";
import AuthGate from "./AuthGate";
import { cloudStatus, onCloudAuthStateChange } from "./data/repository";

const TABS = [["home", "Home", Home], ["sales", "Sales", ShoppingBag], ["products", "Products", Package], ["customers", "Customers", Users], ["more", "More", MoreHorizontal]];
const VIEW_TITLES = { alerts: "Business alerts", businesses: "Businesses", activity: "Activity history", cashbook: "Money movements", expenses: "Expenses", suppliers: "Suppliers", notes: "Notes and tasks", perf: "Performance and reports", settings: "Settings", backup: "Backup and restore" };
const native = Capacitor.isNativePlatform();

const SAMPLES = [
  { name: "Sample soda", cat: "Drinks", cost: 1, qty: 48, reorder: 6, units: [{ name: "pcs", pcs: 1, show: 1.5, price: 1.5 }, { name: "Dozen", pcs: 12, show: 18, price: 16 }, { name: "Carton", pcs: 24, show: 34, price: 30 }] },
  { name: "Sample biscuits", cat: "Snacks", cost: 0.5, qty: 60, reorder: 10, units: [{ name: "pcs", pcs: 1, show: 0.8, price: 0.8 }, { name: "½ dozen", pcs: 6, show: 4.5, price: 4 }] },
];

function Setup({ onDone }) {
  const [shop, setShop] = useState("");
  const [cur, setCur] = useState("$");
  const [tax, setTax] = useState("0");
  const [type, setType] = useState("general");
  const [sample, setSample] = useState(true);
  const t = BUSINESS_TYPES[type];
  return (
    <main style={{ paddingTop: "calc(40px + env(safe-area-inset-top))" }}>
      <h1 style={{ fontSize: "1.8em" }}>Welcome</h1>
      <p className="muted">Let's set up your shop. You can change all of this later in Settings.</p>
      <div className="card form">
        <Field label="Business name"><input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="My shop" /></Field>
        <div className="fld"><span>What kind of shop is it?</span><Chips>{Object.entries(BUSINESS_TYPES).map(([k, v]) => <Chip key={k} on={type === k} onClick={() => setType(k)}>{v.label}</Chip>)}</Chips></div>
        {t.cats.length > 0 && <p className="muted small">Starter categories: {t.cats.join(", ")}. You can change them any time.</p>}
        <div className="split">
          <Field label="Currency symbol"><input value={cur} onChange={(e) => setCur(e.target.value)} maxLength={4} /></Field>
          <Field label="Sales tax %"><input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} /></Field>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={sample} onChange={(e) => setSample(e.target.checked)} /> Add two sample products so I can try it</label>
        <button className="primary big-btn" onClick={() => onDone({ shop: shop.trim() || "My shop", cur: cur || "$", saleTax: num(tax), sample, bizType: type })}>Start</button>
      </div>
    </main>
  );
}

export default function App() {
  const [db, setDb] = useState(freshDb());
  const [businessId, setBusinessId] = useState("default");
  const [workspaces, setWorkspaces] = useState([{ id: "default", name: "My shop" }]);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadedBusinessId, setLoadedBusinessId] = useState(null);
  const [tab, setTab] = useState("home");
  const [tabArg, setTabArg] = useState(null);
  const [view, setView] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [sell, setSell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [cloudAccountOpen, setCloudAccountOpen] = useState(false);
  const [authState, setAuthState] = useState({ checking: true, configured: false, connected: false, user: null });
  const [unlocked, setUnlocked] = useState(false);
  const [toast, setToast] = useState("");
  const [undo, setUndo] = useState(null);
  const rootRef = useRef(null);
  const pendingRef = useRef(null);
  const stateRef = useRef({});
  const backRef = useRef(() => {});
  const sellBackRef = useRef(null);
  const auditSnapshotRef = useRef(null);

  // Account sign-in is the first screen. After the first successful sign-in,
  // Firebase keeps the session on this device and the ledger remains usable offline.
  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};
    (async () => {
      try {
        const status = await cloudStatus();
        if (!alive) return;
        setAuthState({ checking: false, ...status });
        if (status.configured) {
          const stop = await onCloudAuthStateChange((session) => {
            if (alive) setAuthState({ checking: false, configured: true, connected: Boolean(session), user: session?.user || null });
          });
          if (alive) unsubscribe = stop;
          else stop();
        }
      } catch (e) {
        if (alive) setAuthState({ checking: false, configured: true, connected: false, user: null, error: e?.message || "Could not check your account." });
      }
    })();
    return () => { alive = false; unsubscribe(); };
  }, []);

  useEffect(() => {
    try { const r = readWorkspaces(); setWorkspaces(r.items); setBusinessId(r.activeId || r.items[0]?.id || "default"); }
    catch (e) { setToast("Business list could not be loaded."); }
    setWorkspaceReady(true);
  }, []);
  useEffect(() => {
    if (!workspaceReady) return;
    let alive = true;
    setLoaded(false); auditSnapshotRef.current = null;
    (async () => {
      try {
        const d = await loadDb(businessId);
        if (alive) {
          setDb(d ? migrate(d) : freshDb());
          setLoadedBusinessId(businessId);
          setLoaded(true);
        }
      } catch (e) {
        // Never mark a failed load as ready: the save effect must not overwrite
        // unreadable/corrupt existing data with a fresh empty database.
        if (alive) setToast(`Business data could not be opened safely: ${e?.message || "unknown error"}`);
      }
    })();
    return () => { alive = false; };
  }, [businessId, workspaceReady]);
  useEffect(() => {
    if (!loaded || loadedBusinessId !== businessId) return;
    saveDb(db, (e) => setToast(`Automatic backup failed: ${e?.message || "check phone storage"}`), businessId)
      .catch((e) => setToast(`Saving failed: ${e?.message || "check phone storage"}`));
  }, [db, loaded, loadedBusinessId, businessId]);
  useEffect(() => {
    if (!workspaceReady || !loaded || loadedBusinessId !== businessId || !db.settings.shop) return;
    const current = workspaces.find((x) => x.id === businessId);
    if (current && current.name !== db.settings.shop) {
      upsertWorkspace({ ...current, name: db.settings.shop });
      setWorkspaces(readWorkspaces().items);
    }
  }, [db.settings.shop, businessId, loaded, loadedBusinessId, workspaceReady]);

  // Create a local activity trail whenever important business records change.
  useEffect(() => {
    if (!loaded) return;
    const previous = auditSnapshotRef.current;
    auditSnapshotRef.current = db;
    if (!previous) return;
    const events = [];
    const add = (title, detail = "") => events.push({ id: uid(), date: todayISO(), time: nowTime(), title, detail });
    const compare = (key, label, nameOf, options = {}) => {
      const before = new Map((previous[key] || []).map((x) => [x.id, x]));
      const after = new Map((db[key] || []).map((x) => [x.id, x]));
      for (const [id, item] of after) if (!before.has(id)) add(options.add || `${label} added`, nameOf(item));
      for (const [id, item] of before) if (!after.has(id)) add(options.remove || `${label} deleted`, nameOf(item));
      if (options.updates !== false) for (const [id, item] of after) {
        const old = before.get(id);
        if (old && JSON.stringify(old) !== JSON.stringify(item)) {
          if (key === "sales" && !old.voided && item.voided) add("Sale voided", `${nameOf(item)} · ${item.voidReason || "No reason supplied"}`);
          else if (key === "expenses" && !old.voided && item.voided) add("Expense voided", `${nameOf(item)} · ${item.voidReason || "No reason supplied"}`);
          else if (key === "ledger" && !old.voided && item.voided) add("Supplier entry voided", `${nameOf(item)} · ${item.voidReason || "No reason supplied"}`);
          else if (key === "products" && !old.archived && item.archived) add("Product archived", nameOf(item));
          else if (key === "purchases" && !old.voided && item.voided) add("Stock purchase returned", `${nameOf(item)} · ${item.voidReason || "No reason supplied"}`);
          else if (key === "sales" && old.paid !== item.paid) add("Sale payment updated", `${item.no || nameOf(item)} · paid ${old.paid || 0} → ${item.paid || 0}`);
          else if (key === "sales" && JSON.stringify(old.returns || []) !== JSON.stringify(item.returns || [])) add("Sale return recorded", `${item.no || nameOf(item)} · returns ${(old.returns || []).length} → ${(item.returns || []).length} · refunded ${(old.returns || []).reduce((a, r) => a + Number(r.amount || 0), 0)} → ${(item.returns || []).reduce((a, r) => a + Number(r.amount || 0), 0)}`);
          else if (key === "products" && old.qty !== item.qty) add("Stock quantity changed", `${nameOf(item)} · ${old.qty} → ${item.qty}`);
          else add(options.update || `${label} updated`, nameOf(item));
        }
      }
    };
    compare("sales", "Sale", (x) => x.no || x.customerName || "Sale", { add: "Sale recorded", remove: "Sale removed" });
    compare("products", "Product", (x) => x.name, { add: "Product added", remove: "Product deleted", updates: true });
    compare("expenses", "Expense", (x) => `${x.category || "Expense"} · ${x.amount ?? ""}`, { add: "Expense recorded", remove: "Expense deleted" });
    compare("customers", "Customer", (x) => x.name, { add: "Customer added", remove: "Customer deleted" });
    compare("suppliers", "Supplier", (x) => x.name, { add: "Supplier added", remove: "Supplier deleted" });
    compare("purchases", "Stock purchase", (x) => `${x.name || "Product"} · ${x.qty ?? ""} ${x.unit || ""}`, { add: "Stock received", update: "Purchase updated" });
    compare("stockLog", "Stock adjustment", (x) => `${x.name || "Product"} · ${x.qty ?? ""} · ${x.reason || ""}`, { add: "Stock reduced", updates: false });
    compare("ledger", "Supplier ledger entry", (x) => `${x.type || "Entry"} · ${x.amount ?? ""}`, { add: "Supplier account updated", remove: "Supplier entry deleted", update: "Supplier entry corrected" });
    compare("custLedger", "Customer account movement", (x) => `${x.note || "Payment"} · ${x.amount ?? ""}`, { add: "Customer account updated", remove: "Customer payment removed", updates: false });
    compare("cashbook", "Money movement", (x) => `${x.direction === "in" ? "Received" : "Paid"} · ${x.amount ?? ""} · ${x.note || ""}`, { add: "Money movement recorded", updates: false });
    if (events.length) {
      const chosen = events.length > 15 ? [{ id: uid(), date: todayISO(), time: nowTime(), title: "Multiple records changed", detail: `${events.length} changes were detected. Review the related records.` }, ...events.slice(0, 14)] : events;
      setDb((current) => ({ ...current, activity: [...chosen, ...(current.activity || [])].slice(0, 500) }));
    }
  }, [db, loaded]);
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(""), 2400); return () => clearTimeout(t); } return undefined; }, [toast]);
  useEffect(() => { if (view !== "perf") setUnlocked(false); }, [view]);
  useEffect(() => {
    const hide = () => { if (document.hidden) setUnlocked(false); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  useEffect(() => { if (unlocked) { const t = setTimeout(() => setUnlocked(false), 120000); return () => clearTimeout(t); } return undefined; }, [unlocked]);
  useEffect(() => {
    if (!rootRef.current) return;
    const bg = getComputedStyle(rootRef.current).getPropertyValue("--bg").trim();
    if (bg) { document.body.style.background = bg; document.documentElement.style.background = bg; }
  }, [db.settings.theme, loaded]);

  /* Undo: remember the data from before an action; offer to restore it until anything else changes. */
  useEffect(() => {
    const p = pendingRef.current;
    if (!p) return;
    if (!p.after) { p.after = db; setUndo({ msg: p.msg }); } else if (db !== p.after) { pendingRef.current = null; setUndo(null); }
  }, [db]);
  useEffect(() => { if (undo) { const t = setTimeout(() => { pendingRef.current = null; setUndo(null); }, 5000); return () => clearTimeout(t); } return undefined; }, [undo]);
  const act = (msg, fn, kind) => {
    pendingRef.current = { snap: db, after: null, msg, kind };
    setTimeout(() => { if (pendingRef.current && !pendingRef.current.after) pendingRef.current = null; }, 1500);
    return fn();
  };
  const doUndo = () => {
    const p = pendingRef.current;
    if (p && p.after === db) { setDb(p.snap); if (p.kind === "sale") setSell(false); setSheet(null); setToast("Undone"); }
    pendingRef.current = null; setUndo(null);
  };

  const s = db.settings;
  const money = makeMoney(s.cur || "$");
  const pdfMoney = makeMoney(pdfSymbol(s));
  const say = (m) => setToast(m);
  const closeSheet = () => setSheet(null);
  const goTab = (t, arg) => { setTab(t); setView(null); setTabArg(arg || null); setMenu(false); window.scrollTo(0, 0); };
  const goView = (v) => { setView(v); setMenu(false); window.scrollTo(0, 0); };
  const lastErr = (e) => (e && e.message ? e.message : "cancelled");

  const A = {
    saveSettings: (patch, msg) => { setDb((d) => ({ ...d, settings: { ...d.settings, ...patch } })); if (msg) say(msg); },
    markShared: () => setDb((d) => ({ ...d, settings: { ...d.settings, lastShared: todayISO() } })),
    applyImport: (newDb, msg) => act(msg, async () => { await safetyCopy(db, businessId); setDb(newDb); closeSheet(); }),
    replaceAll: (raw) => act("Backup restored", async () => { await safetyCopy(db, businessId); setDb(migrate(raw)); closeSheet(); }),

    saveSale: (draft) => {
      const { newCustomer, ...rest } = draft || {};
      const cid = newCustomer ? "__new__" : (draft?.cid || "");
      const customer = db.customers.find((c) => c.id === cid);
      const items = Array.isArray(draft?.items) ? draft.items : [];
      const use = stockUse(items);
      const invalidItem = !items.length || items.some((i) => !db.products.some((p) => p.id === i.pid && !p.archived) || !Number.isFinite(Number(i.qty)) || Number(i.qty) <= 0 || !Number.isFinite(Number(i.pcs)) || Number(i.pcs) <= 0 || !Number.isFinite(Number(i.price)) || Number(i.price) < 0 || !Number.isFinite(Number(i.cost)) || Number(i.cost) < 0);
      const saleNumbers = [draft?.discount || 0, draft?.other || 0, draft?.taxRate || 0, draft?.paid || 0, draft?.fromDeposit || 0];
      const invalidSaleNumbers = saleNumbers.some((n) => !Number.isFinite(Number(n)) || Number(n) < 0) || Number(draft?.taxRate || 0) > 100 || Number(draft?.discount || 0) < 0;
      const insufficient = db.products.find((p) => use[p.id] > p.qty + 1e-9);
      const depositUse = Number(draft?.fromDeposit || 0), paidAmount = Number(draft?.paid || 0);
      if (invalidItem || invalidSaleNumbers || insufficient || !/^\d{4}-\d{2}-\d{2}$/.test(draft?.date || "") || !Number.isFinite(depositUse) || depositUse < 0 || !Number.isFinite(paidAmount) || paidAmount < depositUse || (depositUse > 0 && (!customer || depositUse > (customer.deposit || 0) + 0.004))) {
        say(insufficient ? `Not enough stock for ${insufficient.name}.` : "Sale details or payment amounts are invalid. Check the cart and customer deposit."); return null;
      }
      const no = "INV-" + String(db.seq).padStart(4, "0");
      const nc = newCustomer ? { id: uid(), name: newCustomer.name, phone: newCustomer.phone, note: "", deposit: 0 } : null;
      const sale = { ...rest, cid: nc ? nc.id : draft.cid, id: uid(), no };
      const total = calcSale(sale).total;
      if (paidAmount > total + 0.004 || depositUse > total + 0.004) { say("The amount paid cannot exceed the sale total."); return null; }
      return act("Sale saved", () => {
        setDb((d) => {
          const products = d.products.map((p) => (use[p.id] ? { ...p, qty: r2(p.qty - use[p.id]) } : p));
          let customers = nc ? [...d.customers, nc] : d.customers;
          if (depositUse > 0) customers = customers.map((c) => (c.id === sale.cid ? { ...c, deposit: r2((c.deposit || 0) - depositUse) } : c));
          const cashReceived = r2(paidAmount - depositUse);
          let custLedger = d.custLedger;
          if (sale.cid && cashReceived > 0) custLedger = [{ id: uid(), cid: sale.cid, date: sale.date, amount: cashReceived, method: sale.method || "Cash", kind: "sale_payment", saleId: sale.id, allocations: [{ saleId: sale.id, amount: cashReceived }], depositAdded: 0, note: `Initial payment for ${no}` }, ...custLedger];
          if (sale.cid && depositUse > 0) custLedger = [{ id: uid(), cid: sale.cid, date: sale.date, amount: -depositUse, method: "Deposit", kind: "deposit_used", note: `Applied to ${no}` }, ...custLedger];
          const cashbook = cashReceived > 0 ? [{ id: uid(), date: sale.date, time: sale.time, direction: "in", amount: cashReceived, method: sale.method || "Cash", kind: "sale", refId: sale.id, note: `Payment for ${no}` }, ...d.cashbook] : d.cashbook;
          return { ...d, products, customers, custLedger, cashbook, sales: [sale, ...d.sales], seq: d.seq + 1 };
        });
        return sale;
      }, "sale");
    },
    voidSale: (id, reason) => {
      const current = db.sales.find((x) => x.id === id);
      if (!current || current.voided) return;
      if ((current.paid || 0) > 0.004 || (current.returns || []).length || (current.fromDeposit || 0) > 0.004) {
        say("This sale has payments, returns or deposit usage. Use the refund/return workflow and reconcile it instead of voiding it.");
        return;
      }
      return act("Sale voided", () => {
      setDb((d) => {
        const sl = d.sales.find((x) => x.id === id); if (!sl || sl.voided) return d;
        const use = stockUse(sl.items || []);
        const products = d.products.map((p) => (use[p.id] ? { ...p, qty: r2(p.qty + use[p.id]) } : p));
        return { ...d, products, sales: d.sales.map((x) => x.id === id ? { ...x, voided: true, voidedAt: new Date().toISOString(), voidReason: reason } : x) };
      });
      closeSheet();
    });
    },
    paySale: (id, amt, method) => {
      const amount = Number(amt);
      const sale = db.sales.find((x) => x.id === id);
      if (!sale || sale.voided || !Number.isFinite(amount) || amount <= 0 || amount > calcSale(sale).due + 0.004) { say("Enter a valid payment no greater than the outstanding balance."); return; }
      return act("Payment recorded", () => {
      setDb((d) => {
        const sl = d.sales.find((x) => x.id === id); if (!sl || sl.voided) return d;
        const pay = Math.min(amt, calcSale(sl).due);
        const sales = d.sales.map((x) => (x.id === id ? { ...x, paid: r2((x.paid || 0) + pay) } : x));
        const custLedger = sl.cid ? [{ id: uid(), cid: sl.cid, date: todayISO(), amount: pay, method, kind: "sale_payment", saleId: id, allocations: [{ saleId: id, amount: pay }], depositAdded: 0, note: sl.no }, ...d.custLedger] : d.custLedger;
        const cashbook = [{ id: uid(), date: todayISO(), time: nowTime(), direction: "in", amount: pay, method: method || "Cash", kind: "sale_payment", refId: id, note: `Payment for ${sl.no}` }, ...d.cashbook];
        return { ...d, sales, custLedger, cashbook };
      });
    });
    },
    receivePayment: (cid, { amount, method, note }) => {
      const value = Number(amount);
      if (!db.customers.some((c) => c.id === cid) || !Number.isFinite(value) || value <= 0) { say("Enter a valid payment amount for this customer."); return; }
      return act("Payment recorded", () => {
      setDb((d) => {
        const r = allocatePayment(d.sales, cid, amount);
        const customers = d.customers.map((c) => (c.id === cid ? { ...c, deposit: r2((c.deposit || 0) + r.leftover) } : c));
        const cashbook = [{ id: uid(), date: todayISO(), time: nowTime(), direction: "in", amount: value, method: method || "Cash", kind: "customer_payment", note: note || "Customer payment" }, ...d.cashbook];
        return { ...d, sales: r.sales, customers, custLedger: [{ id: uid(), cid, date: todayISO(), amount: value, method, kind: "customer_payment", allocations: r.allocations, depositAdded: r.leftover, note }, ...d.custLedger], cashbook };
      });
    });
    },
    returnItems: (id, { items, amount, mode, method, restock, note }) => {
      const sale = db.sales.find((x) => x.id === id);
      const refund = Number(amount);
      const currentCalc = sale ? calcSale(sale) : null;
      const projected = sale && Array.isArray(items) ? calcSale({ ...sale, returns: [...(sale.returns || []), { items, amount: 0 }] }) : null;
      const maxRefund = sale && projected ? Math.max(0, r2(currentCalc.paid - projected.total)) : 0;
      if (!sale || sale.voided || !Array.isArray(items) || !items.length || !Number.isFinite(refund) || refund < 0 || refund > maxRefund + 0.004) {
        say("Return could not be saved. Check the sale and refund amount."); return;
      }
      const seen = new Set();
      for (const item of items) {
        const idx = Number(item.idx), qty = Number(item.qty), original = sale.items?.[idx];
        const already = (sale.returns || []).reduce((sum, r) => sum + (r.items || []).filter((x) => x.idx === idx).reduce((a, x) => a + Number(x.qty || 0), 0), 0);
        if (!Number.isInteger(idx) || !original || seen.has(idx) || !Number.isFinite(qty) || qty <= 0 || qty > Number(original.qty) - already + 1e-9) {
          say("Return quantity is invalid or exceeds the quantity still sold."); return;
        }
        seen.add(idx);
      }
      if (refund > 0 && !["cash", "credit"].includes(mode)) { say("Choose how the refund will be settled."); return; }
      return act("Return recorded", () => {
        setDb((d) => {
          const sl = d.sales.find((x) => x.id === id); if (!sl || sl.voided) return d;
          const ret = { id: uid(), date: todayISO(), time: nowTime(), items, amount: r2(refund), mode, method, restock: !!restock, note: String(note || "") };
          const sales = d.sales.map((x) => (x.id === id ? { ...x, returns: [...(x.returns || []), ret] } : x));
          const back = items.map((it) => ({ ...sl.items[it.idx], qty: Number(it.qty) }));
          let products = d.products, stockLog = d.stockLog;
          if (restock) {
            const use = stockUse(back);
            products = d.products.map((p) => (use[p.id] ? { ...p, qty: r2(p.qty + use[p.id]) } : p));
          } else {
            const lost = back.map((i) => ({ id: uid(), date: todayISO(), pid: i.pid, name: i.name, qty: i.qty * (i.pcs || 1), reason: "Returned, not restocked", cost: r2(i.qty * (i.pcs || 1) * (i.cost || 0)), loss: true }));
            stockLog = [...lost, ...d.stockLog];
          }
          const customers = mode === "credit" && refund > 0 ? d.customers.map((c) => (c.id === sl.cid ? { ...c, deposit: r2((c.deposit || 0) + refund) } : c)) : d.customers;
          const custLedger = sl.cid && refund > 0 ? [{ id: uid(), cid: sl.cid, date: todayISO(), amount: mode === "credit" ? refund : -refund, method: mode === "credit" ? "Store credit" : method, kind: mode === "credit" ? "refund_credit" : "refund_cash", note: `Refund for ${sl.no}${note ? ` · ${note}` : ""}` }, ...d.custLedger] : d.custLedger;
          const cashbook = mode === "cash" && refund > 0 ? [{ id: uid(), date: todayISO(), time: nowTime(), direction: "out", amount: refund, method: method || "Cash", kind: "customer_refund", refId: ret.id, note: `Refund for ${sl.no}` }, ...d.cashbook] : d.cashbook;
          return { ...d, sales, products, stockLog, customers, custLedger, cashbook };
        });
        closeSheet();
      });
    },
    reverseCustomerPayment: (movementId, reason) => {
      const movement = db.custLedger.find((x) => x.id === movementId);
      if (!movement || movement.reversedBy || !["sale_payment", "customer_payment"].includes(movement.kind) || !(Number(movement.amount) > 0) || !Array.isArray(movement.allocations) || !String(reason || "").trim()) { say("This payment is older or does not have enough allocation details to reverse safely."); return; }
      const customer = db.customers.find((x) => x.id === movement.cid);
      const laterDepositUse = (db.custLedger || []).some((x) => x.cid === movement.cid && x.kind === "deposit_used" && (x.date || "") >= (movement.date || "") && x.id !== movement.id);
      if (!customer || Number(customer.deposit || 0) + 0.004 < Number(movement.depositAdded || 0) || (Number(movement.depositAdded || 0) > 0 && laterDepositUse)) { say("Some of this payment's deposit may already have been used. Reconcile the deposit history before reversing it."); return; }
      for (const allocation of movement.allocations) {
        const sale = db.sales.find((x) => x.id === allocation.saleId);
        if (!sale || sale.voided || (sale.returns || []).length || Number(sale.paid || 0) + 0.004 < Number(allocation.amount || 0) || Number(sale.paid || 0) - Number(allocation.amount || 0) + 0.004 < Number(sale.returns || []).reduce((a, r) => a + Number(r.amount || 0), 0)) { say("A linked sale has changed or has returns. This payment cannot be reversed automatically; review the sale first."); return; }
      }
      return act("Customer payment reversed", () => setDb((d) => {
        const reversalId = uid();
        const sales = d.sales.map((sale) => { const allocation = movement.allocations.find((x) => x.saleId === sale.id); return allocation ? { ...sale, paid: r2(Number(sale.paid || 0) - Number(allocation.amount || 0)) } : sale; });
        const customers = d.customers.map((c) => c.id === movement.cid ? { ...c, deposit: r2(Number(c.deposit || 0) - Number(movement.depositAdded || 0)) } : c);
        const reversal = { id: reversalId, cid: movement.cid, date: todayISO(), amount: -Number(movement.amount), method: movement.method || "Cash", kind: "payment_reversal", reversalOf: movement.id, note: String(reason).trim() };
        const cashbook = [{ id: uid(), date: todayISO(), time: nowTime(), direction: "out", amount: Number(movement.amount), method: movement.method || "Cash", kind: "customer_payment_reversal", refId: reversalId, note: `Reversal of customer payment · ${String(reason).trim()}` }, ...d.cashbook];
        const custLedger = d.custLedger.map((x) => x.id === movement.id ? { ...x, reversedBy: reversalId } : x);
        return { ...d, sales, customers, custLedger: [reversal, ...custLedger], cashbook };
      }));
    },

    addCustomer: (c) => act("Customer added", () => { setDb((d) => ({ ...d, customers: [...d.customers, { id: uid(), deposit: 0, ...c }] })); closeSheet(); }),
    updCustomer: (id, patch) => act("Customer updated", () => { setDb((d) => ({ ...d, customers: d.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)) })); closeSheet(); }),
    remind: async (cust, owed) => {
      try { say(await shareText(`Hello ${cust.name}, this is a friendly reminder that ${money(owed)} is still due at ${s.shop}. Thank you.`, "Payment reminder")); } catch (e) { if (!/cancel/i.test(lastErr(e))) say("Couldn't share: " + lastErr(e)); }
    },

    addExpense: (e) => {
      if (!e || !Number.isFinite(Number(e.amount)) || Number(e.amount) <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) { say("Enter a valid expense amount and date."); return; }
      return act("Expense saved", () => { setDb((d) => {
        const expense = { id: uid(), ...e, amount: r2(Number(e.amount)) };
        const cashbook = [{ id: uid(), date: expense.date, time: nowTime(), direction: "out", amount: expense.amount, method: expense.method || "Cash", kind: "expense", refId: expense.id, note: expense.category || "Expense" }, ...d.cashbook];
        return { ...d, expenses: [expense, ...d.expenses], cashbook };
      }); closeSheet(); });
    },
    voidExpense: (id, reason) => {
      if (!String(reason || "").trim()) { say("A reason is required."); return; }
      return act("Expense voided", () => setDb((d) => {
        const expense = d.expenses.find((e) => e.id === id); if (!expense || expense.voided) return d;
        const original = d.cashbook.find((x) => x.refId === id && x.kind === "expense" && !x.voided);
        const reversal = original ? [{ id: uid(), date: todayISO(), time: nowTime(), direction: original.direction === "out" ? "in" : "out", amount: original.amount, method: original.method || "Cash", kind: "expense_void_reversal", refId: id, note: `Correction for voided expense · ${reason.trim()}` }] : [];
        return { ...d, expenses: d.expenses.map((e) => e.id === id ? { ...e, voided: true, voidedAt: new Date().toISOString(), voidReason: reason.trim() } : e), cashbook: [...reversal, ...d.cashbook] };
      }));
    },

    addProduct: (p) => act("Product added", () => { setDb((d) => ({ ...d, products: [...d.products, { id: uid(), added: todayISO(), ...p }] })); closeSheet(); }),
    updProduct: (id, patch) => act("Product updated", () => { setDb((d) => ({ ...d, products: d.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) })); closeSheet(); }),
    restoreProduct: (id) => act("Product restored", () => { setDb((d) => ({ ...d, products: d.products.map((p) => p.id === id ? { ...p, archived: false, restoredAt: new Date().toISOString() } : p) })); closeSheet(); }),
    delProduct: (id) => act("Product archived", () => {
      setDb((d) => {
        const used = d.sales.some((sale) => (sale.items || []).some((item) => item.pid === id)) || d.purchases.some((purchase) => purchase.pid === id);
        return { ...d, products: used ? d.products.map((p) => p.id === id ? { ...p, archived: true, archivedAt: new Date().toISOString() } : p) : d.products.filter((p) => p.id !== id) };
      });
      closeSheet();
    }),
    receiveStock: ({ pid, unitId, qty, unitCost, sid, paid, method }) => {
      if (!db.products.some((x) => x.id === pid && !x.archived) || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(paid) || paid < 0 || paid > r2(qty * unitCost) + 0.004 || (sid && !db.suppliers.some((x) => x.id === sid))) { say("Stock quantity, cost, supplier and payment must be valid."); return; }
      return act("Stock received", () => {
      setDb((d) => {
        const p = d.products.find((x) => x.id === pid); if (!p) return d;
        const unit = p.units.find((u) => u.id === unitId) || p.units[0];
        const addPcs = qty * unit.pcs, costPcs = addUnitCostPerPcs(unitCost, unit);
        const products = d.products.map((x) => (x.id === pid ? { ...x, qty: r2(x.qty + addPcs), cost: receiveCost(x, addPcs, costPcs) } : x));
        const total = r2(qty * unitCost);
        let ledger = d.ledger;
        const purchaseId = uid();
        if (sid && total > 0) {
          const e = [{ id: uid(), purchaseId, sid, date: todayISO(), type: "bought", amount: total, note: `${qty} ${unit.name} of ${p.name}` }];
          if (paid > 0) e.push({ id: uid(), purchaseId, sid, date: todayISO(), type: "paid", amount: Math.min(paid, total), note: "Paid on delivery" });
          ledger = [...e, ...ledger];
        }
        const purchases = [{ id: purchaseId, date: todayISO(), pid, name: p.name, unit: unit.name, unitPcs: unit.pcs, qty, unitCost, total, paid: r2(sid ? Number(paid) : total), method: method || "Cash", sid }, ...d.purchases];
        const cashPaid = sid ? Number(paid) : total;
        const cashbook = cashPaid > 0 ? [{ id: uid(), date: todayISO(), time: nowTime(), direction: "out", amount: r2(cashPaid), method: method || "Cash", kind: "stock_purchase_payment", refId: purchaseId, note: `Payment for ${qty} ${unit.name} of ${p.name}` }, ...d.cashbook] : d.cashbook;
        return { ...d, products, ledger, purchases, cashbook };
      });
      closeSheet();
    });
    },
    setOpeningBalance: ({ method, amount, date }) => {
      const value = Number(amount); const account = String(method || "Cash").trim();
      if (!account || !Number.isFinite(value) || value < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) { say("Enter a valid account, opening balance and date."); return; }
      if ((db.cashbook || []).some((x) => x.kind === "opening_balance" && (x.method || "Cash") === account)) { say("An opening balance already exists for this account. Use a correction entry instead."); return; }
      return act("Opening balance recorded", () => setDb((d) => ({ ...d, cashbook: [{ id: uid(), date, time: "00:00", direction: "in", amount: r2(value), method: account, kind: "opening_balance", note: "Opening balance" }, ...d.cashbook] })));
    },
    reconcileCash: ({ method, counted, reason }) => {
      const actual = Number(counted); const account = String(method || "Cash").trim();
      if (!account || !Number.isFinite(actual) || actual < 0 || !String(reason || "").trim()) { say("Enter the counted balance and a reason."); return; }
      return act("Cash account reconciled", () => setDb((d) => {
        const expected = cashAccountSummary(d.cashbook || [], account).balance;
        const diff = r2(actual - expected); if (Math.abs(diff) < 0.005) { say("The counted balance already matches."); return d; }
        const entry = { id: uid(), date: todayISO(), time: nowTime(), direction: diff > 0 ? "in" : "out", amount: Math.abs(diff), method: account, kind: "reconciliation_adjustment", note: `Reconciliation adjustment: ${String(reason).trim()}`, expectedBefore: expected, counted: actual };
        return { ...d, cashbook: [entry, ...d.cashbook], reconciliations: [{ id: uid(), date: entry.date, time: entry.time, method: account, expected, counted: actual, difference: diff, reason: String(reason).trim(), movementId: entry.id }, ...(d.reconciliations || [])] };
      }));
    },
    returnPurchase: (id, reason) => {
      const purchase = db.purchases.find((x) => x.id === id);
      if (!purchase || purchase.voided || !String(reason || "").trim()) { say("Choose a valid purchase and enter a return reason."); return; }
      if (!purchase.sid) { say("This purchase has no supplier account. Add/associate its supplier before recording a supplier return."); return; }
      if (!Number.isFinite(Number(purchase.unitPcs)) && !["pcs", "pc", "piece", "pieces"].includes(String(purchase.unit || "").toLowerCase())) { say("This older purchase does not store its unit conversion, so it cannot be safely returned automatically. Review it manually."); return; }
      const pcs = Number(purchase.unitPcs || 1), qtyPcs = Number(purchase.qty) * pcs;
      const product = db.products.find((x) => x.id === purchase.pid);
      if (!product || !Number.isFinite(qtyPcs) || qtyPcs <= 0 || product.qty + 0.0001 < qtyPcs) { say("Not enough of this stock remains to return the full purchase. Adjust or return only the available quantity using a partial-return workflow."); return; }
      return act("Purchase returned", () => setDb((d) => {
        const current = d.purchases.find((x) => x.id === id); const p = d.products.find((x) => x.id === current?.pid);
        if (!current || current.voided || !p || p.qty + 0.0001 < qtyPcs) { say("Purchase return stopped because stock changed. Review stock and try again."); return d; }
        const related = d.ledger.filter((x) => x.purchaseId === id && !x.voided);
        const cashPaid = Number.isFinite(Number(current.paid)) ? Number(current.paid) : related.filter((x) => x.type === "paid").reduce((sum, x) => sum + Number(x.amount || 0), 0);
        const ledger = d.ledger.map((x) => x.purchaseId === id ? { ...x, voided: true, voidedAt: new Date().toISOString(), voidReason: String(reason).trim() } : x);
        // If the supplier was already paid, the returned amount becomes a supplier credit receivable.
        const credit = cashPaid > 0 ? [{ id: uid(), sid: current.sid, date: todayISO(), type: "theyowe", amount: r2(cashPaid), note: `Refund due for returned purchase ${current.name}`, purchaseReturnId: id }] : [];
        const products = d.products.map((x) => x.id === p.id ? { ...x, qty: r2(x.qty - qtyPcs) } : x);
        const stockLog = [{ id: uid(), date: todayISO(), pid: p.id, name: p.name, qty: qtyPcs, reason: "Returned to supplier", cost: r2(qtyPcs * Number(p.cost || 0)), loss: false, purchaseId: id }, ...d.stockLog];
        const purchases = d.purchases.map((x) => x.id === id ? { ...x, voided: true, voidedAt: new Date().toISOString(), voidReason: String(reason).trim(), returnedQty: x.qty } : x);
        return { ...d, products, stockLog, purchases, ledger: [...credit, ...ledger] };
      }));
    },

    reduceStock: ({ pid, qty, reason }) => {
      if (!Number.isFinite(qty) || qty <= 0 || !["Damaged", "Expired", "Lost", "Returned to supplier", "Other"].includes(reason)) { say("Enter a valid quantity and stock-reduction reason."); return; }
      return act("Stock reduced", () => {
      setDb((d) => {
        const p = d.products.find((x) => x.id === pid); if (!p || qty > p.qty) { say("Stock could not be reduced: check the available quantity."); return d; }
        const entry = { id: uid(), date: todayISO(), pid, name: p.name, qty, reason, cost: r2(qty * p.cost), loss: reason !== "Returned to supplier" };
        return { ...d, products: d.products.map((x) => (x.id === pid ? { ...x, qty: r2(x.qty - qty) } : x)), stockLog: [entry, ...d.stockLog] };
      });
      closeSheet();
    });
    },

    addCategory: (name) => setDb((d) => ((d.settings.categories || []).includes(name) ? d : { ...d, settings: { ...d.settings, categories: [...(d.settings.categories || []), name] } })),
    renameCategory: (from, to) => act("Category renamed", () => setDb((d) => ({
      ...d,
      settings: { ...d.settings, categories: [...new Set((d.settings.categories || []).map((c) => (c === from ? to : c)))] },
      products: d.products.map((p) => (p.cat === from ? { ...p, cat: to } : p)),
    }))),
    deleteCategory: (name) => act("Category deleted", () => setDb((d) => ({
      ...d,
      settings: { ...d.settings, categories: (d.settings.categories || []).filter((c) => c !== name) },
      products: d.products.map((p) => (p.cat === name ? { ...p, cat: "" } : p)),
    }))),

    addSupplier: (x) => act("Supplier added", () => { setDb((d) => ({ ...d, suppliers: [...d.suppliers, { id: uid(), ...x }] })); closeSheet(); }),
    addLedger: (e) => {
      if (!db.suppliers.some((supplier) => supplier.id === e.sid) || !Number.isFinite(Number(e.amount)) || Number(e.amount) <= 0 || !Object.prototype.hasOwnProperty.call({ bought: 1, paid: 1, theyowe: 1, repaid: 1 }, e.type)) { say("Enter a valid supplier entry and amount."); return; }
      return act("Entry saved", () => setDb((d) => {
        const entry = { id: uid(), ...e, amount: r2(Number(e.amount)) };
        const isCash = entry.type === "paid" || entry.type === "repaid";
        const cashbook = isCash ? [{ id: uid(), date: entry.date || todayISO(), time: nowTime(), direction: entry.type === "paid" ? "out" : "in", amount: entry.amount, method: entry.method || "Cash", kind: "supplier_payment", refId: entry.id, note: entry.note || (entry.type === "paid" ? "Supplier payment" : "Supplier refund") }, ...d.cashbook] : d.cashbook;
        return { ...d, ledger: [entry, ...d.ledger], cashbook };
      }));
    },
    voidLedger: (id, reason) => {
      const entry = db.ledger.find((l) => l.id === id);
      if (!entry || entry.voided) return;
      if (entry.purchaseId) { say("This entry belongs to a stock purchase. It cannot be voided separately because that would leave stock and supplier records inconsistent."); return; }
      if (!String(reason || "").trim()) { say("A reason is required."); return; }
      return act("Supplier entry voided", () => setDb((d) => {
        const current = d.ledger.find((l) => l.id === id); if (!current || current.voided) return d;
        const original = d.cashbook.find((x) => x.refId === id && x.kind === "supplier_payment" && !x.voided);
        const reversal = original ? [{ id: uid(), date: todayISO(), time: nowTime(), direction: original.direction === "out" ? "in" : "out", amount: original.amount, method: original.method || "Cash", kind: "supplier_entry_void_reversal", refId: id, note: `Correction for voided supplier entry · ${reason.trim()}` }] : [];
        return { ...d, ledger: d.ledger.map((l) => l.id === id ? { ...l, voided: true, voidedAt: new Date().toISOString(), voidReason: reason.trim() } : l), cashbook: [...reversal, ...d.cashbook] };
      }));
    },

    addNote: ({ text, task }) => { setDb((d) => ({ ...d, notes: [{ id: uid(), date: todayISO(), text, task, done: false }, ...d.notes] })); closeSheet(); },
    toggleNote: (id) => setDb((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, done: !n.done } : n)) })),
    delNote: (id) => act("Note deleted", () => setDb((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }))),

    shareReceipt: async (kind, sale) => {
      try {
        let msg;
        if (kind === "text") msg = await shareText(receiptText(receiptModel(sale, s, money)), "Receipt " + sale.no);
        else if (kind === "png") msg = await shareFile(`receipt-${sale.no}.png`, await receiptPNG(receiptModel(sale, s, money)), "image/png", "Receipt " + sale.no);
        else msg = await shareFile(`receipt-${sale.no}${kind === "pdf-a4" ? "-a4" : ""}.pdf`, await receiptPDF(receiptModel(sale, s, pdfMoney), kind === "pdf-a4" ? "a4" : "small"), "application/pdf", "Receipt " + sale.no);
        say(msg);
      } catch (e) { if (!/cancel/i.test(lastErr(e))) say("Couldn't share: " + lastErr(e)); }
    },
    thanks: async () => {
      try { say(await shareFile("thank-you.png", await thankYouPNG(s), "image/png", "Thank you")); } catch (e) { if (!/cancel/i.test(lastErr(e))) say("Couldn't share: " + lastErr(e)); }
    },
    switchBusiness: async (id) => {
      if (!id || id === businessId) return;
      try {
        await saveDb(db, (e) => setToast(`Backup warning: ${e?.message || "check storage"}`), businessId);
        setActiveWorkspace(id); setWorkspaces(readWorkspaces().items); setBusinessId(id);
        setTab("home"); setView(null); setSheet(null); setSell(false); setToast("Business switched");
      } catch (e) { setToast(`Couldn't switch business: ${e?.message || "unknown error"}`); }
    },
    createBusiness: async () => {
      try {
        await saveDb(db, (e) => setToast(`Backup warning: ${e?.message || "check storage"}`), businessId);
        const id = `biz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        upsertWorkspace({ id, name: "New business", createdAt: new Date().toISOString() });
        setActiveWorkspace(id); setWorkspaces(readWorkspaces().items); setBusinessId(id);
        setTab("home"); setView(null); setSheet(null); setSell(false);
      } catch (e) { setToast(`Couldn't create business: ${e?.message || "unknown error"}`); }
    },
    renameWorkspace: (name) => {
      const item = workspaces.find((x) => x.id === businessId);
      if (!item) return;
      const nextName = String(name || "").trim() || "My shop";
      upsertWorkspace({ ...item, name: nextName });
      setWorkspaces(readWorkspaces().items);
      setDb((d) => ({ ...d, settings: { ...d.settings, shop: nextName } }));
    },
    finishSetup: ({ shop, cur, saleTax, sample, bizType }) => {
      const current = workspaces.find((x) => x.id === businessId);
      upsertWorkspace({ ...(current || { id: businessId, createdAt: new Date().toISOString() }), name: shop });
      setWorkspaces(readWorkspaces().items);
      setDb((d) => {
        const cats = [...BUSINESS_TYPES[bizType].cats];
        if (sample) SAMPLES.forEach((x) => { if (!cats.includes(x.cat)) cats.push(x.cat); });
        return {
          ...d,
          settings: { ...d.settings, shop, cur, saleTax, bizType, categories: cats, setupDone: true },
          products: sample && !d.products.length ? SAMPLES.map((x) => ({ id: uid(), photo: "", added: todayISO(), ...x, units: x.units.map((u) => ({ id: uid(), ...u })) })) : d.products,
        };
      });
    },
  };

  /* The phone's back button: close the top-most thing, then step back, and leave the app only from Home. */
  stateRef.current = { sheet, sell, view, tab, menu };
  backRef.current = () => {
    const st = stateRef.current;
    if (st.menu) setMenu(false);
    else if (st.sheet) setSheet(null);
    else if (st.sell) { if (sellBackRef.current) sellBackRef.current(); else setSell(false); }
    else if (st.view) setView(null);
    else if (st.tab !== "home") setTab("home");
    else CapApp.exitApp();
  };
  useEffect(() => {
    if (typeof window !== "undefined" && window.__RL_TEST__) window.__appBack = () => backRef.current();
    if (!native) return undefined;
    const h = CapApp.addListener("backButton", () => backRef.current());
    return () => { Promise.resolve(h).then((x) => x && x.remove && x.remove()); };
  }, []);

  const hasPin = !!s.pinHash;
  const find = (list, id) => list.find((x) => x.id === id);
  const renderSheet = () => {
    if (!sheet) return null;
    switch (sheet.t) {
      case "product": { const p = sheet.id ? find(db.products, sheet.id) : null;
        return <Sheet title={p ? "Edit product" : "New product"} onClose={closeSheet}><ProductForm key={p ? p.id : "new"} db={db} money={money} product={p} onAddCategory={A.addCategory} onSave={(x) => (p ? A.updProduct(p.id, x) : A.addProduct(x))} onDelete={p ? () => A.delProduct(p.id) : null} onRestore={p?.archived ? () => A.restoreProduct(p.id) : null} onReduce={p && !p.archived ? () => setSheet({ t: "reduce", id: p.id }) : null} /></Sheet>; }
      case "reduce": { const p = find(db.products, sheet.id); return p ? <Sheet title="Reduce stock" onClose={closeSheet}><AdjustForm product={p} money={money} onSave={A.reduceStock} /></Sheet> : null; }
      case "receive": return <Sheet title="Receive stock" onClose={closeSheet}><ReceiveForm db={db} money={money} defaultPid={sheet.pid} onSave={A.receiveStock} /></Sheet>;
      case "customer": { const c = sheet.id ? find(db.customers, sheet.id) : null;
        return <Sheet title={c ? "Edit customer" : "Add customer"} onClose={closeSheet}><CustomerForm customer={c} onSave={(x) => (c ? A.updCustomer(c.id, x) : A.addCustomer(x))} /></Sheet>; }
      case "cust": return <CustomerSheet cust={find(db.customers, sheet.id)} db={db} money={money} A={A} onClose={closeSheet} openSheet={setSheet} />;
      case "receipt": return <ReceiptSheet sale={find(db.sales, sheet.id)} money={money} A={A} onClose={closeSheet} openSheet={setSheet} />;
      case "return": { const sl = find(db.sales, sheet.id); return sl ? <Sheet title={"Return items · " + sl.no} onClose={closeSheet}><ReturnForm sale={sl} money={money} onSave={(x) => A.returnItems(sl.id, x)} /></Sheet> : null; }
      case "share": return <ShareSheet sale={sheet.sale} A={A} onClose={closeSheet} />;
      case "import": return <ImportSheet key={sheet.kind} db={db} money={money} kind={sheet.kind} A={A} say={say} onClose={closeSheet} />;
      case "export": return <ExportSheet db={db} what={sheet.what} say={say} onClose={closeSheet} />;
      case "categories": return <CategoriesSheet db={db} A={A} onClose={closeSheet} />;
      case "expense": return <Sheet title="Add expense" onClose={closeSheet}><ExpenseForm onSave={A.addExpense} /></Sheet>;
      case "supplier": return <Sheet title="Add supplier" onClose={closeSheet}><SupplierForm onSave={A.addSupplier} /></Sheet>;
      case "sup": return <SupplierSheet supplier={find(db.suppliers, sheet.id)} db={db} money={money} onClose={closeSheet} A={A} />;
      case "note": return <Sheet title="Add note" onClose={closeSheet}><NoteForm onSave={A.addNote} /></Sheet>;
      default: return null;
    }
  };

  /* Each page shows a ⋮ menu only when it has actions of its own. */
  let menuItems = [];
  if (!view && tab === "home") {
    menuItems = [
      { label: "Performance and reports", Icon: BarChart3, fn: () => goView("perf") },
      { label: "Settings", Icon: Settings, fn: () => goView("settings") },
      { label: "Backup and restore", Icon: ShieldCheck, fn: () => goView("backup") },
    ];
    if (hasPin && unlocked) menuItems.push({ label: "Lock now", Icon: Lock, fn: () => { setUnlocked(false); setMenu(false); } });
  } else if (!view && tab === "products") {
    menuItems = [
      ...(db.products.length ? [{ label: "Receive stock", Icon: Package, fn: () => { setMenu(false); setSheet({ t: "receive" }); } }] : []),
      { label: "Categories", Icon: Tags, fn: () => { setMenu(false); setSheet({ t: "categories" }); } },
      { label: "Import products", Icon: Upload, fn: () => { setMenu(false); setSheet({ t: "import", kind: "products" }); } },
      { label: "Export products", Icon: Download, fn: () => { setMenu(false); setSheet({ t: "export", what: "products" }); } },
    ];
  } else if (!view && tab === "sales") {
    menuItems = [{ label: "Export sales", Icon: Download, fn: () => { setMenu(false); setSheet({ t: "export", what: "sales" }); } }];
  } else if (!view && tab === "customers") {
    menuItems = [
      { label: "Import customers", Icon: Upload, fn: () => { setMenu(false); setSheet({ t: "import", kind: "customers" }); } },
      { label: "Export customers", Icon: Download, fn: () => { setMenu(false); setSheet({ t: "export", what: "customers" }); } },
    ];
  } else if (view === "expenses") {
    menuItems = [
      { label: "Import expenses", Icon: Upload, fn: () => { setMenu(false); setSheet({ t: "import", kind: "expenses" }); } },
      { label: "Export expenses", Icon: Download, fn: () => { setMenu(false); setSheet({ t: "export", what: "expenses" }); } },
    ];
  }

  const title = view ? VIEW_TITLES[view] : TABS.find((t) => t[0] === tab)[1];
  const dateLine = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  if (authState.checking) return <AuthGate checking />;
  if (!authState.configured || !authState.connected) return <AuthGate configured={authState.configured} initialError={authState.error} onAuthenticated={(user) => setAuthState({ checking: false, configured: true, connected: true, user })} />;

  return (
    <div className="app" data-theme={s.theme} data-font={s.font} ref={rootRef}>
      <style>{CSS}</style>
      {!loaded && <p className="empty">Loading…</p>}
      {loaded && !s.setupDone && <Setup onDone={A.finishSetup} />}
      {loaded && s.setupDone && (
        <>
          <header className="top">
            {view && <button className="ico" onClick={() => goView(null)} aria-label="Back"><ChevronLeft size={24} /></button>}
            {!view && s.logo && <img className="hlogo" src={s.logo} alt="" />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 className={view ? "t-sub" : undefined}>{view ? title : s.shop}</h1>
              {!view && <p className="sub">{tab === "home" ? dateLine : title}</p>}
            </div>
            {menuItems.length > 0 && <button className="ico" onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><MoreVertical size={22} /></button>}
            {menu && menuItems.length > 0 && (
              <>
                <div style={{ position: "fixed", inset: 0, zIndex: 14 }} onClick={() => setMenu(false)} />
                <div className="menu" role="menu">
                  {menuItems.map(({ label, Icon, fn }) => <button key={label} onClick={fn}><Icon size={18} /> {label}</button>)}
                </div>
              </>
            )}
          </header>

          <main>
            {!view && tab === "home" && <HomePage db={db} openSell={() => setSell(true)} goTab={goTab} goView={goView} />}
            {!view && tab === "sales" && <SalesPage db={db} money={money} openSheet={setSheet} openSell={() => setSell(true)} />}
            {!view && tab === "products" && <ProductsPage key={tabArg || "all"} db={db} money={money} openSheet={setSheet} startFilter={tabArg} />}
            {!view && tab === "customers" && <CustomersPage db={db} money={money} openSheet={setSheet} />}
            {!view && tab === "more" && <MorePage goView={goView} onCloudAccount={() => setCloudAccountOpen(true)} />}
            {view === "alerts" && <AlertsPage db={db} money={money} />}
            {view === "businesses" && <BusinessesPage items={workspaces} activeId={businessId} onSwitch={A.switchBusiness} onCreate={A.createBusiness} onRename={A.renameWorkspace} />}
            {view === "activity" && <ActivityPage db={db} />}
            {view === "cashbook" && <CashbookPage db={db} money={money} A={A} />}
            {view === "expenses" && <ExpensesPage db={db} money={money} A={A} openSheet={setSheet} />}
            {view === "suppliers" && <SuppliersPage db={db} money={money} openSheet={setSheet} />}
            {view === "notes" && <NotesPage db={db} A={A} openSheet={setSheet} />}
            {view === "settings" && <SettingsPage db={db} A={A} openSheet={setSheet} />}
            {view === "backup" && <BackupPage db={db} A={A} openSheet={setSheet} businessId={businessId} />}
            {view === "perf" && (
              <Gate settings={s} unlocked={unlocked} onUnlock={() => setUnlocked(true)} onReset={() => A.saveSettings({ pinHash: "", recoveryHash: "" }, "PIN removed")} note="Your profit, debts and reports are private.">
                <PerfPage db={db} money={money} hasPin={hasPin} copy={async (t) => { try { await navigator.clipboard.writeText(t); say("Copied"); } catch (e) { say("Copying isn't available here"); } }} onHide={() => { setUnlocked(false); goView(null); }} />
              </Gate>
            )}
          </main>

          <nav className="nav">
            {TABS.map(([k, l, Icon]) => <button key={k} className={!view && tab === k ? "on" : ""} onClick={() => goTab(k)} aria-current={!view && tab === k ? "page" : undefined}><Icon size={22} /><span>{l}</span></button>)}
          </nav>

          {sell && <SellFlow db={db} money={money} onSave={A.saveSale} onClose={() => setSell(false)} registerBack={(fn) => { sellBackRef.current = fn; }} onShare={(sale) => setSheet({ t: "share", sale })} onThanks={A.thanks} onAddProduct={() => { setSell(false); setSheet({ t: "product" }); }} />}
          {renderSheet()}
          {cloudAccountOpen && <CloudAccount businessId={businessId} businessName={s.shop || "My shop"} currency={s.cur || "$"} onClose={() => setCloudAccountOpen(false)} />}
        </>
      )}
      {undo ? <div className="toast" role="status"><span>{undo.msg}</span><button onClick={doUndo}>Undo</button></div> : toast ? <div className="toast" role="status">{toast}</div> : null}
    </div>
  );
}
