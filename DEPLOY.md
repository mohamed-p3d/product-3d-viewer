# Deploying the API (free tier)

The API is plain Node with no npm dependencies. Any Node host that sets `PORT` works.

## Render (free Web Service)
1. Push this repo to GitHub (public or private).
2. Render → New → Web Service → pick the repo.
3. Settings:
   - Language: Node
   - Root directory: (repo root)
   - Build command: `npm ci --omit=dev || true` (or leave empty, there are no server deps)
   - Start command: `node server/index.mjs`
   - Instance type: Free
4. Environment variables (never in code):
   - `SKETCHFAB_TOKEN` = the token from the vault entry "Sketchfab API token"
   - `ALLOW_ORIGIN` = `https://product-3d-viewer.surge.sh`
   - optional `MESHY_API_KEY`
5. Copy the service URL (e.g. `https://xxx.onrender.com`) into `public/config.json` as `apiBase`, rebuild, publish.

Free instances sleep after idle, so the first search after a pause takes ~30 s to wake.
