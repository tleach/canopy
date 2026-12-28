# anothergo.games

[Play anothergo.games](https://anothergo.games/) · [Original Sites installation](https://canopy-solitaire.dewyturtle8.chatgpt.site/) · [Published builds](https://github.com/tleach/canopy/branches/all) · [Backup runs](https://github.com/tleach/canopy/actions/workflows/published-backup.yml)

anothergo.games is a collection of 27 browser games. The app can save individual games for offline play. Player progress stays on the device.

## Development build

The latest development version is on `main`. Build 39 adds [Motor Racers](dist/motor.html), a 3D motorcycle race against three computer riders, and [Moonmoth](dist/moonmoth.html), a maze chase through a different garden each round. Both games save progress locally and can be downloaded separately for offline play.

Each development iteration is tested, committed locally and pushed to GitHub. The [development instructions](AGENTS.md) describe the workflow. See [the game guide](GAME-GUIDE.md) for installation, controls and offline updates. The [published snapshots](https://github.com/tleach/canopy/branches/all) track releases independently.

Build 40 puts Pip the red panda on the anothergo.games icon and library header. Tap the house in any game to return to the library.

| Discover | Spider Solitaire | Kickabout | Pinewater Golf |
| --- | --- | --- | --- |
| ![Games library](docs/library.jpg) | ![Spider deal](docs/spider.jpg) | ![Kickabout pitch](docs/kickabout.jpg) | ![Tee view](docs/pinewater.jpg) |

- **Spider Solitaire** has one, two or four suits. Tap a card and its destination or drag a suited sequence. Hints, undo and game progress are available offline.
- **Kickabout** uses a 23 × 34 m pitch and 8.2 m goals. Push from the player or gold kick pad towards your target. A longer swipe adds power.
- **Pinewater Golf** lines the camera up behind the shot, simulates bounce and roll on each surface and places the visible ball on the terrain mesh.
- [**Orchard Rush**](docs/orchard-market.jpg) shows all three Market Day goals as you play. Finish ten moves to advance. Reach the score target and trigger two powers in the same wave for extra stars.

Serve `dist/` locally with the Python command below. Run the tests on Node 24 with `node --test --test-isolation=none tests/*.mjs`. [The browser checks](.github/workflows/sports-qa.yml) also exercise gestures and a real service worker upgrade from version 29 in a fresh browser profile.

## Deploy with Cloudflare Workers

Connect this repository to Workers Builds and choose `main` for production. Use the project name `canopy` and the repository root. Leave the build command blank. Keep `npx wrangler deploy` for deployment and `npx wrangler preview` for previews. [wrangler.jsonc](wrangler.jsonc) serves only the static files in `dist/`. No server code, game database or credentials in Git are needed.

Leave Web Analytics off and keep default cache revalidation so the app can detect updates. Check the deployed `/sw.js` build, open `/barnstack`, save the game offline and reopen it without a connection. Install the final custom domain on your Home Screen. A preview URL, the custom domain and the original Sites address each have separate saves.

## Restore a saved source version

The [source branch](https://github.com/tleach/canopy/tree/source) preserves 31 revisions through Sites version 30, including an intermediate change between versions 2 and 3. Each saved version has a fixed tag from `sites/v1` to `sites/v30`. The [source history index](.canopy/source-history.json) maps original commit IDs to the corresponding public commits. The version numbers in those tags refer to Sites saves. Sites version 30 serves app build 31. The source tag is [`sites/v30`](https://github.com/tleach/canopy/tree/sites/v30) and the corresponding public snapshot is [`published/v31`](https://github.com/tleach/canopy/tree/published/v31).

The public copies retain the game files, tests, assets and project README from each revision. They omit the private hosting configuration and use neutral author details and date-only timestamps. These changes give the public commits different IDs. Local edits that were never committed and player saves are outside this history.

To check out Sites version 30 and run its original test suite with Node 24, use a fresh directory.

```sh
git clone --branch sites/v30 --single-branch https://github.com/tleach/canopy.git canopy-v30
cd canopy-v30
node --test --test-isolation=none tests/*.mjs
```

## Restore a published build

The [build 31 snapshot](https://github.com/tleach/canopy/tree/published/v31/dist) contains all 200 static files for the storefront and games, including JavaScript, styles, artwork, fonts and licence notices. Download the [build 31 ZIP](https://github.com/tleach/canopy/archive/refs/heads/published/v31.zip) and extract it, or clone the branch.

```sh
git clone --branch published/v31 --single-branch https://github.com/tleach/canopy.git
cd canopy
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://localhost:8000/). To host the app, serve the contents of `dist/` over HTTPS with standard MIME types and relative paths preserved. Service workers require HTTPS or localhost. A different origin has separate browser storage.

## Verify the files

From the root of a checked-out **published/vN** branch, with Node.js installed, run the following check. It compares every file against the SHA-256 digest recorded in the snapshot. The version 29 manifest on the development branch describes the original recovery.

```sh
node -e "const fs=require('node:fs'),crypto=require('node:crypto'),m=require('./.canopy/static-files.json'); for(const f of m.files){const b=fs.readFileSync('dist/'+f.name);if(b.length!==f.bytes||crypto.createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error(f.name)} console.log(m.files.length,'files verified for build',m.version)"
```

## Backup scope

- The [GitHub workflow](.github/workflows/published-backup.yml) checks the original ChatGPT Sites service worker hourly and can be run manually. Each new build it observes gets a separate `published/vN` branch. Look there for newer snapshots. Updates to the public site between checks may be missed.
- The snapshot uses the site's service worker inventory. It checks local references, removes the hosting provider's request-specific HTML script, checks JavaScript syntax and verifies the files after pushing. The process stops for inspection if the expected format changes.
- [The release index](.canopy/releases.json) records original source revisions and deployment archive checksums. These are identifiers for recovery. A revision listed in the index does not establish that its Git objects are present here.
- The public file snapshots and the source history have separate recovery paths. For tests or an earlier revision, use the source tags above. For a portable copy of a live build, use its published branch.
