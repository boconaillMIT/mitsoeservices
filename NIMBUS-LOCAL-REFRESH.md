# Nimbus refresh from the app

At `/nimbus`, Brian can choose **Refresh Nimbus using my saved credentials**. This starts the existing loopback worker on his configured PC without a Cognos download or browser upload. The worker uses the centrally verified Nimbus Warehouse SQL, restricted by `COST_COLLECTORS_ACCESSIBLE`, with Brian's saved Warehouse credentials. The SQL was previously compared with the Cognos export; this path runs the equivalent Warehouse extraction rather than automating Cognos's browser.

The PC must remain on and connected to MIT/VPN for extraction. The helper starts at Windows sign-in using the existing current-user worker task. Closing the browser does not stop the running extraction. Progress is available on reopening Nimbus. A different PC still needs its own configured worker. This pilot is enabled only for `oconaill`, publishing to the existing **school-administrator-only** school dataset. Unit datasets, grants, and scheduled jobs are unchanged.

## Trust and publication

- Ticket issuance requires Brian's real, current SoE administrator session and a same-origin JSON request. A dedicated, expiring Ed25519 capability binds the operation, school scope, owner, job, nonce, approved query, and column definition. No passwords or Quickbase tokens are sent to the browser or Netlify by the worker.
- The loopback bridge pins the exact hosted origin, opener and nonce. The local worker verifies the site public key, Warehouse username, scope, age, query constraints and consumed-job replay protection. This mode accepts only `nimbus-refresh-start`.
- The worker makes a read-only Warehouse transaction. Temporary batches are compressed and encrypted with a random memory-only AES-GCM key. Successful and failed jobs clean up their temporary directory. Process termination may leave ciphertext whose key is no longer available.
- Batches are uploaded with the signed capability; current SoE administration and Nimbus visibility are rechecked for each operation. Compressed financial rows are encrypted in the existing Quickbase snapshot repository. Pending search metadata and final manifests are encrypted in the existing Nimbus Blobs store, as are temporary search caches.
- Every saved batch is read back and hashed. The server verifies sequence, duplicate transaction keys, exact row count and exact base/non-base cent totals before conditionally changing `head:school`. A competing publication is never overwritten. Failed runs retain the previous head and original history. The original flat Nimbus Quickbase tables are not modified.
- The browser displays publication time, source extraction completion time and row count. A completed refresh does not change account spending estimates.

## Search compatibility

The legacy source and existing unit snapshots retain the deployed search behavior: comma-separated phrases, AND/OR, exclusions including document type/code, year lists/ranges, column filters, and global sorting. The new large snapshot uses bounded parallel batch scans and encrypted continuation state to compute exact totals and globally sorted pages without loading all 1.5 million lines into one function request. Progress is shown while searching. Identical completed searches are reused for one hour for that immutable run and filter set. Broad first searches and uncached later pages can take longer; fiscal-year filters reduce the scan.

The search endpoint authorizes the scope before accessing any data or cache. Cursors are encrypted and authenticated and bind the dataset, filters, sort, page and expiry. Older partial indexes are treated conservatively so they cannot hide document-type matches.

## Files and deployment

Hosted code: `src/nimbus-quick-refresh.mjs`, `src/nimbus-refresh-index.mjs`, `src/nimbus-data.mjs`, thin function wrapper, and `public/nimbus*.{js,mjs}`. The installed worker is the sibling `MITSOEServices-Worker` directory. Its new module is `sync_app/nimbus_refresh.py`, with the bridge branch in `sync_app/web.py` and mode-specific bridge HTML/JavaScript. The pinned site public key remains `.runtime/report-refresh-public-key.txt`. No private signing key is installed in the worker.

`.runtime/package-nimbus-refresh.mjs` packages only the Nimbus data and refresh endpoints with current canonical policy modules. `.runtime/nimbus-refresh-release.mjs` preserves every other production function digest and public file, creates an actual production-context deployment, checks anonymous rejection, and writes a release receipt. Never promote a preview to production or overwrite a concurrent release with an old full-site build.

Validation: fictional authorization, revocation, visibility, signature, replay, encryption, batch-control, publication-conflict, pagination, global sort, AND/OR, column-filter and source-compatibility tests, plus the installed worker's signature and encrypted-staging tests. A real browser-initiated refresh verifies the installed workflow separately.
