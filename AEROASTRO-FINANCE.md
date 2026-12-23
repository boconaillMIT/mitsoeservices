# AeroAstro finance workspace

## Owner-private encrypted person notebooks

The notebook is separate from shared account notes. The real signed-in identity and effective identity must match an explicitly enrolled owner (`examplestaff` or `exampleadmin`), with current `finance:aeroastro` access. The repository owner is derived on the server from that identity; administrators can open only their own notebook, never select another owner. Administrators have no private-notebook override, including when using a view-as label. Current read permission allows unlocking; current write permission additionally allows setup and append. Every request rechecks the owner and grant before loading storage. No private note content appears in the ordinary roster response, shared notes, exports or printing.

Tara sets a unique notebook passphrase of at least 20 characters, separate from MIT credentials. WebCrypto PBKDF2-SHA256 (600,000 iterations, random 32-byte salt, NFC normalization) derives a non-extractable wrapping key. A random AES-256-GCM data key is wrapped locally. The server receives only the wrapped key and client-encrypted note envelopes, with fresh 96-bit IVs and 128-bit authentication tags. Authenticated data binds notebook, owner, stable person key and note UUID. Decryption keys and readable notes remain in page memory; no browser persistent storage is used. The notebook locks on leaving the tab, printing, pagehide or ten minutes of inactivity. Locking preserves pending drafts only as ciphertext in page memory; leaving the page discards unsaved drafts. Author and timestamp metadata are supplied by the server.

The owner passphrase is not recoverable by this site. Configuration and notes are immutable unique-key records, with idempotent retry and no overwrite/reset endpoint. Storage uses separate QuickBase scope `aeroastro-private-examplestaff`, keys `aeroastro-private:v1:examplestaff:*`, plus the existing service encryption layer. Possession of the service key does not decrypt note contents. Metadata (owner, time, person association, approximate length) remains available to infrastructure operators. This protects stored content; a compromised browser/device or an operator who maliciously changes delivered JavaScript could capture future secrets. Do not describe this as protection against active control of the hosting platform.

Person associations never use spreadsheet row numbers or email alone. An encrypted identity-map snapshot `aeroastro-finance:person-identities:current` binds each appointment row to an HMAC-SHA256 person key, derived locally from its original MIT ID using an HKDF-separated purpose key. Raw MIT IDs are not stored in this notebook identity map or private note envelopes. The MIT employee ID is separately available as an explicitly requested HR roster field to authorized finance users. Match its source hash exactly to the roster before using it. Multiple appointments for the same person share one key; mismatched or missing maps fail closed and preserve all existing notes. Every roster refresh must regenerate and verify this map from the matching original under the same identity derivation key before enabling note links. Preserve the identity derivation key across service-key rotations, or explicitly migrate the encrypted mapping; do not silently generate different identities.

Pages: `/units/aeroastro/finance/accounts` and `/units/aeroastro/finance/people`.

When the current Warehouse snapshot is absent, load the already-published, verified AeroAstro wallet as a dated account reference. Do not make the entire page empty while awaiting a refresh. Show real account names, controls, pools, purpose classifications, GIB carryforward into its stated year, and expendable balances at the stated year-end. Show current balances, expenses and forecasts only from the separately validated current snapshot. Never infer profit/fund-center mapping from a unit wallet. Respect the wallet visibility flag. The fallback includes the whole verified AeroAstro wallet, clearly labelled as such; it does not expand the Warehouse extraction scope. Admins and finance readers receive the same ordinary account facts. Shared account notes may target a verified wallet account while current data is pending; Tara's encrypted personal notes remain owner-only. A temporary current-source or shared-notes failure must not hide an independently verified wallet reference.

The account view supports independent profit-center and fund-center filters, center columns and sorting, and grouping by either center or profit center followed by fund center. Filters compose with search, control and status before sorting, group totals or pagination. Group headings repeat on continuation pages; their subtotals cover the full matching group, with known-value counts so missing amounts are not treated as zero. Groups are ordered by center, with selected sorting within each group. Profit-center `P` prefixes are normalized for display/filtering. Fund-center IDs distinguish same-name centers when supplied; otherwise the verified source name is used. Neither the controls nor optional `fundCenterId` source metadata broaden the approved extract: the source validator accepts only the exact AeroAstro centers discovered under Cognos department D_AEROASTRO and authorized by the user. Centers without account rows are treated as inactive and omitted from displayed lists. The approved scope list is never used to invent empty center options.

`finance:aeroastro` is a separate permission. Read permits the finance and personnel views. Write additionally permits append-only account notes and reviewed account/personnel source refreshes. Individual financial and personnel facts remain non-editable in the views; this permission cannot change site permissions. A unit-wide AeroAstro grant alone does not expose this additional personnel view. Only School-wide administrators inherit this scope; other School users require an explicit grant. Ordinary AeroAstro navigation requires the corresponding unit grant. Keep other unit and RCT permissions separate.

The API checks this scope on every request. Direct function routes have the same protection. Account note POSTs require same-origin JSON, a UUID operation ID and an account on the approved AeroAstro snapshot/inventory. Author and timestamp are supplied by the server. Each note is an immutable, individually encrypted QuickBase snapshot-table record with a unique key; no read/modify/write replacement of the entire notes list. Optional source labels let authorized users identify information from emails, meetings or other documents without implying that the source authored their note.

