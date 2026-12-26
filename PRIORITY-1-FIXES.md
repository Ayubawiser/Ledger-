# Retail Ledger — Priority 1 repair notes

This is a working source update based on the GitHub ZIP supplied for review. The original ZIP and previously supplied APK were not modified.

## Changes in this update

- Sale duplicate matching now compares the sale's item identities, quantities, prices, date, time, customer and total. A different basket with the same total is no longer automatically treated as the same sale.
- Repeated identical sales and expenses within one incoming file are counted once during import. Repeated IDs are tracked while processing imports.
- Import and full backup replacement now wait for a safety copy before changing in-app data. A safety-copy failure stops the operation and is shown in the import screen.
- Browser-based imports create a localStorage safety snapshot. Android safety copies use a unique filename including seconds.
- Backup parsing validates core arrays and optional fields while remaining compatible with older backups that omit optional arrays/settings fields.
- Automatic backup failures are logged instead of being silently discarded.
- PIN recovery no longer accepts the public business name. New PIN setup generates a separate recovery code and stores only its hash. The code is displayed once for the owner to save.
- Existing PINs created before recovery codes were introduced are flagged in Settings; while the old PIN is known, changing it creates a recovery code.

## Important notes / remaining work

- The app has not been built into a new APK in this environment because dependencies are not installed in the uploaded source folder. Do not install or distribute this source as a release until it is built and tested.
- JSX syntax parsing and focused import-logic tests passed. Full Android/device testing has not been performed.
- Automatic backup write errors are now visible in the developer console, but a user-facing backup status/history system remains to be implemented.
- PIN hashes still use the existing hashing function. A stronger salted password-hashing design and encryption-at-rest are separate security work; this PIN is a privacy gate, not encryption.
- Financial/stock validation, activity audit history, and broader import-reference reconciliation remain on the Priority 1 list.
- Existing pack pricing logic was intentionally left unchanged.


## Additional validation and stock safeguards (follow-up pass)

- Product cost, opening quantity, reorder level, pack quantities and selling/display prices reject invalid or negative numeric values.
- Below-cost selling prices are allowed, but the product form asks the owner to confirm the intentional decision before saving. Tiered pack pricing remains supported; a pack may intentionally be cheaper than buying the same quantity individually.
- Existing product stock quantity is read-only in the edit form. Owners must use Receive stock or Reduce stock so stock changes are recorded through the stock movement/purchase records.
- Receiving stock validates quantity, unit cost and payment, and prevents payment above the purchase total.
- Stock reduction is checked again in the data action to prevent negative stock if a stale form submits an amount above current stock.

## Remaining Priority-1 work / limitations

- A complete, tamper-resistant activity/audit history for edits, deletions, payments, voids and imports has not been implemented. Existing stock movement and purchase records are not a substitute for a full audit trail.
- Deleting expenses, supplier ledger entries and products is still possible; a future pass should replace destructive financial-record deletion with void/reversal workflows and reasons.
- Automatic backup failures are logged to the developer console, not yet shown in a persistent user-facing backup status screen.
- PIN hashing is not yet upgraded to a salted password KDF, and app data is not encrypted at rest. The PIN remains a privacy gate, not encryption.
- No dependency install, production build, APK generation, emulator run or physical Android test was performed in this pass.

## Activity history follow-up

- Added an Activity history screen under More.
- The app now records detected additions, edits, and removals for sales, products, expenses, customers, suppliers, supplier/customer ledger entries, stock receipts and stock reductions.
- Sale payment/return changes are recorded as sale updates.
- Activity entries include the local date/time and a short record description. The app retains the latest 500 entries.
- Older backups remain compatible; migration adds an empty activity list when it is missing.

### Activity history limitations

- This is an in-app operational history, not a tamper-proof audit log. Someone with access to app data or a modified backup could alter it.
- It records changes detected by the app after they are applied; it does not capture who performed them because this version has no staff identity/login system.
- A bulk import/restore may be summarized as multiple detected changes rather than a detailed per-record import report.
- This change does not yet replace deletion of financial records with reversal/void workflows.

## Financial record voiding follow-up

- Expense records are no longer physically deleted from the Expenses screen. The user must provide a reason to void an expense; the original entry remains stored with its void status, timestamp, and reason.
- Supplier ledger entries are no longer physically deleted from the supplier screen. The user must provide a reason to void an entry; the original entry remains stored with its void status, timestamp, and reason.
- Voided expenses are excluded from profit calculations, period reports, and expense exports.
- Voided supplier ledger entries are excluded from supplier balances.
- The activity trail detects these changes as record updates.

### Limitations

- This is a basic correction safeguard, not a formal accounting journal. There is no unvoid/reversal workflow yet, and voiding a supplier ledger line does not automatically reconcile a linked stock purchase/payment. Review related records before voiding.
- Browser `prompt()` is used to collect the reason; verify its behavior on the target Android WebView during device testing.
- Sales are still voided using the existing sale-void workflow; a full immutable reversal model for sales, customer payments, and stock purchases remains future work.


## Consolidated financial-safety follow-up

