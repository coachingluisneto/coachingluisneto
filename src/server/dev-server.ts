// Local dev entry: serves the same Hono app that Clawnify deploys to Workers,
// but backed by Node's built-in SQLite instead of a D1 binding. Built to JS
// with esbuild and started by the `dev` script.
import { initLocalDB, localStorage } from "./local-db.js";
import { app } from "./app.js";
import { serve } from "./serve.js";

initLocalDB();

const port = Number(process.env.PORT || 8787);
serve({ port, app: app as never, storageBinding: localStorage });
console.log(`API ready on http://localhost:${port}`);
