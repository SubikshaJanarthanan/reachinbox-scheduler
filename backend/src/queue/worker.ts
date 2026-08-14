import { Worker, Job } from "bullmq";
import { redisConnection } from "../lib/redis";
import { prisma } from "../lib/prisma";
import { env } from "../config/env";
import { EMAIL_QUEUE_NAME, EmailJobPayload, enqueueEmailJob } from "./queue";
import {
  currentHourWindow,
  nextHourWindow,
  tryConsumeRateSlot,
} from "../services/rateLimiter";
import { sendEmail } from "../services/mailer";

/**
 * Processes one "send this email" job.
 *
 * Ordering of checks matters:
 *  1. Idempotency guard - if the DB already says SENT, do nothing.
 *     This is what makes restarts/retries safe: a job can be picked
 *     up twice (e.g. worker crashes mid-send) and we still never
 *     double-send.
 *  2. Hourly rate limit - if the sender's window is full, we do NOT
 *     fail the job. We push it into the next hour window and return
 *     normally, so BullMQ marks this attempt "completed" rather than
 *     retrying it with backoff.
 *  3. Actual send via Ethereal SMTP.
 */
async function processEmailJob(job: Job<EmailJobPayload>) {
  const { emailJobId } = job.data;

  const emailJob = await prisma.emailJob.findUnique({
    where: { id: emailJobId },
    include: { sender: true, batch: true },
  });

  if (!emailJob) {
    console.warn(`[worker] EmailJob ${emailJobId} no longer exists, skipping`);
    return;
  }

  if (emailJob.status === "SENT") {
    console.log(`[worker] EmailJob ${emailJobId} already SENT, skipping (idempotent)`);
    return;
  }

  const windowStart = currentHourWindow();
  // Per-batch hourlyLimit (set by the user when composing) overrides
  // the global MAX_EMAILS_PER_HOUR default for this sender+batch.
  const gotSlot = await tryConsumeRateSlot(
    emailJob.senderId,
    windowStart,
    emailJob.batch.hourlyLimit
  );

  if (!gotSlot) {
    const nextWindow = nextHourWindow(windowStart);
    const newRunAt = new Date(nextWindow);
    const newJobId = `email:${emailJob.id}:h${nextWindow}`;

    await prisma.emailJob.update({
      where: { id: emailJob.id },
      data: { status: "RESCHEDULED", scheduledFor: newRunAt },
    });

    await enqueueEmailJob(emailJob.id, newRunAt, newJobId);
    console.log(
      `[worker] Hourly limit hit for sender ${emailJob.senderId}; ` +
        `rescheduled EmailJob ${emailJob.id} -> ${newRunAt.toISOString()}`
    );
    return;
  }

  try {
    await prisma.emailJob.update({
      where: { id: emailJob.id },
      data: { status: "SENDING", attempts: { increment: 1 } },
    });

    const result = await sendEmail({
      fromEmail: emailJob.sender.fromEmail,
      fromName: emailJob.sender.name,
      smtpUser: emailJob.sender.smtpUser,
      smtpPass: emailJob.sender.smtpPass,
      to: emailJob.recipient,
      subject: emailJob.subject,
      html: emailJob.body,
    });

    await prisma.emailJob.update({
      where: { id: emailJob.id },
      data: { status: "SENT", sentAt: new Date(), lastError: null },
    });

    console.log(
      `[worker] Sent EmailJob ${emailJob.id} to ${emailJob.recipient} ` +
        `(preview: ${result.previewUrl || "n/a"})`
    );
  } catch (err: any) {
    await prisma.emailJob.update({
      where: { id: emailJob.id },
      data: { status: "FAILED", lastError: String(err?.message || err) },
    });
    // Re-throw so BullMQ applies its retry/backoff policy.
    throw err;
  }
}

export const emailWorker = new Worker<EmailJobPayload>(
  EMAIL_QUEUE_NAME,
  processEmailJob,
  {
    connection: redisConnection,
    // Configurable concurrency - how many jobs this worker processes
    // in parallel.
    concurrency: env.workerConcurrency,
    // Minimum spacing between individual sends processed by this
    // worker, mimicking provider throttling. BullMQ's rate limiter
    // pauses the whole worker once `max` jobs have started within
    // `duration`, so max:1 / duration:<delay> enforces "at least
    // <delay>ms between sends" even with concurrency > 1.
    limiter: {
      max: 1,
      duration: env.minDelayBetweenEmailsMs,
    },
  }
);

emailWorker.on("failed", (job, err) => {
  console.error(`[worker] Job ${job?.id} failed:`, err.message);
});

emailWorker.on("completed", (job) => {
  console.log(`[worker] Job ${job.id} completed`);
});

console.log(
  `[worker] Started. concurrency=${env.workerConcurrency} ` +
    `minDelayMs=${env.minDelayBetweenEmailsMs} maxPerHour=${env.maxEmailsPerHour}`
);
