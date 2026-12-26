import { useEffect, useState } from "react";
import { cloudStatus, signInCloud, signUpCloud, signOutCloud, fetchCloudBusinesses, createCloudBusiness } from "./data/repository";

const linkedKey = "retail-ledger-cloud-links-v1";
function readLinks() { try { return JSON.parse(localStorage.getItem(linkedKey) || "{}"); } catch { return {}; } }
function saveLink(localId, remoteId) { const links = readLinks(); links[localId] = remoteId; localStorage.setItem(linkedKey, JSON.stringify(links)); }

export default function CloudAccount({ businessId, businessName, currency, onClose, onMessage }) {
  const [status, setStatus] = useState({ configured: false, connected: false, user: null });
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [businesses, setBusinesses] = useState([]);
  const [links, setLinks] = useState(readLinks);
  const [confirmLink, setConfirmLink] = useState(false);

  const refresh = async () => {
    const next = await cloudStatus(); setStatus(next);
    if (next.connected) setBusinesses(await fetchCloudBusinesses());
    else setBusinesses([]);
  };
  useEffect(() => { refresh().catch(e => setError(e.message || "Could not check cloud account.")); }, []);
  const submit = async () => {
    setBusy(true); setError("");
    try {
      if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Enter a valid email address.");
      if (password.length < 8) throw new Error("Password must be at least 8 characters.");
      if (mode === "signup") {
        const result = await signUpCloud(email.trim(), password);
        if (!result.session) { setError("Account request submitted. Check your email to verify your address, then sign in here."); setMode("signin"); }
      } else await signInCloud(email.trim(), password);
      await refresh(); setPassword("");
    } catch (e) { setError(e.message || "Cloud account request failed."); }
    finally { setBusy(false); }
  };
  const linkExisting = async () => {
    setBusy(true); setError("");
    try {
      const remote = await createCloudBusiness({ name: businessName, currency });
      saveLink(businessId, remote.id); setLinks(readLinks());
      setBusinesses(await fetchCloudBusinesses()); setConfirmLink(false);
      setError("Cloud business profile created. Your existing products, sales and financial records remain on this device; nothing has been uploaded.");
    } catch (e) { setError(e.message || "Could not create the cloud business profile."); }
    finally { setBusy(false); }
  };
  const close = async () => { onClose(); };

  return <div className="ov" onClick={close}><section className="sheet full" role="dialog" aria-modal="true" aria-label="Cloud account" onClick={e => e.stopPropagation()}>
    <div className="sh-h"><h3>Cloud account</h3><button className="ico" onClick={close}>✕</button></div>
    <div className="form" style={{ paddingBottom: 24 }}>
      <p className="muted small">Optional cloud profile access. Your shop continues working offline. Linking a business creates a cloud profile only; it does not upload your financial records.</p>
      {!status.configured ? <div className="card"><b>Cloud connection isn't configured in this build.</b><p className="muted small">Check the Firebase web app settings in the build environment.</p></div> : !status.connected ? <>
        <div className="split"><button className={mode === "signin" ? "primary" : ""} onClick={() => { setMode("signin"); setError(""); }}>Sign in</button><button className={mode === "signup" ? "primary" : ""} onClick={() => { setMode("signup"); setError(""); }}>Create account</button></div>
        <label className="fld"><span>Email</span><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        <label className="fld"><span>Password · at least 8 characters</span><input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" /></label>
        <button className="primary big-btn" disabled={busy} onClick={submit}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
      </> : <>
        <div className="card"><b>Signed in</b><p className="muted small">{status.user?.email || "Cloud account"}</p><button className="link" onClick={async () => { setBusy(true); try { await signOutCloud(); await refresh(); } catch (e) { setError(e.message); } finally { setBusy(false); } }}>Sign out</button></div>
        <h3>Cloud businesses</h3>
        {businesses.length ? businesses.map(b => <div className="card" key={b.id}><b>{b.name}</b><p className="muted small">Role: {b.role} · {b.currency || ""}</p></div>) : <p className="muted small">No cloud businesses yet.</p>}
        <div className="card"><b>Current device business</b><p>{businessName}</p><p className="muted small">{links[businessId] ? "This business has a cloud profile." : "Not linked to a cloud business profile."}</p>
          {!links[businessId] && <button className="primary big-btn" disabled={busy} onClick={() => setConfirmLink(true)}>Link this business</button>}
        </div>
      </>}
      {error && <p className="small" role="status" style={{ overflowWrap: "anywhere" }}>{error}</p>}
      {confirmLink && <div className="card"><b>Confirm cloud profile</b><p className="muted small">This will create a cloud business entry named “{businessName}” under your account. It will NOT upload products, sales, customers, supplier balances or other financial records. Continue?</p><button className="primary" disabled={busy} onClick={linkExisting}>Create cloud profile</button><button onClick={() => setConfirmLink(false)}>Cancel</button></div>}
      <button onClick={close}>Continue using Retail Ledger offline</button>
    </div>
  </section></div>;
}