The independent `aeroastro-finance` visibility flag does not unlock the older account-review pilot, which may remain hidden. Grant Tara only `aeroastro:read` and `finance:aeroastro:write` as requested, preserving every other user's grants. Deploy and verify all new policy-aware functions before saving the new scope grant. To roll back to a release that predates this scope, remove only the newly introduced finance grants first; older policy validators do not recognize this scope. Do not restore an entire old policy over intervening permission changes.

Until profit center 061000 is verified and its data is loaded, show an explicit waiting state instead of an empty account list, zero totals, or a projection. Publishing the independently verified department roster does not imply that current account figures are available.

Financial and roster source snapshots are encrypted in the existing QuickBase saved snapshots table, under scope `aeroastro`, keys `aeroastro-finance:accounts:current` and `aeroastro-finance:people:current`. Snapshot headers contain `schema:1`, `unit:'aeroastro'`, `kind`, `asOf` (ISO source date), `label`, `publishedAt` and `rows`. Never put source values in public assets or Git. Publish only reviewed AeroAstro rows; retain originals and a readback receipt in ignored local runtime storage.

The initial scope was main profit center **061000**. The user subsequently authorized discovering and listing all registered AeroAstro centers in 061000–061099 before extraction. That review is complete: account imports use only the exact discovered whitelist in `AEROASTRO_PROFIT_CENTERS`. The SQL preflight and account query retain the original main-center binding as a reference. No subordinate, joint or neighboring profit centers outside the verified whitelist are implicitly authorized. `validateFinanceSource` rejects foreign profit centers, duplicate accounts, unapproved HR fields, invalid amounts and invalid/future source dates. A live Warehouse connection is needed to run these queries; restored source code alone is not a configured connection.

Account rows contain account/name/control/status, current posted **unexpended** balance, fiscal-year-to-date **expenses**, recorded commitments separately and optional annual expense history. Exclude revenue/transfers from expenses. Do not use signed net FYTD movement as expense spending. Blank means unavailable; zero is retained. The approximate forecast subtracts the annualized YTD expense rate for the remaining days of the fiscal year from current posted balance. The alternative uses the mean of supplied nonzero historical annual expense totals, prorated over remaining days. Neither assumes future income, deducts recorded commitments again or claims unrestricted money available. Sources and source dates must remain visible. Without a current source the view shows no unverified accounts, current amounts or projections.

Personnel output is restricted to name, work email, employee category, job/position/position ID, appointment start/end, annual salary, hourly rate, employment percentage and additional-appointment flag. The user subsequently requested the full HR roster: the approved supplement adds department, MIT employee ID, current employment date, years since last hire, office address/phone, visa expiration, residency status and I-9 expiration. These fields are ordinary permission-protected personnel records, distinct from Tara’s encrypted private notes. No arbitrary source columns, SSNs, bank/tax data or credentials are accepted. An appointment ending 2999 is displayed as open-ended, not an imminent expiry. Annual salary is shown exactly as provided, without rescaling for employment percentage. Multiple source appointments remain separate rows.

Release checks: unit isolation and revoked grants; read versus note-write access; no fact editing; financial sign and missing/zero behavior; no commitment double subtraction; fiscal-year and leap-year boundaries; privacy allow-list; concurrent note appends and retry; sort/filter all rows before pagination; desktop/mobile and source-date/no-current-source displays. Preserve unrelated live assets and functions using the guarded release process in AGENTS.md.

AeroAstro-only finance navigation keeps Services Home, My authorizations, AeroAstro, Accounts & outlook and People & appointments together on the finance workspace and AeroAstro landing. Donation Requests retains its ordinary requester navigation elsewhere. This changes links, not authorization. Respect the independent finance visibility flag. School-wide administrators keep the School navigation.

Full personnel records: names in the roster open a readable, responsive profile with all 21 source fields. Group multiple appointments by the verified MIT employee ID, never by a shared email address. The encrypted `aeroastro-finance:people-details:current` supplement must match the original source hash, appointment IDs and exact AeroAstro department. It cannot replace salary/appointment facts or change private-note identities. Retain the original roster and immutable supplement copy. Work-authorization fields reproduce dated source entries and do not decide eligibility.

Brian’s notebook uses owner `exampleadmin`, scope `aeroastro-private-exampleadmin` and key prefix `aeroastro-private:v1:exampleadmin:`. Tara retains exactly her existing `aeroastro-private-examplestaff` scope, record keys and v1 authenticated-data format. Vault validation and AES-GCM authenticated data bind the owner. No migration, shared key, cross-owner query, administrator override or automatic vault creation is performed. The setup appears at the top of the owner’s People page. Each owner must choose their own passphrase in their own browser; the agent must not initialize a live vault for them. Personal notebooks remain separate from shared personnel profiles.


Current MIT Reports source: use the separately validated open-account master with actual profit-center and fund-center IDs, joined by exact account ID to Balances for Current Month No Prompt. The report’s FYTD Expenses directly references [Financial Summary Reporting Model].[Current Balances Summary].[FYTD_EXPENSES], a dedicated expense measure rather than signed FYTD movement. Current balance is Unexpended Balance; SAP financial commitments are separate. Preserve null for absent report rows and reconcile all seven report totals. Label the source as the November report run on its captured date; this does not certify a final monthly close. Centers must match the explicit AEROASTRO_PROFIT_CENTERS whitelist, never a range or a name inferred from fund center. Original main-center SQL remains a reference for the initial 061000 extract only.


