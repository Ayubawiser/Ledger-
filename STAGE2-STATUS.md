# Stage 2 implementation status

## Implemented in this source update

- Local multi-business registry on the device.
- Separate database storage per business (separate localStorage key on web; separate private JSON file and backup folder on native devices).
- Business switching saves the current business before switching and loads the selected business independently.
- Create a new business flow using the existing setup wizard.
- Business renaming stays aligned between the business list and business settings.
- Business-specific manual and safety backups.
- In-app Business Alerts for low stock, customer balances due and supplier balances payable.
- Existing Performance and Reports view remains available.
- Test coverage for workspace registry creation, selection and invalid IDs.

## Not implemented / requires the cloud stage

- Remote owner registration, staff invitations and staff sign-in.
- Enforced staff roles and row-level business permissions. Do not treat the local business list as an authentication boundary.
- Firebase project provisioning, credentials, Firestore security rules and sync engine.
- Multi-device synchronisation, conflict resolution and remote backups.
- Branches and cross-branch stock transfers.
- Push notifications. Current alerts are shown inside the app only.
- Full UI translation. The app remains English; adding a language selector without translating all screens would be misleading.

## Important migration and backup notes

- Existing installs continue using the legacy `default` business ID and existing `ledger.json` / `retail-ledger-db` location.
- Additional businesses are stored separately and do not share sales, products, customers, suppliers or reports.
- The business registry is local to the app installation. It is not currently included in an exported per-business backup, so a restore to a new device must recreate the business entry before restoring its data.
- A device backup remains essential before testing business switching or restoring data.
- This feature is local multi-business support only; it is not cloud multi-tenancy.
