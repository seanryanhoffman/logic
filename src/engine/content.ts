import { CARD_KINDS, type CourseDef, type PlacedCard } from './types';

// Course content lives as JSON under content/. This checks it before anything ships.

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function validateCourses(courses: readonly unknown[]): string[] {
  const errors: string[] = [];
  const courseIds = new Set<string>();
  const cardIds = new Set<string>();
  const orders = new Set<number>();
  courses.forEach((raw, ci) => {
    const c = raw as Partial<CourseDef>;
    const where = `course ${typeof c?.id === 'string' ? c.id : `#${ci + 1}`}`;
    if (typeof c?.id !== 'string' || !ID.test(c.id)) errors.push(`${where}: id must be lowercase words joined by hyphens`);
    else if (courseIds.has(c.id)) errors.push(`${where}: duplicate course id`);
    else courseIds.add(c.id);
    if (typeof c?.title !== 'string' || !c.title.trim()) errors.push(`${where}: missing title`);
    if (typeof c?.order !== 'number') errors.push(`${where}: missing order`);
    else if (orders.has(c.order)) errors.push(`${where}: another course has order ${c.order}`);
    else orders.add(c.order);
    if (!Array.isArray(c?.decks) || c.decks.length === 0) {
      errors.push(`${where}: needs at least one deck`);
      return;
    }
    const deckIds = new Set<string>();
    c.decks.forEach((d, di) => {
      const dw = `${where}, deck ${typeof d?.id === 'string' ? d.id : `#${di + 1}`}`;
      if (typeof d?.id !== 'string' || !ID.test(d.id)) errors.push(`${dw}: bad id`);
      else if (deckIds.has(d.id)) errors.push(`${dw}: duplicate deck id`);
      else deckIds.add(d.id);
      if (typeof d?.title !== 'string' || !d.title.trim()) errors.push(`${dw}: missing title`);
      if (!Array.isArray(d?.cards) || d.cards.length === 0) {
        errors.push(`${dw}: needs at least one card`);
        return;
      }
      const prefix = `${c.id}/${d.id}/`;
      d.cards.forEach((card, k) => {
        const kw = `${dw}, card ${typeof card?.id === 'string' ? card.id : `#${k + 1}`}`;
        if (typeof card?.id !== 'string' || !card.id.startsWith(prefix) || !ID.test(card.id.slice(prefix.length))) {
          errors.push(`${kw}: id must be "${prefix}<name>"`);
        } else if (cardIds.has(card.id)) errors.push(`${kw}: duplicate card id`);
        else cardIds.add(card.id);
        if (!CARD_KINDS.includes(card?.kind)) errors.push(`${kw}: unknown kind "${String(card?.kind)}"`);
        if (typeof card?.front !== 'string' || !card.front.trim()) errors.push(`${kw}: empty front`);
        if (typeof card?.back !== 'string' || !card.back.trim()) errors.push(`${kw}: empty back`);
        if (card?.notes !== undefined && typeof card.notes !== 'string') errors.push(`${kw}: notes must be text`);
      });
    });
  });
  return errors;
}

/** Flattens courses into cards in study order. */
export function placeCards(courses: readonly CourseDef[]): PlacedCard[] {
  const out: PlacedCard[] = [];
  for (const course of [...courses].sort((a, b) => a.order - b.order)) {
    for (const deck of course.decks) {
      for (const card of deck.cards) out.push({ card, courseId: course.id, deckId: deck.id, position: out.length });
    }
  }
  return out;
}
