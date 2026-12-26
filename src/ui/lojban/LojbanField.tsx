import { useEffect, useMemo, useState } from 'react';
import { diagnose, missingCu, repairs, type Diagnosis, type Repair } from '../../lang/lojban/diagnose';
import { splitLujvo } from '../../lang/lojban/lujvo';
import { LojbanViewer, type View } from '../../lang/lojban/view';
import type { Language, Word } from '../../lang/pack';
import { loadLanguage } from '../../lang/packs';
import { Rich } from '../study/Rich';
import { ItemView } from './ItemView';

const TYPES: Record<string, string> = {
  gismu: 'root word', lujvo: 'compound word', "fu'ivla": 'borrowed word', cmevla: 'name', cmavo: 'little word', 'cmavo (Lojprob)': 'little word that Lojprob adds', 'cmavo-compound': 'little words together',
};

export type Checked =
  | { ok: true; text: string; view: View; words: Word[]; cu?: Repair }
  | { ok: false; text: string; diagnosis: Diagnosis; at: number };

export function check(lang: Language, viewer: LojbanViewer, raw: string): Checked {
  const r = lang.parse(raw);
  if (!r.ok) return { ok: false, text: r.text, at: r.at, diagnosis: diagnose(r.text, r.at, lang) };
  return { ok: true, text: r.text, view: viewer.view(r.tree), words: lang.words(r.tree), cu: missingCu(r.tree, r.text, lang) };
}

/** The parser and dictionary of Lojban (or of a branch of it), fetched when first needed. */
export function useLojban(pack = 'lojban'): { lang: Language | null; viewer: LojbanViewer | null; failed: boolean; retry: () => void } {
  const [lang, setLang] = useState<Language | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    setLang(null);
    loadLanguage(pack).then((l) => live && setLang(l), () => live && setFailed(true));
    return () => { live = false; };
  }, [attempt, pack]);
  const viewer = useMemo(() => (lang ? new LojbanViewer(lang) : null), [lang]);
  return { lang, viewer, failed, retry: () => setAttempt((n) => n + 1) };
}

export function LoadNote({ failed, retry, lang }: { failed: boolean; retry: () => void; lang: Language | null }) {
  if (failed) {
    return (
      <p className="error" role="alert">
        The Lojban dictionary and parser couldn’t be loaded. They need a connection the first time.{' '}
        <button type="button" className="link" onClick={retry}>Try again</button>
      </p>
    );
  }
  return lang ? null : <p className="muted small">Loading the dictionary and parser…</p>;
}

/** A box for Lojban, checked as you type: whether it's grammatical, and what each piece is doing. */
export function LojbanField({ value, onChange, label = 'Lojban text', placeholder = 'e.g. mi klama lo zarci', pack = 'lojban', extra, children }: {
  value: string; onChange: (v: string) => void; label?: string; placeholder?: string; children?: React.ReactNode;
  /** Which language pack reads it. */
  pack?: string;
  /** Shown under the verdict, for text whose checking has settled. */
  extra?: (text: string) => React.ReactNode;
}) {
  const [settled, setSettled] = useState(value);
  const { lang, viewer, failed, retry } = useLojban(pack);
  // Check once typing pauses, not on every key.
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), 250);
    return () => clearTimeout(t);
  }, [value]);
  const result = useMemo(() => (lang && viewer && settled.trim() ? check(lang, viewer, settled) : null), [lang, viewer, settled]);
  return (
    <>
      <label className="logic-input">
        <span>{label}</span>
        <textarea
          data-testid="lojban-input" lang="jbo" rows={pack === 'lojprob' ? 4 : 2} value={value} placeholder={placeholder}
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {children}
      <LoadNote failed={failed} retry={retry} lang={lang} />
      {lang && result?.ok && <Good lang={lang} result={result} onUse={onChange} extra={extra?.(settled)} />}
      {lang && result && !result.ok && <Bad key={result.text} lang={lang} result={result} onUse={onChange} extra={extra?.(settled)} />}
      <p className="muted small lojban-note">This checks grammar, not meaning. A sentence can be perfectly grammatical and still not say what you wanted, so read what it says below the words.</p>
    </>
  );
}

function Good({ lang, result, onUse, extra }: { lang: Language; result: Extract<Checked, { ok: true }>; onUse: (t: string) => void; extra?: React.ReactNode }) {
  const { view, words, cu } = result;
  return (
    <>
      <p className="verdict-line good" role="status" data-testid="lojban-verdict">Grammatical.</p>
      {extra}
      {extra && <h2>Word by word</h2>}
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

function Bad({ lang, result, onUse, extra }: { lang: Language; result: Extract<Checked, { ok: false }>; onUse: (t: string) => void; extra?: React.ReactNode }) {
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
      {extra}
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

/** A word's short English. */
export const wordGloss = (lang: Language, w: Word): string =>
  (w.cls === 'foreign' ? 'quoted text' : w.cls === 'cmevla' ? 'a name' : lang.gloss(w.text) ?? splitLujvo(lang, w.text)?.map((p) => lang.gloss(p.word)).join(' + ') ?? 'not in the dictionary');

/** Every word with its gloss under it; tapping one shows its dictionary entry. */
function WordStrip({ lang, words }: { lang: Language; words: Word[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const w = open === null ? undefined : words[open];
  return (
    <>
      <div className="word-strip" role="group" aria-label="Words">
        {words.map((x, i) => (
          <button key={i} type="button" className={open === i ? 'on' : ''} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            <span className="jbo" lang="jbo">{x.text}</span>
            <span className="gloss">{wordGloss(lang, x)}</span>
          </button>
        ))}
      </div>
      {w ? <WordCard lang={lang} word={w} gloss={wordGloss(lang, w)} /> : <p className="muted small">Tap a word for its dictionary entry.</p>}
    </>
  );
}

export function WordCard({ lang, word, gloss }: { lang: Language; word: Word; gloss: string }) {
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