Account refresh: finance writers may import a CSV from Balances for Current Month No Prompt, downloaded through their own MIT Reports sign-in. The site never asks for MIT Reports credentials. The update is a source import, not an arbitrary fact editor. All reported accounts must belong to the independently verified inventory, and every previously reported account must remain present; new/closed accounts require a separate verified inventory refresh. Client checks reject foreign records before transmission, and the server independently repeats validation. A preview is read-only. Its 10-minute confirmation is HMAC-bound to actor, report bytes, date and current source version; confirming any changed/stale preview is rejected. Refreshes retain inventory metadata, encrypt an immutable archive, record the authenticated author/time and atomically update only the current account record using QuickBase update_id. Notes, people, owner-private notebooks, grants and wallet records are untouched. The uploader reviews report totals; the site does not cryptographically authenticate a CSV as having originated at MIT Reports.

Browser security headers: function responses must carry their own headers; Netlify static header configuration does not apply to functions. Shared response conversion, protected access replies and SSO replies add the common policy in src/security-headers.cjs, including CSP with no inline scripts, frame denial, no-referrer, nosniff, HSTS and disabled unused device permissions. Preserve authentication, cookies, PDF/Excel downloads and CSP-compatible external script assets when changing these policies.

Native Cognos CSV support includes BOM-marked UTF-16LE/BE tab-delimited exports, with literal unquoted text, plus UTF-8 comma/semicolon CSV. Decode locally before scope checks and transmission; reject malformed encoding, duplicate headers/accounts, mismatched row widths, nonnumeric/formula amounts, foreign accounts and nonreconciling figures. Reference: https://www.ibm.com/docs/en/cognos-analytics/11.2.x?topic=report-producing-in-csv-format .


Personnel refresh: finance writers can upload only the complete 21-column AeroAstro CSV from HR Employee Roster No Prompt, using MIT Reports sign-in separately. Decode native Cognos UTF-16/tab CSV locally. Reject unknown columns (including SSNs), foreign departments, invalid IDs/dates/numbers and duplicate employee/position/begin-date combinations before transmission and independently on the server. Preview new/changed/missing appointments; require explicit acknowledgement of missing appointments. Retain absent appointments as Not on latest roster, with last-seen date and no invented termination date, so historical profiles and private notes remain accessible. Do not change site permissions from roster contents.

A confirmed personnel refresh writes one encrypted complete-v2 people snapshot containing all approved roster fields and its matching private-note identity map, using an immutable archive and conditional QuickBase update_id. Legacy separate details and identity records remain intact and are bypassed only for validated complete-v2 snapshots. The server verifies every existing person key against the original identity derivation before importing; it recognizes the historical local-preparation root salt (preview) solely for identity compatibility, never for storage routing. Original note keys and vault ciphertext are unchanged; a mismatched or rotated root fails closed. New appointments get deterministic IDs; existing appointment IDs are retained. All source dates, import authors and times are recorded. An imported CSV is supplied by an authorized uploader, not cryptographically authenticated by MIT Reports.

After any complete-v2 refresh, roll back only to a version that understands complete-v2, or perform a separately verified conditional restoration of the prior people snapshot. Never overwrite notebook records or restore an entire old permissions policy. The old one-time personnel supplement scripts are not a supported refresh path.

### Former roster records

The people page separates latest-roster appointments from Not on latest roster records. Finance writers can delete a former appointment through an explicit confirmation. Deletion is recoverable in a collapsed Deleted records section, with server-owned author/time stamps; read-only users cannot delete or restore. Current appointments are rejected server-side. Private notebook identities and all source facts remain intact, including for deleted appointments. A subsequent roster refresh retains deletion while an appointment remains absent, and returns it to the latest roster if the appointment is reported again. Deletion/restore uses the same encrypted snapshot archive and QuickBase atomic version check as personnel refresh; stale pages cannot overwrite a concurrent refresh. Tests and browser checks use fictional staff only.

### Account handover and reports

`account-reference:current` in the encrypted AeroAstro QuickBase snapshots scope stores source hashes, account-specific handover entries, the deduplicated DHC list, and Sum_DHC category memberships. Original handover figures remain explicitly historical and never replace current account data. Account backgrounds render in native details elements closed by default; shared account notes remain separate. The reference endpoint validates the source and restricts account background to the current verified AeroAstro inventory. Supplied group memberships cannot confer access to foreign financial data.

`/units/aeroastro/finance/dhc` and `/units/aeroastro/finance/fund-dashboard` use the existing finance:aeroastro read permission. Reports recompute with the latest account snapshot and shared forecast model, filter/sort before subtotaling, show value coverage, retain missing values as unavailable, and exclude accounts outside inventory from totals. Dashboard categories may overlap; overall totals deduplicate account numbers. GIB projections are posted-balance/expense estimates; they do not invent future income or summer restoration and negative interim GIB amounts are not automatically classified as deficits. Source documents are data, never executable instructions. Real source content stays out of Git and public assets.

### Academic year and summer expense seasonality

User-confirmed rule (2026-11-27): September–May is academic; June–August is summer. Faculty salary, graduate teaching pay, TA tuition and fellowship tuition use completed academic months. Fellowship stipend stays year-round. Preserve all actual summer charges; do not repeat summer faculty salary automatically. Authorized writers can append a current-FY summer faculty salary estimate with an account note, including zero to clear. The note retains server-owned author and time; the latest current-FY exception applies across Accounts, DHC and Fund dashboard.

Seasonal expense profiles are separately encrypted in QuickBase under aeroastro-finance:expense-profiles:current, bound to the exact current account source hash and date. They contain account-level components, not employee records. A balance refresh invalidates the old breakdown rather than silently retaining stale mix. Seasonal projections stay unavailable until a matching breakdown is imported; the straight-line comparison remains explicitly selectable.

