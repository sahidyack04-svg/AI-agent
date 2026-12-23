import type { ReactElement } from "react";
import type { CornerMotif } from "@/lib/seasonalThemes";

function SnowBranch({ color }: { color: string }) {
  return (
    <>
      <path d="M6 34c28-2 52-12 70-30" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.5" />
      <circle cx="22" cy="30" r="2" fill={color} opacity="0.55" />
      <circle cx="40" cy="22" r="1.6" fill={color} opacity="0.5" />
      <circle cx="56" cy="14" r="2.2" fill={color} opacity="0.5" />
      <path d="M40 22v10M56 14v12" stroke={color} strokeWidth="0.8" strokeLinecap="round" opacity="0.35" />
    </>
  );
}

function Kolam({ color }: { color: string }) {
  const dots = [
    [16, 10], [36, 10], [56, 10],
    [16, 30], [36, 30], [56, 30],
    [16, 50], [36, 50], [56, 50],
  ];
  return (
    <>
      <path d="M16 10 36 30 16 50M56 10 36 30 56 50M16 10 56 10M16 50 56 50" stroke={color} strokeWidth="0.9" opacity="0.35" fill="none" />
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.6" fill={color} opacity="0.5" />
      ))}
    </>
  );
}

function Sugarcane({ color }: { color: string }) {
  return (
    <>
      {[14, 30, 46].map((x, i) => (
        <g key={i}>
          <path d={`M${x} 64V${10 + i * 4}`} stroke={color} strokeWidth="1.3" strokeLinecap="round" opacity="0.45" />
          {[18, 30, 42, 54].map((y) => (
            <path key={y} d={`M${x - 3} ${y}h6`} stroke={color} strokeWidth="0.9" opacity="0.3" />
          ))}
          <path d={`M${x} ${10 + i * 4}c-6-4-8-10-6-16`} stroke={color} strokeWidth="1" strokeLinecap="round" opacity="0.35" fill="none" />
        </g>
      ))}
    </>
  );
}

function BlossomBranch({ color }: { color: string }) {
  return (
    <>
      <path d="M4 50c22-8 40-24 50-46" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.45" />
      {[[20, 36], [34, 22], [46, 10]].map(([cx, cy], i) => (
        <g key={i} opacity="0.55">
          <circle cx={cx} cy={cy} r="2" fill={color} />
          <circle cx={cx - 4} cy={cy - 1} r="1.6" fill={color} opacity="0.7" />
          <circle cx={cx + 4} cy={cy - 1} r="1.6" fill={color} opacity="0.7" />
          <circle cx={cx} cy={cy - 4} r="1.6" fill={color} opacity="0.7" />
        </g>
      ))}
    </>
  );
}

function SunLeaf({ color }: { color: string }) {
  return (
    <>
      <path d="M8 56a44 44 0 0 1 44-44" stroke={color} strokeWidth="1" strokeLinecap="round" opacity="0.3" />
      <path d="M14 14 10 10M24 6l-2-5.5M36 4l1-6" stroke={color} strokeWidth="1" strokeLinecap="round" opacity="0.4" />
      <path d="M12 52c14-2 24-12 26-26" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.4" fill="none" />
      <ellipse cx="28" cy="34" rx="6" ry="3" fill={color} opacity="0.35" transform="rotate(-30 28 34)" />
    </>
  );
}

const MOTIFS: Record<CornerMotif, (p: { color: string }) => ReactElement> = {
  snow_branch: SnowBranch,
  kolam: Kolam,
  sugarcane: Sugarcane,
  blossom_branch: BlossomBranch,
  sun_leaf: SunLeaf,
};

/** A restrained pair of corner ornaments (bottom-left + top-right only —
 * the base NebulaBackdrop/BotanicalFrame already occupy all four corners,
 * so this stays light rather than doubling up everywhere) drawn in the
 * exact fixed/aria-hidden/low-opacity style BotanicalFrame established,
 * selected by theme via a small motif-path library instead of one bespoke
 * illustration per season. */
export default function CornerMotifLayer({ motif, color }: { motif: CornerMotif; color: string }) {
  const Motif = MOTIFS[motif];
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <svg className="absolute -right-2 top-6 opacity-[0.42]" width="104" height="104" viewBox="0 0 76 76" fill="none">
        <Motif color={color} />
      </svg>
      <svg className="absolute -left-2 bottom-8 opacity-[0.42]" width="104" height="104" viewBox="0 0 76 76" fill="none" style={{ transform: "scaleX(-1)" }}>
        <Motif color={color} />
      </svg>
    </div>
  );
}
