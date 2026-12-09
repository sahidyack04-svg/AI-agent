// Shared test-user fixtures for the integration test suite. Two real User
// rows (not just bare strings) are needed because every model's userId now
// has a real FK to User — tests must own rows under a real user id. Created
// once per test run and cleaned up (cascade-deletes everything they own) when
// the suite finishes, so no test run leaves orphaned users behind.
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";

let userAId: string | null = null;
let userBId: string | null = null;

export async function setupTestUsers(): Promise<void> {
  const [a, b] = await Promise.all([
    prisma.user.create({
      data: { id: randomUUID(), name: "__TEST_USER_A__", email: `test-a-${randomUUID()}@aira.test` },
    }),
    prisma.user.create({
      data: { id: randomUUID(), name: "__TEST_USER_B__", email: `test-b-${randomUUID()}@aira.test` },
    }),
  ]);
  userAId = a.id;
  userBId = b.id;
}

export async function teardownTestUsers(): Promise<void> {
  await prisma.user.deleteMany({ where: { id: { in: [userAId, userBId].filter((id): id is string => id !== null) } } });
  userAId = null;
  userBId = null;
}

export function testUserId(): string {
  if (!userAId) throw new Error("testUserId() called before setupTestUsers()");
  return userAId;
}

export function secondTestUserId(): string {
  if (!userBId) throw new Error("secondTestUserId() called before setupTestUsers()");
  return userBId;
}