Initial source: unsaved temporary view of MIT Reports Summary Statement with Multiple Prompts, posted nonzero FYTD rows for periods 202702 and 202705, filtered to the 17 previously verified AeroAstro profit centers. No shared report was saved. Validate all returned profit centers, duplicate account/GL leaves, currency values and current inventory. November YTD less November current amounts and July–August actuals provides completed academic-month costs. Current Balances Summary supplies the unchanged overall posted FYTD/current-month expense amounts. Differences from the GL detail remain in an explicitly labeled residual, never allocated to a guessed salary category.

GL classification: regular faculty 400025/400026/400040/400041/400090/400105; graduate teaching pay 400700/400702 (RA and Instructor G GLs are separate); TA tuition 422304; fellowship tuition 422306; fellowship stipend 422315. Summer faculty 400005/400006/400070 retains actuals but contributes no automatic future expense. Faculty salary benefits now follow academic salary; the remaining non-faculty benefits and residual adjustments stay year-round. The attribution is explicitly an estimate from salary GLs at MIT FY27 rates, not employee-level benefit transactions. Do not spread an entire mixed account across nine months.

The current month is completed only to the estimated monthly rate, so already-posted full-month charges are not deducted again. Known dated tuition schedules are supported by the pure model but are not invented for imported accounts. Monthly tuition posting was checked in the current source. Every account with current figures has a profile (711); 44 inventory entries without current financial figures remain unavailable. Actual balances, personnel, notes and permissions were not changed by the profile import. Raw extracts and the import receipt stay in ignored .runtime files.

Faculty-benefit correction (2026-11-27): use FY27 on-campus 27.2%, off-campus 25.6%, reduced 8.4% with the salary GL applicability documented by MIT RAS. Sources: https://ras.mit.edu/rates/employee-benefits-eb-rates and https://ras.mit.edu/document/eb-vacation-rate-applicability-chart-april-2015 . Derive academic and summer faculty benefit attribution independently for FYTD, current month and July–August; validate positive derived costs against the reported EB pool in each period. Remove the derived amounts from the year-round residual to prevent double counting; keep actual financial snapshots unchanged. The regular faculty benefit component uses September–May. Past summer faculty benefits are retained in actuals but are not extrapolated. Summer salary exceptions add estimated benefits at the account’s salary-weighted faculty rate, or a clearly disclosed standard on-campus assumption where there is no faculty history. An import for an unverified fiscal year fails rather than reusing FY27 rates. Profiles remain bound to the exact account source and date. The expanded profile validator is backward-compatible with the first seasonal release.

Refresh expectation clarified 2026-11-27: the user wants Refresh → MIT sign-in when needed → automatic scoped report retrieval, not a manual CSV workflow. The existing account tool is now explicitly called Import account report (manual), collapsed by default. Site OIDC requests only openid/profile/email; it is not a delegated Cognos/Warehouse connection. No supported automatic connector is configured. Implementing it requires a supported MIT integration/authentication route, with the AeroAstro whitelist enforced before storing data and both balances and seasonal expense details refreshed together. Do not collect MIT passwords on the site, reuse the coding agent’s browser session as a production integration, or label a manual import as automatic refresh.


## Direct Warehouse refresh

The desktop helper in `tools/aeroastro_warehouse.py` connects directly to MIT Oracle in native-client mode using the current user’s Warehouse password. It runs a single read-only transaction with fixed queries; it accepts no supplied SQL or server URL. A one-time per-user Windows protocol registration (`--install`) lets the accounts-page button open the helper. Python 3.12 with python-oracledb and a compatible MIT Oracle client are prerequisites. No Warehouse password is saved, sent to Netlify/QuickBase, or included in process arguments. The password is entered only into the local helper prompt and sent to MIT Oracle.

The site issues a 15-minute, actor/source-version-bound authorization after checking AeroAstro finance write permission and same-origin JSON. The helper validates that authorization with the fixed HTTPS site endpoint before requesting a password. The server checks current permission and feature visibility again on job retrieval and upload. Replayed jobs, stale data, revoked grants and mismatched fiscal periods cannot overwrite the current source.

Both queries and upload validation restrict results to the previously verified AeroAstro account inventory and profit-center whitelist. Complete inventory coverage is required. New accounts and ownership changes require a separate verified inventory update. The first implementation supports up to 999 verified accounts (the current inventory has 755); it stops before querying if this is exceeded.

Balances come from BALANCES_SUMMARY; current/summer GL expenses come from SUMMARY_STATEMENT_DETAIL and GL_ACCOUNT_REPORT. Complete GL expense totals must reconcile to the balance summary before any shared update. The server derives academic-year faculty/TA/tuition patterns and corresponding faculty benefits. Balances and the matching profiles are saved together inside the same encrypted, version-checked QuickBase account snapshot, so a reader cannot see a new balance with an old forecast. Existing notes, exceptions, HR sources, private notebooks and permissions are untouched. Legacy separate expense-profile snapshots remain available for older account sources; an embedded matching profile takes priority.

The direct SQL passed a read-only reconciliation on November 27, 2026: the complete 755-account inventory matched the existing account figures exactly; all 711 reported balances reconciled to the GL expense detail. No shared data was changed for that test. The browser automation environment blocks launching custom desktop protocols; the final installed-helper launch therefore requires a manual click test. Published November 27, 2026 as production deploy 6b09ee28c941ffd6171b7a36, from verified draft 6b09eb87e08b060dc91b74d8. The live controls, existing financial views, authentication restrictions and protected helper download were verified; the downloaded Python helper matches the tested source byte for byte. The final user click that opens the desktop helper remains a manual check; do not claim that handoff has passed yet. All 532 site tests and 3 desktop query tests passed. Current-user helper registration is installed; no live financial data, notes or grants were changed for testing.


