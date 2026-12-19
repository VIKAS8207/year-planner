// Mongo connection. MONGODB_URI -> your own mongod/Atlas. Otherwise a local
// mongod is spawned (via mongodb-memory-server) and persisted in ./data/db.
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

let memoryServer = null;

export async function connect({ uri = process.env.MONGODB_URI, dbPath, dbName = 'yearreflector' } = {}) {
  if (!uri) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    const opts = {};
    if (dbPath) {
      fs.mkdirSync(dbPath, { recursive: true, mode: 0o700 });
      fs.chmodSync(dbPath, 0o700); // the database holds journals and API keys: owner only
      opts.instance = { dbPath, storageEngine: 'wiredTiger' };
    }
    memoryServer = await MongoMemoryServer.create(opts);
    uri = memoryServer.getUri(dbName);
  }
  await mongoose.connect(uri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  return uri;
}

export async function disconnect() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop({ doCleanup: false });
  memoryServer = null;
}

