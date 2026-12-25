import { Fragment } from 'react';
import type { Bit, Claim, Item, Meaning } from '../../lang/lojban/view';
import { Rich } from '../study/Rich';

// The plain-language parse view: each claim as its dictionary definition with this sentence's words
// in the places, then a line for every piece, with nested claims inside it.

export function ItemView({ item }: { item: Item }) {
  return item.kind === 'claim' ? <ClaimView claim={item} /> : <BitView bit={item} />;
}

function MeaningLine({ m }: { m: Meaning }) {
  return (
    <div className="meaning">
      <p>
        {m.definition.map((d, i) => (typeof d === 'string'
          ? <Fragment key={i}>{d}</Fragment>
          : d.text
            ? <span key={i} className="slot full"><span className="jbo">{d.text}</span><sub>{d.n}</sub></span>
            : <span key={i} className="slot" title={`Place ${d.n}: not said`}>x<sub>{d.n}</sub></span>))}
      </p>
      {m.notes.map((n) => <p key={n} className="small muted"><Rich text={n} /></p>)}
    </div>
  );
}

function ClaimView({ claim }: { claim: Claim }) {
  return (
    <div className="claim">
      <p className="claim-head"><span className="jbo">{claim.predicate}</span> <span className="muted small">{[...new Set(claim.meanings.map((m) => m.gloss))].filter(Boolean).join(' / ')}</span></p>
      {claim.meanings.map((m, i) => <MeaningLine key={i} m={m} />)}
      {claim.notes.map((n) => <p key={n} className="small muted"><Rich text={n} /></p>)}
      {(claim.places.length > 0 || claim.bits.length > 0) && (
        <ul className="pieces">
          {claim.places.map((p, i) => (
            <li key={`p${i}`}>
              <span className="jbo">{p.text}</span>{p.implied && <span className="muted small"> (understood)</span>}: <span className="say"><Rich text={p.say} /></span>
              {p.inner.map((it, j) => <ItemView key={j} item={it.kind === 'bit' && p.say.includes(it.say) ? { ...it, say: '' } : it} />)}
            </li>
          ))}
          {claim.bits.map((b, i) => <li key={`b${i}`}><BitView bit={b} /></li>)}
        </ul>
      )}
    </div>
  );
}

function BitView({ bit }: { bit: Bit }) {
  return (
    <div className="bit">
      <span className="role">{bit.role}</span> <span className="jbo">{bit.text}</span>{bit.say && <>: <span className="say"><Rich text={bit.say} /></span></>}
      {bit.inner.map((it, i) => <ItemView key={i} item={it} />)}
    </div>
  );
}
