import express from "express";
import cors from "cors";
import { env } from "./config/env";
import authRoutes from "./routes/auth";
import scheduleRoutes from "./routes/schedule";
import emailRoutes from "./routes/emails";
import senderRoutes from "./routes/senders";

const app = express();

app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use("/api/auth", authRoutes);
app.use("/api/schedule", scheduleRoutes);
app.use("/api/emails", emailRoutes);
app.use("/api/senders", senderRoutes);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[express] Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(env.port, () => {
  console.log(`[api] Listening on http://localhost:${env.port}`);
});

// Note: the BullMQ worker runs as a SEPARATE process (src/queue/worker.ts,
// started via `npm run dev:worker` / `npm run start:worker`) so the API
// stays responsive under load and the two scale independently.
