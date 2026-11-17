import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import "dotenv/config";

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL ?? "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

const orphaned = await prisma.conversationMessage.findMany({ where: { conversationId: null } });

if (orphaned.length === 0) {
  console.log("No orphaned messages to backfill.");
} else {
  const legacy = await prisma.conversation.create({ data: { title: "Legacy Chat" } });
  await prisma.conversationMessage.updateMany({
    where: { conversationId: null },
    data: { conversationId: legacy.id },
  });
  console.log(`Backfilled ${orphaned.length} message(s) into conversation #${legacy.id} ("Legacy Chat").`);
}

await prisma.$disconnect();
