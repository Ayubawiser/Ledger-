import { useState } from "react";
import { Package, Users, Wallet, Truck, Receipt, StickyNote, Plus, Search, Settings, ShieldCheck, ChevronRight, Trash2, Share2, AlertTriangle, History } from "lucide-react";
import { Sheet, Field, Empty, Chip, Chips, Badge, Avatar } from "./ui";
import { PayForm } from "./Forms";
import { LEDGER_TYPES, calcSale, owedBy, supplierBalance, groupItems, lineDetail, BUSINESS_TYPES, fmtDay, todayISO, addDays, weekStart, trimNum, num, cashAccountSummary } from "./logic";

export { LEDGER_TYPES };
const daysSince = (iso) => Math.floor((Date.now() - new Date(iso + "T00:00:00").getTime()) / 86400000);
const Search_ = ({ value, onChange, placeholder }) => <div className="search"><Search size={18} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>;

/* ---------- home: nothing here shows money figures ---------- */
export function HomePage({ db, openSell, goTab, goView }) {
  const activeProducts = db.products.filter((p) => !p.archived);
  const low = activeProducts.filter((p) => p.qty <= p.reorder).length;
  const hasData = db.sales.length > 0 || db.products.length > 0;
  const ls = db.settings.lastShared;
  const stale = hasData && (!ls || daysSince(ls) >= 7);
  const tiles = [
    ["Products", Package, "#0F766E", () => goTab("products")], ["Customers", Users, "#2563EB", () => goTab("customers")],
    ["Expenses", Wallet, "#D97706", () => goView("expenses")], ["Suppliers", Truck, "#7C3AED", () => goView("suppliers")],
    ["Receipts", Receipt, "#0891B2", () => goTab("sales")], ["Notes", StickyNote, "#DB2777", () => goView("notes")],
  ];
  return (
    <>
      <button className="hero" onClick={openSell}>
        <span className="hb"><Plus size={30} /></span>
        <span><b>New sale</b><span>Tap products, charge, share the receipt</span></span>
      </button>
      {low > 0 && <button className="nudge warn" onClick={() => goTab("products", "low")}><AlertTriangle size={18} /> {low} {low === 1 ? "product is" : "products are"} running low</button>}
      {stale && <button className="nudge" onClick={() => goView("backup")}><ShieldCheck size={18} /> {ls ? `Last copy sent off this phone: ${daysSince(ls)} days ago` : "You haven't sent a backup copy off this phone yet"}. Tap to back up.</button>}
      <div className="tiles">
        {tiles.map(([n, Icon, c, fn]) => <button key={n} className="tile" style={{ "--t": c }} onClick={fn}><i><Icon size={24} /></i>{n}</button>)}
      </div>
      {!activeProducts.length && <Empty>Start by adding your products under Products, then record your first sale.</Empty>}
    </>
  );
}

/* ---------- sales ---------- */
export function SalesPage({ db, money, openSheet, openSell }) {
  const [f, setF] = useState("today");
  const [q, setQ] = useState("");
  const today = todayISO();
  const ok = (s) => f === "all" || (f === "today" && s.date === today) || (f === "yest" && s.date === addDays(today, -1)) || (f === "week" && weekStart(s.date) === weekStart(today)) || (f === "month" && s.date.slice(0, 7) === today.slice(0, 7));
  const list = db.sales.filter(ok).filter((s) => !q.trim() || (s.no + " " + (s.customerName || "")).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <button className="primary big-btn wide" onClick={openSell}><Plus size={18} /> New sale</button>
      <Chips>{[["today", "Today"], ["yest", "Yesterday"], ["week", "This week"], ["month", "This month"], ["all", "All"]].map(([k, l]) => <Chip key={k} on={f === k} onClick={() => setF(k)}>{l}</Chip>)}</Chips>
      <Search_ value={q} onChange={setQ} placeholder="Search receipts or customers" />
      <p className="muted small">{list.length} {list.length === 1 ? "sale" : "sales"}</p>
      {list.length === 0 ? <Empty>No sales here yet.</Empty> : (
        <div className="card list">{list.map((s) => { const c = calcSale(s); return (
          <button className="row tap" key={s.id} onClick={() => openSheet({ t: "receipt", id: s.id })}>
            <span><b>{s.no}</b><br /><span className="muted small">{s.customerName || "Walk-in"} · {fmtDay(s.date, { month: "short", day: "numeric" })} {s.time}</span></span>
            <span className="right"><b>{money(c.total)}</b>{c.due > 0.004 ? <Badge kind="warn">Owes {money(c.due)}</Badge> : <Badge kind="ok">Paid</Badge>}</span>
          </button>); })}</div>
      )}
    </>
  );
}

