import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

// The live database and automatic recovery copies stay in app-private storage.
// A user-created shared backup is the portable copy that survives app removal.
const MAIN = "ledger.json";
const BACKUP_ROOT = "backups";
const SAFETY_ROOT = "safety-copies";
const KEEP_DATED = 30;
const native = Capacitor.isNativePlatform();
const pendingTimers = new Map();
const pendingSnapshots = new Map();
const saveQueues = new Map();

const safeId = (id) => String(id || "default").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) || "default";
const businessPath = (id) => safeId(id) === "default" ? MAIN : `businesses/${safeId(id)}.json`;
const backupFolder = (id) => `${BACKUP_ROOT}/${safeId(id)}`;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const timestamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${today()}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};
const readText = async (path, directory = Directory.Data) => {
  const result = await Filesystem.readFile({ path, directory, encoding: Encoding.UTF8 });
  return typeof result.data === "string" ? result.data : await result.data.text();
};
const writeText = (path, data, directory = Directory.Data) =>
  Filesystem.writeFile({ path, data, directory, encoding: Encoding.UTF8, recursive: true });
const parseJson = (text) => JSON.parse(text);
const browserKey = (id) => safeId(id) === "default" ? "retail-ledger-db" : `retail-ledger-db-${safeId(id)}`;

function validateBackupObject(d) {
  const required = ["products", "sales", "expenses"];
  const arrays = ["products", "customers", "custLedger", "sales", "expenses", "suppliers", "ledger", "purchases", "stockLog", "notes", "activity", "cashbook", "reconciliations"];
  if (!d || typeof d !== "object" || Array.isArray(d) || !required.every((key) => Array.isArray(d[key]))) {
    throw new Error("This file is incomplete or isn't a valid Retail Ledger backup. Your current data has not been changed.");
  }
  for (const key of arrays) {
    if (d[key] !== undefined && !Array.isArray(d[key])) {
      throw new Error(`The backup contains invalid ${key} data. Your current data has not been changed.`);
    }
  }
  if (d.settings !== undefined && (!d.settings || typeof d.settings !== "object" || Array.isArray(d.settings))) {
    throw new Error("The backup contains invalid settings. Your current data has not been changed.");
  }
  if (d.seq !== undefined && (!Number.isInteger(Number(d.seq)) || Number(d.seq) < 1)) {
    throw new Error("The backup contains an invalid record sequence. Your current data has not been changed.");
  }
  return d;
}

