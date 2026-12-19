import { useState } from 'react';
import type { SyncController } from '../sync/useSync';

/** Sign in by email and keep the review log the same on every device. */
export function SyncPanel({ sync }: { sync: SyncController }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setErr(null);
    try {
      await f();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" aria-label="Sync">
      <h2>Sync</h2>
      {!sync.configured ? (
        <p className="muted" data-testid="sync-off">
          Sync between your devices isn't switched on yet. Until it is, your reviews stay on this device; to move them, export a backup here and import it on the other device.
        </p>
      ) : sync.email ? (
        <>
          <p className="muted">
            Signed in as <span className="ink">{sync.email}</span>. Your reviews sync whenever the app opens or comes back into view.
          </p>
          <p className="muted small" role="status">
            {sync.busy
              ? 'Syncing…'
              : sync.last
                ? `Last synced ${sync.last.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${sync.last.sent} sent, ${sync.last.received} received.`
                : 'Not synced yet on this visit.'}
          </p>
          {sync.error && <p className="error">{sync.error}</p>}
          <div className="actions">
            <button className="primary" disabled={sync.busy} onClick={() => void sync.syncNow()}>Sync now</button>
            <button onClick={() => void run(sync.signOut)}>Sign out</button>
          </div>
          <p className="muted small">Signing out keeps every review on this device.</p>
        </>
      ) : sentTo ? (
        <>
          <p className="muted">
            We emailed a sign-in link and a 6-digit code to <span className="ink">{sentTo}</span>. On this device, tap the link. If you're using the app from your iPhone's home screen, the link opens Safari instead, so type the code here.
          </p>
          <form className="actions" onSubmit={(e) => { e.preventDefault(); void run(() => sync.verifyCode(sentTo, code)); }}>
            <input className="text-input code-input" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" aria-label="Code from the email" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="primary" type="submit" disabled={busy || code.trim().length < 6}>Sign in</button>
          </form>
          <button className="link" onClick={() => { setSentTo(null); setCode(''); }}>Use a different email</button>
        </>
      ) : (
        <>
          <p className="muted">Sign in with your email to keep your reviews the same on the laptop and the phone. There's no password: we email you a link and a code.</p>
          <form className="actions" onSubmit={(e) => { e.preventDefault(); void run(async () => { await sync.sendLink(email.trim()); setSentTo(email.trim()); }); }}>
            <input className="text-input" type="email" required autoComplete="email" placeholder="you@example.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="primary" type="submit" disabled={busy || !email.includes('@')}>Email me a sign-in link</button>
          </form>
        </>
      )}
      {err && <p className="error">{err}</p>}
    </section>
  );
}
