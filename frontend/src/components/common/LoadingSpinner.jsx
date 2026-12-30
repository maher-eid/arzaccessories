export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center py-16" role="status" aria-live="polite">
      <div className="w-6 h-6 border-2 border-border border-t-cedar rounded-full animate-spin" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
