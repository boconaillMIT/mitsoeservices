# Nimbus refresh from the app

At `/nimbus`, Brian can choose **Refresh Nimbus using my saved credentials**. This starts the existing loopback worker on his configured PC without a Cognos download or browser upload. The worker uses the centrally verified Nimbus Warehouse SQL, restricted by `COST_COLLECTORS_ACCESSIBLE`, with Brian's saved Warehouse credentials. The SQL was previously compared with the Cognos export; this path runs the equivalent Warehouse extraction rather than automating Cognos's browser.

The PC must remain on and connected to MIT/VPN for extraction. The helper starts at Windows sign-in using the existing current-user worker task. Closing the browser does not stop the running extraction. Progress is available on reopening Nimbus. A different PC still needs its own configured worker. This pilot is enabled only for `oconaill`, publishing to the existing **school-administrator-only** school dataset. Unit datasets, grants, and scheduled jobs are unchanged.

## Weekly updates without Codex

The Windows task `MITSOEServices-AutomaticReports` runs `automatic_reports.py` with the installed worker's `pythonw.exe`, checking monthly accounts first and weekly Nimbus second. It replaces the now-disabled Nimbus-only task. It checks at logon and every 15 minutes, independently of Codex, Node, browser cookies, and the loopback web service. It uses least privilege, saves no Windows password, prevents overlapping task instances, and catches up after the machine becomes available. Windows must be signed in; the screen can be locked. Sleeping, powered-off, signed-out or VPN-disconnected computers cannot extract Warehouse data. See `AUTOMATIC-ACCOUNT-REFRESH.md` for the combined task and estimate-preservation details.

The actual report schedule remains in **Settings → Automatic reports**. Nimbus is enabled for Monday at 09:00 America/New_York with catch-up. Per-report off, global pause, and changes to time/frequency are honored at the next check. The initial next run is December 7, 2026. A successful manual refresh after a weekly due time also satisfies that week's refresh. Other report schedules are preserved. The previous Codex weekly automation is paused.

This PC has an Ed25519 computer key in `.secrets/nimbus-scheduler.bin`, DPAPI-protected for its Windows owner. Only its public key is registered in the existing worker registry, with kind `nimbus-local-v1` and scope `school-nimbus-only`. Its authorization expires December 2, 2027, and can be revoked through the existing worker management API. Neither the Warehouse password nor the private computer key is uploaded. The computer key cannot log into the website, read financial data, change permissions, request other reports, or bypass current SoE administrator access.

`nimbus-schedule` verifies the signed computer check-in, timestamp, replay protection, expiry, revocation, current school administrator role, Nimbus visibility and central preferences. Only a due, enabled, approved Nimbus query can receive the same short-lived refresh ticket used by the manual button. Scheduled tickets also bind the computer ID; its revocation is rechecked on every upload. Each weekly window has an hour between retries and at most three attempts. Local invalid/expired/locked Warehouse credentials pause further attempts until the saved credential file changes. Missing VPN does not consume a report attempt. The prior dataset remains published on any failure.

The catalogue's `scheduled_transport: nimbus-local-v1` routes Nimbus away from the older generic pilot worker, preventing duplicate private-pilot runs. This new computer advertises only that transport. It appears as a compatible Nimbus scheduler in the existing settings screen. The independent task's latest safe status is `.runtime/nimbus-schedule-state.json`; no financial rows or secret values are logged there.

Deployment uses `.runtime/package-nimbus-schedule.mjs` and `.runtime/nimbus-schedule-release.mjs`, adding only `nimbus-schedule` and updating the refresh, settings and old-worker handlers. The real Windows task completed a signed, authenticated **not-due** check with exit result 0 and the correct next Monday due time. No extra full extraction was run merely to test scheduling; the same extraction/publication pipeline was already verified by today's manual refresh.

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
