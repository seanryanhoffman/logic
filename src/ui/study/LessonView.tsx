import { lazy, Suspense, useLayoutEffect } from 'react';
import { parseBarProof } from '../../logic/barproof';
import { parse } from '../../logic/parse';
import { print } from '../../logic/print';
import { tongueOf } from '../../modal/worlds';
import type { DeckDef, LessonBlock } from '../../engine/types';
import { Watch } from '../algo/Watch';
import { PlayButtons } from '../audio/Speak';
import { TruthTable } from '../logic/TruthTable';
import { LessonProgram } from '../prolog/LessonProgram';
import { LessonPython } from '../python/LessonPython';
import { LessonJs } from '../js/LessonJs';
import { WebCode } from '../js/Code';
import { evaluate, show } from '../../prob/num';
import { Grid } from '../prob/Grid';
import { ProofView } from './ProofView';
import { isNetBlock } from '../../net/cards';
import { isSecBlock } from '../../sec/cards';
import { Rich } from './Rich';

const LessonPage = lazy(() => import('../js/LessonPage').then((m) => ({ default: m.LessonPage })));
const LessonSql = lazy(() => import('../sql/LessonSql').then((m) => ({ default: m.LessonSql })));
const LessonLang = lazy(() => import('../automata/LiveLang').then((m) => ({ default: m.LessonLang })));
const metaBlocks = () => import('../meta/Lesson');
const LessonSets = lazy(() => metaBlocks().then((m) => ({ default: m.LessonSets })));
const LessonAbout = lazy(() => metaBlocks().then((m) => ({ default: m.LessonAbout })));
const LessonRefute = lazy(() => metaBlocks().then((m) => ({ default: m.LessonRefute })));
const modalBlocks = () => import('../modal/Lesson');
const LessonWorlds = lazy(() => modalBlocks().then((m) => ({ default: m.LessonWorlds })));
const LessonTree = lazy(() => modalBlocks().then((m) => ({ default: m.LessonTree })));
const LessonValues = lazy(() => modalBlocks().then((m) => ({ default: m.LessonValues })));
const LessonStructure = lazy(() => metaBlocks().then((m) => ({ default: m.LessonStructure })));
const LessonChip = lazy(() => import('../chips/LessonChips').then((m) => ({ default: m.LessonChip })));
const LessonTwig = lazy(() => import('../chips/LessonChips').then((m) => ({ default: m.LessonTwig })));
const LessonBits = lazy(() => import('../chips/LessonChips').then((m) => ({ default: m.LessonBits })));
const Database = lazy(() => import('../sql/Table').then((m) => ({ default: m.Database })));
const NetworkPanel = lazy(() => import('../prob/NetworkPanel').then((m) => ({ default: m.NetworkPanel })));
const hol = () => import('../hol/Lesson');
const LessonLambda = lazy(() => hol().then((m) => ({ default: m.LessonLambda })));
const LessonTerm = lazy(() => hol().then((m) => ({ default: m.LessonTerm })));
const LessonHol = lazy(() => hol().then((m) => ({ default: m.LessonHol })));
const LessonHolProof = lazy(() => hol().then((m) => ({ default: m.LessonHolProof })));
const LessonAntt = lazy(() => hol().then((m) => ({ default: m.LessonAntt })));
const LessonCrate = lazy(() => import('../rattle/Lesson').then((m) => ({ default: m.LessonCrate })));
const LessonSec = lazy(() => import('../sec/Lesson').then((m) => ({ default: m.LessonSec })));
const LessonNet = lazy(() => import('../net/Lesson').then((m) => ({ default: m.LessonNet })));
const LessonSprigs = lazy(() => import('../sprig/Lesson').then((m) => ({ default: m.LessonSprigs })));
const LessonOs = lazy(() => import('../os/Lesson').then((m) => ({ default: m.LessonOs })));
const LessonModel = lazy(() => import('../prob/Models').then((m) => ({ default: m.LessonModel })));

