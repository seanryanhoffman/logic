import { useMemo, useState } from 'react';
import { CONCEPTS, SUBJECTS } from '../../content';
import { buildGraph, conceptStatus, currentConcept, type ConceptNode, type SubjectDef } from '../../engine/concepts';
import { isSolid } from '../../engine/progress';
import { skippedCards } from '../../engine/units';
import type { CourseDef, DeckDef } from '../../engine/types';
import type { AppData } from '../App';
import { LessonView } from '../study/LessonView';
import { GraphView, STATUS_TEXT, type GraphNode } from './GraphView';

const ALL = 'all';

/** Every idea the courses teach and how they connect, coloured by what you know. */
export function MapScreen({ data, courses }: { data: AppData; courses: CourseDef[] }) {
  const graph = useMemo(() => buildGraph(courses, CONCEPTS), [courses]);
  // A unit skipped after passing its check counts as known.
  const skipped = useMemo(() => skippedCards(courses, data.records, (id) => data.states.has(id)), [courses, data]);
  const started = (id: string) => data.states.has(id) || skipped.has(id);
  const solid = (id: string) => {
    const s = data.states.get(id);
    return s ? isSolid(s) : skipped.has(id);
  };
  const main = courses.filter((c) => c.order > 0 && c.lane !== 'side');
  const current = main.find((c) => currentConcept(graph.byCourse.get(c.id)!, started)) ?? main[0];

  const [view, setView] = useState<string>(current?.id ?? ALL);
  const [selected, setSelected] = useState<string | null>(null);
  const [lesson, setLesson] = useState<{ course: CourseDef; deck: DeckDef } | null>(null);

  if (lesson) {
    return (
      <main className="page">
        <button className="link" onClick={() => setLesson(null)}>← Map</button>
        <LessonView deck={lesson.deck} unitTitle={lesson.course.units?.find((u) => u.n === lesson.deck.unit)?.title} />
      </main>
    );
  }

  const show = (v: string, id: string | null = null) => {
    setView(v);
    setSelected(id);
  };
  const course = courses.find((c) => c.id === view);
  const concept = selected ? graph.nodes.get(selected) : undefined;
  const subject = view === ALL ? SUBJECTS.find((s) => s.id === selected) : undefined;
  const rows = course ? conceptRows(course, graph.byCourse.get(course.id)!, started, solid) : subjectRows(courses, current?.id, started, solid);

  return (
    <main className="page wide">
      <h1>Map</h1>
      <p className="lede">How the ideas connect. Tap one to see what it needs, what uses it, and the lesson that teaches it.</p>
      <div className="chips map-views" role="group" aria-label="Show">
        <button type="button" className={`chip${view === ALL ? ' on' : ''}`} aria-pressed={view === ALL} onClick={() => show(ALL)}>All subjects</button>
        {courses.map((c) => (
          <button key={c.id} type="button" className={`chip${view === c.id ? ' on' : ''}`} aria-pressed={view === c.id} onClick={() => show(c.id)}>{c.title}</button>
        ))}
      </div>
      <p className="map-key muted small">
        <span className="dot known" /> known <span className="dot learning" /> learning <span className="dot new" /> not started
        {view === ALL && <> <span className="dot planned" /> not built yet</>}
      </p>
      <GraphView key={view} rows={rows} selected={selected} onSelect={(id) => setSelected(id === selected ? null : id)} />
      {concept && course && (
        <ConceptPanel
          node={concept}
          nodes={graph.nodes}
          courses={courses}
          status={STATUS_TEXT[conceptStatus(concept, started, solid)]}
          count={`${concept.cardIds.filter(started).length} of ${concept.cardIds.length} cards started, ${concept.cardIds.filter(solid).length} solid`}
          onGo={(n) => show(n.course, n.id)}
          onRead={(deck) => setLesson({ course, deck })}
          onClose={() => setSelected(null)}
        />
      )}
      {subject && <SubjectPanel subject={subject} built={courses.some((c) => c.id === subject.id)} onGo={(id) => setSelected(id)} onOpen={() => show(subject.id)} onClose={() => setSelected(null)} />}
    </main>
  );
}

type Has = (cardId: string) => boolean;

function conceptRows(course: CourseDef, nodes: ConceptNode[], started: Has, solid: Has) {
  const here = currentConcept(nodes, started)?.id;
  const node = (n: ConceptNode): GraphNode => ({ id: n.id, title: n.title, status: conceptStatus(n, started, solid), needs: n.needs, here: n.id === here });
  if (!course.units?.length) return [{ nodes: nodes.map(node) }];
  return course.units
    .map((u) => ({ label: `Unit ${u.n}: ${u.title}`, nodes: nodes.filter((n) => n.unit === u.n).map(node) }))
    .filter((r) => r.nodes.length);
}

