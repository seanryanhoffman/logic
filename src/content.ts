import type { CourseDef } from './engine/types';
import type { ConceptDef, SubjectDef } from './engine/concepts';
import subjects from '../content/subjects.json';

// Every content/<course>/course.json is bundled at build time.
const modules = import.meta.glob<CourseDef>('../content/*/course.json', { eager: true, import: 'default' });

export const COURSES: CourseDef[] = Object.values(modules).sort((a, b) => a.order - b.order);

const conceptModules = import.meta.glob<ConceptDef[]>('../content/*/concepts.json', { eager: true, import: 'default' });
export const CONCEPTS: ConceptDef[] = Object.values(conceptModules).flat();
export const SUBJECTS: SubjectDef[] = subjects;
