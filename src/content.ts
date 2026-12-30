import type { CourseDef } from './engine/types';
import type { JournalPrompt, Reading } from './engine/practice';
import type { FactFile } from './engine/calibration';
import type { ConceptDef, SubjectDef } from './engine/concepts';
import subjects from '../content/subjects.json';

// Every content/<course>/course.json is bundled at build time, except drafts: courses that aren't finished. A `!` line
// keeps one out of the app (the Lab tab and scripts/e2e.mjs go by it); the unit tests still check it.
const modules = import.meta.glob<CourseDef>(['../content/*/course.json', '!../content/rattle/course.json'], { eager: true, import: 'default' });

export const COURSES: CourseDef[] = Object.values(modules).sort((a, b) => a.order - b.order);

const conceptModules = import.meta.glob<ConceptDef[]>(['../content/*/concepts.json', '!../content/rattle/concepts.json'], { eager: true, import: 'default' });
export const CONCEPTS: ConceptDef[] = Object.values(conceptModules).flat();
export const SUBJECTS: SubjectDef[] = subjects;

// Readings, daily prompts and the facts behind “How sure are you?” are only fetched when someone opens them.
const readings = import.meta.glob<Reading[]>('../content/*/readings.json', { import: 'default' });
const prompts = import.meta.glob<JournalPrompt[]>('../content/*/prompts.json', { import: 'default' });
export const hasReadings = (course: string): boolean => `../content/${course}/readings.json` in readings;
export const loadReadings = (course: string): Promise<Reading[]> => readings[`../content/${course}/readings.json`]?.() ?? Promise.resolve([]);
export const hasPrompts = (course: string): boolean => `../content/${course}/prompts.json` in prompts;
export const loadPrompts = (course: string): Promise<JournalPrompt[]> => prompts[`../content/${course}/prompts.json`]?.() ?? Promise.resolve([]);
const facts = import.meta.glob<FactFile>('../content/*/facts.json', { import: 'default' });
export const hasFacts = (course: string): boolean => `../content/${course}/facts.json` in facts;
export const loadFacts = (course: string): Promise<FactFile> => facts[`../content/${course}/facts.json`]!();
