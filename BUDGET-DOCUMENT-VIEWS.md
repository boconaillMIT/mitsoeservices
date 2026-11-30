# Budget document views

Address: `/soe-hq/budget/fy28/documents`, linked from the Budget menu and FY28 cycle.

The thirteen budget-document views correspond to the QuickBase dashboard's report IDs 31, 34, 35, 27, 28, 29, 54, 22, 23, 56, 55, 26 and 58. Definitions were inspected on November 30, 2026. The source comparison preserves each report's selected fields, grouping, category and funding-presence filters, and report-specific formulas. Faculty hire slots remain excluded from the site's budget views.

## Figures and decisions

The default is **Latest meeting decisions**. The server reads the current requests once and joins HQ Budget Decisions by cycle, department and request ID, using the same `applyDecision` calculation as Meetings Roll-up. Source endorsements and historical approvals never become current recommendations. Pending amounts remain blank; a saved decline is zero funding. A partial award is the recommended amount, not a full award or a final decline of the balance.

Latest-decision views include SCC. Provost funding stays a single total: HQ decisions do not provide an authoritative Provost base/non-base split. Requested base and non-base amounts remain visible separately. D2 requests and decisions shows current recommendations, not historical awards.

**Original QuickBase report comparison** reads the original endorsement or approval fields. These are clearly distinguished from the latest recommendations; source reports that did not include SCC retain their original columns. Top summary cards always show current HQ decisions for the selected filters and say so.

No report view writes to QuickBase. Individual asks link to Meetings Roll-up for source and decision edits through its existing confirmation, permissions, audit and concurrency controls.

## Classification and ranking

Teaching, staffing and other-support views use only `SoE Budget doc categories`. An explicit current category takes precedence. When it is blank, the latest-decision view can use the preceding year's category for the same Nimbus request type, but only if all categorized records of that type agreed. This is labelled as a prior-year grouping and does not write to QuickBase. Ambiguous patterns remain uncategorized. Original source comparison always uses the actual source category. An uncategorized queue shows all asks omitted by category-specific tables, their requested totals and links. All asks remain in the overall summary, Table 1, Table 2 and D2 totals.

Ranking groups retain the current source grouping, or the preceding year’s unambiguous grouping for that unit when blank. School priority comes from `SoE Priority Rank`; department priority is separate. Positive Provost recommendations without a School rank remain in Table 4 below ranked lines, with an explicit count. Ranks are never inferred from funding or department ordering.

## Interaction and security

Unit, decision and search filters precede all totals and grouping. Columns sort ascending/descending; missing values sort last. CSV reflects the selected view, basis and sort, with spreadsheet formula-injection protection. Print-current and print-all retain filter/basis labels. SoE is red, Provost blue and SCC purple throughout.

Both the page and the `budget-hq-data?cycle=fy28&view=document-reports` endpoint require school-wide budget read access. Department-only grants cannot access this all-school report even by adding an authorized department parameter. Responses are no-store. Source JSON, source notes and credentials are not returned. Request pagination fails closed on partial, changed or duplicate records; unavailable HQ decisions fail the report rather than substituting source funding.

Tests: `budget-document-reports.test.mjs`; browser QA uses fictional requests and saved decisions only. Follow the budget wallet and submission release invariants in AGENTS.md before release.

## Verified release — November 30, 2026

Published the thirteen views and editable Provost percentage field in production release `6b0d9f5e5bb1cf2dcd1aac94`, from protected draft `6b0d9e3a340ef1dae41aac01`. Follow-up display release `6b0da0b880fb562f28c076a2`, from protected draft `6b0da05076f6e310325ca3c8`, labels undecided chart rows Pending rather than zero.

All 602 tests passed. Browser checks with actual staged assets and fictional data preserved the top wallet charts and full-submission links for all ten academic units, history switching, a decision save, retry, and restricted department grants. Authenticated live checks confirmed thirteen selectors, latest decisions as default, populated teaching groups, and the editable Provost percentage fields. The final live chart shows Pending for undecided units. Unauthenticated page redirects and data API protections passed; all 53 functions were retained. No live budget requests, HQ decisions, grants or source classifications were changed by release testing.


## QuickBase dashboard preparation and Budget Office reports

The selector follows the exact dashboard sequence: **Budget Preparation** (review decisions, then the Provost rank shortcut); **For the SoE Budget Document** (the existing thirteen reports, unchanged order); **Nimbus submission - Budget Office** (report 61). There are sixteen shortcuts covering fifteen unique QuickBase reports. Both rank shortcuts point to report 54 and use the same calculation, filters and rankings; their labels match their dashboard context. Printing follows this same order.

Report 14 uses the original request, request type, requested base/non-base, source endorsements and initial declines in source-comparison mode, sorted by department, funding source and funding type. Its default view shows current request descriptions, current HQ decisions, planned SoE/Provost/SCC funding and declined asks. It is the first selection on page load.

Report 61 groups by department and, in source-comparison mode, sums Dean TBA SWEB (55), Provost approved base (42), Provost approved non-base (43), and SoE approved non-base (44). Its default uses current HQ recommendations and pending counts. Historical approval fields and Dean TBA SWEB never replace current meeting decisions or acquire invented current amounts. The source chart uses the same approved fields as its table, with Dean TBA SWEB listed separately in the table rather than added to approved funding.

Additional field IDs 9, 11 and 55 are included in the protected server snapshot for these reports. No source review notes, permissions or financial records are changed. Preparation/Office regression tests verify source ordering, matching rank shortcuts, pending decisions, exact source columns and the distinction between recommendations and approved funds.

Published November 30, 2026: production `6b0dba3085debbf2abc25f30`, verified draft `6b0db31c1de06a026e5c4570`, previous production `6b0da0b880fb562f28c076a2`. All 605 tests passed. All 53 functions and 93 unrelated public files were preserved. Authenticated live browser checks confirmed the three dashboard sections, sixteen shortcuts in QuickBase order, default Review Decisions view, latest-decision basis, ten Budget Office unit rows, and no page-level horizontal overflow. Unauthenticated data protections and sign-in redirects passed. No budget requests, decisions or permissions were changed by testing.
