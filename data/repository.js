/**
 * Retail Ledger data boundary.
 * Local business records remain device-local. Firebase currently provides
 * authentication and business-profile metadata only; it does not sync ledger data.
 */
let localAdapterPromise;
const getLocalAdapter = () => localAdapterPromise ||= import('../storage.js');

let cloudAdapterPromise;
const firebaseConfigured = () => Boolean(
  import.meta.env?.VITE_FIREBASE_API_KEY &&
  import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN &&
  import.meta.env?.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env?.VITE_FIREBASE_APP_ID
);

async function getCloudAdapter() {
  if (!firebaseConfigured()) return null;
  if (!cloudAdapterPromise) cloudAdapterPromise = import('./firebaseAdapter.js').then(m => m.createFirebaseAdapter());
  return cloudAdapterPromise;
}

export const repositoryMode = () => firebaseConfigured() ? 'local-first-firebase-ready' : 'local-only';
export async function loadBusiness(businessId = 'default') { return (await getLocalAdapter()).loadDb(businessId); }
export async function saveBusiness(db, onBackupError, businessId = 'default') { return (await getLocalAdapter()).saveDb(db, onBackupError, businessId); }
export async function createSafetyCopy(db, businessId = 'default') { return (await getLocalAdapter()).safetyCopy(db, businessId); }
export async function exportBackup(db, businessId = 'default') { return (await getLocalAdapter()).backupNow(db, businessId); }
export async function shareBackupFile(db, businessId = 'default') { return (await getLocalAdapter()).shareBackup(db, businessId); }
export async function validateBackup(text) { return (await getLocalAdapter()).parseBackup(text); }

export async function cloudStatus() {
  const adapter = await getCloudAdapter();
  return adapter ? adapter.status() : { configured: false, connected: false };
}
export async function signInCloud(email, password) {
  const adapter = await getCloudAdapter();
  if (!adapter) throw new Error('Firebase is not configured. Add the Firebase web app settings to the GitHub repository secrets.');
  return adapter.signIn(email, password);
}
export async function signUpCloud(email, password) {
  const adapter = await getCloudAdapter();
  if (!adapter) throw new Error('Firebase is not configured.');
  return adapter.signUp(email, password);
}
export async function resetCloudPassword(email) {
  const adapter = await getCloudAdapter();
  if (!adapter) throw new Error('Firebase is not configured.');
  return adapter.resetPassword(email);
}
export async function createCloudBusiness(details) {
  const adapter = await getCloudAdapter();
  if (!adapter) throw new Error('Firebase is not configured.');
  return adapter.createBusiness(details);
}
export async function signOutCloud() {
  const adapter = await getCloudAdapter();
  if (adapter) return adapter.signOut();
}
export async function fetchCloudBusinesses() {
  const adapter = await getCloudAdapter();
  if (!adapter) throw new Error('Firebase is not configured.');
  return adapter.listBusinesses();
}
export async function onCloudAuthStateChange(callback) {
  const adapter = await getCloudAdapter();
  if (!adapter) return () => {};
  return adapter.onAuthStateChange(callback);
}
