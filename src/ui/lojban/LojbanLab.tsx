import { useState } from 'react';
import { Converter, ReadingView, useLojprob } from '../lojprob/Reading';
import { LojbanField } from './LojbanField';

const EXAMPLES = ['mi klama lo zarci', 'xu do nelci lo mlatu', '.ui lo gerku cu se prami mi', 'mi klama le'];
const LOJPROB_EXAMPLES = [
  "la'asai ba carvi",
  "lo nu ba carvi cu mu cu'o'o lo nu lo tsani cu grusi",
  "no la'a'o ba carvi .i lo nu lo tsani cu grusi cu ci ja'o'o lo nu ba carvi .i ja'o ci la'a'o ba carvi",
  "la .bob. ba klama ci la'a'o",
];
const LOJPROB_WORD = /(^|[\s.])(la'a'o|cu'o'o|ja'o'o|ku'a'o)(?=[\s.]|$)/i;
const KEY = 'logic-lab-lojprob';

/** Write Lojban or Lojprob, see at once whether it's grammatical, and what each piece is doing. */
export function LojbanLab({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [lojprob, setLojprob] = useState(() => localStorage.getItem(KEY) === 'on');
  const pick = (on: boolean) => {
    localStorage.setItem(KEY, on ? 'on' : 'off');
    setLojprob(on);
  };
  return (
    <section className="panel lojban" aria-label="Lojban">
      <div className="tabs" role="group" aria-label="Language">
        <button type="button" aria-pressed={!lojprob} className={lojprob ? '' : 'on'} onClick={() => pick(false)}>Lojban</button>
        <button type="button" aria-pressed={lojprob} className={lojprob ? 'on' : ''} onClick={() => pick(true)}>Lojprob</button>
      </div>
      {lojprob && <p className="muted small">Lojban with four more words, for saying how sure you are. The app also looks for its traps and adds up a change of mind.</p>}
      {!lojprob && LOJPROB_WORD.test(value.replace(/[’‘]/g, "'")) && <p className="notice small">That has a Lojprob word in it. <button type="button" className="link" onClick={() => pick(true)}>Read it as Lojprob</button></p>}
      <LojbanField
        key={String(lojprob)} value={value} onChange={onChange} pack={lojprob ? 'lojprob' : 'lojban'} label={lojprob ? 'Lojprob text' : 'Lojban text'}
        placeholder={lojprob ? "e.g. ci la'a'o ba carvi" : undefined} extra={lojprob ? (t) => <Claims text={t} /> : undefined}
      >
        {!value.trim() && (
          <div className="actions examples">
            <span className="muted small">Try:</span>
            {(lojprob ? LOJPROB_EXAMPLES : EXAMPLES).map((x) => <button key={x} type="button" className="jbo" onClick={() => onChange(x)}>{x}</button>)}
          </div>
        )}
      </LojbanField>
      {lojprob && <Converter />}
    </section>
  );
}

function Claims({ text }: { text: string }) {
  const { lp } = useLojprob();
  return lp && <ReadingView reading={lp.read(text)} />;
}
