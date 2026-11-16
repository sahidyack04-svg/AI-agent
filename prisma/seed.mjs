import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import "dotenv/config";

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL ?? "file:./dev.db" });
const prisma = new PrismaClient({ adapter });

const subjects = [
  "Mathematics",
  "Physics",
  "Chemistry",
  "Biology",
  "English",
  "Tamil",
  "Global Perspectives",
];

for (const name of subjects) {
  await prisma.subject.upsert({ where: { name }, update: {}, create: { name } });
}

console.log(`Seeded ${subjects.length} subjects.`);
await prisma.$disconnect();
