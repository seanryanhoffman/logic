import { useCallback, useEffect, useMemo, useState } from 'react';
import { COURSES } from '../content';
import { openStore } from '../db';
import { placeCards } from '../engine/content';
import { applyReview, getScheduler, type CardState, type Scheduler } from '../engine/scheduler';
import type { ReviewRecord, Settings } from '../engine/types';
import { CourseScreen } from './CourseScreen';
import { Home } from './Home';
import { LogicLab } from './LogicLab';
import { MapScreen } from './map/MapScreen';
import { ProgressScreen } from './ProgressScreen';
import { Session, type SessionKind } from './Session';
import { SettingsScreen } from './SettingsScreen';
import { TopBar, type NavTarget } from './TopBar';
import { useSync } from '../sync/useSync';

const store = openStore();

export interface AppData {
  scheduler: Scheduler;
  settings: Settings;
  records: ReviewRecord[];
  states: Map<string, CardState>;
}

type Screen = { name: 'home' } | { name: 'session'; kind: SessionKind } | { name: 'settings' } | { name: 'lab' } | { name: 'progress' } | { name: 'map' } | { name: 'course'; id: string };

export function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const cards = useMemo(() => placeCards(COURSES), []);

  const load = useCallback(async () => {
    const [scheduler, settings, records] = await Promise.all([getScheduler(), store.getSettings(), store.allReviews()]);
    const states = new Map<string, CardState>();
    for (const r of records) states.set(r.cardId, applyReview(scheduler, states.get(r.cardId), r));
    setData({ scheduler, settings, records, states });
  }, []);

  const reload = useCallback(() => { void load(); }, [load]);
  const sync = useSync(store, reload);

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    // Ask the browser not to clear this site's data under storage pressure.
    void navigator.storage?.persist?.();
  }, [load]);

  const record = useCallback(
    async (r: ReviewRecord) => {
      await store.addReview(r);
      setData((d) => {
        if (!d) return d;
        const states = new Map(d.states);
        states.set(r.cardId, applyReview(d.scheduler, d.states.get(r.cardId), r));
        return { ...d, records: [...d.records, r], states };
      });
    },
    [],
  );

  if (error) return <main className="page"><p className="error">Couldn't open the app's storage: {error}</p></main>;
  if (!data) return <main className="page"><p className="muted">Loading…</p></main>;

  const go = (to: NavTarget) => setScreen({ name: to } as Screen);
  const bar = (current: NavTarget) => <TopBar current={current} onNav={go} />;

  switch (screen.name) {
    case 'session':
      return (
        <Session
          kind={screen.kind}
          data={data}
          cards={cards}
          courses={COURSES}
          onReview={record}
          onExit={() => { setScreen({ name: 'home' }); void sync.syncNow(); }}
        />
      );
    case 'settings':
      return (
        <>
        {bar('settings')}
        <SettingsScreen
          data={data}
          store={store}
          onChanged={load}
          sync={sync}
        />
        </>
      );
    case 'course': {
      const course = COURSES.find((c) => c.id === screen.id);
      if (!course) return null;
      return <>{bar('home')}<CourseScreen course={course} data={data} onBack={() => go('home')} /></>;
    }
    case 'lab':
      return <>{bar('lab')}<LogicLab /></>;
    case 'map':
      return <>{bar('map')}<MapScreen data={data} courses={COURSES} /></>;
    case 'progress':
      return <>{bar('progress')}<ProgressScreen data={data} courses={COURSES} /></>;
    default:
      return (
        <>
        {bar('home')}
        <Home
          data={data}
          cards={cards}
          courses={COURSES}
          onStart={(kind) => setScreen({ name: 'session', kind })}
          onCourse={(id) => setScreen({ name: 'course', id })}
        />
        </>
      );
  }
}
