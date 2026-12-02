# One-button account refresh

The published account page installs **Refresh balances and commitments** for school administrators. It refreshes and publishes in one operation, preserving the existing published estimate for every account. The previous manual connection/publish workflow remains under **Advanced refresh options**. Nimbus has its own background refresh button; see `NIMBUS-LOCAL-REFRESH.md`.

## Security and data flow

1. The app opens the loopback helper window and requests a signed refresh ticket from `account-quick-refresh` using the user's normal session. Ticket creation and publication require school-administrator access and same-origin JSON POST.
2. The server signs the exact operation, user, nonce, expiry, prior report version and saved estimates with the existing `WORKER_JOB_PRIVATE_KEY`. No Warehouse credentials are in the ticket.
3. The local helper pins the site's public key, verifies the signature, expiry, nonce and own Warehouse username, and refuses previously consumed tickets. Only this named account refresh is permitted. This automatic mode does not enable arbitrary queries, exports, configuration writes or the older general connection protocol.
4. The helper reads the latest Warehouse fiscal period and matching prior-year period, plus current Quickbase payment/commitment allocations. It uses the installing user's credentials. Those credentials remain DPAPI protected locally.
5. Publication rechecks the signed-in administrator, signature, ownership, expiry and unchanged shared-report version. The server restores the ticket's estimates regardless of client-provided values, recalculates balances after projections, normalizes the report and conditionally replaces the snapshot. A competing publication is never overwritten.

Existing estimate amounts and their original as-of date remain unchanged. A new account receives $0 pending review. Missing prior-year data stays unavailable. Failure leaves the previous report available. Source account scope and incoming/outgoing commitment rules are unchanged.

## This PC

The worker is in the sibling `MITSOEServices-Worker` folder. `start_background.py` starts its loopback-only service without opening browser tabs or running reports. The current-user interactive Windows task `MITSOEServices-ReportWorker` launches it at sign-in, with limited privileges and no stored Windows password. Reports run only when requested. This PC must be on and connected to MIT/VPN. Other computers still need their own configured worker.

Local additions: `sync_app/quick_refresh.py`, the quick-refresh branch in `sync_app/web.py`, mode-specific `templates/hosted_bridge.html`, and `static/hosted_bridge.js`. The pinned public key is `.runtime/report-refresh-public-key.txt`; the private signing key is never copied into the worker. Preserve the existing signing key when deploying, and do not put decrypted deployment or Warehouse secrets into source control.

## Release and validation

`.runtime/package-quick-refresh.mjs` builds only the new endpoint, using the current shared access/visibility readers. `.runtime/quick-refresh-release.mjs` preserves the current production function and asset manifests and adds only this endpoint and the two browser files. It creates a production-context deployment, not a promoted preview. Keep newer unrelated releases intact.

Validation includes server permission, origin, signature/ownership/version checks; local Ed25519, nonce, expiry and credential-owner checks; anonymous production denial; and a real single-click browser refresh through publication. The completed browser run preserved all 1,407 published spending estimates exactly. Its receipt is `.runtime/one-click-refresh-verification.json`. All test financial amounts are fictional.
