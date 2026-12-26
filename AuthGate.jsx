import { useState } from "react";
import { LockKeyhole, Store, Wifi } from "lucide-react";
import { signInCloud, signUpCloud, resetCloudPassword } from "./data/repository";
import { CSS } from "./ui";

export default function AuthGate({ checking = false, configured = true, initialError = "", onAuthenticated = () => {} }) {
  const [mode, setMode] = useState("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const address = email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(address)) throw new Error("Enter a valid email address.");
      if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
      if (mode === "signup") {
        const result = await signUpCloud(address, password);
        onAuthenticated(result.user || result.session?.user || null);
      } else {
        const result = await signInCloud(address, password);
        onAuthenticated(result.user || result.session?.user || null);
      }
    } catch (e) { setError(e?.message || "We couldn't complete that account request. Please try again."); }
    finally { setBusy(false); }
  };

  return <div className="app" data-theme="light">
    <style>{CSS}{`.auth-wrap{min-height:100vh;display:flex;flex-direction:column;justify-content:center;padding:28px 20px calc(28px + env(safe-area-inset-bottom));max-width:460px;margin:0 auto}.auth-brand{display:flex;align-items:center;gap:12px;margin-bottom:28px}.auth-mark{width:52px;height:52px;border-radius:16px;background:var(--soft);color:var(--pri);display:grid;place-items:center}.auth-card{background:var(--card);border:1px solid var(--line);border-radius:22px;padding:20px;display:flex;flex-direction:column;gap:15px;box-shadow:var(--shadow)}.auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px}.auth-tabs button{border:1px solid var(--line);border-radius:12px;padding:11px;background:var(--bg);color:var(--ink);font:inherit}.auth-tabs button.on{background:var(--pri);border-color:var(--pri);color:var(--onpri)}.auth-note{font-size:.86em;color:var(--muted);line-height:1.5}.auth-status{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:.82em}.auth-error{color:var(--out);font-size:.88em;overflow-wrap:anywhere}.auth-success{background:var(--soft);padding:12px;border-radius:12px;font-size:.88em;line-height:1.5}`}</style>
    <main className="auth-wrap">
      <div className="auth-brand"><div className="auth-mark"><Store size={27}/></div><div><h1 style={{fontSize:"1.55em"}}>Retail Ledger</h1><p className="muted small">A clearer way to manage your business</p></div></div>
      {checking ? <div className="auth-card"><p>Checking your account…</p><p className="auth-note">Please wait.</p></div> : !configured ? <div className="auth-card"><h2>Account setup required</h2><p className="auth-note">Sign-up and sign-in are not configured in this build. Add your Firebase web app settings to the GitHub Actions repository secrets, then build again.</p></div> : <form className="auth-card" onSubmit={submit}>
        <div><h2>{mode === "signup" ? "Create your account" : "Welcome back"}</h2><p className="auth-note" style={{marginTop:6}}>Sign up or sign in to get started. After signing in, you can continue using your ledger offline on this device.</p></div>
        <div className="auth-tabs"><button type="button" className={mode === "signup" ? "on" : ""} onClick={() => {setMode("signup");setError("");setNotice("");}}>Sign up</button><button type="button" className={mode === "signin" ? "on" : ""} onClick={() => {setMode("signin");setError("");setNotice("");}}>Sign in</button></div>
        <label className="fld"><span>Email address</span><input type="email" autoComplete="email" autoCapitalize="none" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <label className="fld"><span>Password (at least 8 characters)</span><input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter password" /></label>
        {notice && <p className="auth-success" role="status">{notice}</p>}
        {(error || initialError) && <p className="auth-error" role="alert">{error || initialError}</p>}
        {mode === "signin" && <button type="button" className="link" disabled={busy || !email.trim()} onClick={async () => { setBusy(true); setError(""); setNotice(""); try { await resetCloudPassword(email.trim().toLowerCase()); setNotice("Password reset email sent. Check your inbox."); } catch (e) { setError(e?.message || "Could not send password reset email."); } finally { setBusy(false); } }}>Forgot password?</button>}
        <button className="primary big-btn" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
        <p className="auth-status"><LockKeyhole size={15}/> Your password is handled by secure account authentication.</p>
        <p className="auth-status"><Wifi size={15}/> Internet is required to sign in. Your local ledger works offline after sign-in.</p>
      </form>}
    </main>
  </div>;
}
