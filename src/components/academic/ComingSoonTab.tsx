export default function ComingSoonTab({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-card-border bg-card p-8 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-xs text-muted">{description}</p>
      <span className="mt-4 inline-block rounded-full bg-background px-2.5 py-1 text-[10px] text-muted">
        Coming in a future AIRA update
      </span>
    </div>
  );
}
