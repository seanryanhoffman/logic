import type { ReactNode } from 'react';

export type NavTarget = 'home' | 'progress' | 'map' | 'lab' | 'settings';

const ITEMS: [NavTarget, string][] = [
  ['home', 'Today'],
  ['progress', 'Progress'],
  ['map', 'Map'],
  ['lab', 'Lab'],
  ['settings', 'Settings'],
];

interface Props {
  /** The section shown, or none in a focused screen such as a study session. */
  current?: NavTarget;
  onNav?: (to: NavTarget) => void;
  /** Shown at the right instead of the section switcher. */
  right?: ReactNode;
}

/** The sticky top bar: the wordmark and a pill switcher between the app's sections. */
export function TopBar({ current, onNav, right }: Props) {
  return (
    <header className="hdr">
      <div className="hdr-row">
        <span className="brand">logic</span>
        {right ?? (
          <nav className="seg" aria-label="Sections">
            {ITEMS.map(([to, label]) => (
              <button key={to} className={current === to ? 'on' : ''} aria-current={current === to ? 'page' : undefined} onClick={() => onNav?.(to)}>
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
