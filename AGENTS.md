# Canopy development

Use this GitHub repository as the working source for Canopy. The application is a static PWA served from `dist/`.

## Each development iteration

1. Check the working tree and fetch the latest branch before editing. Preserve unrelated edits. Start from the current `main` for new work unless the user specifies a different branch.
2. Keep the offline catalogue, asset inventory and game saves compatible. For a changed app release, increment the same build number in `dist/app.js`, `dist/library.js` and `dist/sw.js`. See [the game guide](GAME-GUIDE.md) for the game pack format.
3. Run the relevant checks, including `node --test --test-isolation=none tests/*.mjs` with Node 24 for app changes. Review the staged diff and file list, including binary assets and commit metadata. Keep credentials, private hosting configuration, personal data, unrelated files and player saves out of Git.
4. Commit the reviewed changes locally and push that iteration to `tleach/canopy` before finishing. Verify the remote branch points at the local commit. Use `main` for completed work and a named development branch for work still in progress. Preserve diverging changes. Never force-push. If the push fails, keep the local commit and report the remaining work.
5. Treat publication as a separate step. Verify the served build and game files before reporting a release live. Preserve the existing site address and audience unless the user asks to change them.

## Recovery

Keep the historical `source` branch, `sites/vN` tags, `published/vN` snapshots, release records and recovery tooling intact. The archive workflow records public builds, which can differ from the current development branch. Keep local deployment configuration outside version control.
