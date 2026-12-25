import { useEffect, useMemo, useState } from 'react';
import { diagnose, missingCu, repairs, type Diagnosis, type Repair } from '../../lang/lojban/diagnose';
import { splitLujvo } from '../../lang/lojban/lujvo';
import { LojbanViewer, type View } from '../../lang/lojban/view';
import type { Language, Word } from '../../lang/pack';
import { loadLanguage } from '../../lang/packs';
import { Rich } from '../study/Rich';
import { ItemView } from './ItemView';

const EXAMPLES = ['mi klama lo zarci', 'xu do nelci lo mlatu', '.ui lo gerku cu se prami mi', 'mi klama le'];
const TYPES: Record<string, string> = {
  gismu: 'root word', lujvo: 'compound word', "fu'ivla": 'borrowed word', cmevla: 'name', cmavo: 'little word', 'cmavo-compound': 'little words together',
};

type Checked =
  | { ok: true; text: string; view: View; words: Word[]; cu?: Repair }
  | { ok: false; text: string; diagnosis: Diagnosis; at: number };

function check(lang: Language, viewer: LojbanViewer, raw: string): Checked {
  const r = lang.parse(raw);
  if (!r.ok) return { ok: false, text: r.text, at: r.at, diagnosis: diagnose(r.text, r.at, lang) };
  return { ok: true, text: r.text, view: viewer.view(r.tree), words: lang.words(r.tree), cu: missingCu(r.tree, r.text, lang) };
}

/** Write Lojban, see at once whether it's grammatical, and what each piece is doing. */
export function LojbanLab({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [lang, setLang] = useState<Language | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    let live = true;
    setFailed(false);
    loadLanguage('lojban').then((l) => live && setLang(l), () => live && setFailed(true));
    return () => { live = false; };
  }, [attempt]);
  // Check once typing pauses, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(t);
  }, [value]);

  const viewer = useMemo(() => (lang ? new LojbanViewer(lang) : null), [lang]);
  const result = useMemo(() => (lang && viewer && settled.trim() ? check(lang, viewer, settled) : null), [lang, viewer, settled]);

  return (
    <section className="panel lojban" aria-label="Lojban">
      <label className="logic-input">
        <span>Lojban text</span>
        <textarea
          data-testid="lojban-input" lang="jbo" rows={2} value={value} placeholder="e.g. mi klama lo zarci"
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {!value.trim() && (
        <div className="actions examples">
          <span className="muted small">Try:</span>
          {EXAMPLES.map((x) => <button key={x} type="button" className="jbo" onClick={() => onChange(x)}>{x}</button>)}
        </div>
      )}
      {failed && (
        <p className="error" role="alert">
          The Lojban dictionary and parser couldn’t be loaded. They need a connection the first time.{' '}
          <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
        </p>
      )}
      {!lang && !failed && <p className="muted small">Loading the dictionary and parser…</p>}
      {lang && result?.ok && <Good lang={lang} result={result} onUse={onChange} />}
      {lang && result && !result.ok && <Bad key={result.text} lang={lang} result={result} onUse={onChange} />}
      <p className="muted small lojban-note">This checks grammar, not meaning. A sentence can be perfectly grammatical and still not say what you wanted, so read what it says below the words.</p>
    </section>
  );
}

function Good({ lang, result, onUse }: { lang: Language; result: Extract<Checked, { ok: true }>; onUse: (t: string) => void }) {
  const { view, words, cu } = result;
  return (
    <>
      <p className="verdict-line good" role="status" data-testid="lojban-verdict">Grammatical.</p>
      <WordStrip key={result.text} lang={lang} words={words} />
      {view.remarks.map((r) => <p key={r} className="notice"><Rich text={r} /></p>)}
      {cu && <Fix fix={cu} lead="Did you mean a whole sentence?" onUse={onUse} />}
      {view.unknown.map((u) => (
        <p key={u.word} className="notice" data-testid="lojban-unknown">
          <Rich text={`«${u.word}» is shaped like a Lojban word, but it isn’t in the dictionary.${u.near.length ? ` Close to it: ${u.near.map((n) => `«${n}» (${lang.gloss(n) ?? '?'})`).join(', ')}.` : ''}`} />
        </p>
      ))}
      <h2>What it says</h2>
      <div data-testid="lojban-view">
        {view.items.map((it, i) => <ItemView key={i} item={it} />)}
      </div>
      {view.asides.length > 0 && (
        <>
          <h2>On the side</h2>
          {view.asides.map((a, i) => <ItemView key={i} item={a} />)}
        </>
      )}
    </>
  );
}

