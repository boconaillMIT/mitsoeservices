# Published account table

The Dean’s discretionary and All SoE-controlled account views use `public/report-table.mjs` for per-column filtering and sorting. Headers stay visible inside a keyboard-accessible scrolling region. Text columns match substrings; amount columns accept inclusive minimum/maximum dollar amounts, including negative amounts and zero. Unavailable values stay last when sorting and do not match an active amount range.

Column filters combine with the existing view, account search and optional account list. Filtering and sorting run on every matching row before pagination. Matching totals and CSV export use the same filtered, sorted set. Clear column filters and sorting retains the existing view/search/account list.

The release retains the already published prior-year comparison and local quick-refresh controls. It changes presentation only; no financial records, stored reports or access grants are written.

Validation: `node --test report-table.test.mjs reports.test.mjs`; fictional 205-row browser preview verifies combined filters, descending balance sort and fixed headers after scrolling.

Account outlook defaults to Active + Pending commitments. The local worker defaults and refresh form checkbox also include Pending; the saved published report carries include_pending=true so one-click refreshes retain that selection. Financial allocations still require valid Outgoing parents and Projected FY27 payments.

Account numbers and payment allocation labels open their QuickBase records in a new tab. Published report reads resolve account numbers to internal catalog record IDs after school authorization, using only record ID and Cost Object fields. Account links never substitute a cost object number for an internal ID. Missing or ambiguous IDs remain plain text; lookup failure retains the saved report. Refresh output includes account_record_id from the catalog. No records or permissions are changed.

FY27 income / funding (net) is column 4. Prior-year balance and delta are collapsed by default behind Show prior-year comparison; collapsing clears their column filters/sort so hidden controls cannot affect results. Income remains in the full CSV export. A breakdown exposes revenue, net transfers, and budget allocations excluding carryforward. Negative means net funding out. Income is informational and never added again to balances or projections.

Source: Warehouse SUMMARY_STATEMENT_DETAIL at the same fiscal period as the account report, using the established School Of Engineering/open-account/GL/report-type filters. Revenue uses LEVEL2_CATEGORY=Revenue; transfer classification uses LEVEL3_CATEGORY=Transfers & Cost Sharing; Draft Transfers are excluded. Budget allocations equal TOTAL_INSTITUTE_BUDGET minus actual CCF carryforward budget transactions (BASE_AMOUNT + NON_BASE_AMOUNT, status C). FYTD_INSTITUTE_BUDGET is phased budget and is deliberately not presented as receipts. Carryforward is excluded from new funding, while the full annual current-year budget allocation is included. This is net funding, not gross bank receipts.

The separately protected report-account-links endpoint returns record IDs and period-matched funding for authorized school readers; same-origin school-admin POST saves only a validated funding supplement under the existing reports store with conditional writes. Existing published-report, sign-in and refresh backend functions are preserved. The local worker report_funding module extracts the new data; advanced publish and one-click refresh save the supplement after the ordinary account report succeeds. Failed funding extraction leaves existing report calculations intact; source as-of is shown. Source copy: tools/worker-report-funding.py.

Checks: 16 report/link/authorization tests passed, component totals reconciled, real Warehouse data validated and stored for 374 existing report accounts, fictional browser verified 8 default/10 expanded columns and the income breakdown. Existing balances, payment allocations and spending estimates were not modified by the funding supplement.

Expected additional income is a shared FY27 projection overlay, separate from reported income and spending estimates. School administrators edit it through the row's Edit button; school readers see the amount and projected result. The full amount is added once (not prorated) to After projections, totals and CSV. Unknown base projections stay unavailable. Reduce the expected amount as income arrives to avoid double-counting.

Storage: existing reports store, expected-income:FY2027, with one entry per validated report account. Server stamps actor/time, appends change history and issues a revision. Saves reject stale per-account revisions and competing store writes; same-origin JSON and school-admin authorization apply. Report refreshes never write this key. Advanced reports remove the overlay before publishing their base snapshot so repeated publication cannot compound income. If projection metadata fails to load, the public table withholds projected balances instead of silently excluding saved expected income.

Validation: 18 tests passed, including full-amount application, repeated-load and publish protection, missing base values, stale edit rejection and immutable audit history. Fictional browser save/reload verified the editor and recalculation; no live forecast was changed for testing.
