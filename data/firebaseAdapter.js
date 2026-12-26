import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, sendPasswordResetEmail
} from 'firebase/auth';
import {
  getFirestore, collection, doc, getDocs, query, where, writeBatch, serverTimestamp
} from 'firebase/firestore';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || undefined,
};

const app = getApps().length ? getApps()[0] : initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);

export function createFirebaseAdapter() {
  return {
    async status() {
      await auth.authStateReady();
      const user = auth.currentUser;
      return { configured: true, connected: Boolean(user), user: user || null };
    },
    signIn(email, password) {
      return signInWithEmailAndPassword(auth, email, password);
    },
    async signUp(email, password) {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      return { user: credential.user, session: credential.user ? { user: credential.user } : null };
    },
    resetPassword(email) {
      return sendPasswordResetEmail(auth, email);
    },
    signOut() {
      return signOut(auth);
    },
    onAuthStateChange(callback) {
      return onAuthStateChanged(auth, callback);
    },
    async createBusiness({ name, currency = '$' }) {
      const user = auth.currentUser;
      if (!user) throw new Error('Sign in before creating a business.');
      const businessRef = doc(collection(db, 'businesses'));
      const memberRef = doc(db, 'businesses', businessRef.id, 'members', user.uid);
      const batch = writeBatch(db);
      batch.set(businessRef, {
        name: String(name || '').trim() || 'My business',
        currency,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
      });
      batch.set(memberRef, {
        uid: user.uid,
        email: user.email || '',
        role: 'owner',
        status: 'active',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return { id: businessRef.id, name: String(name || '').trim() || 'My business', currency, role: 'owner' };
    },
    async listBusinesses() {
      const user = auth.currentUser;
      if (!user) throw new Error('Sign in to view businesses.');
      const q = query(collection(db, 'businesses'), where('ownerId', '==', user.uid));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ id: d.id, ...d.data(), role: 'owner' }));
    },
  };
}
