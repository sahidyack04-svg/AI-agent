// Diagram-based questions — DELIBERATELY code-rendered, never AI-image-
// generated. An LLM asked to "draw" a biology/anatomy diagram has no
// reliable way to be factually correct, and a wrong auto-generated science
// diagram is worse than no diagram at all. Every diagram here is one of a
// small set of templates whose numbers/labels are either the student's own
// real saved data, or picked by code (never by an LLM) and then used to
// compute the answer deterministically — the diagram and the "correct
// answer" always come from the exact same numbers, so they can never
// contradict each other.
import { prisma } from "@/lib/db";

export type DiagramKind = "right_triangle" | "vector_addition" | "bar_chart" | "label_plant_cell" | "label_water_cycle";

export type DiagramSpec =
  | { kind: "right_triangle"; legA: number; legB: number; solveFor: "hypotenuse" }
  | { kind: "vector_addition"; vectors: { magnitude: number; angleDeg: number }[] }
  | { kind: "bar_chart"; title: string; bars: { label: string; value: number }[] }
  | { kind: "label_plant_cell"; blanks: string[] }
  | { kind: "label_water_cycle"; blanks: string[] };

const SVG_WIDTH = 320;
const SVG_HEIGHT = 220;

function svgWrap(inner: string): string {
  return `<svg viewBox="0 0 ${SVG_WIDTH} ${SVG_HEIGHT}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="diagram">${inner}</svg>`;
}

function renderRightTriangle(spec: { legA: number; legB: number }): string {
  const { legA, legB } = spec;
  // Fixed drawing scale — the diagram is schematic (angles/proportions are
  // not pixel-accurate to the real ratio), but every label is the real
  // given number, which is what the question is actually testing.
  const x0 = 40, y0 = 180;
  const x1 = x0 + 180, y1 = y0;
  const x2 = x0, y2 = y0 - 120;
  return svgWrap(`
    <polygon points="${x0},${y0} ${x1},${y1} ${x2},${y2}" fill="none" stroke="#8a6a3f" stroke-width="2" />
    <text x="${(x0 + x1) / 2}" y="${y0 + 18}" font-size="13" text-anchor="middle">${legA}</text>
    <text x="${x0 - 14}" y="${(y0 + y2) / 2}" font-size="13" text-anchor="middle">${legB}</text>
    <text x="${(x1 + x2) / 2 + 10}" y="${(y1 + y2) / 2 - 4}" font-size="13" text-anchor="middle">?</text>
    <rect x="${x0}" y="${y0 - 14}" width="14" height="14" fill="none" stroke="#8a6a3f" />
  `);
}

function renderVectorAddition(vectors: { magnitude: number; angleDeg: number }[]): string {
  const cx = SVG_WIDTH / 2, cy = SVG_HEIGHT / 2;
  const scale = 3;
  const arrows = vectors
    .map((v, i) => {
      const rad = (v.angleDeg * Math.PI) / 180;
      const x2 = cx + v.magnitude * scale * Math.cos(rad);
      const y2 = cy - v.magnitude * scale * Math.sin(rad);
      return `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="#4a7c59" stroke-width="2.5" marker-end="url(#arrow)" />
              <text x="${x2 + 6}" y="${y2}" font-size="11">${v.magnitude}N @ ${v.angleDeg}°</text>
              <title>vector ${i + 1}</title>`;
    })
    .join("");
  return svgWrap(`
    <defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
      <path d="M0,0 L8,4 L0,8 Z" fill="#4a7c59" />
    </marker></defs>
    <circle cx="${cx}" cy="${cy}" r="2.5" fill="#4a7c59" />
    ${arrows}
  `);
}

function renderBarChart(bars: { label: string; value: number }[]): string {
  const maxVal = Math.max(...bars.map((b) => b.value), 1);
  const chartHeight = 150;
  const barWidth = Math.min(50, (SVG_WIDTH - 40) / bars.length - 10);
  const bars_ = bars
    .map((b, i) => {
      const h = (b.value / maxVal) * chartHeight;
      const x = 30 + i * (barWidth + 12);
      const y = 190 - h;
      return `<rect x="${x}" y="${y}" width="${barWidth}" height="${h}" fill="#b58a56" />
              <text x="${x + barWidth / 2}" y="${205}" font-size="10" text-anchor="middle">${b.label}</text>
              <text x="${x + barWidth / 2}" y="${y - 4}" font-size="10" text-anchor="middle">${b.value}</text>`;
    })
    .join("");
  return svgWrap(`<line x1="25" y1="190" x2="${SVG_WIDTH - 10}" y2="190" stroke="#ccc" />${bars_}`);
}

export function renderDiagramSVG(spec: DiagramSpec): string | null {
  switch (spec.kind) {
    case "right_triangle":
      return renderRightTriangle(spec);
    case "vector_addition":
      return renderVectorAddition(spec.vectors);
    case "bar_chart":
      return renderBarChart(spec.bars);
    case "label_plant_cell":
    case "label_water_cycle":
      return null; // text-labeling templates have no rendered image — the prompt itself IS the diagram description
    default:
      return null;
  }
}

