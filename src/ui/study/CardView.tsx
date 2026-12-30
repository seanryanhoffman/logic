import { lazy, Suspense, useMemo, useState } from 'react';
import { allowedRules, fixProofAnswer, gradeSymbolize, proofProblem, proofTongue, ruleQuestion, startingLines, symbolizeTongue, tflQuestion, type SymbolizeGrade } from '../../engine/cards';
import type { CardDef, ChoiceCard, FixProofCard, ProofCard, Rating, RuleCard, SymbolizeCard, TflCard, TruthTableCard } from '../../engine/types';
import { parseBarProof } from '../../logic/barproof';
import { parse } from '../../logic/parse';
import { print } from '../../logic/print';
import { connectiveColumns, evalTFL, lettersOf, mainColumn, valuations } from '../../logic/truth';
import { KeyboardProvider, LogicInput, modeFor } from '../logic/keyboard';
import { ProofEditor } from '../logic/ProofEditor';
import { describeModel, describeRow } from '../logic/TruthTable';
import { ProofView } from './ProofView';
import { Rich } from './Rich';
import { signatureOf } from '../../logic/syntax';

// The sandbox (an x86 emulator and a terminal) loads only when a task card needs it.
const TaskView = lazy(() => import('./TaskView'));
const EvaluateView = lazy(() => import('./ModelCards').then((m) => ({ default: m.EvaluateView })));
const CounterModelView = lazy(() => import('./ModelCards').then((m) => ({ default: m.CounterModelView })));

const lang = () => import('./LanguageCards');
const WordView = lazy(() => lang().then((m) => ({ default: m.WordView })));
const PlacesView = lazy(() => lang().then((m) => ({ default: m.PlacesView })));
const ListenView = lazy(() => lang().then((m) => ({ default: m.ListenView })));
const SayView = lazy(() => lang().then((m) => ({ default: m.SayView })));
const WriteView = lazy(() => lang().then((m) => ({ default: m.WriteView })));

const automata = () => import('./AutomataCards');
const LanguageView = lazy(() => automata().then((m) => ({ default: m.LanguageView })));
const WalkView = lazy(() => automata().then((m) => ({ default: m.WalkView })));
const BelongsView = lazy(() => automata().then((m) => ({ default: m.BelongsView })));
const DeriveView = lazy(() => automata().then((m) => ({ default: m.DeriveView })));
const ExampleView = lazy(() => automata().then((m) => ({ default: m.ExampleView })));
const PumpView = lazy(() => automata().then((m) => ({ default: m.PumpView })));
const meta = () => import('./MetaCards');
const SetView = lazy(() => meta().then((m) => ({ default: m.SetView })));
const BuildView = lazy(() => meta().then((m) => ({ default: m.BuildView })));
const ExpressView = lazy(() => meta().then((m) => ({ default: m.ExpressView })));
const ResolveView = lazy(() => meta().then((m) => ({ default: m.ResolveView })));
const StepsView = lazy(() => meta().then((m) => ({ default: m.StepsView })));
const modal = () => import('./ModalCards');
const WorldsCardView = lazy(() => modal().then((m) => ({ default: m.WorldsCardView })));
const KripkeView = lazy(() => modal().then((m) => ({ default: m.KripkeView })));
const TreeCardView = lazy(() => modal().then((m) => ({ default: m.TreeCardView })));
const ValuesView = lazy(() => modal().then((m) => ({ default: m.ValuesView })));
const AnyWorlds = lazy(() => import('../modal/WorldsView').then((m) => ({ default: m.AnyWorlds })));
const UpdateView = lazy(() => import('./UpdateCard').then((m) => ({ default: m.UpdateView })));