function Bad({ lang, result, onUse }: { lang: Language; result: Extract<Checked, { ok: false }>; onUse: (t: string) => void }) {
  const { diagnosis: d, text, at } = result;
  const [fixes, setFixes] = useState<Repair[] | null>(null);
  // Trying out changes takes many parses, so the verdict shows first.
  useEffect(() => {
    const t = setTimeout(() => setFixes(repairs(text, at, lang)), 50);
    return () => clearTimeout(t);
  }, [text, at, lang]);
  return (
    <>
      <p className="verdict-line bad" role="status" data-testid="lojban-verdict">Not grammatical yet.</p>
      <p className="jbo stuck-line">{d.before}<mark>{d.stuck}</mark>{d.after}</p>
      <p data-testid="lojban-problem"><Rich text={d.message} /></p>
      {d.spelling.map((s) => <p key={s} className="small"><Rich text={s} /></p>)}
      {fixes && fixes.length > 0 && (
        <div data-testid="lojban-fixes">
          <h2>Changes that would parse</h2>
          <p className="muted small">Guesses at what you meant. Each one is grammatical, but they say different things.</p>
          {fixes.map((f) => <Fix key={f.text} fix={f} onUse={onUse} />)}
        </div>
      )}
    </>
  );
}

function Fix({ fix, lead, onUse }: { fix: Repair; lead?: string; onUse: (t: string) => void }) {
  return (
    <div className="notice fix">
      <p>{lead && <>{lead} </>}<span className="jbo">{fix.text}</span><br /><span className="small muted"><Rich text={fix.why} /></span></p>
      <button type="button" onClick={() => onUse(fix.text)} aria-label={`Use ${fix.text}`}>Use</button>
    </div>
  );
}

/** Every word with its gloss under it; tapping one shows its dictionary entry. */
function WordStrip({ lang, words }: { lang: Language; words: Word[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const gloss = (w: Word) => (w.cls === 'foreign' ? 'quoted text' : w.cls === 'cmevla' ? 'a name' : lang.gloss(w.text) ?? splitLujvo(lang, w.text)?.map((p) => lang.gloss(p.word)).join(' + ') ?? 'not in the dictionary');
  const w = open === null ? undefined : words[open];
  return (
    <>
      <div className="word-strip" role="group" aria-label="Words">
        {words.map((x, i) => (
          <button key={i} type="button" className={open === i ? 'on' : ''} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            <span className="jbo" lang="jbo">{x.text}</span>
            <span className="gloss">{gloss(x)}</span>
          </button>
        ))}
      </div>
      {w ? <WordCard lang={lang} word={w} gloss={gloss(w)} /> : <p className="muted small">Tap a word for its dictionary entry.</p>}
    </>
  );
}

function WordCard({ lang, word, gloss }: { lang: Language; word: Word; gloss: string }) {
  const e = word.cls === 'foreign' ? undefined : lang.lookup(word.text);
  const parts = splitLujvo(lang, word.text);
  return (
    <div className="notice" data-testid="word-card">
      <p>
        <span className="jbo">{word.text}</span>: {gloss}{' '}
        <span className="muted small">
          {e ? (TYPES[e.type] ?? (e.type.startsWith('experimental') ? 'experimental word, not in the standard language' : e.type)) : TYPES[word.cls] ?? ''}
          {e?.selmaho ? `, class ${e.selmaho}` : ''}
        </span>
      </p>
      {e && <p>{e.definition}</p>}
      {parts && <p className="small"><Rich text={`Built from ${parts.map((p) => `«${p.word}» (${lang.gloss(p.word)})`).join(' + ')}.`} /></p>}
    </div>
  );
}
