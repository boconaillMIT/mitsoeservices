# Budget document views

Address: `/soe-hq/budget/fy28/documents`, linked from the Budget menu and FY28 cycle.

## QuickBase format contract

The selector follows the QuickBase dashboard: Budget Preparation (14 and a shortcut to 54), For the SoE Budget Document (31, 34, 35, 27, 28, 29, 54, 22, 23, 56, 55, 26, 58), then Nimbus submission - Budget Office (61). Sixteen shortcuts cover fifteen distinct reports. Both rank shortcuts use the same report calculation.

Every table preserves the original QuickBase field IDs, full field labels, column order and grouping in BOTH figure modes. Table reports display their group headers outside the column set; summary reports retain grouping fields as columns. Table 1 has exactly Department, Revised Request Description, Recurring (base) - DLC, Non-recurring (non-base) - DLC, and Total GIB $ Request - DLC formula. The rank table retains all fourteen original fields, with status and grouping as row groups rather than extra columns.

`fixtures/budget-report-columns.json` is the independently captured, non-sensitive format contract from the QuickBase report/field metadata audited November 30, 2026. It contains schema only, never financial records. Tests compare all sixteen shortcuts against it in both modes. Do not replace these formats with a shared shortened column set. Source comparison retains report-specific category/funding-presence filters, formulas and ordering (including review-report funding source/type). Department grouping, subtotals and overall totals use the same presentation model in HTML, print and CSV; totals are calculated from request rows once, never by adding subtotal rows again.

## Figure modes

The optional Saved HQ recommendations comparison uses the latest meeting decisions. Requests are read once and joined to HQ Budget Decisions by cycle, unit and request ID through the same `applyDecision` calculation as Meetings Roll-up. Current recommendations populate the legacy funding columns. Each such header has an HQ recommendation qualifier, and captions explicitly distinguish recommendations from final funding approvals, including columns whose historical QuickBase names contain Approved. Initial historical status is used only in source comparison; current rank groups show the current HQ decision. Pending recommendations stay blank; a saved decline is zero funding. Partial support is not silently turned into a final decline of the balance.

Provost base/non-base funding follows the request's known funding type for a base-only or non-base-only ask. A mixed or unclassified ask does not acquire an invented split. Its affected funding cells and subtotals stay blank, with a visible split-needed notice; the full Provost recommendation remains in the summary cards and applicable total columns. The source endorsement split is never substituted for a current HQ split.

SCC has a column only where the original report provided one, or contributes to a total only where the original formula includes it. For example, the original cost-sharing Total is SoE plus Provost and excludes SCC; Total Endorsed includes SCC. Omitted SCC plans are acknowledged outside the table and remain in the summary cards. Charts use the funders represented by their table, so an omitted funder is not added to a differently defined table total.

The default Current QuickBase figures view uses current source endorsements/recorded approvals without overlaying HQ recommendations. Dean TBA SWEB remains a separate QuickBase reference field in report 61 in both modes; it is never invented from HQ decisions or added to the chart's approval total. Faculty hire-slot request rows remain excluded under the existing site budget policy.

## Categories, priorities and descriptions

Explicit current document categories take precedence. If blank, latest-decision mode can use the preceding year's category for the same Nimbus type only when all categorized records of that type agreed. This is labelled and does not write to QuickBase. Ambiguous classifications remain in the uncategorized queue; they stay in overall requests and D2 totals. Source comparison always uses actual source classifications.

Current ranking groups use the source grouping or the preceding year's unambiguous unit grouping. School ranks are never fabricated from department priorities or amounts. Unranked positive Provost recommendations remain in their group with a visible count. The original request column remains original; revised-description columns use the current description in latest mode, with a small marker when the original description is the fallback.

## Interaction and security

Filters precede grouping and totals. Columns sort, missing values stay last, and every column remains accessible in the horizontally scrollable table rather than expanding the entire page. The table precedes its chart. CSV is formula-injection safe and contains the selected basis, original headers and reconciled grouping/subtotals. Print retains headers and qualifications. SoE remains red, Provost blue and SCC purple.

