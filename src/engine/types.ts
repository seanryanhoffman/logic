// Core data types. The review log is the only source of truth for scheduling: every review is a
// permanent record, and card schedules are recomputed from those records.

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy (FSRS ratings). */
export type Rating = 1 | 2 | 3 | 4;

/** One answered card. Never edited or deleted once written. */
export interface ReviewRecord {
  /** Random unique id; merging two logs is a union on this id. */
  id: string;
  /** Stable content id of the card, e.g. "orientation/using-the-app/ratings". */
  cardId: string;
  rating: Rating;
  /** When the answer was given, in milliseconds since 1970 (UTC). */
  reviewedAt: number;
  /** How long the answer took, in milliseconds, capped at two minutes. */
  durationMs: number;
  /** Which device recorded it. */
  deviceId: string;
  /** Which scheduler produced the schedule at the time, for future migrations. */
  scheduler: string;
}

export type CardKind = 'basic';
export const CARD_KINDS: readonly CardKind[] = ['basic'];

export interface CardDef {
  id: string;
  kind: CardKind;
  front: string;
  back: string;
  notes?: string;
}

export interface DeckDef {
  id: string;
  title: string;
  cards: CardDef[];
}

export interface CourseDef {
  id: string;
  title: string;
  /** Position in the course sequence; lower comes first. */
  order: number;
  decks: DeckDef[];
}

/** A card with its course and deck, in content order. */
export interface PlacedCard {
  card: CardDef;
  courseId: string;
  deckId: string;
  /** Position across all content, used to introduce new cards in order. */
  position: number;
}

export interface Settings {
  deviceId: string;
  newCardsPerDay: number;
  sessionMinutes: number;
}

export const DEFAULT_SETTINGS: Omit<Settings, 'deviceId'> = {
  newCardsPerDay: 20,
  sessionMinutes: 60,
};

/** A new day starts at 4 a.m. local time, so a late-night session counts toward the day it belongs to. */
export const DAY_START_HOUR = 4;
