import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { startLocalServer } from "./local-server";

const port = 54331;
let db: PGlite;
let server: Awaited<ReturnType<typeof startLocalServer>>;
let pools: Pool[];

beforeAll(async () => {
  db = await PGlite.create();
  server = await startLocalServer(db, port);
  const connectionString = `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
  // Two pools, like the web app and the worker.
  pools = [new Pool({ connectionString }), new Pool({ connectionString })];
  await pools[0]!.query("create table item (id int primary key)");
}, 60_000);

afterAll(async () => {
  await Promise.all(pools.map((pool) => pool.end()));
  await server.stop();
  await db.close();
});

test("parallel queries, transactions and errors do not disturb each other", async () => {
  const pick = (n: number) => pools[n % 2]!;
  const numbers = Array.from({ length: 200 }, (_, n) => n);

  const reads = numbers.map(async (n) => {
    const { rows } = await pick(n).query("select $1::int as n", [n]);
    expect(rows[0].n).toBe(n);
  });

  // The first 100 commit; the rest roll back.
  const transactions = numbers.map(async (n) => {
    const client = await pick(n).connect();
    try {
      await client.query("begin");
      await client.query("insert into item values ($1)", [n]);
      await client.query(n < 100 ? "commit" : "rollback");
    } finally {
      client.release();
    }
  });

  const failures = numbers.map((n) =>
    expect(pick(n).query("select 1 / $1::int", [0])).rejects.toThrow("division by zero"),
  );

  await Promise.all([...reads, ...transactions, ...failures]);

  const { rows } = await pools[0]!.query("select count(*)::int as n, max(id) as max from item");
  expect(rows[0]).toEqual({ n: 100, max: 99 });
}, 60_000);