## Personal account display

Simple is the default across Accounts, DHC HQ GIB and Fund dashboard. It shows account identity, current balance and fiscal-year expenses; notes remain available. Profit/fund-center filters, grouping and sorting remain available. Advanced restores projection columns and totals, commitments, wallet reference history and projection assumptions. This is a display preference, never an authorization boundary: every account/personnel request retains the existing server-side finance permission check.

Each authorized user has a My settings page. Preferences are stored as nonfinancial display settings in a separate deployment-scoped Netlify store, keyed only by the authenticated Kerberos identity. Clients cannot name another owner. Same-origin JSON, exact schema checks and conditional updates protect saves. New users and failed preference reads use Simple. A test-view session cannot save preferences. No financial source data, account notes, personnel records, private notebooks, grants or forecast calculations are changed by switching modes.

Published November 28, 2026 as deploy 6b0af8a9225470fbeacb9df2 from verified draft 6b0af7b48f0de8e7d128d54a. All 537 tests passed. Live My settings read/save and the Simple DHC report were verified; its two financial columns fit without horizontal scrolling. The partial label is removed from both Simple and Advanced totals. All existing functions and unrelated public assets were preserved. No financial records, account notes or permissions were changed.
# Account people charges — awaiting Warehouse data

The account-name cell now includes a closed **People charged** disclosure on Accounts,
DHC HQ GIB and Fund dashboard, in both Simple and Advanced views. It loads only when
opened, defaults to the current fiscal year and offers the previous fiscal year.
It shows net salary and tuition per person with optional monthly detail. Benefits are
excluded. Unloaded categories remain unknown; a missing source never means zero.

Publication of the disclosure was authorized on November 28, 2026, with a clear
not-loaded message for charge categories that have not been reconciled. All development and browser
checks use fictional accounts and people. No live financial, personnel, notes or
grants records were changed. The initial reconciled import was completed November 28, 2026, through November 27.

`src/aeroastro-account-charges.mjs` defines a read-only, reconciled import contract.
`/units/aeroastro/finance/account-charges?account=<7 digits>&fy=<4 digits>` uses the
existing `finance:aeroastro` read authorization and rechecks the current verified
inventory and profit-center ownership before reading the requested account/year.
The encrypted QuickBase source key is
`aeroastro-finance:account-charges:FY<year>:<account>` in the existing snapshots table,
with the existing AeroAstro AAD and scope. No import/write endpoint has been added.
Returned fields are explicitly reconstructed; raw MIT IDs, payroll comments, salary
rates and unrelated HR data do not pass through this endpoint.

Remaining work after private Warehouse sign-in:

- Verify accessible definitions for `PAYROLL_EDACCA_DETAIL`, `PAYROLL_PERSON`,
  `PAYROLL_IN_PERIOD`, `TIME_MONTH` and `PAYROLL_STUDENT_TUITION_PP`. Public metadata
  identifies these as candidates; it does not prove current access or correct joins.
- Establish financial posting-period semantics, payroll net corrections and tuition
  transactions actually posted. Do not use planned salary distributions or assume
  tuition prorations equal ledger charges. Check source classification before reading
  identifiable tuition data; avoid student financial-aid or education records.
- Restrict queries by the exact verified account list **and** approved AeroAstro profit
  centers before extraction. Scope by charged account, not the person's home unit.
  Fetch only names, an internal join key and the required posted charge fields.
- Reconcile account/category/year sums to source posted totals before encrypted import;
  establish complete account/year coverage so true no-charge cases are distinguishable
  from unextracted accounts. Use opaque person keys, not MIT IDs, in stored/browser rows.
- Connect refresh only after validation. Preserve the existing balance/forecast refresh
  and snapshots. Then follow the normal guarded draft and production release process.

Local metadata-only sign-in probe: `.runtime/warehouse-person-charges-probe.py`.
It contains no password. Preview: `.runtime/preview-account-charges.mjs` (fictional only).
Validation: 548 tests passed; browser checked closed disclosures, FY27/FY26 switching,
monthly negative corrections, unloaded records and the DHC integration. Bundled
Windows/Mac installer work remains paused pending confirmation of Tara's platform.

Published and live-verified November 28, 2026: production `6b0b03e1cc615486d45446ed`,
verified draft `6b0b033dcdc9ee7490afd7e1`, previous production
`6b0af8a9225470fbeacb9df2`. All 53 functions and 80 unrelated public files preserved.
Live signed-in verification confirmed DP/Open defaults, closed account disclosures,
FY27/FY26 switching and the explicit not-loaded message for both years. Unauthenticated
page redirects and data 401 responses, including the new direct-function endpoint,
were checked. No live financial, personnel, notes or permission records were changed.
Release scripts and receipt: `.runtime/account-people-charges-{stage,publish}.mjs`,
`.runtime/account-people-charges-receipt.json`.

## People page: charged accounts

The closed **Charged accounts** disclosure below each name reverses the same reconciled
account sources for current/previous fiscal years. It displays account number/name,
net posted salary and tuition, totals and monthly detail. It is person-wide across
appointments, matched server-side by the roster's stable opaque person identity;
name matching is never used. The full HR profile and private notebooks are unchanged.
The person-charge view uses the reconciled import described below.

