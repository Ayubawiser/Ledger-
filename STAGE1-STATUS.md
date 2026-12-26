# Retail Ledger — Stage 1 status (consolidated follow-up)

This is a cumulative source update based on the latest source archive supplied in this project. It is not a claim of production readiness. The app remains offline-first and keeps the existing React + Capacitor structure.

## Implemented in the source

### Sales, payments and customer accounts
- Sale creation validates product identity/status, quantities, unit conversions, stock, prices, costs, discounts, tax, dates, paid amount and deposit usage at the action boundary.
- Sale cancellation is non-destructive, requires a reason, restores eligible stock and is blocked when payments, returns or deposit usage make an automatic cancellation unsafe.
- Returns validate remaining returnable quantities, duplicate item indices and refund bounds. Returned items can be restocked or recorded as a loss.
- Cash and store-credit refunds are recorded separately; customer deposit and account movement records are updated.
- New customer payments now store their sale allocations and any unallocated deposit amount.
- A reversal action is available for newer customer payments with allocation metadata. It reverses linked sale paid amounts, checks deposit availability, records a cash outflow, and preserves the original movement.
- Older payment rows without allocation metadata are deliberately not auto-reversed because their original sale/deposit allocation cannot be reconstructed safely.

### Inventory, products and purchases
- Product costs, prices, opening quantities, reorder levels, pack quantities and sale quantities have numeric validation.
- Below-cost sales remain possible with explicit confirmation; tiered pack pricing is preserved.
- Stock is received or reduced through dedicated recorded operations; reductions require a reason and cannot exceed available stock.
- Damaged, expired, lost and other reductions remain in stock history.
- Products with transaction history are archived instead of physically removed.
- Purchase records now retain the unit-to-piece conversion, amount paid and payment method for new receipts.
- A full-purchase supplier-return workflow is available from Money Movements. It checks that the full purchased quantity remains in stock, reduces stock, preserves the purchase with a reason, voids linked supplier purchase rows together, and creates a supplier credit receivable for cash already paid.
- The supplier credit is not falsely recorded as cash received; record the actual supplier refund when it is received.
- Older purchases without a recorded unit conversion are blocked from automatic return unless their unit is clearly a piece unit. Purchases without a supplier account are blocked from supplier-return automation.

### Expenses, supplier ledger and cashbook
- Expenses and standalone supplier entries are voided with reasons rather than deleted.
- Voiding an expense or standalone supplier cash entry creates an opposite cashbook correction entry, preserving the original movement.
- Purchase-linked supplier entries cannot be voided independently.
- Money Movements supports opening balances by payment account/method, account balance summaries and reconciliation against a counted balance.
- Reconciliation differences create explicit adjustment entries and a reconciliation history record; prior movements before the opening-balance date are not counted again.
- Cashbook and reconciliation data are included in backup merge, with linked reconciliation movement IDs remapped.

### Statements, exports and audit
- Customer and supplier running-statement export sheets are provided, including period opening and closing balances when a date range is selected.
- Customer statements separate payments applied to invoices from unallocated deposits; refund and deposit-application movements are shown.
- Supplier statements show running balances and preserve voided entries as history.
- Activity history captures detected business-record changes, including purchase returns and financial corrections.
- New PIN and recovery-code hashes use salted PBKDF2; legacy PIN hashes remain verifiable.

## Validation performed

- `node --test`: 10 tests passed, including PIN compatibility, sale calculations, customer payment allocation, supplier balance filtering, backup merge/reference remapping, cash-account opening-balance calculations, running-balance helper logic and pack pricing.
- `node --check` passed for JavaScript modules (`logic.js`, `merge.js`, `tables.js`, `storage.js`).
- All JSX files passed TypeScript transpile syntax checks.
- Backup merge tests include reconciliation records and linked cashbook movement remapping.
- ZIP integrity check is performed on the final archive.

## Remaining limitations — not claimed complete

1. **Encrypted data at rest:** the local database file is not encrypted. PIN protection is not encryption. Proper encryption needs a secure key-storage design and migration/recovery strategy, not just a PIN hash.
2. **Staff identity and tamper-resistant audit:** this offline single-owner build has no authenticated staff identities or server-side immutable audit log. This belongs with the planned Firebase Authentication/Firestore security stage.
3. **Partial purchase returns:** the current supplier-return workflow returns a whole purchase only. Partial quantity returns and split refund/credit allocation need a dedicated workflow.
4. **Supplier refund receipt allocation:** returned purchase cash paid is tracked as a supplier credit receivable. Receiving and allocating a later supplier refund to one or more purchase returns needs a dedicated allocation screen.
5. **Legacy payment reversal:** older customer payment records without allocation metadata cannot be reversed automatically; manual reconciliation is required.
6. **Deposit lots:** customer deposits are still stored as an aggregate balance. A fully auditable deposit-lot/allocation ledger is needed before arbitrary historic deposit reversals can be supported safely.
7. **Customer/supplier opening balances:** cash/bank opening balances are implemented; explicit brought-forward customer and supplier balances and their reconciliation workflow are not.
8. **Deep recovery drills:** backup structural validation is improved, but storage-full, corrupted-primary, corrupted-backup and interrupted-restore drills have not been run on Android.
9. **Production build and device testing:** dependencies are not installed in this workspace; no Vite/Capacitor APK build or Android device test is claimed. The user will test the APK separately.

## Important operating note

Before using opening balances, choose the date from which that payment account will be tracked and enter the verified balance as of that date. Do not enter an opening balance that already includes movements that the app will also record after that date. Always create an external backup before importing or restoring data.
