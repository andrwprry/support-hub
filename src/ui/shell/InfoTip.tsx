/** Info icon with an explanation, shown on hover and keyboard focus. */
export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="group relative ml-1.5 inline-flex align-middle">
      <button type="button" aria-label={label} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-subtle hover:text-text">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" aria-hidden="true">
          <circle cx="8" cy="8" r="6.67" /><path d="M8 10.67V8" /><path d="M8 5.33h.01" />
        </svg>
      </button>
      <span role="tooltip"
        className="pointer-events-none fixed inset-x-4 top-[112px] z-40 hidden rounded-lg bg-text px-3 py-2 text-xs font-normal leading-4 text-surface shadow-lg group-focus-within:block group-hover:block sm:absolute sm:inset-x-auto sm:left-1/2 sm:top-full sm:mt-2 sm:w-72 sm:-translate-x-1/2">
        {children}
      </span>
    </span>
  );
}
