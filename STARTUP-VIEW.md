# Unit startup view

The Full access NSE page includes saved Provost category/funder allocations and current matching SoE commitment records. Package snapshots stay encrypted in the existing Quickbase snapshot repository, outside public assets and Git. The view labels the source check date; it does not claim an automatic live Provost refresh. Source access is still unavailable through the server credential.

Membership is explicit in each package's `units` list. A shared hire may appear in each participating unit's encrypted snapshot with the same source key, all funders and the full package breakdown. Do not authorize a package merely because a funder name or candidate name mentions a department. Snapshot envelope unit and every package membership are checked before querying matching commitment IDs. Require the current Full read grant on each request, including copied URLs. Limited and unrelated-unit viewers do not gain access.

The read-only endpoint fetches only approved commitment IDs. It never changes source or destination records. Package allocations, annual base salary and SoE commitment totals remain distinct. Missing full-package details remain unavailable rather than being inferred from a single support commitment.

Only school administrators with school-wide access receive Quickbase source links. Unit administrators with only local access receive the website data without dead Quickbase links. The allocations endpoint uses the same explicit restriction. The allocations client clears old links at the start of every load, including failure/retry.

Run `node --test unit-startups.test.mjs unit-allocations.test.mjs` before release. Use fictional package fixtures only. Release only the changed function archives and public assets while preserving all other production digests and edge assets. Validate signed-session archives as well as anonymous failures. Seed snapshots separately through an authenticated private maintenance script; never commit real data.
