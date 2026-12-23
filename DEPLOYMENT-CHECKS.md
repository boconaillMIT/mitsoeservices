# Startup availability check for every website release

The startup summary previously disappeared when unrelated manual API deployments omitted optional function-route metadata. Its stable routing now uses the standard protected endpoint. The deployment gate protects the working route, its data authorization and required browser modules.

Run the read-only live check:

    npm run check:startup-deployment

Run regression tests, including deployment-script wiring:

    npm run test:deployment

For a complete candidate preview:

    node scripts/startup-deployment-check.mjs --origin https://DEPLOY--mitsoeservices.netlify.app --preview

Checks use anonymous requests without following redirects or retaining cookies. Both public URL forms must reach the same-origin MIT sign-in entry point. Both data URL forms and the standard function endpoint must return the expected 401, with no-store caching. Four required startup JavaScript modules must load as JavaScript. A 404, wrong redirect, public JSON, cacheable private response or non-JavaScript asset fails the check. Preview mode accepts only the exact existing missing sign-in configuration 503; it does not accept generic failures. Production never accepts that preview exception.

A complete draft must pass assertStartupEndpoints before publication. Some legacy scripts assemble production from isolated function-build previews; those partial build artifacts are not complete candidate websites. Their production still runs the same mandatory gate.

Immediately after publishing, call checkStartupRelease with origin, releaseId, previousId, getPublishedId and restore callbacks. It checks ownership of the currently published deployment before testing and again before rollback. A failed release is restored only when it is still the current release; a newer independent deployment is left untouched. Existing release try/catch guards remain in place. Failure always throws rather than reporting success.

This guard is installed in the checked-in release scripts and the existing main-checkout menu, presentation, accounts, budget and startup maintenance entry points. A local installation audit is kept outside Git. New release scripts must retain it; AGENTS.md and the wiring regression test enforce that requirement. Ad hoc deployments must use the shared gate too. Netlify is not Git-linked, so merely pushing a branch does not execute these laptop release checks.

These are endpoint availability and access-control checks. They do not retrieve private candidate data or certify financial totals. Tests use fictional responses and mocked restore callbacks; no failing release is deliberately published to production for testing.


## Across Codex conversations

The rule is also recorded in the user-wide Codex AGENTS.md and the shared CodexWork AGENTS.md, scoped specifically to this Netlify site. The main website checkout and both existing website worktrees have the same guard and release requirements. Shared release-script edits apply when another conversation next runs those scripts. A newly generated or ad hoc deployment still must explicitly use this guard; written instructions are not a Netlify platform lock. Existing conversations must read the current shared requirement before creating a different release path.


## Public assets and internal configuration

Before uploading a complete candidate, run `assertReviewedPublicPayload` from `scripts/public-payload-check.mjs` against its complete file map. Changed or new public bytes require a deliberate review and an exact SHA-1 entry in `public-asset-approvals.json`; do not regenerate approvals from an unreviewed build. Never upload the private module paths in `src/private-client-paths.mjs` as static files, even when they are only proxies. Their authorized, no-store endpoint owns those URLs.

Complete preview and production checks also run `assertPrivateModuleEndpoints`: anonymous requests to all seven original module paths and their direct function equivalents must be refused without caching. Preserve the existing authorization scopes and private notebook owner restrictions. Internal configuration implementations belong in the private deployment store, not public source or static assets. Public test fixtures use fictional identities and must never be deployed as application configuration.

These checks supplement the mandatory startup and ownership-checked rollback gate above. They do not certify historical deployments or erase old Git revisions.
