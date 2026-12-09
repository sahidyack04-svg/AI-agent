const TONE_CLASSES: Record<"sage" | "lavender" | "gold", string> = {
  sage: "bg-dark-sage text-white",
  lavender: "bg-muted-purple text-white",
  gold: "bg-muted-gold text-foreground",
};

export default function PanelPill({ label, tone = "sage" }: { label: string; tone?: "sage" | "lavender" | "gold" }) {
  return (
    <div className="flex justify-center">
      <span
        className={`rounded-full px-4 py-1 font-serif text-[13px] italic tracking-tight shadow-sm ${TONE_CLASSES[tone]}`}
      >
        {label}
      </span>
    </div>
  );
}
