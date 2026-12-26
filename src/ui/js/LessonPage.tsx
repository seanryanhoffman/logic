import { useMemo, useState } from 'react';
import type { PageFiles, PagePart } from '../../engine/types';
import { WebCode } from './Code';
import { PageEditor, PART_NAMES } from './PageEditor';
import { PageFrame } from './PageFrame';

const PARTS: PagePart[] = ['html', 'css', 'js'];
export const pageOf = (p: Partial<Record<PagePart, string[]>>, files?: Record<string, string>): PageFiles =>
  ({ ...Object.fromEntries(PARTS.flatMap((k) => (p[k] ? [[k, p[k]!.join('\n')]] : []))), files });

/** A page in a lesson: the parts that matter, and the page itself. "Try it" opens every part for changing. */
export function LessonPage({ page, show, files, height }: { page: Partial<Record<PagePart, string[]>>; show?: PagePart[]; files?: Record<string, string>; height?: number }) {
  const made = useMemo(() => pageOf(page, files), [page, files]);
  const [draft, setDraft] = useState<PageFiles | null>(null);
  if (draft) {
    return (
      <>
        <PageEditor page={draft} onChange={setDraft} />
        <button type="button" className="link small" onClick={() => setDraft(null)}>Back to the example</button>
      </>
    );
  }
  const parts = show ?? PARTS.filter((k) => page[k]);
  return (
    <>
      {parts.map((k) => <div key={k}>{Object.keys(page).length > 1 && <p className="label">{PART_NAMES[k]}</p>}<WebCode lang={k} text={page[k]!.join('\n')} /></div>)}
      <PageFrame page={made} height={height} />
      <button type="button" className="link small" onClick={() => setDraft(made)}>Try it</button>
    </>
  );
}
