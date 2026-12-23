# Public source and private deployment configuration

This repository remains public. Operational identity lists, sign-in registration correspondence and deployment receipts do not belong in published source. Tests use explicitly fictional identities and records.

The production website is not Git-linked. Publishing this branch does not update or rebuild the live site. Do not deploy this older source snapshot over production: the current production routing, branding and shared deployment guard must be carried forward first.

## Private configuration

- Set `SOE_BOOTSTRAP_ADMINS` and `SOE_RECOVERY_ADMINS` to the approved comma-separated Kerberos identities in the deployment environment. Neither has a public default. The private persisted policy remains authoritative for user grants. Do not use fixture identities in a real deployment.
- Set `SOE_PILOT_OWNER` to the existing approved local-worker pilot identity. It has no public default; an unset value disables that pilot.
- Set `ACCESS_CONCERN_RECIPIENTS` to the approved contact addresses.
- The seven modules listed in `src/private-client-paths.mjs` are loaded through an authenticated, no-store endpoint. The deployment-specific private module store supplies their exact reviewed implementations. Never restore operational reviewer or notebook-owner lists to public JavaScript.
- Never publish `tests/fixtures`, raw extracts, local runtime files, sign-in secrets or deployment receipts as website assets.

## Release checks

Read `DEPLOYMENT-CHECKS.md`. Every complete preview must pass `assertStartupEndpoints` in preview mode. Every production release must pass `checkStartupRelease` with the current and previous release IDs and ownership-checked rollback callbacks. Preserve current production routing and branding.

The exact-content approval registry and `scripts/public-payload-check.mjs` reject new or changed public files until reviewed. The module configuration paths are forbidden as static assets. A source cleanup does not erase Git history or copies previously downloaded.

The optional external Quickbase code-page artifact test runs when `SOE_RESOURCE_CODEPAGE_FILE` points to that separately maintained HTML deployment artifact. It is not bundled in this repository.
