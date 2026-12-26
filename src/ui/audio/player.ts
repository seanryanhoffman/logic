import { clipName, shardOf, type Shard } from '../../lang/audio';

// Plays the bundled Lojban clips. One audio element is used for everything: iPhones only let a page
// play sound from an element that was first started by a tap, and reusing it keeps that permission.

const files = import.meta.glob('../../../packs/lojban/audio/*.json', { import: 'default' }) as Record<string, () => Promise<Shard>>;
const urls = new Map<string, Promise<string | null>>();

/** Gets a clip ready to play, or null if there isn't one. */
export function loadClip(text: string): Promise<string | null> {
  const name = clipName(text);
  let p = urls.get(name);
  if (!p) {
    const file = files[`../../../packs/lojban/audio/${String(shardOf(name)).padStart(2, '0')}.json`];
    p = (file ? file() : Promise.resolve({} as Shard)).then((shard) => {
      const clip = shard[name];
      if (!clip) return null;
      const bytes = Uint8Array.from(atob(clip[1]), (c) => c.charCodeAt(0));
      return URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    });
    p.catch(() => urls.delete(name));
    urls.set(name, p);
  }
  return p;
}

export const SLOW = 0.65;
let element: HTMLAudioElement | null = null;
let finish: ((played: boolean) => void) | null = null;

/** Stops whatever is playing. */
export function stop(): void {
  element?.pause();
  finish?.(false);
  finish = null;
}

/** Plays a sound to its end. Resolves false if it was stopped or the browser refused. */
export function playUrl(url: string, rate = 1): Promise<boolean> {
  stop();
  element ??= new Audio();
  const el = element;
  el.src = url;
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
  return new Promise((resolve) => {
    finish = resolve;
    const end = (ok: boolean) => {
      if (finish === resolve) finish = null;
      resolve(ok);
    };
    el.onended = () => end(true);
    el.onerror = () => end(false);
    el.play().catch(() => end(false));
  });
}

export async function play(text: string, rate = 1): Promise<boolean> {
  const url = await loadClip(text);
  return url ? playUrl(url, rate) : false;
}

const KEY = 'logic-autoplay';
/** Whether cards play their sound by themselves. Kept per device: the laptop may be loud and the phone not. */
export const autoplay = {
  get: (): boolean => localStorage.getItem(KEY) !== 'off',
  set: (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off'),
};
