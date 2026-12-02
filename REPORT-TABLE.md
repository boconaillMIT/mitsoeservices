# Published account table

The Dean’s discretionary and All SoE-controlled account views use `public/report-table.mjs` for per-column filtering and sorting. Headers stay visible inside a keyboard-accessible scrolling region. Text columns match substrings; amount columns accept inclusive minimum/maximum dollar amounts, including negative amounts and zero. Unavailable values stay last when sorting and do not match an active amount range.

Column filters combine with the existing view, account search and optional account list. Filtering and sorting run on every matching row before pagination. Matching totals and CSV export use the same filtered, sorted set. Clear column filters and sorting retains the existing view/search/account list.

The release retains the already published prior-year comparison and local quick-refresh controls. It changes presentation only; no financial records, stored reports or access grants are written.

Validation: `node --test report-table.test.mjs reports.test.mjs`; fictional 205-row browser preview verifies combined filters, descending balance sort and fixed headers after scrolling.

Account outlook defaults to Active + Pending commitments. The local worker defaults and refresh form checkbox also include Pending; the saved published report carries include_pending=true so one-click refreshes retain that selection. Financial allocations still require valid Outgoing parents and Projected FY27 payments.

Account numbers and payment allocation labels open their QuickBase records in a new tab. Published report reads resolve account numbers to internal catalog record IDs after school authorization, using only record ID and Cost Object fields. Account links never substitute a cost object number for an internal ID. Missing or ambiguous IDs remain plain text; lookup failure retains the saved report. Refresh output includes account_record_id from the catalog. No records or permissions are changed.
