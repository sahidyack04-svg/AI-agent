export default function DashboardCard({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-[14px] border border-card-border bg-card p-6 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold uppercase tracking-wide text-text-secondary">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export function LinkOut({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="text-xs font-medium text-deep-sage hover:underline">
      {children}
    </button>
  );
}

/**
 * Shared shell for the dashboard's "Intelligence" cards (Syllabus, Academic) —
 * guarantees identical icon size, heading style, padding, and card height by
 * construction (flex-col + flex-1 body pushes the footer button to the same
 * bottom edge on both cards, whatever their content length) rather than by
 * copy-pasting matching classes into two separate files and hoping they stay
 * in sync.
 */
export function IntelligencePanel({
  icon,
  title,
  description,
  children,
  footer,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col rounded-[14px] border border-card-border bg-card p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-sage text-deep-sage">
          {icon}
        </span>
        <div className="min-w-0">
          <h3 className="font-serif text-base italic leading-tight text-foreground">{title}</h3>
          <p className="mt-0.5 text-xs leading-snug text-text-secondary">{description}</p>
        </div>
      </div>
      <div className="mt-4 flex-1">{children}</div>
      <div className="mt-4">{footer}</div>
    </div>
  );
}
