import { useEffect, useState } from 'react';
import { autoplay } from './audio/player';
import type { Store } from '../db';
import { makeBackup, parseBackup } from '../engine/backup';
import type { SyncController } from '../sync/useSync';
import type { AppData } from './App';
import { SyncPanel } from './SyncPanel';

interface Props {
  data: AppData;
  store: Store;
  onChanged: () => Promise<void>;
  sync: SyncController;
}

export function SettingsScreen({ data, store, onChanged, sync }: Props) {
  const [newPerDay, setNewPerDay] = useState(data.settings.newCardsPerDay);
  const [minutes, setMinutes] = useState(data.settings.sessionMinutes);
  const [plays, setPlays] = useState(autoplay.get);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);

  async function save() {
    const n = clamp(Math.round(newPerDay), 0, 200);
    const m = clamp(Math.round(minutes), 10, 240);
    await store.saveSettings({ ...data.settings, newCardsPerDay: n, sessionMinutes: m });
    setNewPerDay(n);
    setMinutes(m);
    await onChanged();
    setMessage({ kind: 'ok', text: 'Saved.' });
  }

  function exportBackup() {
    const backup = makeBackup(data.records, data.practice, data.settings);
    const blob = new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `logic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setMessage({ kind: 'ok', text: `Exported ${backup.reviews.length} reviews${backup.practice.length ? ` and ${backup.practice.length} practice entries` : ''}.` });
  }

  async function importBackup(file: File) {
    try {
      const backup = parseBackup(await file.text());
      const added = await store.importReviews(backup.reviews);
      const practice = await store.importPractice(backup.practice);
      await onChanged();
      setMessage({
        kind: 'ok',
        text: `Imported: ${added} new ${added === 1 ? 'review' : 'reviews'} added, ${backup.reviews.length - added} already here.${backup.practice.length ? ` Practice: ${practice} new.` : ''} Nothing was removed.`,
      });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <main className="page">
      <h1>Settings</h1>
      <p className="lede">Sync, backups and how much you study each day.</p>

      {message && <p className={message.kind === 'ok' ? 'notice' : 'error'} role="status">{message.text}</p>}

      <SyncPanel sync={sync} />

      <section className="panel" aria-label="Backup">
        <h2>Backup</h2>
        <p className="muted">
          Your review history lives on this device. Export a backup now and then and keep the file somewhere safe.
          Importing a backup merges it in: it only adds reviews that are missing and never deletes anything.
        </p>
        <div className="actions">
          <button className="primary" onClick={exportBackup}>Export backup</button>
          <label className="button">
            Import backup
            <input
              type="file"
              accept="application/json,.json"
              hidden
              data-testid="import-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importBackup(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        <p className="muted small">
          {data.records.length} reviews on this device.{' '}
          {persisted === true && 'The browser has agreed to keep this data.'}
          {persisted === false && 'The browser may clear this data if the device runs low on space, so keep a backup. On iPhone, adding the app to your home screen protects it.'}
        </p>
      </section>

      <section className="panel" aria-label="Study settings">
        <h2>Study</h2>
        <label className="field">
          <span>Daily session length (minutes)</span>
          <input type="number" min={10} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
        <label className="field">
          <span>New cards per day, at most</span>
          <input type="number" min={0} max={200} value={newPerDay} onChange={(e) => setNewPerDay(Number(e.target.value))} />
        </label>
        <p className="muted small">
          Each new card brings several reviews over the following weeks, so raising this raises tomorrow's workload too.
        </p>
        <div className="actions">
          <button onClick={() => void save()}>Save</button>
        </div>
        <label className="check-row">
          <input type="checkbox" checked={plays} onChange={(e) => { autoplay.set(e.target.checked); setPlays(e.target.checked); }} />
          <span>Play Lojban by itself when a card shows it (this device only)</span>
        </label>
      </section>

      <p className="muted small">Device {data.settings.deviceId.slice(0, 8)} · version {__APP_VERSION__}</p>
    </main>
  );
}

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;
}
