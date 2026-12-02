# Runtime

`apps/runtime` runs one Node server with Cordis plugins and a PiDurable adapter.
Each business uses its own SQLite file inside the data directory.

## Plugin layout

The runtime loads five Cordis plugins in order.
Each plugin checks its own config with a Standard Schema validator.

| Plugin | Provides | Depends on | Purpose |
| --- | --- | --- | --- |
| `counts` | `ctx.counts` | None | Writes company, owner and event counts to shared Postgres. |
| `durable` | `ctx.durable` | None | Wraps PiDurable. Keeps one writer `Harness` per business ID. |
| `records` | `ctx.records` | `durable` | Wraps core decision and cost records. |
| `panel` | `ctx.panel` | `durable` | Wraps core panel rules. Saves panel versions and decisions together. |
| `machu` | `ctx.machu` | `durable`, `records` | Runs demo Machu as a durable task with abort and deadlines. |
| `petra` | `ctx.petra` | `counts`, `panel`, `records`, `machu` | Wraps the Petra request path and sends work orders to Machu. |

Only files inside `src/plugins/durable/` import `@earendil-works/*` packages.
All other plugins use `ctx.durable` and `@tensquads-platform/core`.

## Pinned versions

The package pins exact versions of Cordis and PiDurable:

- `cordis`: `4.0.0-rc.14`
- `@earendil-works/pi-durable`: `1.7.0`
- `@earendil-works/pi-ai`: `1.7.0`
- `@earendil-works/chord`: `1.7.0`
- `@earendil-works/pi-schema`: `1.7.0`

## How to run

Build the workspace first:

```bash
pnpm --filter @tensquads-platform/core build
pnpm --filter @tensquads-platform/runtime build
```

Create a JSON config file with the data directory:

```json
{
  "dataDir": "/data/squads"
}
```

Start the server with Node:

```bash
node apps/runtime/dist/server.js ./runtime.json
```

You can also set `TENSQUADS_DATA_DIR=/data/squads` instead of a file path.
Send `SIGINT` or `SIGTERM` to stop the server cleanly.
Stopping the server disposes the Cordis context and closes every `Harness`.
