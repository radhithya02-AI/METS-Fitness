/**
 * The METS mark: an open energy ring with a spark at its leading edge, and the expanded wordmark. In the nav
 * rail the wordmark shows only from 1024px; layout (display, alignment) is the caller's.
 */
export function Logo({ className = "", wordmark = "lg" }: { className?: string; wordmark?: "always" | "lg" }) {
  return (
    <p className={`items-center gap-2.5 ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8 shrink-0">
        <circle cx="16" cy="16" r="11" fill="none" className="stroke-line" strokeWidth="4" />
        <circle cx="16" cy="16" r="11" fill="none" className="stroke-accent" strokeWidth="4" strokeLinecap="round" strokeDasharray="52 100" transform="rotate(-90 16 16)" />
        <circle cx="25.4" cy="21.7" r="2.6" className="fill-ink" />
      </svg>
      {wordmark === "always" ? (
        <span className="font-display text-xl">METS</span>
      ) : (
        <>
          <span aria-hidden="true" className="font-display hidden text-xl lg:inline">METS</span>
          <span className="sr-only">METS</span>
        </>
      )}
    </p>
  );
}
