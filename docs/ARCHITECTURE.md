# Architecture

## Shape

One Cloudflare Worker serves the built site (Static Assets), the API under `/api/*`, and shared places under `/p/*`. D1 holds places and pending uploads; R2 holds photos and the two songs. A cron runs every minute to tidy up.

```
browser ──▶ Worker ──▶ D1 (listings, uploads)
   │          └──────▶ R2 (photos/…, music/…)
   └── PUT photo straight to R2 with a 2 minute signed link
```

## Why D1

The data is small, short-lived and read by area. D1 sits next to the Worker with no connection setup, costs nothing at this size, and its batches let us publish a place and use up its upload in one step. Neon would add a network hop and a connection pooler for no gain here.

## The one-hour rule

- `expires_at = created_at + 1 hour`, set on the server.
- Every read filters `expires_at > now` (SEC-4), so a place vanishes on time even if cleanup is late.
- Cleanup (every minute) deletes photos first, then rows, 50 at a time, and is safe to run twice. Unfinished uploads get a 2 minute grace.
- Photo cache lifetime is the smaller of time left and 10 minutes.

## API

| Method | Path | What |
| --- | --- | --- |
| POST | `/api/uploads` | Start a photo upload. Returns signed PUT links for the photo and thumbnail. |
| POST | `/api/listings` | Add a place: `{ latitude, longitude, note?, uploadId? }`. |
| GET | `/api/listings?bbox=w,s,e,n` | Places in view (up to 200). ETag aware. |
| GET | `/api/listings/:token` | One place. |
| GET | `/p/:token` | A shared place: the app page with that place's note, time left and photo filled into the link preview tags. |
| GET | `/api/listings/:token/photo?size=thumb|full` | The photo. |
| PUT | `/api/listings/:token/card` | The share card, from the visitor who added the place, within 10 minutes. |
| GET | `/api/listings/:token/card` | The share card, for link previews. |
| GET | `/api/music/:id` | A song. The site asks for it in 512 KB Range pieces; no Range gets the whole file. |

Errors are `{ ok: false, error, message, requestId }` with codes in `src/worker/modules/shared/errors.ts`.

## Limits

25 places an hour per visitor, 20,000 live in all, 3 open uploads per visitor. Photos at most 800 KB (1600px), thumbnails 80 KB (400px), WebP or JPEG. Notes up to 280 characters. Rate limits per visitor, per minute: 20 adds, 600 reads, 1,200 photo or music pieces. Generous on purpose: on mobile data many phones can share one address.

## Costs

At small scale everything sits in the free tiers: Workers (100k requests a day), D1, R2 (10 GB, no egress fees). The songs are 13 MB in all and are fetched in pieces only while playing. OpenStreetMap's public tiles are fine for light use. If they start failing, the map switches to OpenStreetMap France's tiles (`src/web/map/tiles.ts`). Both are free with no key but are meant for light use; for heavy traffic move to a paid tile provider. CARTO's free tiles now need a key, so they aren't used.

## Design

Colours and font from open-circle (dark blue-tinted neutrals, sky accent `#A4CAFF`, Aspekta). Buttons, fields and sheets shaped like Qruify. Icons are Hugeicons. Map tiles follow the phone setting: normal colours in light mode, darkened with a CSS filter in dark mode. Pins use 20 colours picked from each place's token.

## Deploy

1. `wrangler d1 create convo` and put the id in `wrangler.jsonc`.
2. `wrangler r2 bucket create kaba-photos`, then run `wrangler r2 bucket cors set kaba-photos --file r2-cors.json`.
3. Add an R2 lifecycle rule deleting `photos/` after 1 day, as a backstop for cleanup.
4. Create an R2 API token (object read and write on that bucket). Set `R2_ACCOUNT_ID` and `APP_ORIGIN` in `wrangler.jsonc`, and secrets with `wrangler secret put IP_HASH_SECRET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
5. `npm run db:migrate:remote`, `npm run music:upload -- ~/Downloads --remote`, then `npm run deploy`.

## Share links

Sharing a place gives `/p/<token>`. The Worker fetches the built `index.html` through the `ASSETS` binding and fills in the title, description and image tags for that place. The title names the nearest campus spot, "Plug dey at Senate Building" (within 60 m) or "Plug dey near ..." (within 350 m), from the list in `src/shared/campus.ts`. The description has the note and the minutes left. An ended place still opens the app, with a "This rice spot don finish" preview.

The preview picture is the place's share card: right after adding a pin, the phone draws "Plug dey at ..." on `public/og-card-bg.jpg` (`src/web/share/card.ts`) and sends it once to `PUT /api/listings/:token/card`. Only the visitor who added the pin can do that, within 10 minutes, with a real JPEG or WebP under 250 KB. It is stored in R2 as `cards/<token>` and removed with the pin. Without a card the preview uses the photo, then the main picture. `npm run og` renders both the main picture and the card background from `docs/og.html`.

The page's security policy is set in `src/worker/modules/share/routes.ts` and must match `public/_headers`; `npm run check` compares them.

## Map start

Every visit opens on the middle of Road 2, OAU main campus, at street zoom (`DEFAULT_VIEW` in `src/web/config.ts`). We don't remember the last view, and finding your location shows a blue dot without moving the map unless you tap the locate button.

## Map tiles

Order: Google (Map Tiles API, when `VITE_GOOGLE_MAPS_KEY` is set), then OpenStreetMap, then OpenStreetMap France. Each hands over to the next when its tiles keep failing (`shouldFallBack` in `src/web/map/tiles.ts`), so a missing key, a wrong key setting or Google's daily limit (15,000 tiles by default) all end up on the free map instead of a blank screen.

Google setup: enable the **Map Tiles API** in Google Cloud, and restrict the key to that API and to `https://kaba.appmd.dev/*` and `http://localhost:5173/*`. The key is visible in the site's code, which is normal for map keys; the restrictions are what protect it.

Google's rules we follow (`src/web/map/google.ts`): the credit line shows "Google Maps" and Google's copyright text for the area on screen; tiles are not stored; dark mode uses a Google style instead of our CSS filter. The satellite button only shows while Google tiles are in use.

## Live address

The site lives at https://kaba.appmd.dev. That's `APP_ORIGIN` in `wrangler.jsonc` and `VITE_SITE_URL` in `.env` (and in CI). Locally, `.dev.vars` sets `APP_ORIGIN=http://localhost:5173`, which local photo uploads need.

## Music and speed

Songs are prepared with `npm run music:prepare` (mono 64 kbps, soft even loudness, about 3 MB each) and uploaded with `npm run music:upload`. The player downloads the song in 512 KB pieces, retrying a failed piece on its own, then plays it from memory and keeps it in the browser's Cache Storage, so a second visit uses no data. Only the song about to play is downloaded.

Speed on a low-end phone (Chrome with 6x slower CPU and slow 4G, December 2026): first content in 2.3 s, opening a sheet in under 60 ms, about 4 MB of memory. The page connects to the map servers early (`preconnect` in `index.html`). Almost all the JavaScript is React and Leaflet; our own code is about 70 KB before compression.
