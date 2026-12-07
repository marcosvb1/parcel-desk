import { drizzle } from "drizzle-orm/d1";
import { env } from "cloudflare:workers";
import * as schema from "./schema";

export const db = drizzle(env.DB, { schema });

/** A drizzle query as a D1 statement, for batches that mix it with raw SQL. */
export function statement(query: { toSQL(): { sql: string; params: unknown[] } }): D1PreparedStatement {
  const { sql, params } = query.toSQL();
  return env.DB.prepare(sql).bind(...params);
}

/** Runs statements as one D1 batch: all of them apply, or none. */
export function batch(statements: D1PreparedStatement[]) {
  return env.DB.batch(statements);
}

/** A raw statement with `?` parameters. */
export function prepare(sql: string, ...params: unknown[]): D1PreparedStatement {
  return env.DB.prepare(sql).bind(...params);
}
