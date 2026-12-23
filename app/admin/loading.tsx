// Shown instantly while an admin page loads its data.
export default function AdminLoading() {
  return (
    <div className="flex max-w-6xl animate-pulse flex-col gap-8" aria-busy>
      <div className="h-8 w-48 rounded-md bg-muted" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-28 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-64 rounded-xl bg-muted" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
