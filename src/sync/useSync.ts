import { useCallback, useEffect, useRef, useState } from 'react';
import type { Store } from '../db';
import { syncConfigured } from './config';
import { syncOnce } from './sync';

export interface SyncController {
  configured: boolean;
  /** The signed-in email, or null. */
  email: string | null;
  busy: boolean;
  /** When the last sync finished, and what happened. */
  last: { at: Date; sent: number; received: number } | null;
  error: string | null;
  sendLink(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  syncNow(): Promise<void>;
  signOut(): Promise<void>;
}

const plain = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/fetch|network|load failed/i.test(m)) return "Couldn't reach the sync server. You may be offline, or the free server may be paused after a quiet week; your reviews are safe on this device either way.";
  return m;
};

/** Sign-in and sync, run on app start, when the app comes back into view, and on request. */
export function useSync(store: Store, onReceived: () => void): SyncController {
  const configured = syncConfigured();
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<SyncController['last']>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const signedIn = useRef(false);

  const syncNow = useCallback(async () => {
    if (!configured || running.current || !signedIn.current) return;
    running.current = true;
    setBusy(true);
    try {
      const { getClient, practiceBackend, reviewBackend } = await import('./supabase');
      const sb = await getClient();
      const reviews = await syncOnce(reviewBackend(sb), store.reviewLog);
      const practice = await syncOnce(practiceBackend(sb), store.practiceLog);
      const res = { sent: reviews.sent + practice.sent, received: reviews.received + practice.received };
      setLast({ at: new Date(), ...res });
      setError(null);
      if (res.received) onReceived();
    } catch (e) {
      setError(plain(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [configured, store, onReceived]);

  useEffect(() => {
    if (!configured) return;
    let unsub: (() => void) | undefined;
    let live = true;
    void (async () => {
      const { getClient } = await import('./supabase');
      const sb = await getClient();
      const apply = (mail: string | null | undefined) => {
        signedIn.current = Boolean(mail);
        setEmail(mail ?? null);
      };
      const { data } = await sb.auth.getSession();
      if (!live) return;
      apply(data.session?.user.email);
      const sub = sb.auth.onAuthStateChange((event, session) => {
        apply(session?.user.email);
        if (event === 'SIGNED_IN') void syncNow();
      });
      unsub = () => sub.data.subscription.unsubscribe();
      if (data.session) void syncNow();
    })().catch((e: unknown) => setError(plain(e)));
    const onVisible = () => { if (document.visibilityState === 'visible') void syncNow(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      unsub?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [configured, syncNow]);

  return {
    configured,
    email,
    busy,
    last,
    error,
    syncNow,
    async sendLink(mail: string) {
      const { getClient, returnUrl } = await import('./supabase');
      const { error: e } = await (await getClient()).auth.signInWithOtp({ email: mail, options: { emailRedirectTo: returnUrl(), shouldCreateUser: true } });
      if (e) throw new Error(plain(e));
    },
    async verifyCode(mail: string, code: string) {
      const { getClient } = await import('./supabase');
      const { error: e } = await (await getClient()).auth.verifyOtp({ email: mail, token: code.trim(), type: 'email' });
      if (e) throw new Error(/expired|invalid/i.test(e.message) ? 'That code is wrong or has expired. Ask for a new email.' : plain(e));
    },
    async signOut() {
      const { getClient } = await import('./supabase');
      await (await getClient()).auth.signOut();
      await store.resetSync();
      setLast(null);
    },
  };
}