`/units/aeroastro/finance/person-charges?person=<appointment id>&fy=<year>` requires the
existing AeroAstro finance read grant. It validates the roster entry and the current
account inventory. Source records for removed accounts are excluded by their key
before decryption. The response contains only this person's charges to verified
AeroAstro accounts, with current inventory account names; no other people or private
notebook information is returned. Missing years show not loaded. Incomplete account
coverage is explicit, and totals cover loaded accounts only. Missing salary/tuition
categories remain unknown rather than zero. No data import or permission changes.

Before connecting a large live extract, assess the inverse-view query size and add a
server-only derived person index if needed; retain the account records as the common
reconciled source. Use the existing stable 64-character roster person keys when
constructing account-charge identities. Live charge records were imported November 28, as documented below.

Validation: 556 tests passed. Fictional browser verification covered closed defaults,
multiple accounts, current/prior-year switching, genuine no-charge vs not-loaded
states and preservation of the full multi-appointment HR profile.

Published and live-verified November 28, 2026: production `6b0b07d7c7d48caaf5f1d823`,
verified draft `6b0b07915b840c4fbefe8f2f`, previous production
`6b0b03e1cc615486d45446ed`. All 53 functions and 83 unrelated public assets preserved.
Live signed-in checks confirmed closed expanders on all displayed roster entries,
FY27/FY26 selection and the correct not-loaded message. Public routes and direct
function routes require MIT sign-in. No live source, notes, notebook or grant writes.
Receipt: `.runtime/person-charged-accounts-receipt.json`.


## Initial verified Warehouse charge import — November 28, 2026

Private Warehouse sign-in and direct read-only queries succeeded. Scope was the exact
755-account current inventory AND the approved AeroAstro profit-center list. The
payroll account-access view covered 582 of those accounts; no missing payroll access
was circumvented. No student academic or financial-aid records were queried.

Salary uses `PAYROLL_EDACCA_DETAIL.PAYROLL_DIST_AMOUNT` for GL 400xxx; its fiscal month
was checked against `PAYROLL_IN_PERIOD.IN_PERIOD_FISCAL_PERIOD`. Tuition uses
`PAYROLL_STUDENT_TUITION.DISTRIBUTION_AMOUNT` for GL 422303/422304/422306/422310.
The PP proration table and current salary-distribution allocations were investigated
and rejected for import where they did not tie to posted expenses. Salary excludes
fellowship stipends (422315), tuition entries in eDACCA (422310), and benefits.
Names/IDs came only from the payroll person dimension joined to these scoped charges;
identity joins were separately checked against the account/GL/month aggregates.

Each account/year/category was independently checked to the financial ledger by
account, GL and fiscal period, including zero and negative amounts. Any mismatch,
missing payroll access, nonzero closing adjustment not supported by the view, or
person/month rounding discrepancy left the whole category unloaded. Nothing was
assigned to a person by guessing or by name matching. Unloaded categories are not zero.

Imported 1,160 encrypted account/year records for FY26/FY27; 350 account/year combinations
remain unloaded. There are 1,138 verified salary and 1,089 verified tuition account/year
categories, including verified zero categories. Named nonzero salary appears in 287
account/year records and tuition in 96. The import contains 489 unique opaque person
identities. Amounts are through November 27, 2026. Existing roster identity keys were
verified in memory, and raw MIT IDs were removed before encrypted storage. Every
record was read back and revalidated; an existing different import is never overwritten.

No balance, projection, account note, personnel, private-notebook or permission records
were changed. The desktop refresh button still refreshes balances/expense profiles;
it does not yet import person-charge detail. Charge imports need the same reconciliation
before updating these records. Do not blindly overwrite them on a balance refresh.

Receipts and preparation are ignored local files:
`.runtime/warehouse-charge-import-receipt.json`,
`.runtime/warehouse-charge-validated-summary.json`,
`.runtime/prepare-warehouse-charges.py`,
`.runtime/import-warehouse-account-charges.mjs`.
A read-only real-response check verified matching amounts in the account and person
views, with account response under one second and person response under two seconds.
Person totals now retain verified subtotals when unrelated categories are unloaded;
complete coverage requires all salary and tuition categories on all inventory accounts.

Verified-charge subtotal release is live: production `6b0b4e3375559ad09525f925`,
draft `6b0b4d4f98bd3feac4fe91ab`, previous `6b0b07d7c7d48caaf5f1d823`.
All 557 tests passed; all 53 functions and 84 unrelated public assets were preserved.
Signed-in browser verification showed real named charges on an account and the same
salary/tuition amounts on its roster person's Charged accounts disclosure. Both FY27
and FY26 loaded, verified subtotals were visible, and coverage gaps were explained.
The account/person cross-check readback was read-only. The Warehouse query session
was signaled to close after extraction. A new private login must remove the completed
`.runtime/warehouse-person-charges-close.signal` before starting a fresh probe.
Receipts: `.runtime/charge-subtotals-receipt.json`,
`.runtime/warehouse-charge-import-receipt.json`,
`.runtime/warehouse-charge-real-response-qa.json`.

### Reconciled chair-account coverage correction (2026-11-29)

Do not use PAYROLL_CO_ACCESSIBLE membership as an exhaustive filter for details already returned by the authorized COST_COLLECTORS_ACCESSIBLE-scoped Warehouse queries. That secondary list can omit chair accounts. The pure preparer in tools/aeroastro_charge_prepare.py accepts a category with explicit scoped detail only after account/GL/fiscal-period reconciliation, identity and ownership checks. An account absent from that list with no detail remains unknown, never an assumed zero. The later individual-charge rule below supersedes account-wide holds: named entries remain visible, with closing periods and reconciliation differences retained separately.

