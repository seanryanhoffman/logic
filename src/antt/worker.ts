import { Antt } from './engine';

// AnTT runs here, away from the page. The program and its library are fetched once (about 13 MB) and then kept.

const gunzip = async (r: Response) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip')));
const get = async (name: string) => { const r = await fetch(`${import.meta.env.BASE_URL}antt/${name}`); if (!r.ok) throw new Error(name); return gunzip(r); };
const antt = (async () => {
  const [program, library] = await Promise.all([get('antt.wasm.bin').then((r) => r.arrayBuffer()), get('lib.json.bin').then((r) => r.json() as Promise<Record<string, string>>)]);
  return new Antt(await WebAssembly.compile(program), library);
})();
antt.then(() => postMessage({ ready: true }), () => postMessage({ failed: true }));

onmessage = async (e: MessageEvent<{ id: number; text: string }>) => {
  const a = await antt;
  postMessage({ id: e.data.id, result: await a.check(e.data.text) });
};
