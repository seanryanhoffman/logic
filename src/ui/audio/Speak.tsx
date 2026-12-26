import { useEffect, useRef, useState } from 'react';
import { autoplay, loadClip, play, playUrl, SLOW, stop } from './player';

/** Plays a Lojban text, and a slow version when asked. */
export function PlayButtons({ text, auto = false, slow = true }: { text: string; auto?: boolean; slow?: boolean }) {
  useEffect(() => {
    void loadClip(text).catch(() => null);
    if (auto && autoplay.get()) void play(text).catch(() => false);
    return stop;
  }, [text, auto]);
  return (
    <span className="play-buttons">
      <button type="button" className="play" aria-label={`Hear it`} onClick={() => void play(text)}><PlayIcon /></button>
      {slow && <button type="button" className="link small" onClick={() => void play(text, SLOW)}>Slow</button>}
    </span>
  );
}

function PlayIcon() {
  return <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor" /></svg>;
}

/** Lojban in running text: tap it to hear it. */
export function SpokenText({ text }: { text: string }) {
  return <button type="button" className="jbo spoken" lang="jbo" onClick={() => void play(text)}>{text}</button>;
}

const SHADOW_TIMES = 3;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Doing = 'nothing' | 'shadowing' | 'recording' | 'playing';

/**
 * Speaking practice for one text: hear it, say it along with the voice (shadowing), record yourself
 * and play the two back to back. The learner judges; nothing is scored, saved or sent anywhere.
 */
export function SpeakPanel({ text }: { text: string }) {
  const [doing, setDoing] = useState<Doing>('nothing');
  const [round, setRound] = useState(0);
  const [mine, setMine] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const live = useRef(true);
  const run = useRef(0);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      run.current++;
      stop();
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);
  useEffect(() => () => { if (mine) URL.revokeObjectURL(mine); }, [mine]);

  async function shadow() {
    const id = ++run.current;
    setDoing('shadowing');
    for (let n = 1; n <= SHADOW_TIMES && run.current === id; n++) {
      setRound(n);
      await play(text);
      await pause(500);
    }
    if (run.current === id) setDoing('nothing');
  }

  async function record() {
    setProblem('');
    stop();
    run.current++;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setProblem('This browser can’t record. You can still say it aloud and compare by ear.');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const blocked = (e as DOMException).name === 'NotAllowedError';
      setProblem(blocked ? 'The microphone is blocked for this site. Allow it in the browser’s settings for this page, or just say it aloud.' : 'No microphone was found. You can still say it aloud and compare by ear.');
      return;
    }
    const drop = () => stream.getTracks().forEach((t) => t.stop());
    if (!live.current) return drop();
    const r = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      drop(); // switches the microphone off, and its light with it
      if (!live.current) return;
      setMine(URL.createObjectURL(new Blob(chunks, { type: r.mimeType })));
      setDoing('nothing');
    };
    recorder.current = r;
    r.start();
    setDoing('recording');
  }

  async function compare(both: boolean) {
    if (!mine) return;
    const id = ++run.current;
    setDoing('playing');
    if (both) {
      await play(text);
      await pause(300);
    }
    if (run.current === id) await playUrl(mine);
    if (run.current === id) setDoing('nothing');
  }

  return (
    <div className="speak-panel" data-testid="speak-panel">
      <div className="actions">
        <PlayButtons text={text} auto />
        {doing === 'shadowing'
          ? <button type="button" onClick={() => { run.current++; stop(); setDoing('nothing'); }}>Stop ({round} of {SHADOW_TIMES})</button>
          : <button type="button" disabled={doing === 'recording'} onClick={() => void shadow()}>Shadow</button>}
        {doing === 'recording'
          ? <button type="button" className="recording" onClick={() => recorder.current?.stop()}>Stop recording</button>
          : <button type="button" onClick={() => void record()}>{mine ? 'Record again' : 'Record'}</button>}
      </div>
      {mine && doing !== 'recording' && (
        <div className="actions" data-testid="compare">
          <button type="button" onClick={() => void compare(true)}>Compare</button>
          <button type="button" className="link" onClick={() => void compare(false)}>Only mine</button>
        </div>
      )}
      {doing === 'shadowing' && <p className="muted small">Speak along with the voice, just behind it, without stopping.</p>}
      {problem && <p className="notice small" role="alert">{problem}</p>}
    </div>
  );
}