/** Subjects in rows: each sits below everything it needs. */
function subjectRows(courses: CourseDef[], here: string | undefined, started: Has, solid: Has) {
  const byId = new Map(SUBJECTS.map((s) => [s.id, s]));
  const depth = new Map<string, number>();
  const depthOf = (s: SubjectDef): number => {
    if (!depth.has(s.id)) depth.set(s.id, Math.max(-1, ...(s.needs ?? []).map((id) => depthOf(byId.get(id)!))) + 1);
    return depth.get(s.id)!;
  };
  const rows: { nodes: GraphNode[] }[] = [];
  for (const s of SUBJECTS) {
    const course = courses.find((c) => c.id === s.id);
    const ids = course?.decks.flatMap((d) => d.cards.map((k) => k.id)) ?? [];
    const status: GraphNode['status'] = !course ? 'planned' : !ids.some(started) ? 'new' : ids.every(solid) ? 'known' : 'learning';
    (rows[depthOf(s)] ??= { nodes: [] }).nodes.push({ id: s.id, title: `${s.n}. ${s.title}`, status, needs: s.needs ?? [], here: s.id === here });
  }
  return rows;
}

function Links({ label, items, onGo }: { label: string; items: { id: string; title: string; from?: string }[]; onGo: (id: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="map-links">
      <span className="mb-label">{label}</span>
      <div className="chips">
        {items.map((x) => <button key={x.id} type="button" className="chip" onClick={() => onGo(x.id)}>{x.title}{x.from && <span className="muted"> ({x.from})</span>}</button>)}
      </div>
    </div>
  );
}

function ConceptPanel({ node, nodes, courses, status, count, onGo, onRead, onClose }: {
  node: ConceptNode; nodes: Map<string, ConceptNode>; courses: CourseDef[]; status: string; count: string;
  onGo: (n: ConceptNode) => void; onRead: (d: DeckDef) => void; onClose: () => void;
}) {
  const course = courses.find((c) => c.id === node.course)!;
  const items = (ids: string[]) =>
    ids.map((id) => nodes.get(id)!).map((n) => ({ id: n.id, title: n.title, from: n.course === node.course ? undefined : courses.find((c) => c.id === n.course)?.title }));
  const go = (id: string) => onGo(nodes.get(id)!);
  const decks = course.decks.filter((d) => node.decks.includes(d.id) && d.lesson?.length);
  return (
    <aside className="map-panel" aria-label={node.title} data-testid="map-panel">
      <div className="map-panel-head">
        <h2>{node.title}</h2>
        <button type="button" className="link" onClick={onClose}>Close</button>
      </div>
      <p>{node.summary}</p>
      <p className="muted small"><span data-testid="map-status">{status}</span> · {count}</p>
      <div className="map-lessons">
        {decks.map((d) => <button key={d.id} type="button" onClick={() => onRead(d)}>Read: {d.title}</button>)}
      </div>
      <Links label="Needs" items={items(node.needs)} onGo={go} />
      <Links label="Used by" items={items(node.usedBy)} onGo={go} />
      <Links label="Same idea as" items={items(node.same)} onGo={go} />
    </aside>
  );
}

function SubjectPanel({ subject, built, onGo, onOpen, onClose }: { subject: SubjectDef; built: boolean; onGo: (id: string) => void; onOpen: () => void; onClose: () => void }) {
  const item = (s: SubjectDef) => ({ id: s.id, title: s.title });
  return (
    <aside className="map-panel" aria-label={subject.title} data-testid="map-panel">
      <div className="map-panel-head">
        <h2>{subject.title}</h2>
        <button type="button" className="link" onClick={onClose}>Close</button>
      </div>
      {subject.why && <p>{subject.why}</p>}
      {built ? <div className="map-lessons"><button type="button" onClick={onOpen}>Show its concepts</button></div> : <p className="muted small">This course hasn't been built yet.</p>}
      <Links label="Builds on" items={SUBJECTS.filter((s) => subject.needs?.includes(s.id)).map(item)} onGo={onGo} />
      <Links label="Leads to" items={SUBJECTS.filter((s) => s.needs?.includes(subject.id)).map(item)} onGo={onGo} />
    </aside>
  );
}
