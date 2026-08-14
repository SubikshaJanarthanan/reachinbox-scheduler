import { Queue } from "bullmq";
import { redisConnection } from "../lib/redis";

export const EMAIL_QUEUE_NAME = "email-send-queue";

// One shared Queue instance used by the API (to add jobs) and by the
// worker (to re-add rescheduled jobs). BullMQ persists everything in
// Redis, so jobs already added survive an API/worker restart - the
// worker just needs to reconnect and resume consuming.
export const emailQueue = new Queue(EMAIL_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5000 },
    removeOnComplete: { age: 60 * 60 * 24 * 7 }, // keep 7 days for auditing
    removeOnFail: { age: 60 * 60 * 24 * 30 },
  },
});

export interface EmailJobPayload {
  emailJobId: string; // our Prisma EmailJob.id - source of truth for idempotency
}

/**
 * Schedule (or reschedule) a single email send.
 * jobId is deterministic per attempt so retries/reschedules never
 * create a second in-flight job for the same logical send.
 */
export async function enqueueEmailJob(
  emailJobId: string,
  runAt: Date,
  jobId: string
) {
  const delay = Math.max(0, runAt.getTime() - Date.now());
  await emailQueue.add(
    "send-email",
    { emailJobId } satisfies EmailJobPayload,
    {
      delay,
      jobId,
    }
  );
}
