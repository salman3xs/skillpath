import type { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

type OnData = (data: Uint8Array) => void;
type Enqueue = (client: number, message: Uint8Array, onData: OnData) => Promise<number>;

// Parse, Bind, Describe, Execute and Close are steps of one query, which ends with Sync.
const queryStep = new Set([..."PBDEC"].map((type) => type.charCodeAt(0)));

/**
 * Serves an embedded database over the Postgres protocol.
 *
 * The library queues single messages, so steps from two connections can interleave and corrupt
 * each other ("portal does not exist"). Holding the steps back until the query is complete
 * makes each query run as one unit. This relies on a private field, so the library version is
 * pinned and local-server.test.ts covers it.
 */
export async function startLocalServer(db: PGlite, port: number): Promise<PGLiteSocketServer> {
  // The web app and the worker each open a pool of connections.
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port, maxConnections: 40 });
  const { queryQueue } = server as unknown as { queryQueue: { enqueue: Enqueue } };
  const enqueue = queryQueue.enqueue.bind(queryQueue);
  const held = new Map<number, Uint8Array[]>();

  queryQueue.enqueue = (client, message, onData) => {
    const parts = held.get(client) ?? [];
    parts.push(message);
    if (queryStep.has(message[0]!)) {
      held.set(client, parts);
      return Promise.resolve(0);
    }
    held.delete(client);
    return enqueue(client, Buffer.concat(parts), onData);
  };

  await server.start();
  return server;
}
