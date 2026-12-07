import type { ReactNode } from "react";

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-label={label} style={{ display: "grid", gap: 12 }}>
      <div className="skeleton" style={{ height: 22, width: "40%" }} />
      <div className="skeleton" style={{ height: 150 }} />
      <div className="skeleton" style={{ height: 150 }} />
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const message = error instanceof Error ? error.message : "Something went wrong.";
  return (
    <div className="panel state error" role="alert">
      <h3>This page could not load</h3>
      <p>{message}</p>
      {retry && (
        <button type="button" className="btn btn-quiet" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="state">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
