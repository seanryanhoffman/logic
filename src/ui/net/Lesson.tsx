import type { NetBlock } from '../../net/cards';
import { LessonZones } from './Names';
import { PacketView } from './Packet';
import { LessonProtocol } from './Protocol';
import { SharingChart, WindowChart } from './Sharing';
import { TalkView } from './Talk';
import { LessonDeals, LessonLinks, LessonRoutes } from './Ways';

export function LessonNet({ b }: { b: NetBlock }) {
  if ('packet' in b) return <PacketView packet={b.packet} start={b.start} find={b.find} />;
  if ('routes' in b) return <LessonRoutes {...b} />;
  if ('links' in b) return <LessonLinks {...b} />;
  if ('deals' in b) return <LessonDeals {...b} />;
  if ('talk' in b) return <TalkView script={b.talk} says={b.says} />;
  if ('protocol' in b) return <LessonProtocol text={b.protocol.join('\n')} line={b.line} items={b.items} />;
  if ('windows' in b) return <WindowChart rounds={b.windows} limit={b.limit} trouble={b.trouble} styles={b.styles} />;
  if ('sharing' in b) return <SharingChart from={b.sharing} room={b.room} turns={b.turns} back={b.back} />;
  return <LessonZones {...b} />;
}
