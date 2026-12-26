# Data architecture

- `data/repository.js` is the application data boundary.
- `storage.js` stores local ledger data and handles backup/restore.
- `data/firebaseAdapter.js` provides Firebase Authentication and Firestore business-profile metadata.
- Firebase does not currently receive products, sales, purchases, customers, expenses or other ledger records.
- Firestore rules are in `firebase/firestore.rules`.

## Firebase setup
See `README.md` for Firebase Console and GitHub Actions setup.

## Current boundaries
- Authentication is mandatory before entering the real ledger.
- The local ledger remains device-local and works offline after a valid sign-in session has been established.
- Cloud business profiles are metadata only.
- Staff provisioning, role enforcement, multi-device ledger sync and conflict handling are future stages.