// Curated, author-written (not AI-generated) label sets for subjects where a
// rendered image would risk being scientifically wrong — the "diagram" is a
// precise text description instead, which can be exactly as correct as any
// textbook caption.
const PLANT_CELL_PARTS = ["cell wall", "cell membrane", "nucleus", "cytoplasm", "chloroplast", "vacuole"];
const WATER_CYCLE_STAGES = ["evaporation", "condensation", "precipitation", "collection"];

export type GeneratedDiagramQuestion = {
  prompt: string;
  diagramSpec: DiagramSpec;
  correctAnswer: string;
  maxScore: number;
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function generateRightTriangleQuestion(): GeneratedDiagramQuestion {
  // Picked from real Pythagorean triples so the hypotenuse is always a whole number.
  const triples: [number, number, number][] = [
    [3, 4, 5],
    [6, 8, 10],
    [5, 12, 13],
    [8, 15, 17],
    [9, 12, 15],
  ];
  const [legA, legB, hyp] = triples[randomInt(0, triples.length - 1)];
  return {
    prompt: "Look at the right-angled triangle below. Use the Pythagorean theorem to find the length of the unknown side (marked '?').",
    diagramSpec: { kind: "right_triangle", legA, legB, solveFor: "hypotenuse" },
    correctAnswer: String(hyp),
    maxScore: 1,
  };
}

export function generateVectorAdditionQuestion(): GeneratedDiagramQuestion {
  // Two perpendicular forces — resultant magnitude is deterministic (Pythagorean) and the angle is fixed, so this never needs AI judgment either.
  const magnitudes: [number, number][] = [[3, 4], [6, 8], [5, 12]];
  const [a, b] = magnitudes[randomInt(0, magnitudes.length - 1)];
  const resultant = Math.sqrt(a * a + b * b);
  return {
    prompt: `Two forces act on an object at right angles to each other, as shown. Find the magnitude of the resultant force (in newtons).`,
    diagramSpec: { kind: "vector_addition", vectors: [{ magnitude: a, angleDeg: 0 }, { magnitude: b, angleDeg: 90 }] },
    correctAnswer: String(Math.round(resultant * 100) / 100),
    maxScore: 1,
  };
}

/** Uses the student's OWN real saved TestScore history for one subject — the
 * chart can never be "misleading" because it IS their real data, not a
 * fabricated example. Returns null if there isn't enough real data yet. */
export async function generateDataInterpretationQuestion(userId: string, subjectId: number): Promise<GeneratedDiagramQuestion | null> {
  const scores = await prisma.testScore.findMany({
    where: { userId, subjectId, maxScore: { gt: 0 } },
    orderBy: { date: "asc" },
    take: 6,
  });
  if (scores.length < 2) return null;

  const bars = scores.map((s, i) => ({ label: s.label?.slice(0, 8) || `Test ${i + 1}`, value: Math.round((s.score / s.maxScore) * 100) }));
  const best = bars.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    prompt: "The chart below shows your own real test scores (%) over time. Which test had the highest score?",
    diagramSpec: { kind: "bar_chart", title: "Your test scores (%)", bars },
    correctAnswer: best.label,
    maxScore: 1,
  };
}

export function generateLabelingQuestion(topic: "plant_cell" | "water_cycle"): GeneratedDiagramQuestion {
  if (topic === "plant_cell") {
    return {
      prompt: `A plant cell has these parts, in no particular order: ${PLANT_CELL_PARTS.join(", ")}. Name the part that controls the cell's activities and contains its genetic material.`,
      diagramSpec: { kind: "label_plant_cell", blanks: PLANT_CELL_PARTS },
      correctAnswer: "nucleus",
      maxScore: 1,
    };
  }
  return {
    prompt: `The water cycle has these stages, in no particular order: ${WATER_CYCLE_STAGES.join(", ")}. Name the stage where water vapour turns into liquid water droplets, forming clouds.`,
    diagramSpec: { kind: "label_water_cycle", blanks: WATER_CYCLE_STAGES },
    correctAnswer: "condensation",
    maxScore: 1,
  };
}

/** Case-insensitive, whitespace-tolerant exact match for word/label answers,
 * with a small numeric tolerance when both sides are actually numbers (so
 * "13", "13.0", and "13 cm" for a correct answer of "13" all mark correct —
 * a student shouldn't be marked wrong over unit suffixes or trailing
 * zeros). Never AI-graded, so this stays 100% deterministic either way. */
export function gradeDiagramAnswer(correctAnswer: string, studentAnswer: string): boolean {
  const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const toNumber = (s: string) => {
    const match = normalize(s).match(/-?\d+(\.\d+)?/);
    return match ? Number(match[0]) : null;
  };
  const correctNum = toNumber(correctAnswer);
  const studentNum = toNumber(studentAnswer);
  if (correctNum !== null && studentNum !== null) {
    return Math.abs(correctNum - studentNum) <= Math.max(0.01, Math.abs(correctNum) * 0.01);
  }
  return normalize(correctAnswer) === normalize(studentAnswer);
}