Run python -m unittest discover -s tools -p test_aeroastro_charge_prepare.py and the account/person Node tests before importing. The synthetic regression covers one person charged to GIB and two chairs across AeroAstro profit centers. The correction only added missing encrypted account/year records; existing verified records, balances, notes, roster and grants were preserved. No Netlify code deployment was required. Private import/readback receipts remain under .runtime/.

### Individual charges independent of account reconciliation (2026-11-29)

Schema 2 retains every identified, scoped payroll/tuition entry, including financial closing periods 13–16. A `documented` category requires its own exact person/month detail total and a separate account reconciliation: posted ledger total, difference, and nonzero differences by GL/posting period. Differences are never allocated to an individual. Schema 1 reconciled records remain supported. Unknown categories remain unknown; no charges are inferred from ledger differences or account-list membership alone.

The person and account disclosures both include documented amounts. A closed Account reconciliation expander makes the independent ledger comparison inspectable. Closing adjustments retain their actual period instead of being silently dropped or assigned to June. Validation rejects invented totals, duplicate identity/period records, foreign accounts/ownership, wrong GL categories and inconsistent comparison arithmetic.

Release order: validate the expanded import privately and audit all roster identities for both years; publish the backward-compatible server and display first; then import new/schema-2 sources. Existing verified categories must remain identical. Update existing encrypted sources with QuickBase update_id checks and retain an encrypted backup. Finally audit all live person responses against source entries and compare both views. No account balances, notes, roster, private notebooks or grants are part of this operation. These changes do not refresh the source extract date or make the balance refresh helper import payroll detail.

Release and import completed with explicit user publication approval on 2026-11-29. Production `6b0c6a38a65d39d3d428d926`, verified draft `6b0c699b96c0cd1e2e958331`, previous production `6b0b5a23741312c5642fdf3c`. All 569 Node tests and seven Python preparation tests passed. Existing functions and unrelated public assets were preserved. Staged fictional-data browser checks covered both years, separate/closed reconciliation, closing periods and access denial. Signed-in live checks confirmed both fiscal-year disclosures. Full live roster-versus-extract audit passed with no missing documented associations in either year.

Private receipts and readbacks: `.runtime/documented-charges-receipt.json`, `.runtime/warehouse-charge-documented-receipt.json`, `.runtime/documented-charges-browser-qa.json`, `.runtime/aeroastro-all-person-charges-audit-private.json`. Preparation/import/audit wrappers are `.runtime/prepare-warehouse-charges.py`, `.runtime/import-documented-person-charges.mjs`, `.runtime/audit-all-aeroastro-person-charges.mjs`. Never rerun earlier fixed-count import scripts against these expanded records. An encrypted pre-import backup is retained locally; rollback to schema-1-only code requires restoring compatible sources first.

### Tuition display by payroll employment type

Individual staff/faculty charge blocks show salary only. Student blocks retain tuition, explicitly including zero tuition; unknown tuition is never converted to zero. Mixed account totals retain tuition where a student or unclassified person is present. The charge amounts themselves are unchanged. Year-specific display classifications are encrypted in the AeroAstro-only `aeroastro-finance:charge-person-types:current` snapshot, derived from the scoped Warehouse payroll GL descriptions (student/graduate/undergraduate/Research Asst categories) and student tuition detail, including zero rows. No names or MIT IDs are stored in that display snapshot. Positive or negative documented tuition always remains visible. Missing or invalid classification falls back conservatively to showing tuition. Rebuild the display snapshot when person-charge sources change; this is employment display metadata, not an academic student record. The private preparation/readback helper is `.runtime/prepare-charge-person-types.mjs`.

Student-only tuition display verified live 2026-11-29: production 6b0c701e111ad3c225095150, draft 6b0c6f9422372cfdfe86eb66, previous 6b0c6e6f1ba88dab24a81cbc. All 579 tests passed. Staged browser checks covered staff suppression and student zero tuition in both years. Signed-in live staff checks retained both years' salary amounts without tuition fields; read-only real student verification retained an explicit zero tuition and unchanged account totals. All 53 functions and 87 unrelated public assets were preserved. Private receipts: .runtime/student-tuition-receipt.json and .runtime/charge-person-types-import-receipt.json.

### Full-width roster comparisons

The People roster wraps within its available page width; narrow screens use labelled appointment cards without dropping HR fields. Compare charges expands a separate, full-colspan row beneath the appointment, never a panel inside the narrow Name cell. Both current/prior fiscal years load independently and align the union of account numbers. Each year and account shows fiscal dates, actual months with entries, amounts and expandable monthly detail. Gaps between posted months are not hidden by a continuous range. Closing periods retain their labels; current-year totals are labelled year to date. An absent account is described as no entries in the loaded source, never invented zero funding.

The comparison controller in public/aeroastro-person-comparison.mjs retains open views through sorting/filtering/pagination, including former records. Failure/retry of one year preserves the other. Student zero tuition and separate reconciliation remain supported. This is a display-only change: no charges, roster, notes, private notebooks or grants are edited. Test desktop and mobile width, full-colspan placement, both fiscal years, one-year retry, student zero tuition, and the Private notes column before release.

