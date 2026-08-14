import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";

const router = Router();

/**
 * GET /api/emails/scheduled
 * Anything not yet in a terminal state (SENT/FAILED).
 */
router.get("/scheduled", requireAuth, async (req, res) => {
  const emails = await prisma.emailJob.findMany({
    where: { status: { in: ["SCHEDULED", "SENDING", "RESCHEDULED"] } },
    orderBy: { scheduledFor: "asc" },
    include: { sender: true, batch: { select: { subject: true } } },
    take: 500,
  });

  res.json({
    emails: emails.map((e) => ({
      id: e.id,
      email: e.recipient,
      subject: e.subject,
      scheduledTime: e.scheduledFor,
      status: e.status,
      sender: e.sender.fromEmail,
    })),
  });
});

/**
 * GET /api/emails/sent
 * Terminal states: SENT or FAILED.
 */
router.get("/sent", requireAuth, async (req, res) => {
  const emails = await prisma.emailJob.findMany({
    where: { status: { in: ["SENT", "FAILED"] } },
    orderBy: { updatedAt: "desc" },
    include: { sender: true },
    take: 500,
  });

  res.json({
    emails: emails.map((e) => ({
      id: e.id,
      email: e.recipient,
      subject: e.subject,
      sentTime: e.sentAt,
      status: e.status.toLowerCase(),
      sender: e.sender.fromEmail,
      error: e.lastError,
    })),
  });
});

export default router;