const prolog = () => import('./PrologCards');
const ProgramView = lazy(() => prolog().then((m) => ({ default: m.ProgramView })));
const QueryView = lazy(() => prolog().then((m) => ({ default: m.QueryView })));
const python = () => import('./PythonCards');
const CodeView = lazy(() => python().then((m) => ({ default: m.CodeView })));
const OutputView = lazy(() => python().then((m) => ({ default: m.OutputView })));
const ArrangeView = lazy(() => python().then((m) => ({ default: m.ArrangeView })));
const PageView = lazy(() => import('./PageCards').then((m) => ({ default: m.PageView })));
const sql = () => import('./SqlCards');
const SqlView = lazy(() => sql().then((m) => ({ default: m.SqlView })));
const RowsView = lazy(() => sql().then((m) => ({ default: m.RowsView })));
const chips = () => import('./ChipCards');
const ChipView = lazy(() => chips().then((m) => ({ default: m.ChipView })));
const WiresView = lazy(() => chips().then((m) => ({ default: m.WiresView })));
const BitsView = lazy(() => chips().then((m) => ({ default: m.BitsView })));
const AsmView = lazy(() => chips().then((m) => ({ default: m.AsmView })));
const TraceView = lazy(() => chips().then((m) => ({ default: m.TraceView })));
const ResultView = lazy(() => sql().then((m) => ({ default: m.ResultView })));
const hol = () => import('./HolCards');
const ReduceView = lazy(() => hol().then((m) => ({ default: m.ReduceView })));
const LambdaView = lazy(() => hol().then((m) => ({ default: m.LambdaView })));
const TypeofView = lazy(() => hol().then((m) => ({ default: m.TypeofView })));
const HolView = lazy(() => hol().then((m) => ({ default: m.HolView })));
const HolProofView = lazy(() => hol().then((m) => ({ default: m.HolProofView })));
const AnttView = lazy(() => hol().then((m) => ({ default: m.AnttView })));
const rattleCards = () => import('./RattleCards');
const PromiseView = lazy(() => rattleCards().then((m) => ({ default: m.PromiseView })));
const SpotsView = lazy(() => rattleCards().then((m) => ({ default: m.SpotsView })));
const RunsView = lazy(() => rattleCards().then((m) => ({ default: m.RunsView })));
const RattleView = lazy(() => rattleCards().then((m) => ({ default: m.RattleView })));
const SprigView = lazy(() => import('./SprigCards').then((m) => ({ default: m.SprigView })));
const StemView = lazy(() => import('./SprigCards').then((m) => ({ default: m.StemView })));
const StackView = lazy(() => import('./SprigCards').then((m) => ({ default: m.StackView })));
const BracketsView = lazy(() => import('./SprigCards').then((m) => ({ default: m.BracketsView })));
const LiveView = lazy(() => import('./SprigCards').then((m) => ({ default: m.LiveView })));
const ShareView = lazy(() => import('./SprigCards').then((m) => ({ default: m.ShareView })));
const PacketCardView = lazy(() => import('./NetCards').then((m) => ({ default: m.PacketCardView })));
const ForwardView = lazy(() => import('./NetCards').then((m) => ({ default: m.ForwardView })));
const RoundsView = lazy(() => import('./NetCards').then((m) => ({ default: m.RoundsView })));
const TalkCardView = lazy(() => import('./NetCards').then((m) => ({ default: m.TalkCardView })));
const MishapView = lazy(() => import('./NetCards').then((m) => ({ default: m.MishapView })));
const ProtocolView = lazy(() => import('./NetCards').then((m) => ({ default: m.ProtocolView })));
const WindowView = lazy(() => import('./NetCards').then((m) => ({ default: m.WindowView })));
const CrackView = lazy(() => import('./SecCards').then((m) => ({ default: m.CrackView })));
const FillView = lazy(() => import('./SecCards').then((m) => ({ default: m.FillView })));
const IntruderView = lazy(() => import('./SecCards').then((m) => ({ default: m.IntruderView })));
const SecureView = lazy(() => import('./SecCards').then((m) => ({ default: m.SecureView })));
const WallView = lazy(() => import('./SecCards').then((m) => ({ default: m.WallView })));
const DefendView = lazy(() => import('./SecCards').then((m) => ({ default: m.DefendView })));
const HeapCardView = lazy(() => import('./SprigCards').then((m) => ({ default: m.HeapCardView })));
const osCards = () => import('./OsCards');
const CView = lazy(() => osCards().then((m) => ({ default: m.CView })));
const CoutView = lazy(() => osCards().then((m) => ({ default: m.CoutView })));
const ScheduleView = lazy(() => osCards().then((m) => ({ default: m.ScheduleView })));
const TranslateView = lazy(() => osCards().then((m) => ({ default: m.TranslateView })));
const EvictView = lazy(() => osCards().then((m) => ({ default: m.EvictView })));
const RaceView = lazy(() => osCards().then((m) => ({ default: m.RaceView })));
const SyncView = lazy(() => osCards().then((m) => ({ default: m.SyncView })));
const DiskCardView = lazy(() => osCards().then((m) => ({ default: m.DiskCardView })));
const prob = () => import('./ProbCards');
const TapView = lazy(() => import('./AlgorithmCards').then((m) => ({ default: m.TapView })));
const GrowthView = lazy(() => import('./AlgorithmCards').then((m) => ({ default: m.GrowthView })));
const NumberView = lazy(() => prob().then((m) => ({ default: m.NumberView })));
const ChancesView = lazy(() => prob().then((m) => ({ default: m.ChancesView })));
const NetworkView = lazy(() => prob().then((m) => ({ default: m.NetworkView })));
const IndependentView = lazy(() => prob().then((m) => ({ default: m.IndependentView })));
const ModelView = lazy(() => prob().then((m) => ({ default: m.ModelView })));
const PredictView = lazy(() => prolog().then((m) => ({ default: m.PredictView })));

