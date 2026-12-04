import fs from 'fs';
import net from 'net';
import { spawn } from 'child_process';
import mongoose from 'mongoose';
import env from './env.js';

let memoryServer = null;
let localMongodProcess = null;

function isPortOpen(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

async function ensureLocalPersistentMongod(uri) {
  const parsed = new URL(uri);
  const host = parsed.hostname || '127.0.0.1';
  const port = Number(parsed.port) || 27017;

  if (await isPortOpen(host, port)) {
    return;
  }

  fs.mkdirSync(env.localMongoPath, { recursive: true });
  const { MongoBinary } = await import('mongodb-memory-server');
  const mongodBin = await MongoBinary.getPath();

  localMongodProcess = spawn(
    mongodBin,
    ['--dbpath', env.localMongoPath, '--port', String(port), '--bind_ip', host, '--quiet'],
    { stdio: 'ignore' }
  );

  localMongodProcess.on('error', (err) => {
    console.error('[DB] Failed to spawn local persistent mongod:', err.message);
  });

  for (let i = 0; i < 40; i++) {
    if (await isPortOpen(host, port, 300)) {
      console.log(`[DB] Started local persistent MongoDB at ${env.localMongoPath} (port ${port})`);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  throw new Error('Timed out waiting for local persistent MongoDB to start');
}

/**
 * Connect to MongoDB using Mongoose.
 * - Uses MONGODB_URI directly when connecting to an external/Atlas/system MongoDB.
 * - When LOCAL_PERSISTENT_MONGO=true and no service is running on MONGODB_URI's port,
 *   launches a persistent local mongod storing data permanently in server/data/db.
 * - When USE_IN_MEMORY_DB=true, launches an ephemeral in-memory MongoDB.
 */
export async function connectDatabase(uriOverride = null) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let targetUri = uriOverride || env.mongodbUri;

  if (!uriOverride && env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    targetUri = memoryServer.getUri();
    console.log(`[DB] Connected to in-memory MongoDB at ${targetUri}`);
  } else if (!uriOverride && env.localPersistentMongo) {
    await ensureLocalPersistentMongod(targetUri);
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(targetUri);

  if (!env.useInMemoryDb) {
    console.log(`[DB] Connected to MongoDB: ${mongoose.connection.host}/${mongoose.connection.name}`);
  }

  return mongoose.connection;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  if (localMongodProcess && !localMongodProcess.killed) {
    localMongodProcess.kill();
    localMongodProcess = null;
  }
}
