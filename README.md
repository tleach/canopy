# Canopy Games

An ad-free, single-install game library. This private deployment lives at https://canopy-solitaire.dewyturtle8.chatgpt.site. ChatGPT Sites controls access to the private URL. The games run locally, have no account system, and store no player data on a game server.

## Upgrade from Canopy Solitaire

Keep your existing Home Screen icon. While online, open Settings → Check for updates → Reload to update. Alternatively, launch the app online, leave it open while it downloads the update, then fully close and reopen it. The library displays Canopy v5 in Settings. It uses the original URL, manifest ID and Solitaire save key. On an upgrade from v4, a previous offline installation carries Solitaire into the Offline tab.

## Install on iPhone

1. Open the private link in Safari and sign in to ChatGPT if prompted.
2. Tap Share → Add to Home Screen. Leave Open as Web App enabled if shown, then tap Add.
3. Launch Canopy from that icon while connected. Safari and the Home Screen app may have separate storage.
4. Tap a game to play immediately. Tap Save offline on a featured game or the download arrow beside a title to keep it on this device. The Offline tab lists verified downloads.
5. Before travelling, try closing the app and launching from the icon in Airplane Mode with Wi-Fi off.

Tap a saved game's checkmark to remove its download. This keeps local progress. Clearing site data, deleting the app, private browsing restrictions or storage pressure can remove browser data. There is no cross-device sync.

## Games

- **Solitaire** supports draw one or three, undo, hints and optional sound. Tap a card for an automatic move or drag to choose its destination. Press D to draw, H for a hint and U for undo. The initial deal has a known win. Later shuffles are random. Card haptics rely on device support and may only work for taps.
- **Wordbloom** offers a fresh daily five-letter word at local midnight and unlimited free play. Use six guesses and an optional letter reveal. The offline dictionary includes 11,847 guesses and 1,123 curated answers.
- **Tideways** has 32 reefs. Connect the matching sea creatures without crossing another route, collect any pearls on the way and fill the board. Draw with a finger or use taps.
- **Crosswind** has 36 interlocking crosswords across six summits. Trace letters and release, or tap letters and press the centre checkmark. A word of four letters or more reveals a bonus letter if space remains.

## Portable copy

This is a buildless static PWA. Serve the contents of `dist/` on an HTTPS static host with JavaScript module and service worker support. Use localhost for development. Opening the files directly does not install a PWA. All runtime assets are included.

The catalogue and cover images share one versioned cache. Each game has a separate cache containing its code, full artwork and data. A release verifies the new catalogue and all previously chosen games before retiring the old caches. The service worker rejects sign-in responses. Progress lives in game-specific localStorage entries.

To add a game, create its HTML, scripts, artwork and styles in `dist/`. Give the page a matching `data-game` on its body and include `entry.js`, the shared manifest and a link back to `./`. Register the title, cover and feature in `library.js` and `library.css`. Add the complete game file list to `packs` and the small cover to `shell` in `sw.js`. Extend the service worker tests. Bump the build in `library.js`, `app.js` and `sw.js` together for a new release.

Run the automated checks from this folder using Node.js 24.

```
node --test --test-isolation=none tests/*.mjs
```

The tests include game engines, simulated input, a mocked catalogue, service worker messaging, offline navigation and failed updates. Real device testing is still needed for iOS Home Screen behaviour, haptics and private site authentication.

## Credits

The bundled Outfit variable font is distributed under the SIL Open Font License in `dist/Outfit-OFL.txt`. Wordbloom’s guess dictionary is adapted from Wordnik’s MIT-licensed English word list. The attribution and licence appear in `dist/words.js`.
