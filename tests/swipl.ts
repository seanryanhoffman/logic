import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createEngine, type PrologEngine, type SwiplFactory } from '../src/prolog/engine';

const require = createRequire(import.meta.url);
const dir = 'node_modules/swipl-wasm/dist/swipl/';
const data = readFileSync(`${dir}swipl-web.data`);
const wasm = new WebAssembly.Module(readFileSync(`${dir}swipl-web.wasm`));

// Kept from the first load: the file overwrites its own export once it runs in Node.
const factory = require(`../${dir}swipl-web.js`) as SwiplFactory;

/** A fresh Prolog in Node, from the same files the app ships. */
export function freshProlog(): Promise<PrologEngine> {
  return createEngine(factory, {
    getPreloadedPackage: () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    instantiateWasm: (imports: WebAssembly.Imports, done: (i: WebAssembly.Instance, m: WebAssembly.Module) => void) => {
      const i = new WebAssembly.Instance(wasm, imports);
      done(i, wasm);
      return i.exports;
    },
  });
}
