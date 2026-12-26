import { useMemo, useState } from 'react';
import { forecasts, type Forecast } from '../../engine/calibration';
import type { PracticeProps } from './Practice';

const pc = (p: number) => `${Math.round(p * 100)}%`;
const day = (t: number) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
/** yyyy-mm-dd of a day, here and now. */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Forecasts with a date. When the day comes the app asks what happened, and the answer joins the chart. */
export function Forecasts({ course, data, onDone }: PracticeProps) {
  const now = Date.now();
  const [text, setText] = useState('');
  const [when, setWhen] = useState('');
  const [sure, setSure] = useState(50);
  const [saved, setSaved] = useState(false);
  const [again, setAgain] = useState<string | null>(null);
  const all = useMemo(() => forecasts(data.practice), [data.practice]);
  const open = all.filter((f) => f.came === undefined).sort((a, b) => a.due - b.due);
  const due = open.filter((f) => f.due <= now);
  const later = open.filter((f) => f.due > now);
  const settled = all.filter((f) => f.came !== undefined).reverse();
  const ready = text.trim() && when;

  async function save() {
    if (!ready) return;
    await onDone({ kind: 'forecast', course: course.id, ref: '', text: text.trim(), p: sure / 100, due: new Date(`${when}T00:00`).getTime(), durationMs: 0 });
    setText(''); setWhen(''); setSure(50); setSaved(true);
  }
  const settle = (f: Forecast, came: boolean | null) => { setAgain(null); void onDone({ kind: 'outcome', course: course.id, ref: f.id, ...(came === null ? {} : { right: came ? 1 : 0, asked: 1 }), durationMs: 0 }); };
  const ask = (f: Forecast) => (
    <div className="actions wrap" role="group" aria-label={`Did it happen: ${f.text}`}>
      <button type="button" onClick={() => settle(f, true)}>It happened</button>
      <button type="button" onClick={() => settle(f, false)}>It didn’t</button>
      <button type="button" className="link" onClick={() => settle(f, null)}>Can’t be settled</button>
    </div>
  );
  return (
    <>
      <h1>Forecast journal</h1>
      <p className="lede">Say what will happen, by when, and how sure you are. On the day, the app asks how it went.</p>
      {due.length > 0 && (
        <section className="panel" aria-label="What happened?" data-testid="due-forecasts">
          <h2>What happened?</h2>
          <ul className="journal">{due.map((f) => <li key={f.id}><span>{f.text}</span><span className="muted small">You said {pc(f.p)} on {day(f.at)}, for {day(f.due)}.</span>{ask(f)}</li>)}</ul>
        </section>
      )}
      <section className="panel" aria-label="A new forecast">
        <label className="logic-input"><span>What exactly?</span><textarea rows={3} value={text} placeholder="I’ll have finished this course" onChange={(e) => { setText(e.target.value); setSaved(false); }} /></label>
        <label className="logic-input"><span>By when?</span><input type="date" className="number-input" min={iso(new Date(now + 86_400_000))} value={when} onChange={(e) => { setWhen(e.target.value); setSaved(false); }} /></label>
        <label className="slider"><span>How sure? <strong data-testid="how-sure">{sure}%</strong></span><input type="range" min={1} max={99} value={sure} onChange={(e) => setSure(Number(e.target.value))} /></label>
        <div className="actions"><button type="button" className="primary" disabled={!ready} onClick={() => void save()}>Write it down</button></div>
        {saved && <p className="notice small" role="status">Written down.</p>}
        <p className="muted small">It can’t be changed afterwards, or it wouldn’t be a forecast. If you change your mind, write a new one.</p>
      </section>
      {later.length > 0 && (
        <section className="panel" aria-label="Still open">
          <h2>Still open</h2>
          <ul className="journal" data-testid="open-forecasts">
            {later.map((f) => (
              <li key={f.id}>
                <span>{f.text}</span>
                <span className="muted small">{pc(f.p)}, for {day(f.due)}. <button type="button" className="link small" onClick={() => setAgain(again === f.id ? null : f.id)}>It’s settled already</button></span>
                {again === f.id && ask(f)}
              </li>
            ))}
          </ul>
        </section>
      )}
      {settled.length > 0 && (
        <section className="panel" aria-label="Settled">
          <h2>Settled</h2>
          <ul className="journal" data-testid="settled-forecasts">
            {settled.slice(0, 60).map((f) => (
              <li key={f.id}>
                <span>{f.text}</span>
                <span className="muted small">You said {pc(f.p)}. {f.came === null ? 'It couldn’t be settled.' : f.came ? 'It happened.' : 'It didn’t happen.'} <button type="button" className="link small" onClick={() => setAgain(again === f.id ? null : f.id)}>That’s not right</button></span>
                {again === f.id && ask(f)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