/** Kinds whose answer is revealed by a button and rated by the learner. */
export const isRecall = (card: CardDef): boolean => card.kind === 'basic' || (card.kind === 'word' && card.ask === 'meaning');

/** What the learner may rate once a card is answered. A wrong answer allows only Again. */
export interface Outcome {
  allowed: Rating[];
}

export const RIGHT: Outcome = { allowed: [2, 3, 4] };
export const WRONG: Outcome = { allowed: [1] };
export const SELF: Outcome = { allowed: [1, 2, 3, 4] };

interface Props {
  card: CardDef;
  isNew: boolean;
  /** Set once answered; the card then shows its feedback. */
  outcome: Outcome | null;
  onAnswer: (o: Outcome) => void;
}

/** One card in a study session, whatever its kind. */
export function CardView(props: Props) {
  const { card } = props;
  return (
    <article className={`card kind-${card.kind}`} aria-live="polite">
      {props.isNew && <p className="tag">New</p>}
      {card.kicker && <p className="tag about">{card.kicker}</p>}
      <Body {...props} />
      {props.outcome && card.notes && <p className="notes"><Rich text={card.notes} /></p>}
    </article>
  );
}

function Body(props: Props) {
  const { card } = props;
  switch (card.kind) {
    case 'basic':
      return (
        <>
          <p className="front" data-testid="card-front"><Rich text={card.front} /></p>
          {props.outcome && (
            <>
              <hr />
              <p className="back" data-testid="card-back"><Rich text={card.back} /></p>
            </>
          )}
        </>
      );
    case 'choice':
      return <Choice {...props} card={card} />;
    case 'tfl':
      return <Tfl {...props} card={card} />;
    case 'rule':
      return <RuleName {...props} card={card} />;
    case 'symbolize':
      return <Symbolize {...props} card={card} />;
    case 'truthtable':
      return <TableCard {...props} card={card} />;
    case 'fixproof':
      return <FixProof {...props} card={card} />;
    case 'proof':
      return <Proof {...props} card={card} />;
    case 'task':
      return (
        <Suspense fallback={<p className="muted">Loading the sandbox…</p>}>
          <TaskView card={card} outcome={props.outcome} onAnswer={props.onAnswer} />
        </Suspense>
      );
    case 'evaluate':
      return (
        <Suspense fallback={null}>
          <EvaluateView card={card} outcome={props.outcome} onAnswer={props.onAnswer} />
        </Suspense>
      );
    case 'countermodel':
      return (
        <Suspense fallback={null}>
          <CounterModelView card={card} outcome={props.outcome} onAnswer={props.onAnswer} />
        </Suspense>
      );
    case 'word':
      return <Suspense fallback={null}><WordView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
    case 'places':
      return <Suspense fallback={null}><PlacesView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
    case 'listen':
      return <Suspense fallback={null}><ListenView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
    case 'say':
      return <Suspense fallback={null}><SayView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
    case 'update':
      return <Suspense fallback={null}><UpdateView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
    case 'program':
      return <Suspense fallback={null}><ProgramView {...props} card={card} /></Suspense>;
    case 'query':
      return <Suspense fallback={null}><QueryView {...props} card={card} /></Suspense>;
    case 'predict':
      return <Suspense fallback={null}><PredictView {...props} card={card} /></Suspense>;
    case 'code':
      return <Suspense fallback={null}><CodeView {...props} card={card} /></Suspense>;
    case 'page':
      return <Suspense fallback={null}><PageView {...props} card={card} /></Suspense>;
    case 'output':
      return <Suspense fallback={null}><OutputView {...props} card={card} /></Suspense>;
    case 'arrange':
      return <Suspense fallback={null}><ArrangeView {...props} card={card} /></Suspense>;
    case 'tap':
      return <Suspense fallback={null}><TapView {...props} card={card} /></Suspense>;
    case 'growth':
      return <Suspense fallback={null}><GrowthView {...props} card={card} /></Suspense>;
    case 'sql':
      return <Suspense fallback={null}><SqlView {...props} card={card} /></Suspense>;
    case 'rows':
      return <Suspense fallback={null}><RowsView {...props} card={card} /></Suspense>;
    case 'result':
      return <Suspense fallback={null}><ResultView {...props} card={card} /></Suspense>;
    case 'chip':
      return <Suspense fallback={null}><ChipView {...props} card={card} /></Suspense>;
    case 'wires':
      return <Suspense fallback={null}><WiresView {...props} card={card} /></Suspense>;
    case 'bits':
      return <Suspense fallback={null}><BitsView {...props} card={card} /></Suspense>;
    case 'asm':
      return <Suspense fallback={null}><AsmView {...props} card={card} /></Suspense>;
    case 'trace':
      return <Suspense fallback={null}><TraceView {...props} card={card} /></Suspense>;
    case 'language':
      return <Suspense fallback={null}><LanguageView {...props} card={card} /></Suspense>;
    case 'walk':
      return <Suspense fallback={null}><WalkView {...props} card={card} /></Suspense>;
    case 'belongs':
      return <Suspense fallback={null}><BelongsView {...props} card={card} /></Suspense>;
    case 'derive':
      return <Suspense fallback={null}><DeriveView {...props} card={card} /></Suspense>;
    case 'example':
      return <Suspense fallback={null}><ExampleView {...props} card={card} /></Suspense>;
    case 'pump':
      return <Suspense fallback={null}><PumpView {...props} card={card} /></Suspense>;
    case 'set':
      return <Suspense fallback={null}><SetView {...props} card={card} /></Suspense>;
    case 'build':
      return <Suspense fallback={null}><BuildView {...props} card={card} /></Suspense>;
    case 'express':
      return <Suspense fallback={null}><ExpressView {...props} card={card} /></Suspense>;
    case 'resolve':
      return <Suspense fallback={null}><ResolveView {...props} card={card} /></Suspense>;
    case 'steps':
      return <Suspense fallback={null}><StepsView {...props} card={card} /></Suspense>;
    case 'worlds':
      return <Suspense fallback={null}><WorldsCardView {...props} card={card} /></Suspense>;
    case 'kripke':
      return <Suspense fallback={null}><KripkeView {...props} card={card} /></Suspense>;
    case 'tree':
      return <Suspense fallback={null}><TreeCardView {...props} card={card} /></Suspense>;
    case 'values':
      return <Suspense fallback={null}><ValuesView {...props} card={card} /></Suspense>;
    case 'reduce':
      return <Suspense fallback={null}><ReduceView {...props} card={card} /></Suspense>;
    case 'lambda':
      return <Suspense fallback={null}><LambdaView {...props} card={card} /></Suspense>;
    case 'typeof':
      return <Suspense fallback={null}><TypeofView {...props} card={card} /></Suspense>;
    case 'hol':
      return <Suspense fallback={null}><HolView {...props} card={card} /></Suspense>;
    case 'holproof':
      return <Suspense fallback={null}><HolProofView {...props} card={card} /></Suspense>;
    case 'antt':
      return <Suspense fallback={null}><AnttView {...props} card={card} /></Suspense>;
    case 'c':
      return <Suspense fallback={null}><CView {...props} card={card} /></Suspense>;
    case 'cout':
      return <Suspense fallback={null}><CoutView {...props} card={card} /></Suspense>;
    case 'schedule':
      return <Suspense fallback={null}><ScheduleView {...props} card={card} /></Suspense>;
    case 'translate':
      return <Suspense fallback={null}><TranslateView {...props} card={card} /></Suspense>;
    case 'evict':
      return <Suspense fallback={null}><EvictView {...props} card={card} /></Suspense>;
    case 'race':
      return <Suspense fallback={null}><RaceView {...props} card={card} /></Suspense>;
    case 'sync':
      return <Suspense fallback={null}><SyncView {...props} card={card} /></Suspense>;
    case 'disk':
      return <Suspense fallback={null}><DiskCardView {...props} card={card} /></Suspense>;
    case 'promise':
      return <Suspense fallback={null}><PromiseView {...props} card={card} /></Suspense>;
    case 'spots':
      return <Suspense fallback={null}><SpotsView {...props} card={card} /></Suspense>;
    case 'runs':
      return <Suspense fallback={null}><RunsView {...props} card={card} /></Suspense>;
    case 'rattle':
      return <Suspense fallback={null}><RattleView {...props} card={card} /></Suspense>;
    case 'sprig':
      return <Suspense fallback={null}><SprigView {...props} card={card} /></Suspense>;
    case 'stem':
      return <Suspense fallback={null}><StemView {...props} card={card} /></Suspense>;
    case 'stack':
      return <Suspense fallback={null}><StackView {...props} card={card} /></Suspense>;
    case 'brackets':
      return <Suspense fallback={null}><BracketsView {...props} card={card} /></Suspense>;
    case 'live':
      return <Suspense fallback={null}><LiveView {...props} card={card} /></Suspense>;
    case 'share':
      return <Suspense fallback={null}><ShareView {...props} card={card} /></Suspense>;
    case 'heap':
      return <Suspense fallback={null}><HeapCardView {...props} card={card} /></Suspense>;
    case 'packet':
      return <Suspense fallback={null}><PacketCardView {...props} card={card} /></Suspense>;
    case 'forward':
      return <Suspense fallback={null}><ForwardView {...props} card={card} /></Suspense>;
    case 'rounds':
      return <Suspense fallback={null}><RoundsView {...props} card={card} /></Suspense>;
    case 'talk':
      return <Suspense fallback={null}><TalkCardView {...props} card={card} /></Suspense>;
    case 'mishap':
      return <Suspense fallback={null}><MishapView {...props} card={card} /></Suspense>;
    case 'protocol':
      return <Suspense fallback={null}><ProtocolView {...props} card={card} /></Suspense>;
    case 'window':
      return <Suspense fallback={null}><WindowView {...props} card={card} /></Suspense>;
    case 'crack':
      return <Suspense fallback={null}><CrackView {...props} card={card} /></Suspense>;
    case 'fill':
      return <Suspense fallback={null}><FillView {...props} card={card} /></Suspense>;
    case 'intruder':
      return <Suspense fallback={null}><IntruderView {...props} card={card} /></Suspense>;
    case 'secure':
      return <Suspense fallback={null}><SecureView {...props} card={card} /></Suspense>;
    case 'wall':
      return <Suspense fallback={null}><WallView {...props} card={card} /></Suspense>;
    case 'defend':
      return <Suspense fallback={null}><DefendView {...props} card={card} /></Suspense>;
    case 'number':
      return <Suspense fallback={null}><NumberView {...props} card={card} /></Suspense>;
    case 'chances':
      return <Suspense fallback={null}><ChancesView {...props} card={card} /></Suspense>;
    case 'network':
      return <Suspense fallback={null}><NetworkView {...props} card={card} /></Suspense>;
    case 'independent':
      return <Suspense fallback={null}><IndependentView {...props} card={card} /></Suspense>;
    case 'model':
      return <Suspense fallback={null}><ModelView {...props} card={card} /></Suspense>;
    case 'write':
    case 'think':
      return <Suspense fallback={null}><WriteView card={card} outcome={props.outcome} onAnswer={props.onAnswer} /></Suspense>;
  }
}

