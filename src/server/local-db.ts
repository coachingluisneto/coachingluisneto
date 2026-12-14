// Local dev replacement for the Cloudflare D1 binding: bridges @clawnify/db's
// StorageBinding interface onto Node's built-in SQLite, with schema.sql applied
// on first run. Data persists in .local/open-trainer.sqlite.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { initDB } from "@clawnify/db";

type Row = Record<string, unknown>;

const DB_PATH = ".local/open-trainer.sqlite";

if (!existsSync(DB_PATH)) {
  mkdirSync(".", { recursive: true });
  mkdirSync(".local", { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");

// Apply schema.sql statement by statement (no multi-statement exec in node:sqlite).
{
  // Resolved relative to the file itself, so the esbuild bundle in .local finds
  // its copy while the TS source finds the original.
  const schemaPath = new URL("./schema.sql", import.meta.url);
  const schema = readFileSync(existsSync(schemaPath) ? schemaPath : new URL("../../src/server/schema.sql", import.meta.url), "utf8");
  for (const raw of schema.split(/;\s*\n/)) {
    const stmt = raw.replace(/^--.*$/gm, "").trim();
    if (stmt) db.exec(stmt);
  }
}

const storage = {
  async query(sqlText: string, params: unknown[] = []) {
    const isRead = /^\s*(select|with|pragma)/i.test(sqlText);
    const stmt = db.prepare(sqlText);
    if (isRead) {
      const rows = stmt.all(...params) as Row[];
      const columns = rows.length ? Object.keys(rows[0]) : [];
      return { rows, rawRows: rows.map((o) => columns.map((c) => (o as Row)[c])) };
    }
    const { changes, lastInsertRowid } = stmt.run(...params) as {
      changes: number | bigint;
      lastInsertRowid: number | bigint;
    };
    return {
      rows: [{ changes: Number(changes), lastInsertRowid: Number(lastInsertRowid) }],
      rawRows: [[Number(changes), Number(lastInsertRowid)]],
    };
  },
};

export function initLocalDB(): void {
  initDB({ STORAGE: storage as never });
}

export const localStorage = storage;
