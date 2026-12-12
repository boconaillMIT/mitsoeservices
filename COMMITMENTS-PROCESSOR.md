# Commitments processor

Route: `/soe-hq/commitments-processor`. Data: `/.netlify/functions/commitments-processor`.
Both require school-wide administrator access. The processor is separate from the older Unit commitments & payments visibility switch, so hiding that report does not hide this administrator tool. No grants or visibility settings are changed. The menu and SoE HQ card link to the processor; existing unit-specific commitment pages retain their previous visibility rules.

The list reads every record in QuickBase commitments `bs2metn5i` and linked payments `bs2mgyyvx` directly. It includes closed records, pending records, incoming records and records without a mapped department. Reads paginate, reject duplicate/incomplete results and recheck record identities and modification times before returning data. No partial result is presented as complete.

The user's “vendor” request means **DLC or commitment person**. DLC is commitment field 12 (Department); person is field 28 (Commitment Person). There is no inferred vendor identity. Other commitment fields are 3 (ID), 2 (modified), 6 (start FY), 11 (total committed), 14 (name), 16 (type), 26 (status), 30 (years), 31 (direction), 42/13 (category).

Payment fields: 42 relates the commitment; 25 is payment FY; 24 is status; 11 is date; 13 is method; 14 is document reference; 15 is description. Source accounts/amounts are 10/12, 30/35 and 31/34. Destination accounts/amounts are 26/36, 32/37 and 33/38. Private commitment and payment note fields are not included in this list. Records without a valid parent are counted separately and never guessed onto another commitment.

Paid is the sum of **Actual** payments across all years. Remaining is recorded total minus Actual, without subtracting Projected a second time. Scheduled is Projected only; Cancelled and cleanup payments are excluded. Missing amounts stay unknown, and a payment with an unknown status prevents an assumed paid/remaining total. Closed-record remaining figures are historical arithmetic, not an assertion that a closed obligation is payable. Incoming and outgoing totals are separate.

Search and filters cover commitment text, DLC, person, source/destination account and reference; commitment start FY and payment FY are separate filters. Numeric amount ranges, sortable columns, 50-row pagination and CSV operate on all matching records. Payment-year filtering does not apportion the original multi-year commitment. CSV guards text against spreadsheet formula execution.

## Payment handoff

Active/Pending outgoing commitments offer **Prepare JV / BTr**. This refreshes QuickBase before preparing the details. An existing payment must still be Projected; Actual payments cannot be selected for repayment. A new-payment preparation deliberately leaves unknown amounts/accounts blank rather than assuming the full remaining commitment is the next payment.

The handoff assembles payment details for copying and opens the existing MIT forms. The Atlas URL excludes the supplied temporary session identifier. No financial data or authentication material is put into a form URL. This version does not prefill across origins, submit a financial transaction, create a payment or mark a payment Actual. The user completes submission in MIT. Browser sign-in, supported form-prefill methods and any later QuickBase writeback require verification with the user at their PC.

Tests use fictional records only. The read-only live preflight verified 509 commitments and 792 linked payments on December 12, 2026. Real records and schema snapshots remain under ignored `.runtime/`.

## Source-account suggestions

The preparation panel reuses the AeroAstro matching engine and the School account-guidance adapter. It loads the same authorized published account inventory and protected QuickBase descriptions, restrictions and notes as the account balances view. Default suggestions are open DP-controlled accounts; faculty-controlled accounts require explicit opt-in. Reasons and conditions accompany each match. The initial description uses the selected commitment’s name, category, DLC and person; edits remain in the browser and are never sent to AI or saved.

Clicking a suggestion opens an explicit review choice. **Use as sole source in this preparation** replaces source splits in the copied preparation only, retaining the payment amount and destination accounts. It never edits QuickBase, reported balances or fund terms. **Restore recorded source accounts** restores the original draft allocations. New commitment selection, account reload and request/filter edits clear the proposed source choice. Account/guidance loading failures do not produce fallback suggestions.

**Not suitable — add reason** appends the selected purpose and justification to that account’s QuickBase Notes through the existing School account-review endpoint. The endpoint stamps the authenticated actor and time, checks the native record version and protects retries with the operation ID; clients never provide authorship or replace existing notes. Saving feedback is the only new note-write flow; it does not alter balances, payment status, fund restrictions or source allocations.

Human-readable `Account suggestion feedback` blocks record Exclude/Allow, purpose and reason. The shared matching engine suppresses an account only when all normalized purpose terms match the request. Common existing synonym families apply. A more specific rule takes precedence; the latest equal-specificity rule wins. Feedback blocks do not increase positive matching scores, and free-text reasons do not become accidental broad restrictions. Undo appends Allow rather than removing history. The exclusion is enforced in all views using the shared matcher when their authorized note sources include the saved feedback. Request descriptions remain local except for the purpose/reason deliberately saved as feedback.

## Shared account-suggestion template

AeroAstro finance, both School account reports, and the commitments processor import `public/account-suggestions.mjs` and use `public/account-suggestions.css`. `aeroastro-account-suggestions.mjs` remains a compatibility re-export. Change matching, explanations, rejection controls and undo in the shared implementation rather than copying a panel into each page.

`public/account-suggestion-notes.mjs` supplies the persistence adapters. School reports and the processor use the same QuickBase account Notes and native version checks; AeroAstro uses its existing verified unit inventory and scoped shared-note endpoint. Each adapter checks loaded account membership and write capability, and each server independently rechecks authorization. Private notebooks are excluded. This preserves the deliberately different note audiences and stores while sharing interface and behavior. Unit-specific source selection remains a caller callback; the generic panel cannot initiate a payment or expand access.

`account-suggestion-template.test.mjs` protects shared imports, writer/read-only controls, scoped save payloads, server authorship and preservation of balances. Fictional browser checks cover save, exclusion, undo and reader controls. Future adapters must preserve these boundaries.

### Function archive dependency guard

When packaging from a worktree whose `node_modules` is a Windows junction, Netlify's file tracer can archive the junction itself instead of the dependency files. This caused valid sessions to be rejected and repeated MIT sign-in redirects. Build from a physical dependency directory, then run `python tools/check-function-archives.py <zip> ...` before deploying these finance functions. The check rejects linked paths and requires packaged `jose` and `@netlify/blobs` files. Test the extracted packages with fictional signed session cookies, not just anonymous 401 checks: a missing authentication dependency can look like an ordinary signed-out response. Verify a real authorized page after publication as well.

The default Status filter is Not closed: Closed and Closed - canceled records are hidden, while Active/Pending records remain visible even at $0 remaining. All statuses and individual status choices remain available. Clear filters restores Not closed. Summary totals, pagination and CSV use the same filtered records. No QuickBase statuses are automatically changed.