// ---------- multiple choice (choice, tfl, rule) ----------

export function Options({ options, answer, picked, onPick }: { options: string[]; answer: number; picked: number | null; onPick: (i: number) => void }) {
  return (
    <div className="options" role="group" aria-label="Choices">
      {options.map((o, i) => {
        const state = picked === null ? '' : i === answer ? ' right' : i === picked ? ' wrong' : ' dim';
        return (
          <button key={i} type="button" className={`option${state}`} disabled={picked !== null} onClick={() => onPick(i)}>
            <Rich text={o} />
          </button>
        );
      })}
    </div>
  );
}

export function Verdict({ right, children }: { right: boolean; children?: React.ReactNode }) {
  return (
    <div className={`feedback ${right ? 'right' : 'wrong'}`} role="status" data-testid="feedback">
      <p className="verdict-line">{right ? 'Right.' : 'Not quite.'}</p>
      {children}
    </div>
  );
}

function Choice({ card, outcome, onAnswer }: Props & { card: ChoiceCard }) {
  const [picked, setPicked] = useState<number | null>(null);
  const showLines = useMemo(() => (card.show && card.show.every((s) => s.trim().startsWith('|')) ? parseBarProof(card.show) : null), [card.show]);
  return (
    <>
      <p className="front" data-testid="card-front"><Rich text={card.prompt} /></p>
      {showLines && <ProofView lines={showLines} />}
      {card.show && !showLines && card.show.map((s, i) => <p key={i} className="math big">{s}</p>)}
      <Options
        options={card.choices}
        answer={card.answer}
        picked={picked}
        onPick={(i) => {
          setPicked(i);
          onAnswer(i === card.answer ? RIGHT : WRONG);
        }}
      />
      {outcome && picked !== null && (
        <Verdict right={picked === card.answer}>{card.explain && <p><Rich text={card.explain} /></p>}</Verdict>
      )}
    </>
  );
}