Both page and `budget-hq-data?cycle=fy28&view=document-reports` require school-wide budget read access. Department-only grants cannot access these all-school reports, even through guessed department parameters. Responses are no-store; no source JSON or source review notes are returned. Partial, duplicate or changing source pagination fails closed; unavailable HQ decisions never fall back to source funding. These reports perform no QuickBase writes. Request links lead to Meetings Roll-up's existing confirmation, audit and concurrency controls.

## Release records

Initial reports: production `6b0d9f5e5bb1cf2dcd1aac94`; pending-label correction `6b0da0b880fb562f28c076a2`. Preparation/Office additions: production `6b0dba3085debbf2abc25f30`, draft `6b0db31c1de06a026e5c4570`. Those releases preserved all 53 functions and passed the budget wallet/submission invariants. Format-parity corrections must follow the same guarded draft and approval process.

Format-parity corrections published November 30, 2026: production `6b0dbeac665a6c78be230939`, verified draft `6b0dbd5f3a1d763794c1d405`, previous production `6b0dba3085debbf2abc25f30`. All 610 tests passed. Browser checks covered all sixteen shortcuts in both figure modes, original headers including empty reports, group subtotals, filters/sorting, print headers, wallet/submission placement and restricted permissions. Authenticated live checks confirmed Table 1's exact five headings and ten department subtotals, the rank report's fourteen columns and row grouping, and a page without horizontal overflow. All 53 functions and 93 unrelated public files were preserved; sign-in and data protections passed. No live financial records or permissions were changed.
## All reports in one Excel workbook

The **Download all reports (Excel)** control exports sixteen worksheets in dashboard order, including both shortcuts to the rank report. Each sheet preserves its original QuickBase columns, grouping, subtotals and grand total through the same report model used by HTML, CSV and print. Sheet names are shortened only to respect Excel's 31-character limit.

The selected figure basis (current QuickBase by default) and unit/decision/search filters apply to every sheet. A custom column sort is carried into the selected report; other tabs retain their report order. Numeric cells remain numeric, pending or unresolved allocations remain blank, and subtotal formulas include each detail exactly once. All sheets include the basis, filter context, export time, source report link and applicable qualifications. No additional cover or audit tabs interrupt the QuickBase order.

The endpoint reloads the shared source and decisions and checks a stable snapshot revision against the page before creating the file. If figures changed, it returns a refresh message instead of exporting numbers different from the displayed figures. Every download independently requires school-wide budget read access and sends no-store headers. It never changes QuickBase records or grants.


## Current QuickBase figures are authoritative (November 30, 2026)

Following the user’s instruction to preserve Julie’s direct QuickBase edits, the report page and all-report Excel download default to **Current QuickBase figures**. This reads each report’s original fields, formulas, grouping and filters from the current Budget table. Summary cards use current request-side SoE/Provost/SCC fields, while reports with Approved columns retain their separately recorded approval values. No saved HQ recommendation or original workbook value replaces a current source value. Blank remains blank.

**Saved HQ recommendations — comparison** remains available as an explicit alternative. Meetings Roll-up continues to display separately labelled editable HQ recommendations; its source requests already read the current canonical QuickBase fields. No requests, decisions, statuses, categories or permissions are changed by this display/export release.

A read-only differences expander flags conflicting Request Amount versus base/non-base totals, simultaneous proposed funding and Declined entries, and material differences between saved HQ recommendations and current source funding. The same flags appear below each relevant worksheet’s totals. Flags never silently reconcile records, change a field, or count as extra financial rows. Future imports follow the preserve-and-review policy in AGENTS.md and BUDGET-SOURCES.md.


Release verified November 30, 2026: production 6b0e0faf36caee368ce77875, protected draft 6b0e0e65160f09b9d60f17a8, previous production 6b0dbeac665a6c78be230939, source bef5b4e. All 631 tests passed. The combined release preserves all 53 functions and 93 unrelated public files. Authenticated live checks confirmed the current QuickBase default, successful sixteen-tab Excel download, all nineteen Nimbus columns reachable without page overflow, and both comma-separated exclusions applied. Draft browser checks also preserved unit submission links, wallet chart placement, retry behavior and department-only restrictions. No live budget, decision, Nimbus or permission records were written. Private QA details and rollback receipt remain under ignored .runtime/.

