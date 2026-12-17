export function PagePlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="mx-auto w-full max-w-3xl min-w-0">
      <div className="rounded-[var(--radius-panel)] border border-border bg-surface p-6 shadow-[var(--shadow-sm)] sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.08em] text-foreground-muted">
          Page placeholder
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-foreground-muted">
          {description}
        </p>
      </div>
    </section>
  );
}
