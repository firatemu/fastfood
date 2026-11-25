/** Placeholder surface; existing ops toast logic will be restyled in later phases (ADR-024). */
export function ToastPlaceholder({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="fixed bottom-4 right-4 z-50 rounded-md border border-border bg-surface-raised px-4 py-2 text-sm shadow-md"
    >
      {message}
    </div>
  );
}
