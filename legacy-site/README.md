# Redirect for the old library

This small Worker is for the previous host only. Keep it outside the main application's `dist/` and Cloudflare deployment. Installing it on anothergo.games would cause a redirect loop.

Run `node --test --test-isolation=none legacy-site/test.mjs` with Node 24. The tests exercise the HTTP handler and simulate a browser with an existing offline copy.

The Worker redirects browser visits with HTTP 301, keeps recognised game destinations and drops query strings. The exception at `/sw.js` lets installed copies update their cache-first service worker. It uses the network for future online visits and can still read previously downloaded games offline. It leaves stored scores and game saves on their original domain. Browsers keep the new domain's data separate.

For a Sites release, use the existing project's source repository and the Sites Worker build workflow. Use `worker/index.js` as the entry point and remove the static directory setting in the original hosting manifest. Keep project bindings outside this GitHub copy. A push to this branch alone does not publish the redirect.
