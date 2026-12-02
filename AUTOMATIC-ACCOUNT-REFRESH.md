# Monthly balances and commitments

Brian's account balances and Quickbase commitments refresh monthly on day 1 at 09:00 America/New_York. The first scheduled run after setup is January 1, 2027. The existing Nimbus schedule remains Monday at 09:00. Both can be changed or turned off in **Settings → Automatic reports**. The worker checks central settings every 15 minutes and catches up after a missed due time when the machine and MIT/VPN are available.

The single Windows task `MITSOEServices-AutomaticReports` runs `automatic_reports.py`, which checks accounts first and Nimbus second in separate worker Python processes. It runs at logon and on quarter-hour boundaries, with limited privileges, hidden windows, no saved Windows password and overlapping instances disabled. Windows must be signed in; a locked screen is fine. Codex, Node and a browser are not needed. The superseded `MITSOEServices-Nimbus-Automatic` task is disabled. The loopback helper task remains available for manual refresh buttons.

## Estimate preservation

The automatic endpoint uses the same `issueAccountRefresh` and `publishAccountRefresh` helpers as the manual button. Each ticket signs the current report version, owner, nonce, scope-specific computer, pending-commitment setting, original estimate as-of information and every existing account's exact saved estimate. The local worker uses its owner's Windows-encrypted Warehouse credentials and Quickbase token to read new account balances and commitments. Its existing `sync_app.quick_refresh.run` restores the ticket's estimates before returning results.

Publication independently verifies the ticket and current administrator/computer authorization, and restores every estimate again server-side regardless of incoming values. It retains the original estimate as-of date and recalculates balances after projections using the updated balances and commitments. New accounts get a zero estimate pending review. Missing existing accounts, stale data, changed pending mode or a concurrent change to the shared report prevent publication. A newer report or estimate edit is never overwritten. Publication is atomic and scheduled publication retries are idempotent.

Setup verified that all **1,407** existing spending estimates and the complete published account snapshot stayed unchanged. The real Windows task completed an authenticated, successful **not-due** check for accounts, returning January 1 at 09:00 Eastern, and a successful Nimbus check returning December 7 at 09:00. A duplicate full Warehouse run was not required to configure scheduling; the underlying manual extraction/publication path had already been exercised with the saved credentials.

## Authorization and local files

Accounts use their own Ed25519 key in `MITSOEServices-Worker/.secrets/account-scheduler.bin`, protected with current-user Windows DPAPI. Only the public key is registered with the existing worker registry, using kind `accounts-local-v1` and scope `school-accounts-only`. This key cannot request Nimbus or another user's data, grant access, sign into the website, or change schedules. Every request checks a fresh signed timestamp, replay protection, expiry, revocation and Brian's current school administrator role. The Warehouse password, Quickbase token and private computer keys stay on the PC.

The central catalogue routes balances to `accounts-local-v1` so the older general pilot worker cannot also claim them. Nimbus's separate key and transport are unchanged. The shared controller checks report enabled/pause/catch-up preferences. Report attempts are bounded to three per due window with an hour between retries; absent VPN does not consume an attempt. Invalid/expired Warehouse credentials pause attempts until the saved credential file changes. Failures keep the existing shared report.

Installed scripts: `account_scheduler.py`, `automatic_reports.py`, the shared `nimbus_scheduler.py` client, and `sync_app/quick_refresh.py`. Safe local status is in `.runtime/account-schedule-state.json`, `.runtime/nimbus-schedule-state.json` and `.runtime/automatic-reports-state.json`. Source copies and fictional tests are in `local-worker`. Install `Install-Automatic-Reports.ps1` into the installed worker's `.runtime` directory. Enable the combined task and confirm a successful check before disabling the old Nimbus-only task; never run both as independent primary schedulers.

## Server and release

`src/account-schedule.mjs` handles signed computer status, claim, publication and failure messages. `src/account-quick-refresh.mjs` supplies the shared preservation helpers and retains its normal session/origin protection for manual use. Settings recognizes the accounts-only transport. The release adds `account-schedule` and updates only `account-quick-refresh`, `report-settings` and `worker-pilot`, preserving all other production functions and public assets. Scripts and receipts are in ignored `.runtime` files prefixed `account-schedule`.

Validation covers exact preservation, as-of dates, after-projection calculations, concurrent estimate edits, missing accounts, wrong devices, revoked roles, pause, absent VPN, monthly boundaries and missed-date catch-up; local tests cover signed-ticket forwarding, explicit server confirmation of preservation, and unchanged Nimbus operation.
