import PanelPill from "./PanelPill";

export default function FloatingPanel({
  pill,
  tone,
  children,
  className = "",
}: {
  pill: string;
  tone: "sage" | "lavender" | "gold";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <PanelPill label={pill} tone={tone} />
      <div className="flex-1 rounded-[14px] border border-card-border bg-card p-4 shadow-[0_6px_24px_-12px_rgba(41,43,39,0.18)]">
        {children}
      </div>
    </div>
  );
}
