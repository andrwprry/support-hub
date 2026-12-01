export function AtlasMark({ size = 28 }: { size?: number }) {
  return (
    <svg className="atlas-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M5 42 L24 5 L24 23 L14.5 42 Z" className="am-1" />
      <path d="M24 5 L43 42 L33.5 42 L24 23 Z" className="am-2" />
      <path d="M13 34 Q24 39.5 35 34" fill="none" className="am-3" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  );
}
