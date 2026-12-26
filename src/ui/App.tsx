import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { COURSES } from '../content';
import { openStore } from '../db';
import { placeCards } from '../engine/content';
import { applyReview, getScheduler, SCHEDULER_ID, type CardState, type Scheduler } from '../engine/scheduler';
import type { PracticeRecord, Practised } from '../engine/practice';
import type { ReviewRecord, Settings } from '../engine/types';
import { isUnitId, skippedCards, unitRecord } from '../engine/units';
import { CourseScreen } from './CourseScreen';
import { Home } from './Home';
import { LogicLab } from './LogicLab';
import { MapScreen } from './map/MapScreen';
import { PracticeScreen, type PracticeName } from './practice/Practice';
import { ProgressScreen } from './ProgressScreen';
import { Session, type SessionKind } from './Session';
import { SettingsScreen } from './SettingsScreen';
import { TopBar, type NavTarget } from './TopBar';
import { UnitCheck } from './UnitCheck';
import { useSync } from '../sync/useSync';

const store = openStore();

export interface AppData {
  scheduler: Scheduler;
  settings: Settings;
  records: ReviewRecord[];
  practice: PracticeRecord[];
  states: Map<string, CardState>;
}

type Screen = { name: 'home' } | { name: 'session'; kind: SessionKind } | { name: 'settings' } | { name: 'lab' } | { name: 'progress' } | { name: 'map' } | { name: 'course'; id: string } | { name: 'practice'; id: string; practice: PracticeName } | { name: 'check'; id: string; unit: number };

export function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const allCards = useMemo(() => placeCards(COURSES), []);
  // Cards in units skipped after passing their check aren't offered, unless already started.
  const cards = useMemo(() => {
    if (!data) return allCards;
    const skip = skippedCards(COURSES, data.records, (id) => data.states.has(id));
    return skip.size ? allCards.filter((c) => !skip.has(c.card.id)) : allCards;
  }, [allCards, data]);

  // Every screen starts at its top.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [screen]);

  const load = useCallback(async () => {
    const [scheduler, settings, records, practice] = await Promise.all([getScheduler(), store.getSettings(), store.allReviews(), store.allPractice()]);
    const states = new Map<string, CardState>();
    for (const r of records) if (!isUnitId(r.cardId)) states.set(r.cardId, applyReview(scheduler, states.get(r.cardId), r));
    setData({ scheduler, settings, records, practice, states });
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
        if (!isUnitId(r.cardId)) states.set(r.cardId, applyReview(d.scheduler, d.states.get(r.cardId), r));
        return { ...d, records: [...d.records, r], states };
      });
    },
    [],
  );

  const deviceId = data?.settings.deviceId ?? '';
  const practised = useCallback(async (p: Practised) => {
    const r: PracticeRecord = { ...p, id: crypto.randomUUID(), at: Date.now(), deviceId };
    await store.addPractice(r);
    setData((d) => d && { ...d, practice: [...d.practice, r] });
  }, [deviceId]);

  const skipUnit = (courseId: string, unit: number, skip: boolean) => record(unitRecord(courseId, unit, skip, data!.settings.deviceId, SCHEDULER_ID));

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
          onPractised={practised}
          onExit={() => { setScreen({ name: 'home' }); void sync.syncNow(); }}
          onCheck={(id, unit) => setScreen({ name: 'check', id, unit })}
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
      return <>{bar('home')}<CourseScreen course={course} data={data} onBack={() => go('home')} onCheck={(unit) => setScreen({ name: 'check', id: course.id, unit })} onReopen={(unit) => void skipUnit(course.id, unit, false)} onPractised={practised} /></>;
    }
    case 'practice': {
      const course = COURSES.find((c) => c.id === screen.id);
      if (!course) return null;
      return <>{bar('home')}<PracticeScreen name={screen.practice} course={course} data={data} onDone={practised} backTo="Today" onBack={() => { go('home'); void sync.syncNow(); }} /></>;
    }
    case 'check': {
      const course = COURSES.find((c) => c.id === screen.id);
      if (!course) return null;
      const back = () => setScreen({ name: 'course', id: course.id });
      return <>{bar('home')}<UnitCheck course={course} unit={screen.unit} onExit={back} onSkip={async () => { await skipUnit(course.id, screen.unit, true); back(); void sync.syncNow(); }} /></>;
    }
    case 'lab':
      return <>{bar('lab')}<LogicLab records={data.records} courses={COURSES} /></>;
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
          onPractice={(id, practice) => setScreen({ name: 'practice', id, practice })}
        />
        </>
      );
  }
}
