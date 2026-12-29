import { useState } from 'react';
import { mean, RULES, run, times, type Job, type Plan, type Rule } from '../../os/sched';

const NAMES: Record<Rule, string> = { fifo: 'First come', sjf: 'Shortest job', stcf: 'Least left', rr: 'Round robin', mlfq: 'Queues', fair: 'Fair shares', lottery: 'Lottery' };

/** Who has the processor in each unit of time: a full box runs, a small dot waits. */
export function Timeline({ jobs, names, length = names.length }: { jobs: Job[]; names: (string | null)[]; length?: number }) {
  const units = Array.from({ length }, (_, t) => t);
  return (
    <div className="timeline" role="img" aria-label={`Who runs when: ${names.map((n) => n ?? 'nobody').join(', ')}`}>
      {jobs.map((j) => {
        const end = names.filter((n) => n === j.name).length >= j.needs ? names.lastIndexOf(j.name) : Infinity;
        return (
          <div key={j.name} className="tl-row">
            <span className="tl-name">{j.name}</span>
            {units.map((t) => <span key={t} className={names[t] === j.name ? 'on' : t < names.length && t >= j.at && t < end ? 'waits' : undefined} />)}
          </div>
        );
      })}
      <div className="tl-row tl-time"><span className="tl-name" />{units.map((t) => <span key={t}>{t % 5 === 0 ? t : ''}</span>)}</div>
    </div>
  );
}

/** The jobs as a small table. */
export function Jobs({ plan }: { plan: Plan }) {
  const slow = plan.jobs.some((j) => j.every), weight = plan.jobs.some((j) => j.weight);
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr><th>Job</th><th className="n">Comes at</th><th className="n">Needs</th>{weight && <th className="n">Weight</th>}{slow && <th>Waits for the disk</th>}</tr></thead>
        <tbody>{plan.jobs.map((j) => <tr key={j.name}><td>{j.name}</td><td className="n">{j.at}</td><td className="n">{j.needs}</td>{weight && <td className="n">{j.weight ?? 1}</td>}{slow && <td>{j.every ? `${j.waits ?? 1} after every ${j.every}` : 'never'}</td>}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function Times({ jobs, names }: { jobs: Job[]; names: (string | null)[] }) {
  const all = times(jobs, names);
  return (
    <div className="table-wrap">
      <table className="data">
        <thead><tr><th>Job</th><th className="n">First turn after</th><th className="n">Done after</th></tr></thead>
        <tbody>
          {all.map((t) => <tr key={t.name}><td>{t.name}</td><td className="n">{t.response}</td><td className="n">{t.turnaround}</td></tr>)}
          <tr className="total"><td>On average</td><td className="n">{mean(all.map((t) => t.response))}</td><td className="n">{mean(all.map((t) => t.turnaround))}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** Why each turn went as it did, with turns in a row put together. */
export function Why({ plan }: { plan: Plan }) {
  const rows = run(plan);
  const told = rows.map((r, t) => ({ ...r, t })).filter((r) => !/(isn’t over|until it’s done)$/.test(r.why));
  return (
    <details className="change"><summary>Why it goes like this</summary>
      <ul className="whys">{told.map((r) => <li key={r.t}><span className="at">{r.t}</span> <b>{r.name ?? '–'}</b> {r.why}{r.note && <small className="muted"> ({plan.rule === 'fair' ? 'virtual time' : 'level'}: {Object.entries(r.note).map(([n, v]) => `${n} ${v}`).join(', ')})</small>}</li>)}</ul>
    </details>
  );
}

export function PlanView({ plan, rules = [plan.rule] }: { plan: Plan; rules?: Rule[] }) {
  const [rule, setRule] = useState(rules[0]!);
  const p = { ...plan, rule };
  const names = run(p).map((r) => r.name);
  return (
    <div data-testid="plan">
      <Jobs plan={plan} />
      {rules.length > 1 && <div className="tabs small-tabs" role="tablist" aria-label="Rules">{rules.map((r) => <button key={r} type="button" role="tab" aria-selected={r === rule} className={r === rule ? 'on' : ''} onClick={() => setRule(r)}>{NAMES[r]}</button>)}</div>}
      <p className="muted small">{ruleText(p)}</p>
      <Timeline jobs={plan.jobs} names={names} />
      <Times jobs={plan.jobs} names={names} />
      <Why plan={p} />
    </div>
  );
}

/** The rule in words, with this plan's numbers. */
export function ruleText(p: Plan): string {
  const n = (k: number, what: string) => `${k} ${what}${k === 1 ? '' : 's'}`;
  const turns = ['rr', 'mlfq', 'fair', 'lottery'].includes(p.rule);
  return [
    RULES[p.rule],
    turns ? `A turn is ${n(p.slice ?? 1, 'unit')} long.` : '',
    p.rule === 'mlfq' ? `There are ${p.levels ?? 3} levels${p.boost ? `, and every ${p.boost} units all go back to the top` : ''}.${p.forgets ? ' Whoever waits for something starts a new turn afterwards.' : ''}` : '',
    p.rule === 'lottery' && p.draws ? `The tickets drawn: ${p.draws.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}
