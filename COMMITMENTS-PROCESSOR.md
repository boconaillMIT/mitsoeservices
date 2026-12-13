# Commitments processor

Route: `/soe-hq/commitments-processor`. Data: `/.netlify/functions/commitments-processor`.
Both require school-wide administrator access. The processor is separate from the older Unit commitments & payments visibility switch, so hiding that report does not hide this administrator tool. No grants or visibility settings are changed. The menu and SoE HQ card link to the processor; existing unit-specific commitment pages retain their previous visibility rules.

The list reads every record in QuickBase commitments `bs2metn5i` and linked payments `bs2mgyyvx` directly. It includes closed records, pending records, incoming records and records without a mapped department. Reads paginate, reject duplicate/incomplete results and recheck record identities and modification times before returning data. No partial result is presented as complete.

The user's “vendor” request means **DLC or commitment person**. DLC is commitment field 12 (Department); person is field 28 (Commitment Person). There is no inferred vendor identity. Other commitment fields are 3 (ID), 2 (modified), 6 (start FY), 11 (total committed), 14 (name), 16 (type), 26 (status), 30 (years), 31 (direction), 42/13 (category).

Payment fields: 42 relates the commitment; 25 is payment FY; 24 is status; 11 is date; 13 is method; 14 is document reference; 15 is description. Source accounts/amounts are 10/12, 30/35 and 31/34. Destination accounts/amounts are 26/36, 32/37 and 33/38. Private commitment and payment note fields are not included in this list. Records without a valid parent are counted separately and never guessed onto another commitment.

Paid is the sum of **Actual** payments across all years. Remaining is recorded total minus Actual, without subtracting Projected a second time. Scheduled is Projected only; Cancelled and cleanup payments are excluded. Missing amounts stay unknown, and a payment with an unknown status prevents an assumed paid/remaining total. Closed-record remaining figures are historical arithmetic, not an assertion that a closed obligation is payable. Incoming and outgoing totals are separate.

Search and filters cover commitment text, DLC, person, source/destination account and reference; commitment start FY and payment FY are separate filters. Numeric amount ranges, sortable columns, 50-row pagination and CSV operate on all matching records. Payment-year filtering does not apportion the original multi-year commitment. CSV guards text against spreadsheet formula execution.

## Payment handoff

Active/Pending outgoing commitments offer **Prepare JV / BTR**. This refreshes QuickBase before preparing the details. An existing payment must still be Projected; Actual payments cannot be selected for repayment. A new-payment preparation deliberately leaves unknown amounts/accounts blank rather than assuming the full remaining commitment is the next payment.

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


## Reviewed payment workflow (December 12, 2026)

The compact table fits the available width and switches to labeled cards on narrow screens; payment controls remain reachable without horizontal scrolling, and desktop headers stay frozen. Scheduled totals explicitly identify a missing payment amount.

The shared suggestion template requires an amount and excludes insufficient or unknown posted balances. The processor reads its amount from the current preparation’s source allocations, not from the total commitment or a manually lowered search amount. Choosing a suggested source rechecks its balance. Professorship accounts require a verified named current holder and salary/benefits or explicitly documented holder-specific permitted expenses. No current-holder identity is guessed from an old account name.

`public/payment-method.mjs` owns method recommendations and editable G/L suggestions. RAS guidance applies to cost transfers: receiving cost center → BTR; other cost transfers → JV; salary corrections normally use eSDS / late salary changes. Ordinary commitment funding is distinct and its recorded method is a provisional starting point. Overrides warn, never block. Brian instructed general BTR expense G/L 420226 both sides, internal-order BTR 800706 out / 800705 in. Recommended Revenue GLs.pdf page 3 supplies ordinary JV funding 800326 out / 800325 in. Do not use those JV revenue G/L defaults for 1xxxxxx balance-sheet orders; Atlas explicitly restricts those. Specific expense corrections require their own original expense G/L. Source/destination types remain editable and unverified types are labeled accordingly.

The official blank Atlas JV upload template is embedded in `src/atlas-jv-upload-template.mjs`; it contains no financial records. An admin-only same-origin POST can generate a balanced workbook from reviewed allocations. Text remains typed text, amounts numeric, the final line marked X. Funding transfers use source debit / destination credit; cost corrections reverse that convention. The template is documented by Atlas for General JV uploads; the operator must verify the appropriate JV category before import.

Cross-origin autofill requires the separately reviewed Chrome/Edge helper (`tools/payment-form-helper`). Its readable ZIP and setup page contain no financial data. Nothing installs automatically. It accepts preparations only from this site’s processor, keeps them in temporary extension session storage, expires their use after 10 minutes and targets new MIT tabs. BTR writes verified blank field IDs and refuses another fiscal year or conflicting existing entries. JV attaches the prepared workbook only when a single spreadsheet upload control is present. It never clicks Save/Submit; Atlas may autosave drafts. It has been tested against fictional fixtures, not by submitting real MIT payments. Mobile/Safari/in-app-browser users retain workbook download and copy options.

Brian explicitly chose to mark Actual immediately on his submission confirmation, rather than waiting for independently verified posting. `src/commitment-payment-confirmation.mjs` validates the submitted document number/date, fiscal year, balanced positive allocations, active/pending outgoing parent and verified remaining amount. An existing payment must still be Projected and match its preparation fingerprint. Native update_id protects the atomic edit; Note preserves previous content and appends server time/Kerb/document/G/L details plus a retry marker. New-payment creation uses strongly consistent operation/document claims to prevent duplicate creation after retries; uncertain creation attempts are not blindly repeated. No payment or commitment is changed just by opening, filling, copying or downloading a preparation. Confirmation never closes the commitment automatically. Do not use live payment writes for testing.


## Account-type and method correction (December 13, 2026)
Brian supplied MIT account prefixes: 1 = cost center; 2/3 = internal order; 6 = WBS. A 2-prefix WBS exception is possible, so all inferred types remain editable. Account changes refresh the inference; editing only amounts or G/Ls preserves a manual type override. Mixed/unknown receiving types require review. Receiving cost center defaults to BTR, receiving internal order/WBS to JV. If the only entered account is a cost-center source, default provisionally to BTR while awaiting the destination. Unclassified accounts with no recorded method never silently become JV. Do not call a 1-prefix account an internal order.
