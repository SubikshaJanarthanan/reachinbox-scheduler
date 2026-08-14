import nodemailer, { Transporter } from "nodemailer";
import { env } from "../config/env";

/**
 * Ethereal Email is a fake SMTP service - nothing actually leaves the
 * network, but you get a preview URL for every "sent" message. We
 * cache one transporter per sender mailbox (senders may each have
 * their own Ethereal credentials).
 */
const transporterCache = new Map<string, Transporter>();

export async function getTransporterFor(
  smtpUser: string,
  smtpPass: string
): Promise<Transporter> {
  const cacheKey = smtpUser;
  const cached = transporterCache.get(cacheKey);
  if (cached) return cached;

  let user = smtpUser;
  let pass = smtpPass;

  // If a sender has no explicit Ethereal creds (and none are set
  // globally), spin up a disposable test account. Handy for local dev
  // so you don't have to pre-register mailboxes to try the app.
  if (!user || !pass) {
    if (env.etherealUser && env.etherealPass) {
      user = env.etherealUser;
      pass = env.etherealPass;
    } else {
      const testAccount = await nodemailer.createTestAccount();
      user = testAccount.user;
      pass = testAccount.pass;
      console.log(
        `[mailer] auto-created Ethereal account for "${cacheKey}": ${user}`
      );
    }
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: { user, pass },
  });

  transporterCache.set(cacheKey, transporter);
  return transporter;
}

export interface SendEmailInput {
  fromEmail: string;
  fromName: string;
  smtpUser: string;
  smtpPass: string;
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(input: SendEmailInput): Promise<{
  messageId: string;
  previewUrl: string | false;
}> {
  const transporter = await getTransporterFor(input.smtpUser, input.smtpPass);

  const info = await transporter.sendMail({
    from: `"${input.fromName}" <${input.fromEmail}>`,
    to: input.to,
    subject: input.subject,
    html: input.html,
  });

  return {
    messageId: info.messageId,
    previewUrl: nodemailer.getTestMessageUrl(info),
  };
}
