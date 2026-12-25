// Every pack's parser.js is generated (scripts/build-packs.mjs) and too big to type-check.
declare module '*/parser.js' {
  const parser: { parse(text: string): import('./tree').Tree };
  export default parser;
}