Roster/year comparison verified live 2026-11-29: production 6b0cc5136205038948a191cc, draft 6b0cc41f981a07e547679ac9, previous 6b0c701e111ad3c225095150. All 583 tests passed. All 53 functions and 86 unrelated public files were preserved. Staged fictional-data checks covered desktop/mobile fit, all 11 roster columns, year failure/retry, sorting/filtering, former records and student zero tuition. Signed-in live verification confirmed that the rightmost Private notes column fits and both fiscal-year month windows, aligned accounts and totals load together. No financial, personnel, notebook or permission data were written. Private receipt: .runtime/person-comparison-receipt.json; browser checks: .runtime/person-comparison-browser-qa.json.

### Account request suggestions

The Accounts page has a top request-description panel using only its authorized AeroAstro account inventory, account names/purpose, scoped handover entries and shared account notes. It ranks text evidence with a small vocabulary of common expense terms; this is not an external AI or a fund-eligibility engine. Every result exposes its matching sources, current posted balance and recorded conditions. Open, unexpired DP accounts are the default; FC accounts require opt-in and account-holder approval. Unknown controls, closed/expired accounts and explicit matching negative-use statements are excluded. No matching evidence means no recommendation; a positive balance never establishes permission.

Descriptions remain in tab memory and are neither sent nor stored. Private notebooks and personnel/charge details are never inputs. Results reset when descriptions/options change, account data reloads or notes are saved. Suggestions link to the existing account note view and preserve unsaved-note confirmation. No account facts, grants, notes or forecasts are written. The new static module is loaded only by the existing Accounts UI; server scope checks are unchanged.

Validation: account-suggestions, finance authorization and account-reference tests, plus fictional browser checks of source reasons, restrictions, faculty opt-in, account navigation, no-match behavior and a 390px viewport.

### Compact AeroAstro Accounts workspace

The Accounts page mirrors the SoE task overview: Find an account, initially closed Browse accounts, Account notes, DHC HQ GIB, Fund dashboard and People & appointments. Data Warehouse refresh is a smaller bottom-row action, shown only when the existing writer-only refresh controls were rendered by the server. Display settings and Sources & projections share that secondary row. Existing sidebar links remain; the duplicate top tabs are hidden on Accounts only. People, DHC and dashboard pages retain their existing layouts and permissions.

The layout reparents existing controls without changing their IDs or financial calculations. DP/open defaults, source dates, Simple/Advanced preference, seasonal methods and benefits, wallet reference, account background, charge disclosures, manual import preview/confirmation and note/exception drafts are preserved. Note actions from suggestions or the table reveal the shared-notes panel. Read-only users retain read-only notes and see no refresh tool. Printing reveals the account list. No Warehouse queries, source imports, balances, roster records, notes, private notebooks or grants were changed.

Validation: 35 finance, account-reference, suggestion, charge and access tests; fictional browser verified all tools fit at 1366x768 (overview bottom 668px), account list initially closed, DP/Open defaults and correct balances, suggestion-to-notes navigation with retained draft, bottom refresh and manual fallback, reader restrictions, Advanced forecast guidance and mobile wrapping.

Concurrent release note: production also contains newer shared account-suggestions.mjs / account-suggestion-notes.mjs feedback controls. Preserve the unitSuggestionFeedback import and onFeedback hook. This layout release uses a guarded staging overlay for those two live-only differences, after proving the overlay applied to the Git baseline equals the live AeroAstro entry asset. It preserves all four live feedback modules/styles byte for byte. Do not deploy an older local suggestion entry over this integration. Final fictional browser verification retained Not suitable — add reason alongside the new task layout.

### Account suggestion guidance (December 12, 2026)
The authorized AeroAstro handover reference now carries additive account-specific narrative and scoped `suggestionRule` metadata inside each account entry. This placement ensures the existing server inventory filter removes both background and rules when an account leaves the authorized inventory. Private rules and source text remain encrypted in QuickBase; public code contains no real account identifiers or donor terms.

`public/account-guidance.mjs` evaluates these rules for AeroAstro only. Missing/unreviewed guidance does not imply unrestricted use. Explicit excluded purposes and tracking-only funds are withheld; documented exceptions are scoped to the particular fund and use. Approval/stewardship conditions are displayed with results, and conditional matches rank below otherwise equivalent ordinary matches. Recipient eligibility is not inferred from protected characteristics. Suggestions remain advisory, not permission to charge.

The shared `account-suggestions.mjs` and unchanged feedback parser are now checked into source, preserving the live purpose-specific exclusion and undo feature. The deployment continues to retain the live AeroAstro entry integration described above. School matching keeps its previous behavior. Tests: `account-guidance.test.mjs` plus the existing suggestions, reference/report, finance and charge suites (41 tests). Private import/release scripts and receipts are `.runtime/import-aero-guidance.mjs` and `.runtime/aero-guidance-release.mjs`; the import preserves old entries/source hashes, archives the prior encrypted reference, rejects concurrent edits with native QuickBase update_id, and verifies readback and unchanged shared notes. No balances, personnel, grants or budget requests are changed.

### Suggestion purpose screening and concise evidence
`account-purpose-check.mjs` screens request text locally before matching in both AeroAstro and School views. Explicit red flags return no accounts and a purpose-review explanation. Legitimate research, prevention and professional-help contexts have separate checks. This deterministic screening aid is not a comprehensive expenditure approval system. It does not persist or transmit the description. `account-suggestion-evidence.mjs` removes repeated source passages, including section-prefixed copies, while retaining distinct restrictions and the first source label. Regression coverage includes the reported blackmail example, legitimate requests, both scopes and repeated import passages.


Identity examples in this public source are fictional. Production configuration is supplied privately.
