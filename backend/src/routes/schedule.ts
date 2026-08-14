import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { extractEmailsFromBuffer } from "../utils/csv";
import { enqueueEmailJob } from "../queue/queue";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

const scheduleSchema = z.object({
  subject: z.string().min(1),
  body: z.string().min(1),
  startTime: z.string().datetime(),
  delayBetweenEmailsMs: z.coerce.number().int().min(0),
  hourlyLimit: z.coerce.number().int().min(1),
  senderId: z.string().uuid(),
  recipients: z.string().optional(), // JSON-stringified string[] fallback when no file
});

/**
 * POST /api/schedule
 * multipart/form-data: file (CSV/text of leads) is optional if
 * `recipients` (JSON array string) is provided instead.
 *
 * For each recipient we create one EmailJob row and enqueue one
 * BullMQ delayed job. Send times are staggered by
 * `delayBetweenEmailsMs` starting at `startTime`; the worker's hourly
 * rate limiter further pushes any overflow into later hour windows,
 * so this endpoint doesn't need to know about the cap itself.
 */
router.post(
  "/",
  requireAuth,
  upload.single("file"),
  async (req: AuthedRequest, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const {
      subject,
      body,
      startTime,
      delayBetweenEmailsMs,
      hourlyLimit,
      senderId,
    } = parsed.data;

    let recipients: string[] = [];
    if (req.file) {
      recipients = extractEmailsFromBuffer(req.file.buffer);
    } else if (parsed.data.recipients) {
      try {
        const list = JSON.parse(parsed.data.recipients);
        if (Array.isArray(list)) recipients = list.filter(Boolean);
      } catch {
        return res.status(400).json({ error: "recipients must be valid JSON array" });
      }
    }

    if (recipients.length === 0) {
      return res.status(400).json({
        error: "No valid email addresses found (upload a CSV or pass recipients)",
      });
    }

    const sender = await prisma.sender.findUnique({ where: { id: senderId } });
    if (!sender) {
      return res.status(404).json({ error: "Unknown senderId" });
    }

    const start = new Date(startTime);

    const batch = await prisma.batch.create({
      data: {
        userId: req.user!.id,
        subject,
        body,
        startTime: start,
        delayBetweenEmailsMs,
        hourlyLimit,
        senderId,
      },
    });

    const created = [];
    for (let i = 0; i < recipients.length; i++) {
      const scheduledFor = new Date(start.getTime() + i * delayBetweenEmailsMs);
      const emailJob = await prisma.emailJob.create({
        data: {
          batchId: batch.id,
          senderId,
          recipient: recipients[i],
          subject,
          body,
          scheduledFor,
          // jobId is filled in right after we know the row's id -
          // see enqueue call below, which also persists it.
          jobId: "pending",
        },
      });

      const jobId = `email:${emailJob.id}:h0`;
      await prisma.emailJob.update({
        where: { id: emailJob.id },
        data: { jobId },
      });
      await enqueueEmailJob(emailJob.id, scheduledFor, jobId);
      created.push(emailJob.id);
    }

    res.status(201).json({
      batchId: batch.id,
      scheduledCount: created.length,
      recipientsDetected: recipients.length,
    });
  }
);

export default router;
