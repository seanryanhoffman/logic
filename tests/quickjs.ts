import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-wasmfile-release-sync';
import { createEngine, type JsEngine } from '../src/js/engine';

let engine: Promise<JsEngine> | null = null;
/** The same JavaScript engine the app uses. */
export const javascript = (): Promise<JsEngine> => (engine ??= createEngine(() => newQuickJSWASMModuleFromVariant(variant)));