function Tfl({ card, outcome, onAnswer }: Props & { card: TflCard }) {
  const q = useMemo(() => tflQuestion(card), [card]);
  const [picked, setPicked] = useState<number | null>(null);
  const why = (() => {
    if (!q.row) {
      switch (card.ask) {
        case 'classify': return q.answer === 0 ? 'It is true on every row.' : q.answer === 1 ? 'It is false on every row.' : null;
        case 'valid': return 'No row makes every premise true and the conclusion false.';
        case 'equivalent': return 'They match on every row.';
        case 'consistent': return 'No row makes them all true.';
      }
    }
    const r = describeRow(q.row);
    switch (card.ask) {
      case 'classify': return `It is false when ${r}.`;
      case 'valid': return `When ${r}, every premise is true and the conclusion false.`;
      case 'equivalent': return `They differ when ${r}.`;
      case 'consistent': return `All are true together when ${r}.`;
    }
  })();
  return (
    <>
      <p className="front" data-testid="card-front">{q.question}</p>
      <Options
        options={q.options}
        answer={q.answer}
        picked={picked}
        onPick={(i) => {
          setPicked(i);
          onAnswer(i === q.answer ? RIGHT : WRONG);
        }}
      />
      {outcome && picked !== null && (
        <Verdict right={picked === q.answer}>
          <p>{q.options[q.answer]}.{why ? ` ${why}` : ''}</p>
        </Verdict>
      )}
    </>
  );
}

