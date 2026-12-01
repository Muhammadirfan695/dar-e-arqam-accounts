import mongoose from "mongoose";
import { setServers } from "node:dns/promises";

type ConnectionCache = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  var schoolMongoCache: ConnectionCache | undefined;
}

const cache = (globalThis.schoolMongoCache ??= {
  connection: null,
  promise: null,
});

/** Node runtime only. Share both the connection and an in-flight connect across requests/HMR. */
export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri)
    throw new Error(
      "MONGODB_URI is required. Copy .env.example to .env and configure MongoDB.",
    );
  if (cache.connection && mongoose.connection.readyState === 1)
    return cache.connection;
  if (!cache.promise) {
    // Optional process-local workaround for resolvers that refuse Atlas SRV queries.
    // Leave unset on networks that require private/corporate DNS.
    const dnsServers = process.env.MONGODB_DNS_SERVERS?.split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (uri.startsWith("mongodb+srv://") && dnsServers?.length)
      setServers(dnsServers);
    cache.promise = mongoose.connect(uri, {
      bufferCommands: false,
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 10_000,
      autoIndex: process.env.NODE_ENV !== "production",
    });
  }
  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } finally {
    // Permit a retry after failure, and reconnect after an explicit disconnect.
    cache.promise = null;
  }
}

/** CLI/test shutdown only; never call at the end of a web request. */
export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  cache.connection = null;
  cache.promise = null;
}
