import { useState } from "react";
import { X, ChevronLeft } from "lucide-react";
import { verifyPin } from "./logic";

export function Sheet({ title, onClose, children, full, back }) {
  return (
    <div className="ov" onClick={onClose}>
      <div className={"sheet" + (full ? " full" : "")} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="sh-h"><h3>{title}</h3><button className="ico" onClick={onClose} aria-label={back ? "Back" : "Close"}>{back ? <ChevronLeft size={22} /> : <X size={20} />}</button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, children, hint }) => <label className="fld"><span>{label}</span>{children}{hint && <em className="hint">{hint}</em>}</label>;
export const Empty = ({ children }) => <p className="empty">{children}</p>;
export const Chip = ({ on, onClick, children }) => <button type="button" className={"chip" + (on ? " on" : "")} onClick={onClick}>{children}</button>;
export const Chips = ({ children }) => <div className="chips">{children}</div>;
export const Badge = ({ kind, children }) => <span className={"badge " + (kind || "")}>{children}</span>;

const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
export function Avatar({ p, size = 44 }) {
  const st = { width: size, height: size, fontSize: size * 0.42 };
  if (p.photo) return <img className="av" src={p.photo} alt="" style={st} />;
  return <span className="av" style={{ ...st, background: `hsl(${hue(p.name)} 55% 88%)`, color: `hsl(${hue(p.name)} 45% 28%)` }}>{(p.name || "?").trim().charAt(0).toUpperCase()}</span>;
}

/* PIN recovery uses a separate one-time recovery code, never the public business name. */
export function PinPad({ settings, onOk, onReset, note }) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const [forgot, setForgot] = useState(false);
  const [code, setCode] = useState("");
  const go = async () => {
    if (await verifyPin(pin, settings.pinHash)) { setPin(""); setErr(""); onOk(); }
    else { setErr("That PIN isn't right."); setPin(""); }
  };
  const reset = async () => {
    if (!settings.recoveryHash) { setErr("No recovery code is set. Restore access using your saved backup or contact support."); return; }
    if (await verifyPin(code.trim().toUpperCase(), settings.recoveryHash)) { setCode(""); setErr(""); onReset(); }
    else { setErr("That recovery code isn't correct."); setCode(""); }
  };
  return (
    <div className="card form pin">
      <h3>{forgot ? "Recover PIN" : "Enter your PIN"}</h3>
      <p className="muted small">{note || "These numbers are private."}</p>
      {!forgot ? (
        <>
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => e.key === "Enter" && go()} placeholder="PIN" aria-label="PIN" className="pinin" />
          {err && <p className="err" role="alert">{err}</p>}
          <button className="primary" onClick={go} disabled={pin.length < 4}>Unlock</button>
          <button className="link" onClick={() => { setForgot(true); setErr(""); }}>Forgot PIN?</button>
        </>
      ) : (
        <>
          <p className="small">Enter the recovery code you saved when you created your PIN. It is different from your business name.</p>
          <input value={code} autoComplete="off" onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Recovery code" aria-label="Recovery code" />
          {err && <p className="err" role="alert">{err}</p>}
          <button className="primary" onClick={reset} disabled={!code.trim()}>Reset PIN</button>
          <button className="link" onClick={() => { setForgot(false); setErr(""); }}>Back</button>
        </>
      )}
    </div>
  );
}

export function Gate({ settings, unlocked, onUnlock, onReset, children, note }) {
  if (!settings.pinHash || unlocked) return <>{children}</>;
  return <PinPad settings={settings} onOk={onUnlock} onReset={onReset} note={note} />;
}

