// Personal Decision Assistant — stores the real record of a decision-support
// exchange: the question, the options actually considered, AIRA's
// recommendation (always framed as advice), and — only when the user says
// so — what they actually chose. recommendation is never treated as fact
// and finalChoice is never inferred from conversation tone.
import { prisma } from "@/lib/db";

export async function createDecision(
  userId: string,
  input: { question: string; options: string[]; prioritiesConsidered?: string; recommendation?: string; missingInfo?: string },
) {
  return prisma.decision.create({
    data: {
      userId,
      question: input.question,
      options: JSON.stringify(input.options),
      prioritiesConsidered: input.prioritiesConsidered ?? null,
      recommendation: input.recommendation ?? null,
      missingInfo: input.missingInfo ?? null,
    },
  });
}

export async function updateDecision(
  userId: string,
  decisionId: number,
  patch: Partial<{ recommendation: string; missingInfo: string; finalChoice: string; status: "open" | "decided" }>,
): Promise<{ ok: true; decision: { id: number; status: string } } | { ok: false; error: string }> {
  const existing = await prisma.decision.findFirst({ where: { id: decisionId, userId } });
  if (!existing) return { ok: false, error: "No decision with that id exists." };

  const data: Record<string, unknown> = { ...patch };
  if (patch.finalChoice && !patch.status) data.status = "decided"; // recording a real final choice always means it's decided — never left dangling as "open"

  const decision = await prisma.decision.update({ where: { id: decisionId }, data });
  return { ok: true, decision: { id: decision.id, status: decision.status } };
}

function parseOptions(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getDecisions(userId: string, status?: "open" | "decided") {
  const decisions = await prisma.decision.findMany({ where: { userId, ...(status ? { status } : {}) }, orderBy: { createdAt: "desc" } });
  return decisions.map((d) => ({ ...d, options: parseOptions(d.options) }));
}

export async function getDecisionDetails(userId: string, decisionId: number) {
  const decision = await prisma.decision.findFirst({ where: { id: decisionId, userId } });
  if (!decision) return null;
  return { ...decision, options: parseOptions(decision.options) };
}
