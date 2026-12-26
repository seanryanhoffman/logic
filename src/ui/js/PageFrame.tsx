import { useEffect, useMemo, useRef, useState } from 'react';
import type { PageFiles } from '../../engine/types';
import type { JsError } from '../../js/engine';
import { documentOf, scriptProblem, type PageMessage } from '../../js/page';
import { JsNote } from './JsPlayground';

let count = 0;

/** A learner's page, live, in a closed-off frame, with what its script says and where it goes wrong. */
export function PageFrame({ page, label = 'The page', height = 420, width, silent = false }: { page: PageFiles; label?: string; height?: number; width?: number; silent?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [tall, setTall] = useState(60);
  const [said, setSaid] = useState<string[]>([]);
  const [trouble, setTrouble] = useState<JsError | null>(null);
  const [left, setLeft] = useState<string | null>(null);
  const [opened, setOpened] = useState(0);
  const { html, css, js, files } = page;
  const { id, doc } = useMemo(() => {
    const id = `shown-${++count}`;
    return { id, doc: documentOf({ id, page: { html, css, js, files } }) };
  }, [html, css, js, files, opened]);
  useEffect(() => {
    setSaid([]);
    setLeft(null);
    setTrouble(scriptProblem(js));
    const heard = (e: MessageEvent<PageMessage>) => {
      const m = e.data;
      if (e.source !== frame.current?.contentWindow || m?.page !== id) return;
      if (m.height !== undefined) setTall(m.height);
      if (m.said !== undefined) setSaid((s) => [...s.slice(-49), m.said!]);
      if (m.trouble) setTrouble((t) => t ?? m.trouble!);
      if (m.left !== undefined) setLeft(m.left);
    };
    addEventListener('message', heard);
    return () => removeEventListener('message', heard);
  }, [id, js]);
  return (
    <div className="page-view" data-testid="page-view">
      <p className="label">{label}</p>
      <div className="page-window">
        <iframe ref={frame} title={label} sandbox="allow-scripts allow-forms" srcDoc={doc} style={{ height: Math.min(height, Math.max(40, tall)), width: width ?? '100%' }} />
      </div>
      {!silent && (
        <>
          {said.length > 0 && <pre className="py-screen" data-testid="page-said">{said.join('\n')}</pre>}
          {trouble && (trouble.type === 'stopped' ? <p className="error small">The script went on without end, so it was stopped.</p> : <JsNote error={trouble} program={js} />)}
          {left !== null && <p className="muted small">Now the browser would leave this page and open <code className="source">{left || 'it again'}</code>. <button type="button" className="link small" onClick={() => setOpened((n) => n + 1)}>Load it again</button></p>}
        </>
      )}
    </div>
  );
}
