import { inWords, percent, signed } from './decibans';
import { number, show, showTerm, type Claim, type Clause, type Formula } from './translate';

// Says in English what each clause of a Lojprob text claims. Formulas stand in `code`, as the
// logic course writes them: bilma(bob), ¬bilma(bob), FUT carvi (“it will rain”).

const code = (f: Formula) => `\`${show(f)}\``;
const OPS: Record<string, string> = { '=': '', '≈': 'about ', '≥': 'at least ', '≤': 'at most ', '>': 'more than ', '<': 'less than ' };
const EVIDENCE: Record<string, string> = {
  observe: 'you see it yourself', conclude: 'you conclude it', opine: 'it’s your opinion', expect: 'you expect it', generalize: 'you generalise', hearsay: 'you’ve heard it',
  cultural: 'it’s common knowledge', internal: 'you feel it to be so', postulate: 'you assume it', state: 'you simply state it', define: 'you make it so by saying it',
};

const amount = (c: Claim): string => {
  if (c.value === '?') return 'how many decibans?';
  if (c.kind === 'P') return `${OPS[c.op]}${number(c.value * 100)}%`;
  if (c.kind === 'dB') return Number.isFinite(c.value) ? OPS[c.op] + inWords(c.value) : 'certain';
  return `${OPS[c.op]}${signed(c.value)} dB`;
};

function whose(c: Claim): string {
  const h = showTerm(c.holder);
  const who = h === 'speaker' ? 'you' : h === 'listener' ? 'the listener' : `\`${h}\``;
  return `${who}${c.time === 'past' ? ', earlier' : c.time === 'future' ? ', later' : ''}`;
}

function claim(c: Claim): string {
  const a = c.args;
  const by = whose(c);
  if (c.kind === 'dB' || c.kind === 'P') return `odds of ${code(a.phi!)}${a.cond ? ` if ${code(a.cond)}` : ''}, for ${by}: ${amount(c)}`;
  if (c.kind === 'OV') return `${code(a.e1!)} and ${code(a.e2!)}, as evidence for ${code(a.h!)}${a.rival ? ` over ${code(a.rival)}` : ''}, overlap by ${amount(c)}`;
  return `${code(a.e!)} as evidence for ${code(a.h!)}${a.rival ? ` over ${code(a.rival)}` : ''}${a.bg ? `, given ${code(a.bg)}` : ''}: ${amount(c)}`;
}

function said(f: Formula): string {
  if (f.f === 'claim') return claim(f);
  if (f.f === 'not' && f.phi.f === 'claim') return `it’s not so that this holds: ${claim(f.phi)}`;
  if (f.f === 'and' && f.parts.every((p) => p.f === 'claim')) return f.parts.map((p) => claim(p as Claim)).join('; and ');
  return code(f);
}

/** What a clause does (its first word or two) and what it says. */
export function sayClause(c: Clause): { does: string; says: string } {
  if (c.kind === 'EVID') return { does: 'How you know', says: `${code(c.formula)}: ${EVIDENCE[c.evid!]}` };
  if (c.kind === 'ASK') return { does: 'Asks', says: c.formula.f === 'claim' && c.formula.value !== '?' ? `is this so? ${said(c.formula)}` : said(c.formula) };
  if (c.kind === 'ASSERT') return { does: 'Claims', says: said(c.formula) };
  const only = c.focus ? `, but only through the word before it (\`${c.focus}\`), as if to say: it’s that one` : '';
  if (c.formula.f === 'band') {
    const { phi, lo, hi } = c.formula;
    const chance = (db: number) => percent(db);
    const range = lo === null ? `below ${signed(hi!)} dB (${chance(hi!)})` : hi === null ? `above ${signed(lo)} dB (${chance(lo)})` : `${signed(lo)} to ${signed(hi)} dB (${chance(lo)} to ${chance(hi)})`;
    return { does: 'Shows a belief', says: `${code(phi)}: ${range}${only}` };
  }
  if (c.formula.f === 'claim') return { does: 'Shows a belief', says: `${code(c.formula.args.phi!)}: ${amount(c.formula)}${only}` };
  return { does: 'Shows a belief', says: said(c.formula) };
}
