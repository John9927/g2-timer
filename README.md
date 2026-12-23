# G2 Timer

A countdown timer for Even Realities G2. Use presets or choose a custom duration of 1–999 minutes, and start, pause, resume or reset the timer from the glasses or the phone. The phone appearance can follow the system setting or use a fixed light or dark theme.

## Develop and package

Use Node.js 20.20+ or 22.13+ and npm.

```sh
npm ci
npm run dev:sim
npm run even:pack
```

The simulator launches the plugin at `http://localhost:5173`. To preview the phone UI in a browser, use `npm run dev`. To preview on G2, use `npm run dev:qr` and scan the code in Even Hub Prototype mode. The production package, `g2-timer.ehpk`, uses the existing package ID `com.giova.timer` and requires Even Realities app 2.5.0 or later.

Upload the package to the existing app's **Builds** tab in the [Even Hub developer portal](https://hub.evenrealities.com/login). Install a private build in the phone app under **Even Hub → Me → Apps → Private builds**. To launch the build directly from the glasses app menu, use a Beta or public build. See [Even Hub private testing](https://hub.evenrealities.com/docs/test/private-testing).

## Glasses controls and timer recovery

Tap on the glasses to open the timer from the plugin home. Swipe to cycle presets, then tap to follow the on-screen actions. The system contextual menu also offers **Start / Pause** and **Reset timer**. The Compact and Large display layouts keep their position and completion-blink settings.

The countdown saves an absolute deadline and restores its state after the phone app suspends or recreates the plugin. A paused timer keeps its saved remaining time. If the deadline has passed while the WebView was suspended, the timer shows `00:00` on return. The phone OS can suspend the Even Realities WebView, so continuous HUD updates and input delivery during phone lock depend on the host. See [Even Hub lifecycle](https://hub.evenrealities.com/docs/build/background-lifecycle).

## Dashboard widget

Install the build and add **G2 Timer** to the Dashboard in the Even Realities app. Open the timer once and let it save its initial state. If the readout shows **Open Timer to sync**, open **Settings → Dashboard widget → Sync timer to Dashboard**. Once the app confirms the save, return to the Dashboard. Both views show the countdown at its last refresh. Even Hub polls every 60 seconds while the Even Realities app is running and the widget is on the Dashboard. Closing settings can trigger another refresh. Open the Timer plugin for the live countdown and to change the duration, start, pause or reset.

The widget reads the timer snapshot from Even Hub storage and uses the existing Vercel deployment's `/api/widget` endpoint to format it. The endpoint keeps no timer records or accounts. `npm run dev` also serves this route for local tests. The Even Hub Simulator previews the plugin. Use **Widget preview** in the Even Realities app to validate the Card and Expanded views, and use an installed build to check live updates. See [Even Hub Widgets](https://hub.evenrealities.com/docs/build/widgets).

### Widget caching

The Dashboard still refreshes every 60 seconds. Live countdowns use no-store.
For unchanged ready, paused, finished and setup screens, the same URL can be
reused for one hour by HTTP clients and one day by the CDN. Both snapshot and
timer must remain part of the cache key. The server keeps at most 128 rendered
clock faces per instance, keyed only by display time. Run node --test widget.test.js
to check the response contract and countdown boundaries.

### Deploy the Dashboard API

Even Hub 2.2.1 keeps calling https://g2-timer.vercel.app/api/widget.
Vercel returns a permanent 308 redirect to the Cloudflare Worker with
the original query. Only the client can reuse this redirect for five minutes
per URL. The live countdown response itself remains no-store. Even Hub may
ignore redirect caching. Requests reaching Vercel count toward its CDN quota.
To restore the 307 response, revert the 308 commit and redeploy. Clients
may retain a permanent mapping, so keep the Worker URL working.
To revert to proxying, restore vercel.json and cloudflare/verify.mjs from
4b585e2 and redeploy. Keep the Worker available for cached redirects.

After a change to the server or digit artwork, deploy the Worker separately
with Wrangler from an authenticated account. A Git push alone only updates Vercel.
Run these commands from the repository root with Node 22 and dependencies installed.

```sh
node --test widget.test.js
npx wrangler@4 deploy --config cloudflare/wrangler.jsonc
node cloudflare/verify.mjs https://g2-timer-widget.john9927-g2.workers.dev
node cloudflare/verify.mjs https://g2-timer.vercel.app
```

Check the Workers Free daily request counter and CPU errors. If the origin
becomes unavailable, restore the previous Vercel production deployment
(d70878c) or revert the migration, then run the public endpoint check again.
