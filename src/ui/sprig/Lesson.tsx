import { useMemo, useState } from 'react';
import type { LessonBlock } from '../../engine/types';
import { moved, swept } from '../../sprig/heap';
import { treeOfExpr } from '../../sprig/draw';
import { bracketed, parseExpr, SprigError } from '../../sprig/read';
import { TreeView } from '../automata/Trees';
import { HeapView } from './HeapView';
import { LessonSprig } from './Sprig';
import { StemBoard } from './StemBoard';
import { CodeEditor } from '../prolog/CodeEditor';
import { ThreeView } from './ThreeView';
import { SprigErrors } from './Code';

type Of<K extends string> = Extract<LessonBlock, Record<K, unknown>>;
export type SprigBlock = Of<'sprig'> | Of<'stem'> | Of<'parsed'> | Of<'three'> | Of<'heap'>;

/** An expression with its tree; it can be changed. */
export function Parsed({ text: first }: { text: string }) {
  const [text, setText] = useState(first);
  const got = useMemo(() => { try { return { e: parseExpr(text) }; } catch (e) { if (e instanceof SprigError) return { wrong: e }; throw e; } }, [text]);
  return (
    <>
      <CodeEditor lang="sprig" onEnter={() => undefined} label="Expression" testId="parsed-input" value={text} onChange={setText} />
      {got.e ? <><p className="small muted">With all its brackets: <code className="source">{bracketed(got.e)}</code></p><TreeView tree={treeOfExpr(got.e)} /></> : <SprigErrors errors={[got.wrong!]} text={text} />}
    </>
  );
}
function LessonStem({ stem, slots, names }: Of<'stem'>) {
  const [text, setText] = useState(stem.join('\n'));
  const [open, setOpen] = useState(false);
  return (
    <>
      {open && <CodeEditor lang="stem" label="Instructions" testId="stem-input" value={text} onChange={setText} />}
      <StemBoard key={text} text={text} slots={slots} names={names} />
      {!open && <button type="button" className="link small" onClick={() => setOpen(true)}>Change it</button>}
    </>
  );
}
export function LessonSprigs({ b }: { b: SprigBlock }) {
  if ('sprig' in b) return <LessonSprig sprig={b.sprig} tongue={b.tongue} out={b.out} error={b.error} show={b.show} key_={b.key} />;
  if ('stem' in b) return <LessonStem {...b} />;
  if ('parsed' in b) return <Parsed text={b.parsed} />;
  if ('three' in b) return <ThreeView code={b.three} show={b.show} registers={b.registers} />;
  return <HeapView heap={b.heap} count={b.show === 'counts'} order={b.show === 'moved'} right={b.show === 'swept' ? swept(b.heap) : b.show === 'moved' ? moved(b.heap) : undefined} />;
}
