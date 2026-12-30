import type { SecBlock } from '../../sec/cards';
import { LessonCrack } from './Break';
import { LessonEnemy } from './Enemy';
import { LessonOverrun } from './Overrun';
import { LessonThreats } from './Threats';
import { LessonWall } from './Wall';
import { WorthTable } from './Worth';

export function LessonSec({ b }: { b: SecBlock }) {
  if ('crack' in b) return <LessonCrack target={b.crack} tried={b.tried} />;
  if ('overrun' in b) return <LessonOverrun memory={b.overrun} listing={b.listing} entry={b.entry} />;
  if ('enemy' in b) return <LessonEnemy text={b.enemy.join('\n')} runs={b.runs} />;
  if ('wall' in b) return <LessonWall text={b.wall.join('\n')} names={b.names} ask={b.ask} />;
  if ('threats' in b) return <LessonThreats text={b.threats.join('\n')} measures={b.measures} />;
  return <WorthTable kinds={b.worth} />;
}
