# Account report refresh — December 1, 2026

The local Windows worker is restored in the sibling `MITSOEServices-Worker` folder. Start it with `Open-Worker.cmd`; save credentials with `Save-Credentials.cmd`. It listens only on 127.0.0.1:8767. Passwords remain encrypted for the Windows user. The hosted refresh screen still requires a school administrator, an explicit local-window connection, and a valid site session for each report request.

The worker adds matching prior-fiscal-period balances using the same read-only Warehouse extraction and the user's own Warehouse access. Missing rows and query failures remain unavailable. Prior-year failure does not invalidate an otherwise usable current report. Delta means current balance minus prior-year balance. Open-period comparisons explicitly warn that the historical fiscal-period snapshot is not matched to the same day.

The shared report retains its October 23 source and publication dates. Only matching prior-year balances were added; current balances, commitments and spending estimates were preserved. A separate read-only November refresh verified the current/prior query path. No new full report or recalculated spending estimates were published.

This installation has no transferred spending-adjustment database from the previous computer. The local connection window warns users to review estimates before publishing a full refresh. Existing published spending estimates were not reset. Do not claim that original adjustment inputs have been restored.

Known current permission scopes include separate RCT, Donation Requests, AeroAstro finance and department-budget viewer grants. Report functions must recognize these valid entries without allowing those grants to inherit school-wide report access. Visibility readers must recognize the AeroAstro finance flag. Both readers retain strict validation; do not ignore unknown scopes/flags to make a page load.

Guarded release: `.runtime/package-comparison-functions.mjs` builds only report-page, report-access and published-report. `.runtime/finalize-comparison-release.mjs` preserves the latest production asset/function manifests, replaces only reviewed artifacts, creates an actual production-context deploy and uploads required bytes. It verifies anonymous denials and preserves unrelated concurrent releases. Never promote an incomplete artifact-build preview or an old pending deployment. The final receipt is `.runtime/account-comparison-receipt.json`.

Validation: 31 application tests plus 4 worker tests passed. A real signed-in browser displayed the populated comparison and completed the consent/handshake through to the period and report controls. No synthetic production identity was used. The test connection was disconnected afterward; the local service remains running.
