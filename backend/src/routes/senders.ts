import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";

const router = Router();

// Senders populate the "from" dropdown on the Compose form.
router.get("/", requireAuth, async (_req, res) => {
  const senders = await prisma.sender.findMany({
    select: { id: true, name: true, fromEmail: true },
    orderBy: { name: "asc" },
  });
  res.json({ senders });
});

export default router;
