import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { requireAuth, AuthedRequest } from "../middleware/auth";
import { AuthUser } from "../types";

const router = Router();
const googleClient = new OAuth2Client(env.googleClientId);

/**
 * The frontend runs the actual Google OAuth consent flow (via
 * NextAuth) and hands us the resulting Google ID token. We verify it
 * server-side, upsert the user, and issue our own short-lived JWT
 * that the frontend then attaches to every API call.
 */
router.post("/google", async (req, res) => {
  const { idToken } = req.body as { idToken?: string };
  if (!idToken) {
    return res.status(400).json({ error: "idToken is required" });
  }

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.googleClientId,
    });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email) {
      return res.status(401).json({ error: "Invalid Google token" });
    }

    const user = await prisma.user.upsert({
      where: { googleId: payload.sub },
      update: {
        name: payload.name || payload.email,
        email: payload.email,
        avatarUrl: payload.picture || null,
      },
      create: {
        googleId: payload.sub,
        name: payload.name || payload.email,
        email: payload.email,
        avatarUrl: payload.picture || null,
      },
    });

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl,
    };

    const token = jwt.sign(authUser, env.jwtSecret, { expiresIn: "7d" });
    res.json({ token, user: authUser });
  } catch (err: any) {
    console.error("[auth] Google verification failed:", err.message);
    res.status(401).json({ error: "Google token verification failed" });
  }
});

router.get("/me", requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

export default router;
