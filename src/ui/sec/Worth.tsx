import { useState } from 'react';
import { bits, sayTime, seconds, type Kind } from '../../sec/worth';

/** Guesses a second in three situations; docs/RESEARCH.md says where the figures come from. */
export const SPEEDS: [string, number][] = [['on the sign-in page, which slows guessers down', 10], ['with stolen data that’s meant to be slow (Argon2, bcrypt)', 1e5], ['with stolen data under a fast hash (SHA-256)', 1e11]];
const SIGNS: [string, number][] = [['digits', 10], ['small letters', 26], ['small and capital letters', 52], ['letters and digits', 62], ['every sign on the keyboard', 94], ['words from a list of 7,776', 7776]];
export function WorthTable({ kinds }: { kinds: ({ name: string } & Kind)[] }) {
  return (
    <div className="worth" data-testid="worth">
      {kinds.map((k) => (
        <div key={k.name}>
          <p><b>{k.name}</b> <span className="muted small">{Math.round(bits(k))} bits</span></p>
          <ul>{SPEEDS.map(([where, speed]) => <li key={where}><span className="muted small">{where}</span> <b>{sayTime(seconds(k, speed))}</b></li>)}</ul>
        </div>
      ))}
      <p className="muted small">How long it takes on average to try them, if every one was equally likely. A password that somebody thought up is found much sooner.</p>
    </div>
  );
}
export function WorthTool() {
  const [from, setFrom] = useState(26), [long, setLong] = useState(8);
  const words = from === 7776;
  return (
    <>
      <div className="packet-try">
        <label>made of <select data-testid="worth-from" value={from} onChange={(e) => setFrom(Number(e.target.value))}>{SIGNS.map(([n, x]) => <option key={x} value={x}>{n}</option>)}</select></label>
        <label>{words ? 'words' : 'signs'} <input className="source" data-testid="worth-long" type="number" min={1} max={64} value={long} onChange={(e) => setLong(Math.max(1, Math.min(64, Number(e.target.value) || 1)))} /></label>
      </div>
      <WorthTable kinds={[{ name: `${long} ${words ? (long === 1 ? 'word' : 'words') : `of ${from} signs`}, picked at random`, from, long }]} />
    </>
  );
}
