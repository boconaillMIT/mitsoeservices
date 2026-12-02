# Published account table

The Dean’s discretionary and All SoE-controlled account views use `public/report-table.mjs` for per-column filtering and sorting. Headers stay visible inside a keyboard-accessible scrolling region. Text columns match substrings; amount columns accept inclusive minimum/maximum dollar amounts, including negative amounts and zero. Unavailable values stay last when sorting and do not match an active amount range.

Column filters combine with the existing view, account search and optional account list. Filtering and sorting run on every matching row before pagination. Matching totals and CSV export use the same filtered, sorted set. Clear column filters and sorting retains the existing view/search/account list.

The release retains the already published prior-year comparison and local quick-refresh controls. It changes presentation only; no financial records, stored reports or access grants are written.

Validation: `node --test report-table.test.mjs reports.test.mjs`; fictional 205-row browser preview verifies combined filters, descending balance sort and fixed headers after scrolling.
