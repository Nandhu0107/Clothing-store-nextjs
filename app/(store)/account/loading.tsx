// Shown instantly while an account page loads its data.
export default function AccountLoading() {
  return (
    <div className="flex animate-pulse flex-col gap-8" aria-busy>
      <div className="flex flex-col gap-2">
        <div className="h-8 w-56 rounded-md bg-muted" />
        <div className="h-4 w-40 rounded-md bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-36 rounded-xl bg-muted" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
