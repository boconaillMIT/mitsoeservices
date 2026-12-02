# Local Nimbus module

Source copy of the module installed in the sibling MITSOEServices-Worker/sync_app directory. Install it as sync_app/nimbus_refresh.py in the existing worker, not as a standalone program.

In the existing desktop-only, CSRF-protected /hosted-report-api route, handle action nimbus-refresh-start by importing .nimbus_refresh.start and returning jsonify(start(body)). The hosted bridge must allow this action only in mode=nimbus-refresh, pin the exact hosted origin/opener/nonce, and pass the signed request unchanged. The installed bridge already implements this.

The pinned public key comes from the existing account-refresh installation. Do not copy the private signing key or credentials into this directory. Run the fictional test from the installed worker folder with its own Python environment. Restart the worker after installing an update; do not restart it while a report is running.

See NIMBUS-LOCAL-REFRESH.md at the repository root for the full data flow and deployment details.