- Sale voiding is now non-destructive: an eligible sale remains in the sales history with a void timestamp and reason.
- Voiding an eligible sale restores its sold stock and the voided sale contributes zero revenue, cost of goods, paid amount, and customer balance through `calcSale`.
- A sale cannot be voided through this action if it has any recorded payment, return, or deposit usage. The app tells the user to use the return/refund and reconciliation workflow instead of silently removing those movements.
- Payment and return actions ignore already-voided sales, and the sale detail screen hides payment/return actions after voiding.
- Supplier ledger entries and expenses use void flags rather than destructive deletion in their dedicated screens; supplier balances and expense reports exclude voided entries.

### Validation performed for this follow-up

- TypeScript transpile/syntax validation passed for all JSX files.
- `node --check` passed for `logic.js`.
- Focused runtime checks passed for voided-sale financial totals and exclusion of voided supplier ledger entries.
- The source archive passed ZIP integrity validation.

### Remaining before release

- This is still not a complete double-entry accounting or refund reconciliation system. A paid sale with a refund needs a proper cash/bank movement record, and deposit-funded sales need explicit deposit reversal handling.
- Existing deletion paths for other record types, purchase correction, and full supplier/customer ledger reconciliation need further review.
- No dependency installation, production build, APK build, emulator test, or physical Android device test was completed. Do not distribute as a production release yet.


## Consolidated Stage 1 follow-up (2026-11-11)

Additional changes in this archive:

- New PINs and recovery codes use PBKDF2-HMAC-SHA-256 with a per-value random salt and 150,000 iterations. Verification remains compatible with legacy SHA-256 and legacy plaintext fallback records; new hashes are never stored as plaintext.
- Sale creation now performs a second validation in the app action layer for product existence/active status, quantities, unit multipliers, prices, costs, available stock, dates, discounts, tax, paid amount and customer deposit usage.
- Return processing validates sale state, item indices, duplicate item lines, remaining returnable quantities and refund bounds before applying stock/customer changes.
- Customer account movements now record deposit usage and returns. Cash refunds are represented as negative movements; store-credit refunds are positive movements and increase the customer's deposit.
- Supplier ledger entries created by a stock receipt are linked to that purchase and cannot be voided independently, preventing an isolated ledger void from leaving the received stock in place.
- Products referenced by sales or purchases are archived instead of physically deleted. Archived products are excluded from new sales and active product lists.
- Expense and supplier-entry creation/void actions have additional validation. Stock reduction requires a known reason.
- The financial summary excludes voided sales from its transaction count. Supplier balance calculation ignores unknown ledger types and invalid amounts instead of crashing.
- Primary local database saves are now awaited and surfaced to the UI on failure. Automatic backup failures can also show a user-facing warning. Backup parsing recognises the optional activity-history array.

### Remaining Stage 1 work (not claimed complete)

- A proper cash/bank movement ledger and reconciliation screen are not implemented. Existing records do not contain enough payment-method detail to reconstruct all historic cash movements reliably.
- Supplier purchase reversal/return workflow is not implemented; purchase-linked ledger entries are blocked from standalone voiding as a safety measure.
- Customer deposit reversal and payment allocation need a complete immutable allocation ledger and reconciliation workflow; current account movements are an audit aid, not a full subledger.
- Staff identity and permissions are not available in this offline single-owner version, so activity history cannot reliably identify an individual operator.
- Full financial statement reconciliation, data-at-rest encryption, and an external backup destination remain future work.
- This source was syntax-checked and subjected to focused logic tests. No production build or Android device test is claimed.

### Cashbook follow-up

- Added a Money movements screen showing recorded inflows, outflows and net movement.
- New sales payments, later customer payments, cash refunds, expenses, stock-purchase payments and supplier cash payments/refunds create dated cashbook entries with a payment method.
- Expense and stock-receipt forms now capture payment method. A stock receipt without a supplier account is treated as paid in full.
- The cashbook explicitly labels itself as recorded movements, not a reconciled bank/cash balance. It does not reconstruct historical movements from older records, and opening balances/reconciliation are still outstanding.

- Added a cashbook export sheet. Sales exports now identify voided invoices and their reasons; sale-item exports omit voided sales; product exports identify archived products; expense exports retain voided expense history and reasons rather than silently omitting it.

## Stage 1 remaining-work follow-up (2026-11-11)

- Added account opening balances and reconciliation adjustments to Money Movements. Opening balances are date-scoped so older recorded movements before the opening date are not counted twice.
- Added full-purchase supplier returns with stock sufficiency checks, purchase-linked supplier-ledger reversal, reason retention and supplier credit receivable for previously paid amounts. Actual supplier cash refunds must be recorded when received. Partial returns are not supported yet.
- New customer payments retain exact invoice allocations and unallocated deposit amounts. Newer allocated customer payments can be reversed with a reason; the original movement is retained and the cashbook records the outflow. Legacy payments without allocations are blocked from automatic reversal.
- Voiding an expense or standalone supplier payment now records an opposite cashbook correction rather than leaving the cashbook inconsistent with the voided source record.
- Added customer and supplier running-statement export sheets with period opening/closing balances, and reconciliation history export.
- Backup merge now imports reconciliation records and remaps their linked cashbook movement IDs.
- Added automated tests for cash-account opening balance dates and customer payment allocations.

See `STAGE1-STATUS.md` for explicit limitations. In particular, local data encryption, authenticated staff identity, partial purchase returns, deposit-lot accounting, legacy payment correction and Android recovery drills are not complete and are not represented as complete.
