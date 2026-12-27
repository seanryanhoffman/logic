import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Antt } from '../src/antt/engine';

// AnTT itself, as the app ships it, for the tests.
let ready: Promise<Antt> | null = null;
const packed = (name: string) => gunzipSync(readFileSync(`public/antt/${name}`));
export const antt = () => (ready ??= (async () => new Antt(await WebAssembly.compile(packed('antt.wasm.bin')), JSON.parse(packed('lib.json.bin').toString())))());