function RuleName({ card, outcome, onAnswer }: Props & { card: RuleCard }) {
  const q = useMemo(() => ruleQuestion(card), [card]);
  const [picked, setPicked] = useState<number | null>(null);
  const answer = q.choices.indexOf(q.rule);
  return (
    <>
      <p className="front" data-testid="card-front">Which rule justifies line {card.line}?</p>
      <ProofView lines={q.lines} mark={{ line: card.line - 1, tone: 'focus' }} hideRule={outcome ? undefined : card.line - 1} />
      <Options
        options={q.choices}
        answer={answer}
        picked={picked}
        onPick={(i) => {
          setPicked(i);
          onAnswer(i === answer ? RIGHT : WRONG);
        }}
      />
      {outcome && picked !== null && <Verdict right={picked === answer}><p>Line {card.line} is {q.lines[card.line - 1].rule}.</p></Verdict>}
    </>
  );
}

// ---------- symbolize ----------

function Symbolize({ card, outcome, onAnswer }: Props & { card: SymbolizeCard }) {
  const [value, setValue] = useState('');
  const [grade, setGrade] = useState<SymbolizeGrade | null>(null);
  const check = () => {
    const g = gradeSymbolize(card, value);
    setGrade(g);
    if (g.kind === 'right') onAnswer(RIGHT);
    else if (g.kind === 'wrong') onAnswer(WRONG);
  };
  const tongue = symbolizeTongue(card);
  const arities = useMemo(() => signatureOf([parse(card.answer, tongue)]).preds, [card.answer, tongue]);
  return (
    <KeyboardProvider>
      <p className="front" data-testid="card-front"><Rich text={card.prompt} /></p>
      <dl className="key">
        {card.domain && <div><dt>domain</dt><dd><Rich text={card.domain} /></dd></div>}
        {Object.entries(card.key).map(([k, v]) => (
          <div key={k}><dt className="math">{k}</dt><dd><Rich text={v} /></dd></div>
        ))}
      </dl>
      <div className="answer-row">
        <LogicInput mode={modeFor(tongue)} label="Your formula" value={value} onChange={(v) => { setValue(v); if (grade?.kind === 'unreadable') setGrade(null); }} testId="symbolize-input" />
        {!outcome && <button type="button" className="primary" onClick={check}>Check</button>}
      </div>
      {grade?.kind === 'unreadable' && <p className="error small" role="alert">{grade.message}</p>}
      {grade?.kind === 'right' && <Verdict right>{print(parse(value, tongue)) !== print(parse(card.answer, tongue)) && <p>The book's version: <span className="math">{print(parse(card.answer, tongue))}</span></p>}{card.explain && <p><Rich text={card.explain} /></p>}</Verdict>}
      {grade?.kind === 'wrong' && (
        <Verdict right={false}>
          <p>A right answer: <span className="math">{print(parse(grade.answer, tongue))}</span></p>
          <p className="small">
            {grade.why}
            {grade.worlds ? ':' : grade.row ? ` when ${describeRow(grade.row)}.` : ' in this interpretation: '}
            {grade.model && describeModel(grade.model, arities).join('; ')}
          </p>
          {grade.worlds && <Suspense fallback={null}><AnyWorlds def={grade.worlds.def} on={[grade.worlds.at]} /></Suspense>}
          {card.explain && <p><Rich text={card.explain} /></p>}
        </Verdict>
      )}
    </KeyboardProvider>
  );
}

// ---------- truth table ----------

type Cell = boolean | null;

function TableCard({ card, outcome, onAnswer }: Props & { card: TruthTableCard }) {
  const f = useMemo(() => parse(card.formula), [card.formula]);
  const letters = useMemo(() => lettersOf([f]), [f]);
  const rows = useMemo(() => valuations(letters), [letters]);
  const allCols = useMemo(() => connectiveColumns(f), [f]);
  const main = mainColumn(f);
  // With "main", only the main connective's column is asked (a bare letter has no connective column).
  const asked = card.columns === 'main' || allCols.length === 0 ? [main] : allCols.map((_, k) => k);
  const [cells, setCells] = useState<Cell[][]>(() => rows.map(() => asked.map(() => null)));
  const truth = (r: number, k: number) => (asked[k] === -1 ? evalTFL(f, rows[r]) : evalTFL(allCols[asked[k]].sub, rows[r]));
  const wrong = outcome ? cells.map((row, r) => row.map((c, k) => c !== truth(r, k))) : null;
  const cycle = (r: number, k: number) => {
    if (outcome) return;
    setCells((cs) => cs.map((row, i) => (i !== r ? row : row.map((c, j) => (j !== k ? c : c === null ? true : c ? false : null)))));
  };
  const filled = cells.every((row) => row.every((c) => c !== null));
  const nWrong = wrong ? wrong.flat().filter(Boolean).length : 0;
  return (
    <>
      <p className="front" data-testid="card-front">
        Complete the truth table for <span className="math">{print(f)}</span>
        {card.columns === 'main' && allCols.length > 1 ? ' (the main connective’s column only)' : ''}.
      </p>
      <p className="muted small">Tap a cell to cycle T, F, blank.</p>
      <div className="table-wrap">
        <table className="truth fill" data-testid="fill-table">
          <thead>
            <tr>
              {letters.map((l) => <th key={l}>{l}</th>)}
              {asked.map((k, j) => <th key={j} className={k === main ? 'main' : ''}>{k === -1 ? print(f) : allCols[k].label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((v, r) => (
              <tr key={r}>
                {letters.map((l) => <td key={l} className="letter">{v.get(l) ? 'T' : 'F'}</td>)}
                {asked.map((_, k) => (
                  <td key={k} className={wrong?.[r][k] ? 'cell-wrong' : outcome ? 'cell-right' : ''}>
                    <button type="button" className="cell" aria-label={`Row ${r + 1}, column ${k + 1}`} onClick={() => cycle(r, k)}>
                      {outcome && wrong?.[r][k] ? (truth(r, k) ? 'T' : 'F') : cells[r][k] === null ? '' : cells[r][k] ? 'T' : 'F'}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!outcome && (
        <div className="actions">
          <button type="button" className="primary" disabled={!filled} onClick={() => onAnswer(cells.every((row, r) => row.every((c, k) => c === truth(r, k))) ? RIGHT : WRONG)}>
            Check table
          </button>
        </div>
      )}
      {outcome && <Verdict right={nWrong === 0}>{nWrong > 0 && <p>{nWrong === 1 ? '1 cell was wrong; it now shows the right value, marked.' : `${nWrong} cells were wrong; they now show the right values, marked.`}</p>}</Verdict>}
    </>
  );
}

// ---------- find the mistake ----------

function FixProof({ card, outcome, onAnswer }: Props & { card: FixProofCard }) {
  const a = useMemo(() => fixProofAnswer(card), [card]);
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <>
      <p className="front" data-testid="card-front">{card.rules === 'int' ? 'In intuitionistic logic, one' : /^(K|T|S4|S5)$/.test(card.rules ?? '') ? `With the rules of ${card.rules}, one` : 'One'} line of this proof is wrong. Tap it.</p>
      <ProofView
        lines={a.lines}
        onPick={outcome ? undefined : (i) => {
          setPicked(i);
          onAnswer(i === a.wrong ? RIGHT : WRONG);
        }}
        mark={picked === null ? undefined : { line: a.wrong, tone: 'bad' }}
      />
      {outcome && picked !== null && (
        <Verdict right={picked === a.wrong}>
          <p>Line {a.wrong + 1}: <Rich text={card.explain} /></p>
          <p className="muted small">The checker says: {a.message}</p>
        </Verdict>
      )}
    </>
  );
}

// ---------- write a proof ----------

function Proof({ card, outcome, onAnswer }: Props & { card: ProofCard }) {
  const problem = useMemo(() => proofProblem(card), [card]);
  const [lines, setLines] = useState(() => startingLines(card));
  const [failed, setFailed] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const rules = allowedRules(card.rules);
  return (
    <KeyboardProvider>
      <p className="front" data-testid="card-front">
        Prove: {card.premises.length ? `${card.premises.map((p) => print(parse(p, proofTongue(card)))).join(', ')} ` : ''}⊢ {print(problem.conclusion)}
      </p>
      <p className="muted small">
        {/^(K|T|S4|S5)$/.test(card.rules) ? `The rules of ${card.rules}${{ K: ' (□I, □E, Def◇, MC)', T: ' (those of K, and RT)', S4: ' (those of T, and R4)', S5: ' (those of S4, and R5)' }[card.rules as 'K']}, besides the ones you know.` : card.rules === 'int' ? 'Intuitionistic logic: without IP, DNE, LEM, DeM and CQ.' : card.rules === 'tfl-basic' ? 'Basic rules only (no DS, MT, DNE, LEM or DeM).' : card.rules === 'tfl' ? 'Basic and derived TFL rules.' : 'Any rule.'}
      </p>
      {!gaveUp && (
        <ProofEditor
          lines={lines}
          onChange={setLines}
          problem={problem}
          allowed={rules}
          tongue={proofTongue(card)}
          locked={outcome !== null}
          onCheck={(res) => {
            if (outcome) return;
            if (res.complete) onAnswer(failed === 0 ? RIGHT : { allowed: [1, 2] });
            else setFailed((n) => n + 1);
          }}
        />
      )}
      {!outcome && (
        <div className="actions">
          {card.hint && !showHint && <button type="button" className="link" onClick={() => setShowHint(true)}>Hint</button>}
          <button type="button" className="link" onClick={() => { setGaveUp(true); onAnswer(WRONG); }}>Show a solution</button>
        </div>
      )}
      {showHint && card.hint && <p className="hint"><Rich text={card.hint} /></p>}
      {outcome && (
        <Verdict right={!gaveUp && failed === 0}>
          {gaveUp ? <p>Here is one solution:</p> : failed > 0 ? <p>Done, after {failed} {failed === 1 ? 'check' : 'checks'} that found a mistake.</p> : <p>Proof complete.</p>}
          {gaveUp && <ProofView lines={parseBarProof(card.solution)} />}
        </Verdict>
      )}
    </KeyboardProvider>
  );
}
