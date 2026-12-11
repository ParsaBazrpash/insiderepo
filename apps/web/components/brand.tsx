import { Orbit } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-lockup" aria-label="InsideRepo">
      <span className="brand-mark" aria-hidden="true">
        <Orbit size={compact ? 16 : 19} strokeWidth={1.8} />
      </span>
      <span className="brand-word">InsideRepo</span>
      {!compact && <span className="alpha-badge">ALPHA</span>}
    </span>
  );
}
