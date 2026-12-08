<p align="center">
  <img src="public/og-image.png" alt="Drop a pin, start the convo, find your rice plug." width="640">
</p>

<p align="center">
  <a href="https://github.com/Ferousco-dev/convo/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Ferousco-dev/convo/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white">
  <img alt="Hono" src="https://img.shields.io/badge/Hono-E36002?logo=hono&logoColor=white">
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers_D1_R2-F38020?logo=cloudflare&logoColor=white">
  <img alt="Leaflet" src="https://img.shields.io/badge/Leaflet-OpenStreetMap-199900?logo=leaflet&logoColor=white">
</p>

<p align="center"><b>Where dem dey share rice? Drop a pin.</b></p>

Kaba is a map for convocation day. When you see people sharing rice, pin the spot, add a note or photo (which hall, which table), and everyone at the convo can find it before it runs out. Each pin is gone after one hour. No accounts, no feed, alpha no gatekeep.

## Quick start

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run music:upload -- ~/Downloads --local
npm run dev:api
```

Then, in a second terminal:

```bash
npm run dev
```

Open **http://localhost:5173**. Set `IP_HASH_SECRET` in `.dev.vars` to 32 or more random characters first. `npm install` also turns on the git hooks, so don't skip it.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Runs the site, sending `/api` to the Worker |
| `npm run dev:api` | Runs the Worker with a local database and storage |
| `npm run check` | Types, secrets and code rules (runs before every push) |
| `npm test` | Runs the tests |
| `npm run build` | Builds for production |
| `npm run db:migrate:local` | Sets up the local database |
| `npm run music:upload` | Puts the two background songs in storage |
| `npm run og` | Renders the share image from `docs/og.html` |
| `npm run deploy` | Deploys to Cloudflare |

## How it's built

One Worker, one repo. **Vite, React and TypeScript** for the site, **Leaflet** with OpenStreetMap for the map, **Hono** for the API under `/api`, **D1** for places, **R2** for photos and music. A job runs every minute to clear out places past their hour.

```text
src/
├── shared/        types and limits used by both sides
├── worker/
│   └── modules/   the API, one folder per area (listings, uploads, locations, expiration, music…)
└── web/           the site: map, Add sheet, place sheet, welcome, music, styles
```

More in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Contributing

1. Read **[docs/RULE.md](docs/RULE.md)**.
2. Create a branch named after the problem: `git switch -c fix/expired-pins-showing`.
3. Commit short and sharp: `fix: hide pins the moment their hour ends`.
4. Push and open a pull request. Never push to `main`.

The hooks and CI check all of this for you.

## Docs

| | |
|---|---|
| [docs/RULE.md](docs/RULE.md) | The team rules (start here) |
| [CHANGELOG.md](CHANGELOG.md) | What changed, and when |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it's built, the API, limits, costs and deploying |
| [docs/og.html](docs/og.html) | Source of the share image |

## License

MIT. See [LICENSE](LICENSE). The Aspekta font has its own license in `public/fonts/OFL.txt`. Songs are not part of this repo.