export function ReceiptSheet({ sale, money, onClose, A, openSheet }) {
  const [amt, setAmt] = useState("");
  const [method, setMethod] = useState("Cash");
  const [confirm, setConfirm] = useState(false);
  if (!sale) return null;
  const c = calcSale(sale);
  return (
    <Sheet title={sale.no} onClose={onClose}>
      <p className="muted small">{fmtDay(sale.date, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} {sale.time} · {sale.customerName || "Walk-in"} · {sale.method}</p>
      <div className="card list flat">
        {groupItems(sale).map((g) => <div className="row" key={g.pid}><span>{g.name}<br /><span className="muted small">{lineDetail(g, money)}</span></span><span>{money(g.amount)}</span></div>)}
        {c.disc > 0 && <div className="row"><span>Discount</span><span>-{money(c.disc)}</span></div>}
        {c.tax > 0 && <div className="row"><span>Tax ({sale.taxRate}%)</span><span>{money(c.tax)}</span></div>}
        {c.other > 0 && <div className="row"><span>Other</span><span>{money(c.other)}</span></div>}
        <div className="row"><b>Total</b><b>{money(c.total)}</b></div>
        <div className="row"><span>Paid</span><span>{money(c.paid + c.refunded)}</span></div>
        {c.refunded > 0.004 && <div className="row"><span>Refunded</span><span>-{money(c.refunded)}</span></div>}
        {c.due > 0.004 && <div className="row"><b className="neg">Balance due</b><b className="neg">{money(c.due)}</b></div>}
      </div>
      {!sale.voided && c.due > 0.004 && (
        <div className="card form">
          <Field label="Payment received"><input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder={String(c.due)} /></Field>
          <Chips>{["Cash", "Mobile", "Bank"].map((m) => <Chip key={m} on={method === m} onClick={() => setMethod(m)}>{m}</Chip>)}</Chips>
          <div className="split">
            <button className="ghost" onClick={() => { if (Number.isFinite(Number(amt)) && Number(amt) > 0) { A.paySale(sale.id, Math.min(Number(amt), c.due), method); setAmt(""); } }}>Record payment</button>
            <button className="ghost" onClick={() => A.paySale(sale.id, c.due, method)}>Mark paid in full</button>
          </div>
        </div>
      )}
      <button className="primary big-btn" onClick={() => openSheet({ t: "share", sale })}><Share2 size={18} /> Share receipt</button>
      {!sale.voided && groupItems(sale).some((g) => g.parts.some((p) => p.orig - p.returned > 0)) && <button className="ghost" onClick={() => openSheet({ t: "return", id: sale.id })}>Return items</button>}
      {sale.voided ? <div className="card"><b>Voided sale</b><p className="muted small">Reason: {sale.voidReason || "Not provided"}</p></div> : (!confirm ? <button className="danger" onClick={() => setConfirm(true)}>Void this sale</button> : (
        <div className="card form"><p className="small">Only unpaid sales with no returns or deposit usage can be voided. The sale will remain in history and its stock will be restored.</p><div className="split"><button className="danger" onClick={() => { const reason = window.prompt("Why are you voiding this sale?"); if (reason && reason.trim()) A.voidSale(sale.id, reason.trim()); }}>Confirm void</button><button className="ghost" onClick={() => setConfirm(false)}>Keep it</button></div></div>
      ))}
    </Sheet>
  );
}

export function ShareSheet({ sale, A, onClose }) {
  const [busy, setBusy] = useState("");
  const opts = [["png", "Image (best for WhatsApp)"], ["pdf-small", "PDF · small receipt"], ["pdf-a4", "PDF · A4 invoice"], ["text", "Text message"]];
  const go = async (k) => { setBusy(k); await A.shareReceipt(k, sale); setBusy(""); };
  return (
    <Sheet title="Share receipt" onClose={onClose}>
      <div className="card list">
        {opts.map(([k, l]) => <button key={k} className="row tap" disabled={!!busy} onClick={() => go(k)}><span>{l}</span>{busy === k ? <span className="muted small">Preparing…</span> : <ChevronRight size={18} />}</button>)}
      </div>
      <p className="muted small">PDFs use letters and numbers only. For other alphabets or currency symbols, use the image.</p>
    </Sheet>
  );
}

/* ---------- products ---------- */
export function ProductsPage({ db, money, openSheet, startFilter }) {
  const [q, setQ] = useState("");
  const [low, setLow] = useState(startFilter === "low");
  const [catF, setCatF] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const activeProducts = db.products.filter((p) => !p.archived);
  const archivedProducts = db.products.filter((p) => p.archived);
  const visibleProducts = showArchived ? archivedProducts : activeProducts;
  const cats = [...new Set(visibleProducts.map((p) => p.cat).filter(Boolean))];
  const list = visibleProducts.filter((p) => (!low || p.qty <= p.reorder) && (!catF || p.cat === catF) && (p.name + " " + (p.cat || "")).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="split">
        <button className="primary" onClick={() => openSheet({ t: "product" })}><Plus size={18} /> New product</button>
        <button className="ghost" disabled={!activeProducts.length} onClick={() => openSheet({ t: "receive" })}>Receive stock</button>
      </div>
      <Search_ value={q} onChange={setQ} placeholder="Search products" />
      <Chips><Chip on={!showArchived} onClick={() => { setShowArchived(false); setLow(false); }}>Active ({activeProducts.length})</Chip><Chip on={showArchived} onClick={() => { setShowArchived(true); setLow(false); }}>Archived ({archivedProducts.length})</Chip></Chips>
      {!showArchived && <Chips><Chip on={!low} onClick={() => setLow(false)}>All active</Chip><Chip on={low} onClick={() => setLow(true)}>Running low</Chip></Chips>}
      {cats.length > 0 && <Chips><Chip on={!catF} onClick={() => setCatF("")}>Any category</Chip>{cats.map((c) => <Chip key={c} on={catF === c} onClick={() => setCatF(c)}>{c}</Chip>)}</Chips>}
      {list.length === 0 ? <Empty>{visibleProducts.length ? "No products match." : showArchived ? "No archived products." : "No active products yet. Add what you sell, with its cost and prices."}</Empty> : (
        <div className="card list">{list.map((p) => (
          <button className="row tap" key={p.id} onClick={() => openSheet({ t: "product", id: p.id })}>
            <span className="lead"><Avatar p={p} /><span><b>{p.name}</b>{p.archived && <span className="muted small"> · Archived</span>}<br /><span className="muted small">{money(p.units[0].price)} per {p.units[0].name}{p.units.length > 1 ? ` · ${p.units.length - 1} more ${p.units.length === 2 ? "unit" : "units"}` : ""}</span></span></span>
            <span className="right"><b className={p.qty <= p.reorder ? "neg" : ""}>{trimNum(p.qty)}</b><span className="muted small">{p.units[0].name}</span></span>
          </button>))}</div>
      )}
    </>
  );
}

/* ---------- customers ---------- */
export function CustomersPage({ db, money, openSheet }) {
  const [q, setQ] = useState("");
  const list = db.customers.filter((c) => (c.name + " " + (c.phone || "")).toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <button className="primary big-btn wide" onClick={() => openSheet({ t: "customer" })}><Plus size={18} /> Add customer</button>
      <Search_ value={q} onChange={setQ} placeholder="Search customers" />
      {list.length === 0 ? <Empty>{db.customers.length ? "No customers match." : "No customers yet. Add one here, or while recording a sale."}</Empty> : (
        <div className="card list">{list.map((c) => { const owed = owedBy(db.sales, c.id); return (
          <button className="row tap" key={c.id} onClick={() => openSheet({ t: "cust", id: c.id })}>
            <span><b>{c.name}</b><br /><span className="muted small">{c.phone || "No phone"}</span></span>
            {owed > 0.004 ? <Badge kind="warn">Owes {money(owed)}</Badge> : (c.deposit || 0) > 0.004 ? <Badge kind="ok">Deposit {money(c.deposit)}</Badge> : <Badge>Settled</Badge>}
          </button>); })}</div>
      )}
    </>
  );
}

export function CustomerSheet({ cust, db, money, A, onClose, openSheet }) {
  const [paying, setPaying] = useState(false);
  if (!cust) return null;
  const owed = owedBy(db.sales, cust.id);
  const sales = db.sales.filter((s) => s.cid === cust.id);
  const pays = db.custLedger.filter((l) => l.cid === cust.id);
  return (
    <Sheet title={cust.name} onClose={onClose}>
      <div className="grid2">
        <div className="card"><p className="muted small">Owes you</p><p className={"amt " + (owed > 0.004 ? "neg" : "")}>{money(owed)}</p></div>
        <div className="card"><p className="muted small">Deposit held</p><p className="amt">{money(cust.deposit || 0)}</p></div>
      </div>
      {cust.phone && <p className="muted small">Phone {cust.phone}</p>}
      {paying ? <div className="card"><PayForm owed={owed} deposit={cust.deposit || 0} money={money} onSave={(p) => { A.receivePayment(cust.id, p); setPaying(false); }} /></div> : (
        <div className="split"><button className="primary" onClick={() => setPaying(true)}>Receive payment</button><button className="ghost" disabled={owed <= 0.004} onClick={() => A.remind(cust, owed)}>Send reminder</button></div>
      )}
      <button className="ghost" onClick={() => openSheet({ t: "customer", id: cust.id })}>Edit details</button>
      <h2>Sales</h2>
      {sales.length === 0 ? <Empty>No sales yet.</Empty> : <div className="card list flat">{sales.map((s) => { const c = calcSale(s); return (
        <button className="row tap" key={s.id} onClick={() => openSheet({ t: "receipt", id: s.id })}><span><b>{s.no}</b><br /><span className="muted small">{fmtDay(s.date, { month: "short", day: "numeric" })}</span></span><span className="right"><b>{money(c.total)}</b>{c.due > 0.004 ? <Badge kind="warn">Owes {money(c.due)}</Badge> : <Badge kind="ok">Paid</Badge>}</span></button>); })}</div>}
      {pays.length > 0 && <><h2>Customer account movements</h2><div className="card list flat">{pays.map((l) => <div className="row" key={l.id}><span>{fmtDay(l.date, { month: "short", day: "numeric" })} · {l.method}<br /><span className="muted small">{l.note}</span>{["sale_payment", "customer_payment"].includes(l.kind) && !l.reversedBy && <><br /><button className="link" onClick={() => { const reason = window.prompt("Reason for reversing this payment. The money will be recorded as paid back to the customer."); if (reason && reason.trim()) A.reverseCustomerPayment(l.id, reason.trim()); }}>Reverse payment</button></>}</span><span className="right"><b className={l.amount < 0 ? "neg" : "pos"}>{money(Math.abs(l.amount))}{l.amount < 0 ? " · out" : ""}</b>{l.reversedBy && <span className="muted small">Reversed</span>}</span></div>)}</div></>}
    </Sheet>
  );
}

/* ---------- more ---------- */
export function MorePage({ goView, onCloudAccount }) {
  const items = [
    ["alerts", "Business alerts", AlertTriangle], ["businesses", "Businesses", Users],
    ["activity", "Activity history", History], ["cashbook", "Money movements", Wallet], ["expenses", "Expenses", Wallet], ["suppliers", "Suppliers and what you owe", Truck], ["notes", "Notes and tasks", StickyNote],
    ["settings", "Settings", Settings], ["backup", "Backup and restore", ShieldCheck],
  ];
  return <div className="card list"><button className="row tap" onClick={onCloudAccount}><span className="lead"><ShieldCheck size={20} /> Cloud account</span><ChevronRight size={18} /></button>{items.map(([k, l, Icon]) => <button key={k} className="row tap" onClick={() => goView(k)}><span className="lead"><Icon size={20} /> {l}</span><ChevronRight size={18} /></button>)}</div>;
}



export function AlertsPage({ db, money }) {
  const low = (db.products || []).filter((p) => !p.archived && Number(p.qty || 0) <= Number(p.reorder || 0));
  const owing = (db.customers || []).map((c) => ({ ...c, due: owedBy(db.sales || [], c.id) })).filter((c) => c.due > 0.004).sort((a, b) => b.due - a.due);
  const supplierDues = (db.suppliers || []).map((s) => ({ ...s, balance: supplierBalance(db.ledger || [], s.id, LEDGER_TYPES) })).filter((s) => s.balance > 0.004).sort((a, b) => b.balance - a.balance);
  return (
    <>
      <p className="muted small">A local checklist of stock and account items that may need attention. Review each record before taking action.</p>
      <h2>Low stock · {low.length}</h2>
      {low.length ? <div className="card list">{low.map((p) => <div className="row" key={p.id}><span><b>{p.name}</b><br /><span className="muted small">Reorder level {p.reorder}</span></span><Badge kind="warn">{p.qty} left</Badge></div>)}</div> : <Empty>No products are below their reorder levels.</Empty>}
      <h2>Customer balances · {owing.length}</h2>
      {owing.length ? <div className="card list">{owing.map((c) => <div className="row" key={c.id}><span><b>{c.name}</b><br /><span className="muted small">Outstanding customer balance</span></span><b>{money(c.due)}</b></div>)}</div> : <Empty>No outstanding customer balances.</Empty>}
      <h2>Supplier balances · {supplierDues.length}</h2>
      {supplierDues.length ? <div className="card list">{supplierDues.map((s) => <div className="row" key={s.id}><span><b>{s.name}</b><br /><span className="muted small">Amount payable</span></span><b>{money(s.balance)}</b></div>)}</div> : <Empty>No outstanding supplier balances.</Empty>}
    </>
  );
}

export function BusinessesPage({ items, activeId, onSwitch, onCreate, onRename }) {
  const active = items.find((x) => x.id === activeId);
  const [name, setName] = useState(active?.name || "My shop");
  return (
    <>
      <p className="muted small">Manage separate businesses on this device. Each business has its own products, sales, customers, suppliers and reports. Switching does not merge records.</p>
      <div className="card form">
        <h2>Current business</h2>
        <Field label="Business name"><input value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <button className="primary" onClick={() => onRename(name)}>Save business name</button>
      </div>
      <h2>Your businesses</h2>
      <div className="card list">
        {items.map((item) => <div className="row" key={item.id}>
          <span><b>{item.name}</b><br /><span className="muted small">{item.id === activeId ? "Currently open" : "Stored separately on this device"}</span></span>
          {item.id === activeId ? <Badge kind="ok">Active</Badge> : <button className="ghost" onClick={() => onSwitch(item.id)}>Switch</button>}
        </div>)}
      </div>
      <button className="primary big-btn wide" onClick={onCreate}>＋ Add another business</button>
      <p className="muted small">This is local multi-business support. It does not yet create cloud accounts, invite remote staff or sync between phones.</p>
    </>
  );
}

/* ---------- activity history ---------- */
export function ActivityPage({ db }) {
  const entries = db.activity || [];
  return entries.length === 0 ? <Empty>No activity recorded yet. Important changes will appear here as you use the app.</Empty> : (
    <>
      <p className="muted small">Recent business actions on this device. Up to 500 entries are kept.</p>
      <div className="card list">{entries.map((entry) => (
        <div className="row" key={entry.id}>
          <span><b>{entry.title}</b>{entry.detail ? <><br /><span className="muted small">{entry.detail}</span></> : null}<br /><span className="muted small">{entry.date || ""} {entry.time || ""}</span></span>
        </div>
      ))}</div>
    </>
  );
}

/* ---------- cashbook ---------- */
export function CashbookPage({ db, money, A }) {
  const entries = (db.cashbook || []).slice().sort((a, b) => `${b.date || ""} ${b.time || ""}`.localeCompare(`${a.date || ""} ${a.time || ""}`));
  const incoming = entries.filter((e) => e.direction === "in").reduce((a, e) => a + Number(e.amount || 0), 0);
  const outgoing = entries.filter((e) => e.direction === "out").reduce((a, e) => a + Number(e.amount || 0), 0);
  const methods = [...new Set(["Cash", "Bank", "Mobile", ...entries.map((e) => e.method || "Cash")])].sort();
  const [account, setAccount] = useState("Cash");
  const [opening, setOpening] = useState("");
  const [openingDate, setOpeningDate] = useState(todayISO());
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const accountRows = entries.filter((e) => (e.method || "Cash") === account);
  const accountSummary = cashAccountSummary(entries, account);
  const expected = accountSummary.balance;
  const hasOpening = accountRows.some((e) => e.kind === "opening_balance");
  const purchases = (db.purchases || []).filter((p) => !p.voided).slice(0, 100);
  return (
    <>
      <p className="muted small">Balances are calculated from recorded movements. Older transactions are not reconstructed automatically; enter a verified opening balance for each account.</p>
      <div className="grid2">
        <div className="card"><p className="muted small">Money received</p><p className="amt pos">{money(incoming)}</p></div>
        <div className="card"><p className="muted small">Money paid</p><p className="amt neg">{money(outgoing)}</p></div>
      </div>
      <div className="card"><p className="muted small">Net recorded movement (all accounts)</p><p className="amt">{money(incoming - outgoing)}</p></div>
      <h2>Account balance and reconciliation</h2>
      <div className="card form">
        <Field label="Account"><select value={account} onChange={(e) => setAccount(e.target.value)}>{methods.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <div className="row"><span>Calculated balance</span><b>{money(expected)}</b></div>
        {!hasOpening && <><p className="muted small">Set the verified balance at the date you begin tracking this account. Movements before that date are not added again.</p><Field label="Opening balance"><input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0.00" /></Field><Field label="Opening date"><input type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} /></Field><button className="primary" onClick={() => { A.setOpeningBalance({ method: account, amount: opening, date: openingDate }); setOpening(""); }}>Save opening balance</button></>}
        <hr />
        <Field label="Actual counted balance"><input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder="Count cash / check bank" /></Field>
        <Field label="Reason for difference"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the difference" /></Field>
        <button className="primary" onClick={() => { A.reconcileCash({ method: account, counted, reason }); setCounted(""); setReason(""); }}>Reconcile account</button>
      </div>
      <h2>Balances by account</h2>
      <div className="card list flat">{methods.map((method) => { const bal = cashAccountSummary(entries, method).balance; return <div className="row" key={method}><b>{method}</b><b>{money(bal)}</b></div>; })}</div>
      <h2>Stock purchases</h2>
      {!purchases.length ? <p className="muted small">No active stock purchases.</p> : <div className="card list">{purchases.map((p) => <div className="row" key={p.id}><span><b>{p.name}</b><br /><span className="muted small">{p.qty} {p.unit} · {p.date} · {money(p.total || 0)}</span></span><button className="link" onClick={() => { const r = window.prompt("Reason for returning this entire purchase to the supplier. The full quantity must still be in stock."); if (r && r.trim()) A.returnPurchase(p.id, r.trim()); }}>Return purchase</button></div>)}</div>}
      <h2>Recent money movements</h2>
      {!entries.length ? <Empty>Money movements will appear here as you record sales, payments, refunds, purchases and expenses.</Empty> : (
        <div className="card list">{entries.slice(0, 300).map((e) => <div className="row" key={e.id}>
          <span><b>{e.note || e.kind || "Movement"}</b><br /><span className="muted small">{e.date || ""} {e.time || ""} · {e.method || "Cash"}</span></span>
          <b className={e.direction === "in" ? "pos" : "neg"}>{e.direction === "in" ? "+" : "−"}{money(e.amount)}</b>
        </div>)}</div>
      )}
    </>
  );
}

/* ---------- expenses ---------- */
export function ExpensesPage({ db, money, A, openSheet }) {
  return (
    <>
      <button className="primary big-btn wide" onClick={() => openSheet({ t: "expense" })}><Plus size={18} /> Add expense</button>
      {db.expenses.length === 0 ? <Empty>No expenses yet. Record rent, wages, utilities and anything else you pay to run the shop.</Empty> : (
        <div className="card list">{db.expenses.map((e) => (
          <div className="row" key={e.id}>
            <span><b>{e.category}</b><br /><span className="muted small">{fmtDay(e.date, { month: "short", day: "numeric" })}{e.note ? " · " + e.note : ""}</span></span>
            <span className="right"><b>{money(e.amount)}</b>{e.voided ? <span className="muted small">Voided</span> : <button className="link" onClick={() => { const reason = window.prompt("Why are you voiding this expense? This will remain in the records."); if (reason && reason.trim()) A.voidExpense(e.id, reason.trim()); }}>Void</button>}</span>{e.voided && <span className="muted small">Reason: {e.voidReason || "Not provided"}</span>}
          </div>))}</div>
      )}
    </>
  );
}

/* ---------- suppliers ---------- */
export function SuppliersPage({ db, money, openSheet }) {
  const list = db.suppliers.map((s) => ({ ...s, bal: supplierBalance(db.ledger, s.id, LEDGER_TYPES) }));
  return (
    <>
      <button className="primary big-btn wide" onClick={() => openSheet({ t: "supplier" })}><Plus size={18} /> Add supplier</button>
      {list.length === 0 ? <Empty>No suppliers yet. Add one to track what you owe them or what they owe you.</Empty> : (
        <div className="card list">{list.map((s) => (
          <button className="row tap" key={s.id} onClick={() => openSheet({ t: "sup", id: s.id })}>
            <span><b>{s.name}</b><br /><span className="muted small">{s.phone}</span></span>
            {s.bal > 0.004 ? <Badge kind="warn">You owe {money(s.bal)}</Badge> : s.bal < -0.004 ? <Badge kind="ok">Owes you {money(-s.bal)}</Badge> : <Badge>Settled</Badge>}
          </button>))}</div>
      )}
    </>
  );
}

export function SupplierSheet({ supplier, db, money, onClose, A }) {
  const [type, setType] = useState("paid");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState("Cash");
  if (!supplier) return null;
  const entries = db.ledger.filter((l) => l.sid === supplier.id);
  const bal = supplierBalance(db.ledger, supplier.id, LEDGER_TYPES);
  return (
    <Sheet title={supplier.name} onClose={onClose}>
      <div className="card"><p className="muted small">Balance</p><p className={"amt " + (bal > 0.004 ? "neg" : bal < -0.004 ? "pos" : "")}>{bal > 0.004 ? `You owe ${money(bal)}` : bal < -0.004 ? `They owe you ${money(-bal)}` : "Settled"}</p></div>
      <div className="form">
        <Field label="New entry"><select value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(LEDGER_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
        <p className="muted small">{LEDGER_TYPES[type].hint}</p>
        <div className="split"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" aria-label="Amount" /><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" aria-label="Note" /></div>
        {(type === "paid" || type === "repaid") && <Field label="Payment method"><select value={method} onChange={(e) => setMethod(e.target.value)}><option>Cash</option><option>Mobile</option><option>Bank</option></select></Field>}
        <button className="primary" onClick={() => { if (Number.isFinite(Number(amount)) && Number(amount) > 0) { A.addLedger({ sid: supplier.id, date: todayISO(), type, amount: Number(amount), method, note: note.trim() }); setAmount(""); setNote(""); } }}>Save entry</button>
      </div>
      {entries.length === 0 ? <Empty>No entries yet.</Empty> : (
        <div className="card list flat">{entries.map((l) => (
          <div className="row" key={l.id}>
            <span><b>{LEDGER_TYPES[l.type].label}</b><br /><span className="muted small">{fmtDay(l.date, { month: "short", day: "numeric" })}{l.note ? " · " + l.note : ""}</span></span>
            <span className="right"><b className={LEDGER_TYPES[l.type].sign > 0 ? "neg" : "pos"}>{money(l.amount)}</b>{l.voided ? <span className="muted small">Voided</span> : <button className="link" onClick={() => { const reason = window.prompt("Why are you voiding this supplier entry? This will remain in the records."); if (reason && reason.trim()) A.voidLedger(l.id, reason.trim()); }}>Void</button>}</span>{l.voided && <span className="muted small">Reason: {l.voidReason || "Not provided"}</span>}
          </div>))}</div>
      )}
    </Sheet>
  );
}

/* ---------- notes ---------- */
export function NotesPage({ db, A, openSheet }) {
  return (
    <>
      <button className="primary big-btn wide" onClick={() => openSheet({ t: "note" })}><Plus size={18} /> Add note or task</button>
      {db.notes.length === 0 ? <Empty>No notes yet. Use them for reminders like "call the supplier" or prices to check.</Empty> : (
        <div className="card list">{db.notes.map((n) => (
          <div className="row" key={n.id}>
            <span className="lead">{n.task && <input type="checkbox" style={{ width: "auto" }} checked={!!n.done} onChange={() => A.toggleNote(n.id)} aria-label="Done" />}<span style={n.done ? { textDecoration: "line-through", opacity: 0.6 } : null}>{n.text}<br /><span className="muted small">{fmtDay(n.date, { month: "short", day: "numeric" })}</span></span></span>
            <button className="ico" onClick={() => A.delNote(n.id)} aria-label="Delete note"><Trash2 size={18} /></button>
          </div>))}</div>
      )}
    </>
  );
}

/* ---------- categories ---------- */
export function CategoriesSheet({ db, A, onClose }) {
  const cats = db.settings.categories || [];
  const [name, setName] = useState("");
  const [edit, setEdit] = useState(null);
  const [val, setVal] = useState("");
  const count = (c) => db.products.filter((p) => p.cat === c).length;
  const type = BUSINESS_TYPES[db.settings.bizType];
  const sugg = type ? type.cats.filter((c) => !cats.includes(c)) : [];
  return (
    <Sheet title="Categories" onClose={onClose}>
      <div className="split">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category" onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { A.addCategory(name.trim()); setName(""); } }} />
        <button className="primary" style={{ flex: "none" }} onClick={() => { if (name.trim()) { A.addCategory(name.trim()); setName(""); } }}>Add</button>
      </div>
      {cats.length === 0 ? <Empty>No categories yet. Add your own{sugg.length ? " or use the suggestions below" : ""}.</Empty> : (
        <div className="card list">{cats.map((c) => (
          <div className="row" key={c}>
            {edit === c ? (
              <>
                <input value={val} onChange={(e) => setVal(e.target.value)} aria-label={`Rename ${c}`} />
                <button className="ghost" style={{ flex: "none" }} onClick={() => { if (val.trim()) A.renameCategory(c, val.trim()); setEdit(null); }}>Save</button>
              </>
            ) : (
              <>
                <span><b>{c}</b><br /><span className="muted small">{count(c)} {count(c) === 1 ? "product" : "products"}</span></span>
                <span className="split" style={{ flex: "none", gap: 14 }}>
                  <button className="link" onClick={() => { setEdit(c); setVal(c); }}>Rename</button>
                  <button className="link" onClick={() => A.deleteCategory(c)}>Delete</button>
                </span>
              </>
            )}
          </div>))}</div>
      )}
      {sugg.length > 0 && (
        <>
          <h2>Suggested for {type.label}</h2>
          <Chips>{sugg.map((c) => <Chip key={c} onClick={() => A.addCategory(c)}>+ {c}</Chip>)}</Chips>
        </>
      )}
      <p className="muted small">Renaming updates every product in it. Deleting moves its products to "no category".</p>
    </Sheet>
  );
}
