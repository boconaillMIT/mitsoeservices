# Proposed MIT domain: soe-finance.mit.edu

Reviewed December 16, 2026. This is a readiness record, not an assertion that MIT has approved the name, hosting, or every aspect of the application.

## Policy and current changes

Source: https://ist.mit.edu/domainnamepolicy (applies to new domains after December 19, 2025).

| Requirement | Implementation or remaining action |
| --- | --- |
| Eligible MIT entity and descriptive third-level name | School of Engineering finance operations is an administrative service. Submit the proposed name for MIT approval. The policy prefers spelling out names when possible; approval of the SoE abbreviation is not assumed. Hyphens occur in the policy's own example. |
| One HTTPS domain, no fourth-level service domains | Keep services under paths such as `/units/be/full`. Select a single canonical MIT hostname at cutover; redirect aliases rather than serving independent copies. Confirm handling of the platform's unavoidable Netlify hostname with MIT. |
| Valid contact email in the footer | `oconaill@mit.edu` in a shared server-rendered footer, including sign-in and the homepage. |
| Accessibility link on every page | Shared footer links to `https://accessibility.mit.edu/`. |
| MIT logo and full Institute name | Official unmodified black logo, top right, linking to MIT; full Institute name in the footer. Local SVG asset, source recorded in `public/mit-logo-source.txt`. Size and clear space follow https://brand.mit.edu/logos-marks/mit-logo. |
| Accessible digital service | Added keyboard skip link, focusable main landmark, visible focus and high-contrast footer links. Existing English page language is retained. A complete keyboard, screen-reader, zoom/reflow, table, form, chart and document review remains necessary; these changes do not establish WCAG conformance. MIT guidance: https://accessibility.mit.edu/digital-accessibility/ . |
| Substantive content, not default placeholder templates | No lorem ipsum or stock placeholder-image references found in the app templates/assets. Unpublished/empty resource sections are intentional application states. SOE Fake is an access-controlled test environment; keep fictional test material clearly labeled and exclude it from any public-facing description. |
| HTTPS, software updates and secure operation | Current site uses HTTPS, MIT sign-in and application authorization. Keep access controls and storage isolated through migration. Local production dependency audit found one moderate semver advisory; the lockfile now resolves 7.8.6. Existing deployed backend artifacts are preserved by the presentation-only release and require their normal patched rebuild. Track patching separately from domain registration. |
| Active owner and ongoing maintenance | Brian O'Conaill (`oconaill@mit.edu`) is the current operational contact. Confirm the named institutional owner and backup when submitting the request; update ownership promptly if responsibilities change. Keep maintenance and dependency review recurring. Use domain within six months; inactivity for over a year can lead to removal. |
| Other Institute policies and data protection | Domain approval is separate from approval of Netlify/Blobs for financial and personnel data. The workspace's existing hosting/storage review remains open. Confirm appropriate hosting, retention, access review and incident ownership before claiming overall Institute compliance. |

## Implementation boundaries

`netlify/edge-functions/site-standards.js` decorates only successful, complete HTML pages with a main landmark, after the existing backend has authorized and produced the response. It does not inspect credentials, write storage, change user roles, cache pages, or touch request bodies. JSON, file downloads, redirects and denied requests pass through unchanged. No analytics or external scripts were added. Existing response security headers are preserved. A presentation-layer failure bypasses only decoration; the existing authorization still runs.

Deploy scripts must preserve `.netlify/internal/edge-functions/*` and the matching `edge_functions` bundle digests alongside existing backend functions. The guarded site-standards release in `.runtime/` does so. Future releases must not silently remove the standards middleware.

## Domain cutover — perform together after approval

1. Obtain MIT's decision on the proposed hostname and confirm DNS delegation/record requirements and institutional ownership. No DNS changes have been made by this work.
2. Add the approved hostname to the existing Netlify project. Complete domain verification and provision a valid TLS certificate. Keep the current site usable until both are ready; enable HTTPS enforcement.
3. Register `https://soe-finance.mit.edu/.netlify/functions/auth-callback` with MIT's existing OIDC application (substitute the actual approved hostname). Confirm any allowed logout addresses. Do this **before** changing `APP_ORIGIN`.
4. At a coordinated cutover set the server's `APP_ORIGIN` to the new HTTPS origin and redeploy in production context. Keep encryption keys, Quickbase table IDs, private stores and all grants unchanged. Host-bound sessions will require a fresh sign-in.
5. Update the worker's pinned API destinations and origin validation, notification link allowlists, Outlook link builder, audience-reporting links, and Nimbus/commitments audience links. These deliberately remain on the working hostname until cutover. Search both this repo and the installed worker for `mitsoeservices.netlify.app`; update source **and installed copies**, then test signed jobs and protected links. Do not rely on cross-host redirects for signed API POST requests.
6. Redirect browser requests from the old Netlify hostname to the approved canonical hostname while preserving safe paths/queries. First migrate the worker endpoints. Do not introduce a second independent authorization/data store or broaden trusted origins to arbitrary hosts. Confirm the alias arrangement satisfies MIT's single-domain requirement.
7. Test sign-in, sign-out, expired sessions, `/my-unit`, unit-scoped read/write/admin permissions, direct API and download denial, file uploads, Quickbase writes, automatic refresh, saved estimates and email links on the new host. Test using a unit-only user as well as a school administrator.
8. Complete accessibility and hosting/data-protection review, record approval and DNS/TLS evidence, and retain a rollback plan to the working host/settings. Do not assert 'fully compliant' solely because the new URL works.

## Maintenance checklist

- Owner/backup and contact address remain active; review when staff responsibilities change.
- Review dependency advisories at least monthly and patch promptly according to severity; test production dependency versions, not only the development checkout.
- Review access grants, unit boundaries and visibility controls periodically and after permission changes.
- Check keyboard operation, zoom/reflow, screen-reader names and data-table/chart alternatives when adding features; ensure uploaded documents are accessible.
- Maintain an incident contact, data retention rules and current hosting approval.
