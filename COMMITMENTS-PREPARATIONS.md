# Saved commitment payment preparations

The Commitments processor has three focused workspaces: Commitments, Pending submissions and Completed. Preparing a payment opens a focused editor. Mark complete opens a short read-only summary with the MIT document number, date and attestation.

Preparations are saved before opening an MIT form. Draft changes autosave after a short pause; Save preparation is also available. Existing pending preparations for the same commitment/scheduled payment are resumed instead of intentionally duplicating them. Saving or opening a draft does not create an Actual payment.

Server storage uses the existing NIMBUS_SNAPSHOTS_TABLE in QuickBase: key field 6, scope field 7 and AES-GCM-encrypted contents in field 8. Namespace and key derivation distinguish production from preview. No financial preparation is stored in browser local storage. Each saved record contains allocations, G/Ls, purpose/method, fiscal year/date, explanation/reference, selected commitment/payment, original payment signature, creator/modifier, timestamps, bounded history, version and stable confirmation operation ID.

All queue reads and writes go through the existing commitments-processor endpoint and require school-wide Write or Administrator access. Mutations additionally require same-origin JSON. Native QuickBase update_id prevents overwriting a concurrent editor. Source selection is checked against the current outgoing Active/Pending commitment and its selected Projected payment. Drafts can be incomplete, but invalid/unbalanced preparations cannot enter confirmation.

States: draft → opened (the helper accepted the request, not proof of MIT submission) → confirming → completed. Completed records retain the QuickBase payment link and MIT reference. A confirming attempt keeps its original actor/reference/date and operation ID; uncertain responses retry the same operation. A completed retry returns the recorded result without another payment write.

The complete-preparation action uses the server-saved financial details, then the existing user-attested Actual-payment confirmation and its duplicate/concurrency protections. Once a payment is verified, a separate guarded check closes only a fully paid outgoing Active/Pending commitment with no remaining scheduled amount. A closure failure is reported separately from the successful payment save. Partial or incomplete commitments remain open. MIT submission, approval and posting are not inferred from opening a form.

Core files: src/commitment-preparations.mjs, src/commitment-payment-close.mjs, public/commitment-preparations-ui.mjs and the existing processor/payment UI modules. Relevant tests cover encryption/reload, concurrent saves, uncertain-response retries, authorization/CSRF, restoration and fully paid versus partial closure. Keep fictional data in tests and .runtime previews; do not use live payments as test fixtures.
