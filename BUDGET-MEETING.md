# Final budget meeting

The FY28 cycle links to `/soe-hq/budget/fy28/meeting`. School-wide budget readers can view and download; school-wide writers can save decisions. Department-only grants cannot open the consolidated page or its data/export endpoints.

The page and Excel use the same model in `public/budget-meeting-model.mjs`: every current request, unit subtotals, and an overall total, with planned SoE and Provost amounts. SCC requests remain a separate requested amount, not a saved HQ commitment. Pending plans remain blank. Filters affect the displayed table; Excel always includes all requests.

Inline edits use the existing HQ decision endpoint, dollar or percentage allocation rules, audit stamps and optimistic versions. Unit pages and this page share the same QuickBase decisions. No historical Approved fields are changed. Download requires the displayed snapshot revision; concurrent changes require a reload before export. Unsaved drafts block export and printing.

Excel is a dated snapshot, not an import mechanism. Refresh it from the website after further decisions. The export uses a blank styled template, produces numeric cells and subtotal formulas, and treats notes and descriptions as text. Real workbooks, source snapshots and release receipts stay outside Git.

Keep the existing unit briefing, wallet extract, submission links and their access checks when changing this view. Synthetic integration tests cover totals, shared decisions, stale downloads, workbook formulas, unavailable storage and restricted grants in `budget-meeting.test.mjs`.

Release verified 2026-11-28: production 6b0b5a23741312c5642fdf3c, draft 6b0b59915b887af8a363733d. All 564 tests passed. All 53 existing functions and 85 unrelated public files were preserved. Browser checks covered the live meeting totals, unit filter and Excel download; staged fictional-data checks covered shared decision saves, wallet placement/retry and department-only permissions. No live decision records were changed during verification.

Exact dollar decisions use Decision Mode, Supported Amount, SoE Amount and Provost Amount in the existing HQ Budget Decisions table. In dollar mode the three whole-dollar amounts are authoritative; derived percentages are retained for context. Their sum is validated and the award cannot exceed the request. Percentage saves explicitly clear obsolete dollar fields. Existing percentage-only decisions remain unchanged. Old percentage-only tabs must reload before replacing a dollar award. Both meeting and unit editors offer the two entry methods.

Dollar entry release verified 2026-11-29: production 6b0c6e6f1ba88dab24a81cbc, draft 6b0c6dd4dbf41b5909bf0d2b. All 573 tests passed. The four additional QuickBase fields were created without changing decision records. Staged browser checks covered exact saves/reloads, shared unit values, Excel, wallet placement and retry, and scoped access. The live page exposes both input modes and its Excel download was verified without making live decision writes.
