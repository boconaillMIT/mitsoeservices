# HQ commitment tracker

The HQ landing page links to `/.netlify/functions/commitments-page`; the old `cost-share-page` address redirects there. This initial release is school-wide HQ only: Full Read can view; Full Write/Admin can upload evidence, record proposals, add notes and review proposals. No unit portal or new access grants are created.

The API is `/.netlify/functions/cost-share`. It authorizes before querying. POST requires same-origin JSON. Downloads repeat HQ authorization and bind each document to its commitment; files are downloaded as attachments with no-store/nosniff headers.

## Source and financial meaning

`loadCostShareSources` reads existing commitments and payment records. It includes all Active/Pending outgoing commitments across all years, regardless of category or balance. Zero and negative balances remain visible until the source is closed. Closed and incoming commitments are excluded. The legacy data URL and storage keys are retained to preserve saved notes, documents and correction history. Department is field 12; Second Unit is field 63. Each commitment appears once, and unit filtering matches either unit without dividing its financial amount.

SoE understanding starts from the recorded commitment minus Actual payments. Unit contributions start unknown. Known subtotals and unknown counts are separate. Proposed changes do not enter totals until accepted by HQ. Accepted understandings are saved separately from the original commitment/payment records; source figures remain visible. An SoE adjustment is ignored and flagged for review if QuickBase changed since its approval.

## Storage and review

Encrypted tracker state uses the existing NIMBUS_SNAPSHOTS_TABLE/NIMBUS_DATA_KEY infrastructure, namespace `school-cost-share-<deployment>`, unique key prefix `cost-share-v1:<deployment>:`. Writes use QuickBase update_id and application versions. Notes and decisions receive server-generated actor/time stamps. Rejected and accepted proposals remain in history.

Supporting documents use the dedicated QuickBase table in src/cost-share-file-table.json. PDF, EML, MSG, DOCX, XLSX, TXT and common image formats are limited to 3 MB and validated by file signature. Marking a proposal Documented requires attached evidence. Files are never public assets or committed to Git.

## Interface and checks

The table supports global, unit, year, evidence and column filters; numeric/text sorting; CSV; sticky headers and a sticky action column. Detail tabs separate current understanding, proposals, review, documents and notes. Draft form text survives tab switches; saved proposals survive navigation/sign-in renewal. Unsaved edits trigger the browser leave-page prompt.

Tests use fictional records only: `node --test cost-share.test.mjs`. Release scripts must read the current shared DEPLOYMENT-CHECKS.md and import its scripts/startup-deployment-check.mjs. Complete previews must pass assertStartupEndpoints; production must pass checkStartupRelease with release ownership and rollback protection. Preserve every current routing/branding artifact and unrelated function/asset. Function dependency archives must pass tools/check-function-archives.py and isolated signed-session checks before publication.
