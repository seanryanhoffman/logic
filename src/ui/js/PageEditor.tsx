import { useEffect, useMemo, useState } from 'react';
import type { PageFiles, PagePart } from '../../engine/types';
import { CodeEditor } from '../prolog/CodeEditor';
import { WebCode } from './Code';
import { PageFrame } from './PageFrame';

export const PART_NAMES: Record<PagePart, string> = { html: 'HTML', css: 'CSS', js: 'JavaScript' };
const PARTS: PagePart[] = ['html', 'css', 'js'];

/** A value that only follows once typing pauses, so the page isn't rebuilt at every key. */
export function useSettled<T>(value: T, ms = 500): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** The parts of a page in tabs, those in `edit` to be written, and the page itself below. */
export function PageEditor({ page, onChange, edit = PARTS, height }: { page: PageFiles; onChange: (p: PageFiles) => void; edit?: PagePart[]; height?: number }) {
  const parts = PARTS.filter((k) => edit.includes(k) || page[k]?.trim());
  const [part, setPart] = useState<PagePart>(edit[0]!);
  const shown = useSettled(page);
  const text = page[part] ?? '';
  const now = useMemo(() => shown, [shown]);
  return (
    <div className="page-editor">
      {parts.length > 1 && (
        <div className="tabs small-tabs" role="tablist" aria-label="Parts of the page">
          {parts.map((k) => <button key={k} type="button" role="tab" aria-selected={k === part} className={k === part ? 'on' : ''} onClick={() => setPart(k)}>{PART_NAMES[k]}</button>)}
        </div>
      )}
      {edit.includes(part)
        ? <CodeEditor key={part} lang={part} label={`Your ${PART_NAMES[part]}`} testId={`${part}-input`} value={text} onChange={(v) => onChange({ ...page, [part]: v })} />
        : <WebCode text={text} lang={part} />}
      <PageFrame page={now} height={height} />
    </div>
  );
}
