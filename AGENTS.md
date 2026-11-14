# AGENTS.md

Firefox add-on (desktop + Android, Manifest V3) that injects [eruda](https://github.com/liriliri/eruda) into the current page to get dev tools on mobile.

## Files

- `manifest.json` — MV3, `strict_min_version` 140 desktop / 142 Android (required for `data_collection_permissions`; `world: "MAIN"` needs 128).
- `popup.html` / `popup.js` — "Open dev tools" button and the per-site "Load at page start" toggle (which only requests/removes the site's host permission).
- `background.js` — event page syncing the page-start content script with the granted host permissions (`permissions.onAdded`/`onRemoved`, `runtime.onInstalled`).
- `trusted_types.js` — injected before `eruda.js`; installs a Trusted Types default policy so eruda works on pages enforcing `require-trusted-types-for 'script'` (e.g. YouTube).
- `early_head.js` — page-start only, injected right before `eruda.js`: there is no `<head>` yet at `document_start` and eruda appends styles to `document.head` at module load, so `document.head` temporarily returns a detached stash (undone by `early_eruda.js`, which moves the styles to the real `<head>` at init).
- `network.js` — injected right after `eruda.js`: delays the first `Network.enable` so the requests queued before `eruda.init()` reach the panel, and adds what eruda can't hook (document, scripts, stylesheets, images...) from the Resource Timing API.
- `fonts.js` — injected after `network.js`: eruda's icon fonts are `data:` URLs in `@font-face` rules, blocked by strict `font-src` CSPs (e.g. MDN); after `eruda.init()` it re-registers them with `new FontFace(family, ArrayBuffer)`, which CSP doesn't apply to.
- `early_eruda.js` — page-start companion of `eruda.js`: buffers console calls / uncaught errors until `document.body` exists, then runs `eruda.init()` and replays them.
- `eruda.js` — **not committed** (gitignored), downloaded from jsDelivr by `make eruda.js`. Don't edit it; work around its behavior from our own scripts.
- `metadata.json` — AMO listing metadata used by `make upload`.

## Commands

```sh
make eruda.js   # download eruda (needed before running/building)
make build      # web-ext build -> web-ext-artifacts/
make lint       # web-ext lint (ignores eruda.js)
web-ext run     # temporary profile with the add-on loaded
```

`web-ext` may not be installed globally; `npx --yes web-ext ...` works.

## Rules and gotchas

- **Always inject in `world: "MAIN"`.** In the isolated content-script world, eruda's console/network hooks patch the sandbox instead of the page, and errors in its click handler leave the entry button stuck to the finger (eruda only removes its pointer listeners after emitting `click`).
- **Never inject eruda twice.** Check `typeof window.eruda !== "undefined"` first; if loaded, call `eruda.show()` (only when `eruda._isInit`).
- Script order matters: `trusted_types.js` → (`early_head.js`) → `eruda.js` → `network.js` → `fonts.js` → (`early_eruda.js`); the parenthesized ones are page-start only. Keep the lists in `popup.js` (`openDevTools`) and `background.js` (`syncAutoload`) in sync.
- **Page-start loading** is a single registered content script with id `eruda-autoload`, `runAt: "document_start"`, `persistAcrossSessions: true`. The granted host permissions *are* the stored state (no `storage` API): host access is only requested for this, "Open dev tools" uses `activeTab`. The registration is done in `background.js`, not the popup: Firefox closes the popup when the permission prompt shows up, so code after `permissions.request` never runs there. Changing the `js` list does not update existing registrations: toggle the site off/on (or reinstall/update, `onInstalled` resyncs only when the `matches` differ).
- Loading `eruda.js` early captures XHR/fetch/WebSocket (chobitsu patches them at module load and queues events), but the network panel calls `Network.enable()` (which flushes the queue synchronously) before subscribing, hence the delay in `network.js`. `eruda.init()` itself needs `document.body`, hence `early_eruda.js`.
- The network panel is fed through its private handlers (`_reqWillBeSent`, `_resReceived`, `_loadingFinished`, `_requests`) of `eruda.get("network")`; recheck them when bumping eruda.
- Host access is requested per site at runtime (`optional_host_permissions`); `permissions.request` must be the first `await` in the user-gesture handler.
- **Trusted Types detection:** in Firefox, frames of extension scripts injected in the MAIN world appear as `@<anonymous code>:` in `Error().stack` (no `moz-extension://` URL). The policy allows a string only if the direct caller frame (`stack[2]`) is such a frame; page code is still blocked, and a default policy created later by the page is routed through ours.
- Android has no `menus` API; keep UI in the popup (it may open nearly full screen there).

## Testing

There are no automated tests. To verify behavior headlessly:

1. Copy the add-on to the scratchpad, add `eruda.js`, and add a background test script plus `"host_permissions": ["<all_urls>"]` and the `tabs` permission to the copy's manifest.
2. In the test script, open a tab, run the same `scripting.executeScript` calls as `popup.js`, and print results with `dump("[TEST] ...")`.
3. Run `npx --yes web-ext run --verbose --no-reload --no-input -s <copy> --arg=--headless --pref browser.dom.window.dump.enabled=true` under `timeout`, and grep `[TEST]` in the output.
4. For Trusted Types, serve a local page with the header `Content-Security-Policy: require-trusted-types-for 'script'` whose own script tries `innerHTML` after eruda is injected (page script must stay blocked).

Mobile touch bugs only reproduce reliably on a real device (`web-ext run -t firefox-android`) or with Responsive Design Mode + touch simulation (reload after enabling it).
