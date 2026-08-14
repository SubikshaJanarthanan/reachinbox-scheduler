import IORedis from "ioredis";
import { env } from "../config/env";

// BullMQ requires maxRetriesPerRequest: null on connections it manages,
// and we reuse this same client for our rate-limiter counters.
//
// If REDIS_URL is set (the shape hosted providers like Upstash give
// you, e.g. "rediss://default:<pass>@<host>:<port>"), we connect with
// that directly - ioredis parses the scheme and handles TLS on its
// own for "rediss://". Otherwise we fall back to discrete
// host/port/password (e.g. a local `redis-server`).
export const redisConnection = env.redisUrl
  ? new IORedis(env.redisUrl, { maxRetriesPerRequest: null })
  : new IORedis({
      host: env.redisHost,
      port: env.redisPort,
      password: env.redisPassword,
      maxRetriesPerRequest: null,
    });

redisConnection.on("error", (err) => {
  console.error("[redis] connection error:", err.message);
});
