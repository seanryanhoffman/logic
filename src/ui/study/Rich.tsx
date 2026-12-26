import { Fragment } from 'react';
import { SpokenText } from '../audio/Speak';

/** Renders lesson text: `x` as logic or code, *x* as emphasis, «x» as Lojban (every «x» in the
 *  content is checked by the camxes parser in tests/content.test.ts). Nothing else is interpreted.
 *  With `speak`, tapping Lojban plays it; leave it off inside buttons and wherever clips may be missing. */
export function Rich({ text, speak = false }: { text: string; speak?: boolean }) {
  const parts = text.split(/(`[^`]+`|«[^»]+»|\*[^*\s][^*]*\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={i} className={p.length > 30 ? 'math long' : 'math'}>{p.slice(1, -1)}</code>;
        if (p.startsWith('«') && p.endsWith('»') && p.length > 2) return speak ? <SpokenText key={i} text={p.slice(1, -1)} /> : <span key={i} className="jbo" lang="jbo">{p.slice(1, -1)}</span>;
        if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}><Rich text={p.slice(1, -1)} speak={speak} /></em>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}
