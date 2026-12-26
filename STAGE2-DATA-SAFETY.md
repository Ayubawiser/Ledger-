# Stage 2 — Data safety and recovery

## Changes in this patch

- Main business data remains in Capacitor app-private storage (`Directory.Data`).
- Main database writes are awaited and serialized per business, preventing overlapping writes from racing.
- Automatic recovery snapshots are written to app-private storage after a short debounce, separately for each business.
- Up to 30 dated automatic recovery snapshots are retained per business.
- Before import or restore, a dated safety copy is written and awaited. Up to 30 safety copies are retained per business.
- Loading first checks the live database, then the latest and dated recovery snapshots.
- If saved data exists but cannot be read and no valid recovery copy is found, loading fails closed. The app does not mark itself ready and therefore does not save a fresh empty database over the unreadable data.
- Backup validation checks required collections, optional collection types, settings shape and sequence value before import/restore.
- `Create recovery copy` creates an immediate private recovery point.
- `Export backup` creates a portable JSON file using Android's share sheet (or a browser download). No broad public-storage permission is requested.
- Backup screen copy now explains that private automatic backups do not survive app removal or phone loss; users should export a portable copy regularly.

## Verification performed

- `node --check` passed for storage.js, data/repository.js, merge.js and logic.js.
- `node --test`: 13 tests passed.
- `npm run build` could not run in this environment because Vite is not installed (`vite: not found`). Run the GitHub Actions build before installing on a phone.

## Device acceptance tests still required

1. Create a business and add a product, customer, sale and expense.
2. Force-close and reopen the app; confirm every record remains.
3. Wait for the automatic recovery interval, then use Create recovery copy.
4. Use Export backup and save the JSON to a separate location (e.g. Drive).
5. Import that file into a test business using Add to my data; confirm no existing records disappear.
6. Restore the same file using Replace everything in a test business; confirm all record types and settings return.
7. Try an invalid JSON file and an incomplete JSON file; confirm the app refuses both without changing existing records.
8. Confirm app startup does not replace unreadable existing data with an empty database.
9. Repeat in airplane mode. Local saving and export to a local file should remain available; cloud connectivity is not required for this stage.

## Important limitation

Private automatic and safety copies protect against interrupted writes and recoverable local corruption, but are stored inside the app sandbox. Android may delete them when the app is uninstalled or app data is cleared. The exported JSON backup is the portable recovery copy and should be stored outside the phone/app.
