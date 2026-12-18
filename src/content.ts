import type { CourseDef } from './engine/types';

// Every content/<course>/course.json is bundled at build time.
const modules = import.meta.glob<CourseDef>('../content/*/course.json', { eager: true, import: 'default' });

export const COURSES: CourseDef[] = Object.values(modules).sort((a, b) => a.order - b.order);
