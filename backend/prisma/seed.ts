import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

/**
 * Seeds a couple of demo sender mailboxes. Leave smtpUser/smtpPass
 * blank to have the mailer auto-create a disposable Ethereal test
 * account for that sender the first time it sends.
 */
async function main() {
  await prisma.sender.upsert({
    where: { fromEmail: "outreach@reachinbox.demo" },
    update: {},
    create: {
      name: "ReachInbox Outreach",
      fromEmail: "outreach@reachinbox.demo",
      smtpUser: process.env.ETHEREAL_USER || "",
      smtpPass: process.env.ETHEREAL_PASS || "",
    },
  });

  await prisma.sender.upsert({
    where: { fromEmail: "growth@reachinbox.demo" },
    update: {},
    create: {
      name: "ReachInbox Growth",
      fromEmail: "growth@reachinbox.demo",
      smtpUser: "",
      smtpPass: "",
    },
  });

  console.log("Seeded senders.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