/** A deck's lesson: short explanation and worked examples, read before its cards. */
export function LessonView({ deck, unitTitle }: { deck: DeckDef; unitTitle?: string }) {
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [deck.id]);
  return (
    <article className="lesson" data-testid="lesson">
      {unitTitle && <p className="label">{unitTitle}</p>}
      <h2 className="lesson-title">{deck.title}</h2>
      {groupTables(deck.lesson ?? []).map((b, i) => {
        if (Array.isArray(b))
          return (
            <div key={i} className="table-row">
              {b.map((t, k) => <TruthTable key={k} formula={parse(t.table)} />)}
            </div>
          );
        if (typeof b === 'string') return <p key={i}><Rich text={b} speak /></p>;
        if ('h' in b) return <h3 key={i}><Rich text={b.h} /></h3>;
        if ('list' in b) return <ul key={i}>{b.list.map((x, k) => <li key={k}><Rich text={x} speak /></li>)}</ul>;
        if ('example' in b)
          return (
            <div key={i} className="example">
              <p className="en"><Rich text={b.example} /></p>
              <p className="math big">{print(parse(b.formula, b.tongue ?? tongueOf([b.formula])))}</p>
            </div>
          );
        if ('formula' in b)
          return (
            <div key={i} className="display">
              <p className="math big">{print(parse(b.formula, b.numbers ?? b.tongue ?? tongueOf([b.formula])))}</p>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('jbo' in b)
          return (
            <div key={i} className="phrase">
              <PlayButtons text={b.jbo} slow={false} />
              <p><span className="jbo" lang="jbo">{b.jbo}</span><br /><span className="muted"><Rich text={b.en} /></span></p>
            </div>
          );
        if ('table' in b) return <TruthTable key={i} formula={parse(b.table)} />;
        if ('code' in b)
          return (
            <div key={i} className="code-block">
              <pre className="commands">{b.code.join('\n')}</pre>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('watch' in b)
          return (
            <div key={i} className="code-block">
              <Watch board={b.watch} states={b.states} />
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('python' in b)
          return (
            <div key={i} className="code-block">
              <LessonPython {...b} />
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('js' in b)
          return (
            <div key={i} className="code-block">
              <LessonJs {...b} />
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('page' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonPage {...b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('typed' in b)
          return (
            <div key={i} className="code-block">
              <WebCode text={b.typed.join('\n')} />
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('prolog' in b)
          return (
            <div key={i} className="code-block">
              <LessonProgram prolog={b.prolog} asks={b.asks} />
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('sql' in b || 'database' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>{'sql' in b ? <LessonSql {...b} /> : <Database db={b.database} open={b.show} />}</Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('chip' in b || 'twig' in b || 'bits' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>{'chip' in b ? <LessonChip {...b} /> : 'twig' in b ? <LessonTwig {...b} /> : <LessonBits {...b} />}</Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('lang' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonLang {...b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('sets' in b || 'about' in b || 'refute' in b || 'model' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>{'sets' in b ? <LessonSets {...b} /> : 'about' in b ? <LessonAbout {...b} /> : 'refute' in b ? <LessonRefute argument={b.refute} /> : <LessonStructure {...b} />}</Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('worlds' in b || 'tree' in b || 'values' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>{'worlds' in b ? <LessonWorlds {...b} /> : 'tree' in b ? <LessonTree {...b} /> : <LessonValues {...b} />}</Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('lambda' in b || 'term' in b || 'hol' in b || 'holproof' in b || 'antt' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>{'lambda' in b ? <LessonLambda {...b} /> : 'term' in b ? <LessonTerm {...b} /> : 'hol' in b ? <LessonHol {...b} /> : 'holproof' in b ? <LessonHolProof {...b} /> : <LessonAntt {...b} />}</Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('c' in b || 'memory' in b || 'plan' in b || 'space' in b || 'visits' in b || 'threads' in b || 'disk' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonOs b={b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('sprig' in b || 'stem' in b || 'parsed' in b || 'three' in b || 'heap' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonSprigs b={b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if (isSecBlock(b))
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonSec b={b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if (isNetBlock(b))
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonNet b={b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('crate' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}><LessonCrate {...b} /></Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('sum' in b)
          return (
            <div key={i} className="display sum">
              <p>{b.says && <><Rich text={b.says} /><br /></>}<code className="math">{b.sum.replace(/\*/g, '×')}</code> = {show(evaluate(b.sum), b.as)}</p>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        if ('grid' in b || 'net' in b || 'problog' in b || 'webppl' in b)
          return (
            <div key={i} className="code-block">
              <Suspense fallback={null}>
                {'grid' in b ? <Grid rows={b.grid} /> : 'net' in b ? <NetworkPanel net={b.net} asks={b.asks} tables={b.tables} /> : 'problog' in b ? <LessonModel lang="problog" program={b.problog} gives={b.gives} /> : <LessonModel lang="webppl" program={b.webppl} gives={b.gives} />}
              </Suspense>
              {b.note && <p className="muted small"><Rich text={b.note} /></p>}
            </div>
          );
        return (
          <div key={i} className="display">
            <ProofView lines={parseBarProof(b.proof)} />
            {b.note && <p className="muted small"><Rich text={b.note} /></p>}
          </div>
        );
      })}
    </article>
  );
}

type TableBlock = { table: string };
const isTable = (b: LessonBlock): b is TableBlock => typeof b !== 'string' && 'table' in b;

/** Runs of two or more truth tables sit side by side, wrapping on narrow screens. */
function groupTables(blocks: readonly LessonBlock[]): (LessonBlock | TableBlock[])[] {
  const out: (LessonBlock | TableBlock[])[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (isTable(b) && Array.isArray(last)) last.push(b);
    else if (isTable(b)) out.push([b]);
    else out.push(b);
  }
  return out.map((b) => (Array.isArray(b) && b.length === 1 ? b[0] : b));
}
