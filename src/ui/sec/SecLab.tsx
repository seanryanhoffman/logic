import { useState } from 'react';
import type { Memory } from '../../sec/memory';
import { LessonEnemy } from './Enemy';
import { LessonOverrun } from './Overrun';
import { LessonThreats } from './Threats';
import { LessonWall } from './Wall';
import { WorthTool } from './Worth';

type Side = 'enemy' | 'memory' | 'wall' | 'tree' | 'password';
export interface SecDraft { side: Side; enemy: string; wall: string; tree: string }

const PROTOCOLS: [string, string][] = [
  ['Needham and Schroeder, 1978', 'A -> B: {A, Na}pk(B)\nB -> A: {Na, Nb}pk(A)\nA -> B: {Nb}pk(B)\nsecret Na, Nb\nB knows A on Na, Nb'],
  ['Asking for a signature', 'A -> B: A, Na\nB -> A: {Na}sk(B)\nA knows B on Na'],
  ['Making a key together', 'A -> B: g^x\nB -> A: g^y\nA -> B: {M}g^x^y\nsecret M'],
  ['With a server', 'A -> S: A, B, Na\nS -> A: {Na, B, Kab, {Kab, A}k(B, S)}k(A, S)\nA -> B: {Kab, A}k(B, S)\nB -> A: {Nb}Kab\nA -> B: {Nb, 1}Kab\nlost Kab\nsecret Kab'],
];
const MEMORY: Memory = {
  stack: [{ name: 'name', size: 12 }, { name: 'admin', size: 4, kind: 'number', holds: 0 }, { name: 'ebp', size: 4, kind: 'saved', holds: '0xbffffd48' }, { name: 'back', size: 4, kind: 'back', holds: 'main' }],
  copy: { into: 'name', how: 'line' }, places: { main: '0x08049220', open_door: '0x08049196' },
};
const GUARDED: Memory = { ...MEMORY, stack: [MEMORY.stack[0]!, MEMORY.stack[1]!, { name: 'guard', size: 4, kind: 'guard', holds: 0x5fa93e00 }, ...MEMORY.stack.slice(2)] };
const NAMES = { office: '10.0.1.0/24', guests: '10.0.2.0/24', web: '10.0.3.80' };
const WALL = 'allow answers\nallow tcp from internet to web port 80, 443\nallow from office to internet\ndeny from guests to office\notherwise deny';
const TREE = 'read my mail: any\n  guess the password: 2000\n  use my phone: all\n    get hold of it: 100\n    unlock it: 500\n  trick me with a false page: 50';
const SIDES: [Side, string][] = [['enemy', 'A protocol'], ['memory', 'Memory'], ['wall', 'A firewall'], ['tree', 'Ways in'], ['password', 'A password']];

export function SecLab({ value, onChange }: { value: SecDraft | null; onChange: (d: SecDraft) => void }) {
  const d = value ?? { side: 'enemy' as const, enemy: PROTOCOLS[0]![1], wall: WALL, tree: TREE };
  const [given, setGiven] = useState(0);
  const [guard, setGuard] = useState(false);
  return (
    <section className="panel" aria-label="Security">
      <div className="tabs small-tabs" role="tablist" aria-label="Security tools">{SIDES.map(([s, n]) => <button key={s} role="tab" aria-selected={d.side === s} className={d.side === s ? 'on' : ''} onClick={() => onChange({ ...d, side: s })}>{n}</button>)}</div>
      {d.side === 'enemy' && (
        <>
          <p className="muted small">The enemy hears everything and hands everything on, or not. They can’t open a lock without its key. Say what has to hold, and see whether they get round it.</p>
          <div className="chips">{PROTOCOLS.map(([n, t]) => <button key={n} type="button" onClick={() => { onChange({ ...d, enemy: t }); setGiven((g) => g + 1); }}>{n}</button>)}</div>
          <LessonEnemy key={given} text={d.enemy} lab onText={(enemy) => onChange({ ...d, enemy })} />
          <details><summary className="small">How it’s written</summary>
            <p className="small"><code className="source">{'{A, Na}pk(B)'}</code> can be opened only by <code className="source">B</code>. <code className="source">{'{M}sk(A)'}</code> can be made only by <code className="source">A</code>, and everybody can read it. <code className="source">{'{M}k(A, B)'}</code> is locked with a key that the two have shared from the start, and <code className="source">{'{M}Kab'}</code> with one that came up on the way. <code className="source">h(M)</code> is a fingerprint, and <code className="source">g^x^y</code> is a key that two make together. Names that begin with <code className="source">K</code> are keys, other capitals are numbers or texts, and small letters are words that everybody knows. <code className="source">S</code> is a server that everybody trusts.</p>
            <p className="small">Goals: <code className="source">secret Nb</code>, <code className="source">B knows A</code>, <code className="source">B knows A on Na, Nb</code>, and with <code className="source">, once</code> behind it nothing old may be accepted again. <code className="source">lost Kab</code> means that the enemy has got hold of the key of an earlier conversation.</p>
          </details>
        </>
      )}
      {d.side === 'memory' && (
        <>
          <p className="muted small">A program reads a line into <code className="source">name</code>, which has room for 12 bytes, and doesn’t count. Type more and see what it runs over.</p>
          <label className="check-row"><input type="checkbox" checked={guard} onChange={(e) => setGuard(e.target.checked)} /><span>with a guard in front of the address</span></label>
          <LessonOverrun key={String(guard)} memory={guard ? GUARDED : MEMORY} entry="zoe" />
        </>
      )}
      {d.side === 'wall' && <LessonWall text={d.wall} names={NAMES} lab onText={(wall) => onChange({ ...d, wall })} />}
      {d.side === 'tree' && <><p className="muted small">What you want to protect, turned round: how would somebody get at it, and what would it cost them?</p><LessonThreats text={d.tree} lab onText={(tree) => onChange({ ...d, tree })} /></>}
      {d.side === 'password' && <><p className="muted small">What a password is worth depends on how it was chosen, not on what it looks like. Never type a real one anywhere to have it judged; this only asks how it was made.</p><WorthTool /></>}
    </section>
  );
}
