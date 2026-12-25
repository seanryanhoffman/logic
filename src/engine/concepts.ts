import type { CourseDef } from './types';

// The concept map: what each course teaches, idea by idea, and how the ideas connect.
// Concepts live in content/<course>/concepts.json and subjects in content/subjects.json.

export interface ConceptDef {
  /** "<course>/<name>" */
  id: string;
  title: string;
  summary: string;
  /** The decks of this course that teach it. */
  decks: string[];
  /** Concepts to have first, from any course. "Used by" is this link read backwards. */
  needs?: string[];
  /** The same idea under another name, in this course or another. Read both ways. */
  same?: string[];
}

export interface SubjectDef {
  /** The course id it has, or will have once built. */
  id: string;
  /** Its number in the course sequence. */
  n: string;
  title: string;
  needs?: string[];
  why?: string;
}

export type ConceptStatus = 'new' | 'learning' | 'known';

/** A concept counts as known once this share of its cards is solid. */
export const KNOWN_SHARE = 0.8;

export interface ConceptNode extends ConceptDef {
  course: string;
  unit?: number;
  needs: string[];
  usedBy: string[];
  same: string[];
  cardIds: string[];
}

export interface ConceptGraph {
  nodes: Map<string, ConceptNode>;
  byCourse: Map<string, ConceptNode[]>;
}

const courseOf = (id: string) => id.split('/')[0];

export function buildGraph(courses: readonly CourseDef[], concepts: readonly ConceptDef[]): ConceptGraph {
  const nodes = new Map<string, ConceptNode>();
  const byCourse = new Map<string, ConceptNode[]>();
  for (const course of courses) {
    const list: ConceptNode[] = [];
    for (const c of concepts.filter((x) => courseOf(x.id) === course.id)) {
      const decks = course.decks.filter((d) => c.decks.includes(d.id));
      const node: ConceptNode = {
        ...c,
        course: course.id,
        unit: decks[0]?.unit,
        needs: [...(c.needs ?? [])],
        usedBy: [],
        same: [...(c.same ?? [])],
        cardIds: decks.flatMap((d) => d.cards.map((k) => k.id)),
      };
      nodes.set(c.id, node);
      list.push(node);
    }
    byCourse.set(course.id, list);
  }
  for (const n of nodes.values()) {
    for (const id of n.needs) nodes.get(id)?.usedBy.push(n.id);
    for (const id of n.same) {
      const other = nodes.get(id);
      if (other && !other.same.includes(n.id)) other.same.push(n.id);
    }
  }
  return { nodes, byCourse };
}

export function conceptStatus(node: ConceptNode, started: (cardId: string) => boolean, solid: (cardId: string) => boolean): ConceptStatus {
  if (!node.cardIds.some(started)) return 'new';
  return node.cardIds.filter(solid).length >= KNOWN_SHARE * node.cardIds.length ? 'known' : 'learning';
}

/** Where the learner is in a course: the first concept, in lesson order, with cards not started yet. */
export function currentConcept(nodes: readonly ConceptNode[], started: (cardId: string) => boolean): ConceptNode | undefined {
  return nodes.find((n) => n.cardIds.some((id) => !started(id)));
}

/** Checks the map against the courses: every link resolves, and nothing taught is missing from it. */
export function validateConcepts(courses: readonly CourseDef[], concepts: readonly ConceptDef[], subjects: readonly SubjectDef[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const position = new Map<string, number>();
  for (const c of concepts) {
    const where = `concept ${c.id}`;
    if (ids.has(c.id)) errors.push(`${where}: duplicate id`);
    ids.add(c.id);
    if (!c.title?.trim()) errors.push(`${where}: missing title`);
    if (!c.summary?.trim()) errors.push(`${where}: missing summary`);
    const course = courseById.get(courseOf(c.id));
    if (!course) {
      errors.push(`${where}: there is no course "${courseOf(c.id)}"`);
      continue;
    }
    if (!c.decks?.length) errors.push(`${where}: no lesson teaches it`);
    for (const d of c.decks ?? []) if (!course.decks.some((x) => x.id === d)) errors.push(`${where}: lesson "${d}" doesn't exist`);
    position.set(c.id, course.decks.findIndex((d) => c.decks?.includes(d.id)));
  }
  for (const c of concepts) {
    for (const kind of ['needs', 'same'] as const) {
      for (const to of c[kind] ?? []) {
        if (!ids.has(to)) errors.push(`concept ${c.id}: ${kind} "${to}", which doesn't exist`);
        else if (to === c.id) errors.push(`concept ${c.id}: ${kind} itself`);
        // Within a course, lesson order must respect the links. That also rules out loops there.
        else if (kind === 'needs' && courseOf(to) === courseOf(c.id) && position.get(to)! >= position.get(c.id)!) errors.push(`concept ${c.id}: needs "${to}", which is taught later`);
      }
    }
  }
  errors.push(...loops(concepts, 'concept'), ...loops(subjects, 'subject'));
  for (const course of courses) {
    const taught = new Set(concepts.filter((c) => courseOf(c.id) === course.id).flatMap((c) => c.decks ?? []));
    for (const d of course.decks) if (!taught.has(d.id)) errors.push(`course ${course.id}: deck "${d.id}" isn't on the concept map`);
  }
  const subjectIds = new Set<string>();
  for (const s of subjects) {
    if (subjectIds.has(s.id)) errors.push(`subject ${s.id}: duplicate id`);
    subjectIds.add(s.id);
  }
  for (const s of subjects) for (const to of s.needs ?? []) if (!subjectIds.has(to)) errors.push(`subject ${s.id}: needs "${to}", which doesn't exist`);
  for (const course of courses) if (course.order > 0 && !subjectIds.has(course.id)) errors.push(`course ${course.id}: isn't in the subject list`);
  return errors;
}

function loops(items: readonly { id: string; needs?: string[] }[], what: string): string[] {
  const needs = new Map(items.map((x) => [x.id, x.needs ?? []]));
  const state = new Map<string, 'open' | 'done'>();
  const errors: string[] = [];
  const visit = (id: string) => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'open') {
      errors.push(`${what} ${id}: its needs lead back to itself`);
      return;
    }
    state.set(id, 'open');
    for (const to of needs.get(id) ?? []) visit(to);
    state.set(id, 'done');
  };
  for (const x of items) visit(x.id);
  return errors;
}
