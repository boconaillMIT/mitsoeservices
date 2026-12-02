# Local Nimbus module

Source copy of the module installed in the sibling MITSOEServices-Worker/sync_app directory. Install it as sync_app/nimbus_refresh.py in the existing worker, not as a standalone program.

In the existing desktop-only, CSRF-protected /hosted-report-api route, handle action nimbus-refresh-start by importing .nimbus_refresh.start and returning jsonify(start(body)). The hosted bridge must allow this action only in mode=nimbus-refresh, pin the exact hosted origin/opener/nonce, and pass the signed request unchanged. The installed bridge already implements this.

The pinned public key comes from the existing account-refresh installation. Do not copy the private signing key or credentials into this directory. Run the fictional test from the installed worker folder with its own Python environment. Restart the worker after installing an update; do not restart it while a report is running.

See NIMBUS-LOCAL-REFRESH.md at the repository root for the full data flow and deployment details.

For independent scheduling, install `nimbus_scheduler.py` in the worker root and `nimbus_refresh.py` in `sync_app`. Configure the machine key with the worker Python and `nimbus_scheduler.py --configure`; register only the resulting public key through the authorized deployment process. Put `Install-Nimbus-Schedule.ps1` in the worker's `.runtime` directory and run it as the Windows owner. It installs a hidden, current-user, least-privilege task. It does not contain or save a Windows password. The central Nimbus schedule and transport must also be configured; installing the task alone does not authorize a computer.

The task can be disabled in Windows Task Scheduler; the report can be turned off in the site's Automatic reports settings; and the computer can be revoked through existing worker management. Never copy a DPAPI-protected key or credentials to a different Windows user or PC. The local scheduler tests use fictional controllers and data only.

The current installation uses the combined `automatic_reports.py` runner and `Install-Automatic-Reports.ps1`, not the legacy Nimbus-only installer. Put `account_scheduler.py`, `nimbus_scheduler.py` and `automatic_reports.py` in the installed worker root and `quick_refresh.py` in its `sync_app` directory. Configure and register the separate account-only public key through the authorized setup process, enable the combined task, confirm its authenticated checks, and then disable the old Nimbus-only task. See `AUTOMATIC-ACCOUNT-REFRESH.md` for the monthly preservation and concurrency controls.
