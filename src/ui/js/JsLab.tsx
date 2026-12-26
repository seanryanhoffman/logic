import { useState } from 'react';
import type { PageFiles } from '../../engine/types';
import { JsPlayground } from './JsPlayground';
import { PageEditor } from './PageEditor';

export interface WebDraft { side: 'program' | 'page'; program: string; page: PageFiles }

const FIRST: WebDraft = {
  side: 'program',
  program: `// Count the letters of a word.
function letters(word) {
  const counts = {};
  for (const letter of word) {
    counts[letter] = (counts[letter] ?? 0) + 1;
  }
  return counts;
}

console.log(letters("lojban"));
`,
  page: {
    html: '<h1>coi</h1>\n<p>Pressed <strong id="count">0</strong> times.</p>\n<button id="more">Press me</button>\n',
    css: 'body {\n  font-family: system-ui, sans-serif;\n  margin: 24px;\n}\n\nbutton {\n  padding: 10px 16px;\n  border-radius: 8px;\n}\n',
    js: 'let count = 0;\nconst shown = document.querySelector("#count");\n\ndocument.querySelector("#more").addEventListener("click", () => {\n  count++;\n  shown.textContent = count;\n});\n',
  },
};

/** Free JavaScript: a program with what it prints, or a web page of your own. */
export function JsLab({ value, onChange }: { value: WebDraft | null; onChange: (v: WebDraft) => void }) {
  const [draft, setDraft] = useState(value ?? FIRST);
  const change = (d: Partial<WebDraft>) => setDraft((old) => { const next = { ...old, ...d }; onChange(next); return next; });
  return (
    <section className="panel" aria-label="JavaScript">
      <div className="tabs small-tabs" role="tablist" aria-label="Program or page">
        {(['program', 'page'] as const).map((s) => <button key={s} type="button" role="tab" aria-selected={draft.side === s} className={draft.side === s ? 'on' : ''} onClick={() => change({ side: s })}>{s === 'program' ? 'A program' : 'A page'}</button>)}
      </div>
      <p className="muted small">
        {draft.side === 'program'
          ? 'JavaScript in an engine of its own, away from the app. Each run starts afresh; waiting takes no time, and a program that never ends is stopped.'
          : 'A web page in a closed-off frame. It’s built again shortly after you stop typing. It can’t reach the app or the internet.'}
      </p>
      {draft.side === 'program'
        ? <JsPlayground program={draft.program} onProgram={(program) => change({ program })} line={value === null ? 'letters("gerku")' : ''} />
        : <PageEditor page={draft.page} onChange={(page) => change({ page })} height={600} />}
    </section>
  );
}
