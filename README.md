# Retail Ledger

Fresh Firebase-based repository prepared from the supplied complete source.

## Android identity — do not change
- Application ID: `com.myshop.retailledger`
- App name: `Retail Ledger`
- Existing debug signing key: stored as a GitHub Actions secret, not committed to the repository
- SHA-256: `DD:65:D5:35:2C:34:E2:DC:DF:62:EB:04:47:AB:08:14:E3:2A:6E:A3:0F:6F:34:B0:D6:15:C2:DA:85:2C:43:B4`

The application ID and signing key must remain unchanged for APK updates to install over the existing app. Keep the keystore private and never replace it. Do not commit it to GitHub. The workflow restores it from `ANDROID_DEBUG_KEYSTORE_BASE64`.

## Firebase setup
1. Create a Firebase project.
2. Register a **Web app** in Project settings.
3. Enable Authentication > Sign-in method > Email/Password.
4. Create a Cloud Firestore database.
5. Publish `firebase/firestore.rules` in Firestore Rules.
6. Add this GitHub repository Actions secret using the supplied `android-debug-keystore-base64.txt` value: `ANDROID_DEBUG_KEYSTORE_BASE64`.
7. Add these Firebase GitHub repository Actions secrets:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET` (optional)
   - `VITE_FIREBASE_MESSAGING_SENDER_ID` (optional)

Firebase web API keys are client configuration identifiers, not server credentials. Never put service-account JSON or Admin SDK private keys in the app or GitHub Vite secrets.

## Current backend scope
- Firebase Email/Password authentication and password reset.
- Firebase Authentication session persistence.
- Firestore business profile creation/listing for the signed-in owner.
- Local products, sales, customers, suppliers, expenses and other ledger records remain local.
- No automatic financial-data cloud sync yet.
- Staff account provisioning and role enforcement are not implemented yet. Secure staff provisioning requires a trusted server-side Firebase Admin/Cloud Functions flow; do not create staff credentials directly from the client app.

## Build
GitHub Actions builds a debug APK on pushes to `main`/`master` or manually via Actions > Build Android APK.
Firebase rebuild