/* Load the live copy first. If it is unreadable, try the newest private recovery copy. */
export async function loadDb(businessId = "default") {
  if (!native) {
    try {
      const value = localStorage.getItem(browserKey(businessId));
      return value ? validateBackupObject(parseJson(value)) : null;
    } catch (error) {
      if (error?.name === "QuotaExceededError") throw new Error("This browser has no space left to save your business data.");
      return null;
    }
  }
  let liveError = null;
  try {
    return validateBackupObject(parseJson(await readText(businessPath(businessId))));
  } catch (error) { liveError = error; }

  const folder = backupFolder(businessId);
  const candidates = [`${folder}/latest.json`];
  try {
    const listing = await Filesystem.readdir({ path: folder, directory: Directory.Data });
    const dated = (listing.files || []).map((file) => file.name)
      .filter((name) => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort().reverse();
    candidates.push(...dated.map((name) => `${folder}/${name}`));
  } catch { /* no automatic recovery folder yet */ }
  for (const path of candidates) {
    try { return validateBackupObject(parseJson(await readText(path))); }
    catch { /* try the next recovery point */ }
  }
  const missing = /does not exist|not found|No such file|File not found/i.test(String(liveError?.message || ""));
  if (missing && candidates.length === 1) return null;
  throw new Error("Retail Ledger could not read its saved data, and no valid automatic recovery copy was found. Your existing files have not been replaced. Do not continue entering records; export or recover the data before trying again.");
}

async function enqueueWrite(id, operation) {
  const previous = saveQueues.get(id) || Promise.resolve();
  const next = previous.catch(() => {}).then(operation);
  saveQueues.set(id, next);
  try { return await next; }
  finally { if (saveQueues.get(id) === next) saveQueues.delete(id); }
}

async function writeAutomaticBackup(text, businessId) {
  const folder = backupFolder(businessId);
  await writeText(`${folder}/latest.json`, text);
  await writeText(`${folder}/backup-${today()}.json`, text);
  try {
    const result = await Filesystem.readdir({ path: folder, directory: Directory.Data });
    const dated = (result.files || []).map((file) => file.name)
      .filter((name) => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort();
    for (const name of dated.slice(0, Math.max(0, dated.length - KEEP_DATED))) {
      await Filesystem.deleteFile({ path: `${folder}/${name}`, directory: Directory.Data });
    }
  } catch (error) {
    // Retention cleanup is best-effort; failure to prune must not fail a successful backup.
    console.warn("Could not prune old automatic backups", error);
  }
}

function scheduleAutomaticBackup(text, businessId, onBackupError) {
  const id = safeId(businessId);
  pendingSnapshots.set(id, { text, businessId: id, onBackupError });
  clearTimeout(pendingTimers.get(id));
  const timer = setTimeout(() => {
    const latest = pendingSnapshots.get(id);
    pendingTimers.delete(id);
    if (!latest) return;
    enqueueWrite(id, () => writeAutomaticBackup(latest.text, latest.businessId)).catch((error) => {
      console.error("Automatic backup failed", error);
      if (typeof latest.onBackupError === "function") latest.onBackupError(error);
    });
  }, 1500);
  pendingTimers.set(id, timer);
}

/* Resolves only after the live database write completes. Each business has its own write queue. */
export async function saveDb(db, onBackupError, businessId = "default") {
  const text = JSON.stringify(db);
  const id = safeId(businessId);
  if (!native) {
    try { localStorage.setItem(browserKey(id), text); }
    catch (error) { throw new Error(error?.name === "QuotaExceededError" ? "This browser has no space left to save your business data." : `Could not save business data: ${error.message || error}`); }
    scheduleBrowserSafetyCopy(text, id, onBackupError);
    return;
  }
  await enqueueWrite(id, () => writeText(businessPath(id), text));
  scheduleAutomaticBackup(text, id, onBackupError);
}

function scheduleBrowserSafetyCopy(text, id, onBackupError) {
  pendingSnapshots.set(id, { text, businessId: id, onBackupError });
  clearTimeout(pendingTimers.get(id));
  const timer = setTimeout(() => {
    const latest = pendingSnapshots.get(id);
    pendingTimers.delete(id);
    if (!latest) return;
    try { localStorage.setItem(`retail-ledger-auto-backup-${id}`, latest.text); }
    catch (error) { if (typeof latest.onBackupError === "function") latest.onBackupError(error); }
  }, 1500);
  pendingTimers.set(id, timer);
}

/* Force an immediate private recovery snapshot; used before restore/import operations. */
export async function safetyCopy(db, businessId = "default") {
  const text = JSON.stringify(db);
  const name = `before-change-${timestamp()}.json`;
  if (!native) {
    const key = `retail-ledger-safety-${safeId(businessId)}-${timestamp()}`;
    try { localStorage.setItem(key, text); return key; }
    catch (error) { throw new Error(`Could not create a safety copy: ${error.message || error}`); }
  }
  const folder = `${SAFETY_ROOT}/${safeId(businessId)}`;
  const path = `${folder}/${name}`;
  await enqueueWrite(safeId(businessId), async () => {
    await writeText(path, text);
    try {
      const result = await Filesystem.readdir({ path: folder, directory: Directory.Data });
      const copies = (result.files || []).map((file) => file.name).filter((n) => n.endsWith(".json")).sort();
      for (const old of copies.slice(0, Math.max(0, copies.length - KEEP_DATED))) {
        await Filesystem.deleteFile({ path: `${folder}/${old}`, directory: Directory.Data });
      }
    } catch { /* safety-copy pruning is best-effort */ }
  });
  return path;
}

/* Save a point-in-time recovery copy inside the app. It does not require public storage permission. */
export async function backupNow(db, businessId = "default") {
  const text = JSON.stringify(db);
  if (!native) {
    try { localStorage.setItem(`retail-ledger-manual-backup-${safeId(businessId)}-${timestamp()}`, text); }
    catch (error) { throw new Error(`Backup failed: ${error.message || error}`); }
    return "A recovery copy was saved in this browser. Use Send a copy to keep a backup outside the app.";
  }
  await enqueueWrite(safeId(businessId), () => writeAutomaticBackup(text, businessId));
  return "A recovery copy was saved in the app's private storage. Use Send a copy to keep a backup outside the app.";
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* Portable manual export. Android's share sheet lets the user save to Drive, email, etc. */
export async function shareBackup(db, businessId = "default") {
  const text = JSON.stringify(db, null, 2);
  const name = `retail-ledger-${safeId(businessId)}-backup-${today()}.json`;
  if (!native) { download(name, text); return "Backup file downloaded. Save another copy somewhere safe."; }
  const result = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: "Retail Ledger backup", text: "Retail Ledger business data backup", files: [result.uri] });
  return "Choose a safe destination for your backup, such as Google Drive or email.";
}

export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error("This file is not valid JSON. Your current data has not been changed."); }
  return validateBackupObject(data);
}