const LIGHT = "--bg:#F5F7FB;--card:#FFFFFF;--ink:#14243D;--muted:#64748B;--line:#E5EAF2;--pri:#3478F6;--onpri:#FFFFFF;--soft:#EAF1FF;--in:#16845B;--out:#C2413A;--warn:#FFF3E6;--ok:#E8F7EF;--shadow:0 1px 2px rgba(20,36,61,.04),0 8px 24px rgba(20,36,61,.055);";
const DARK = "--bg:#0B1424;--card:#121F33;--ink:#EDF3FC;--muted:#9AAAC0;--line:#26364D;--pri:#6B9BFF;--onpri:#08172D;--soft:#1B3152;--in:#53D6A0;--out:#FF8E83;--warn:#392D24;--ok:#173A32;--shadow:0 1px 2px rgba(0,0,0,.35);";

export const CSS = `
.app{${LIGHT}font-family:Inter,"Avenir Next","Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--ink);min-height:100vh;max-width:560px;margin:0 auto;font-size:15px;line-height:1.48;font-variant-numeric:tabular-nums;padding-bottom:calc(84px + env(safe-area-inset-bottom))}
.app[data-font="s"]{font-size:14px}.app[data-font="l"]{font-size:18px}
.app[data-theme="dark"]{${DARK}}
@media (prefers-color-scheme:dark){.app[data-theme="auto"]{${DARK}}}
.app *{box-sizing:border-box}
.app p{margin:0}.app h1,.app h2,.app h3{margin:0}
.muted{color:var(--muted)}.small{font-size:.82em}.pos{color:var(--in)}.neg{color:var(--out)}.hint{font-size:.8em;color:var(--muted);font-style:normal}
.top{display:flex;align-items:center;gap:10px;padding:calc(17px + env(safe-area-inset-top)) 18px 12px;position:relative;background:var(--bg)}
.top h1{font-size:1.32em;font-weight:760;letter-spacing:-.035em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.top .sub{font-size:.8em;color:var(--muted)}
.top h1.t-sub{font-size:1.2em}
.ico{background:none;border:0;color:var(--ink);padding:8px;border-radius:12px;display:inline-flex;cursor:pointer}
.ico:hover{background:var(--soft)}
.menu{position:absolute;right:12px;top:calc(56px + env(safe-area-inset-top));background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);padding:6px;z-index:15;min-width:230px}
.menu button{display:flex;gap:10px;align-items:center;width:100%;text-align:left;background:none;border:0;color:var(--ink);padding:11px 12px;border-radius:10px;font:inherit;cursor:pointer}
.menu button:hover{background:var(--soft)}
main{padding:8px 18px 12px;display:flex;flex-direction:column;gap:16px}
h2{font-size:1.02em;font-weight:700}h3{font-size:1.1em;font-weight:700}
.hero{display:flex;align-items:center;gap:14px;width:100%;border:0;border-radius:20px;padding:20px;color:#FFFFFF;background:linear-gradient(135deg,#142B4B,#203E68);box-shadow:var(--shadow);cursor:pointer;text-align:left;font:inherit}
.hero .hb{background:rgba(255,255,255,.2);border-radius:16px;padding:12px;display:flex}
.hero b{font-size:1.25em;display:block}.hero span{opacity:.85;font-size:.88em}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px 6px 12px;display:flex;flex-direction:column;align-items:center;gap:8px;color:var(--ink);font:inherit;font-size:.92em;font-weight:600;cursor:pointer;box-shadow:var(--shadow)}
.tile i{width:46px;height:46px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--t) 15%,transparent);color:var(--t)}
.nudge{display:flex;align-items:center;gap:10px;background:var(--soft);border-radius:14px;padding:11px 14px;font-size:.9em;border:0;width:100%;text-align:left;color:var(--ink);font-family:inherit;cursor:pointer}
.nudge.warn{background:var(--warn)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;box-shadow:var(--shadow)}
.card.list{padding:0;overflow:hidden}.card.flat{box-shadow:none}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.amt{font-size:1.3em;font-weight:700;margin-top:2px}
.row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:inherit;font:inherit}
.card:not(.list)>.row{padding:8px 0}
.row:last-child{border-bottom:0}
.row .lead{display:flex;align-items:center;gap:12px;min-width:0}.row .lead>span{min-width:0}
.right{display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex:none}
.tap{cursor:pointer}.tap:hover{background:var(--soft)}
.row.sel{background:var(--soft)}
.badge{font-size:.75em;padding:2px 9px;border-radius:99px;background:var(--line);white-space:nowrap;font-weight:600}.badge.warn{background:var(--warn);color:var(--out)}.badge.ok{background:var(--ok);color:var(--in)}
.av{border-radius:14px;display:inline-flex;align-items:center;justify-content:center;font-weight:700;object-fit:cover;flex:none}
.empty{padding:22px 8px;color:var(--muted);text-align:center}
button{font:inherit;cursor:pointer}
.primary,.ghost,.danger{border-radius:14px;padding:13px 16px;font-weight:650;border:1px solid transparent;display:inline-flex;align-items:center;justify-content:center;gap:7px}
.primary{background:var(--pri);color:var(--onpri);box-shadow:0 5px 14px color-mix(in srgb,var(--pri) 18%,transparent)}.primary:disabled{opacity:.45}
.ghost{background:transparent;border-color:var(--line);color:var(--ink)}.ghost:disabled{opacity:.45}
.danger{background:transparent;border-color:var(--out);color:var(--out)}
.wide{width:100%}.big-btn{padding:16px 18px;font-size:1.05em}
.link{background:none;border:0;color:var(--muted);text-decoration:underline;padding:4px 0;font-size:.9em;text-align:center}
.split{display:flex;gap:10px}.split>*{flex:1;min-width:0}.between{justify-content:space-between;align-items:center}.between>*{flex:none}
.form{display:flex;flex-direction:column;gap:11px}
.fld{display:flex;flex-direction:column;gap:5px;font-size:.84em;color:var(--muted);font-weight:600}
input,select,textarea{font:inherit;font-size:1rem;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:12px;padding:11px 12px;width:100%;min-width:0}
textarea{min-height:90px;resize:vertical}
input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible{outline:2px solid var(--pri);outline-offset:2px}
.pinin{text-align:center;font-size:1.6em;letter-spacing:.4em}
.err{color:var(--out);font-size:.9em}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:8px 14px;font-size:.88em;font-weight:600}
.chip.on{background:var(--pri);color:var(--onpri);border-color:var(--pri)}
.seg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:3px;gap:3px}
.seg button{border:0;background:none;color:var(--muted);padding:9px 0;border-radius:11px;font-weight:650}.seg .on{background:var(--pri);color:var(--onpri)}
.search{position:relative}.search input{padding-left:38px}.search svg{position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--muted)}
.pgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.pcard{position:relative;display:flex;flex-direction:column;gap:8px;text-align:left;background:var(--card);border:1px solid var(--line);border-radius:16px;padding:10px;color:var(--ink);box-shadow:var(--shadow)}
.pcard:disabled{opacity:.5}.pcard .nm{font-weight:650;line-height:1.2}.pcard .pr{color:var(--pri);font-weight:700}
.pcard .qty{position:absolute;top:8px;right:8px;background:var(--pri);color:var(--onpri);border-radius:99px;min-width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:.85em;padding:0 7px}
.pcard .ph{width:100%;aspect-ratio:4/3;border-radius:12px}
.cartbar{position:sticky;bottom:calc(12px + env(safe-area-inset-bottom));margin-top:auto}
.line{display:flex;flex-direction:column;gap:9px;padding:12px 14px;border-bottom:1px solid var(--line)}
.line:last-child{border-bottom:0}
.step{display:flex;align-items:center;gap:6px}.step button{width:38px;height:38px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:1.2em;display:flex;align-items:center;justify-content:center}
.step input{width:70px;text-align:center}
.sum{border-top:1px solid var(--line);padding-top:4px}.sum .row{padding:6px 0;border:0}
.done{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:10px 0}
.done .ok{width:84px;height:84px;border-radius:99px;background:var(--ok);color:var(--in);display:flex;align-items:center;justify-content:center}
.done .tot{font-size:2.2em;font-weight:750}
.nav{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:560px;display:grid;grid-template-columns:repeat(5,1fr);background:color-mix(in srgb,var(--card) 94%,transparent);backdrop-filter:blur(18px);border-top:1px solid var(--line);padding:8px 5px calc(8px + env(safe-area-inset-bottom));z-index:10}
.nav button{background:none;border:0;color:var(--muted);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:.7em;padding:6px 0;font-weight:650;min-height:48px;transition:color .16s ease,transform .16s ease}.nav button svg{stroke-width:2.1}.nav .on{color:var(--pri)}.nav .on svg{filter:drop-shadow(0 2px 5px color-mix(in srgb,var(--pri) 25%,transparent))}
.ov{position:fixed;inset:0;background:rgba(8,16,18,.55);display:flex;align-items:flex-end;justify-content:center;z-index:20}
.sheet{background:var(--bg);color:var(--ink);width:100%;max-width:560px;max-height:92vh;overflow:auto;border-radius:22px 22px 0 0;padding:14px 16px calc(24px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:13px}
.sheet.full{height:100%;max-height:100%;border-radius:0}
.sh-h{display:flex;justify-content:space-between;align-items:center}
.toast{position:fixed;bottom:calc(92px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);background:var(--ink);color:var(--bg);padding:9px 16px;border-radius:99px;font-size:.9em;z-index:40;max-width:90%}
.prow{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:9px;box-shadow:var(--shadow)}
.addrow{display:grid;grid-template-columns:78px 1fr auto;gap:8px;align-items:center}
.block{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px;box-shadow:var(--shadow)}
.brow{position:relative;border-radius:12px;overflow:hidden;background:var(--card);border:1px solid var(--line)}
.bfill{position:absolute;top:0;bottom:0;left:0;opacity:.17}
.bcontent{position:relative;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px}
.qp{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:end}.qp .fld{min-width:0}
.part{background:var(--soft);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px}
.sugg{border:1px dashed var(--pri);background:transparent;color:var(--ink);border-radius:12px;padding:10px 12px;text-align:left;font-size:.88em}
.hlogo{width:38px;height:38px;border-radius:11px;object-fit:contain;background:#fff;border:1px solid var(--line);flex:none}
.logo-prev{width:72px;height:72px;border-radius:14px;object-fit:contain;background:#fff;border:1px solid var(--line);display:flex;align-items:center;justify-content:center;font-size:.75em;color:var(--muted)}
.toast{display:flex;align-items:center;gap:14px}
.toast button{background:none;border:0;color:inherit;font-weight:700;padding:0;font-size:1em;text-decoration:underline}
.unit{background:var(--soft);border-radius:14px;padding:11px;display:flex;flex-direction:column;gap:8px}
.chart{color:var(--muted)}
.photo{display:flex;align-items:center;gap:12px}
.swatches{display:flex;gap:10px}.sw{width:34px;height:34px;border-radius:99px;border:3px solid transparent}.sw.on{border-color:var(--ink)}
.sw{padding:0}
@media (prefers-reduced-motion:no-preference){.sheet{animation:up .18s ease-out}@keyframes up{from{transform:translateY(22px);opacity:.6}to{transform:none;opacity:1}}}
.app button{ -webkit-tap-highlight-color:transparent }
.app button:active{transform:scale(.985)}
.app .card,.app .tile,.app .pcard,.app .block,.app .prow{transition:box-shadow .18s ease,border-color .18s ease,transform .18s ease}
.app .tile:active,.app .pcard:active{transform:translateY(1px)}
.app input,.app select,.app textarea{min-height:46px}
.app .badge{letter-spacing:.01em}
@media (prefers-reduced-motion:reduce){.app *, .app *::before, .app *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`;
