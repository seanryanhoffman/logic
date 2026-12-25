import { Fragment } from 'react';

/** Renders lesson text: `x` as logic or code, *x* as emphasis, «x» as Lojban (every «x» in the
 *  content is checked by the camxes parser in tests/content.test.ts). Nothing else is interpreted. */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|«[^»]+»|\*[^*\s][^*]*\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={i} className="math">{p.slice(1, -1)}</code>;
        if (p.startsWith('«') && p.endsWith('»') && p.length > 2) return <span key={i} className="jbo" lang="jbo">{p.slice(1, -1)}</span>;
        if (p.startsWith('*') && p.endsWith('*') && p.length > 2) return <em key={i}>{p.slice(1, -1)}</em>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}
