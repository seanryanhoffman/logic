import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { createWebppl, valueKey, writeValue, WEBPPL_FILE } from '../src/prob/webppl';

const source = readFileSync(`public/webppl/${WEBPPL_FILE}`, 'utf8');
const run = createWebppl(source);

describe('WebPPL', () => {
  it('needs nothing that only Node has', () => {
    // An empty context has the language and nothing else, like a worker without its web parts.
    const web = createContext({ console, setTimeout, clearTimeout });
    runInContext(source, web);
    const got = runInContext(`var got; webpplRun('Infer({method: "enumerate"}, flip)', { seed: 1, steps: 1e6, done: function (d) { got = d.support().length; }, failed: function (e) { throw e; }, stopped: function () {} }); got`, web);
    expect(got).toBe(2);
  });
  it('gives a distribution, exactly when it goes through every case', () => {
    const r = run(`Infer({method: 'enumerate'}, function() {
      var rain = flip(0.3); var sprinkler = flip(0.5);
      var wet = (rain && flip(0.9)) || (sprinkler && flip(0.8));
      condition(wet);
      return rain;
    })`);
    expect(r.dist!.map((x) => x.value)).toEqual([true, false]);
    expect(r.dist![0]!.p).toBeCloseTo(141 / 281, 12);
  });
  it('gives values, prints, and repeats itself with the same seed', () => {
    expect(run('display("hi"); map(function(x) { return x * 2; }, [1, 2, 3])')).toEqual({ out: ['hi'], value: [2, 4, 6] });
    const coins = 'repeat(20, flip)';
    expect(run(coins, 3)).toEqual(run(coins, 3));
    expect(run(coins, 3)).not.toEqual(run(coins, 4));
  });
  it('stops what never ends, and says what’s wrong', () => {
    expect(run('var f = function() { return f(); }; f()').stopped).toBe(true);
    expect(run('1 +').error).toEqual({ text: 'Unexpected end of input', line: 1 });
    expect(run('var x = 1;\nfoo(x)').error).toEqual({ text: 'foo is not defined', line: 2 });
    expect(run('for (;;) {}').error).toBeTruthy();
    expect(run('Infer({method: "enumerate"}, function() { condition(false); return 1; })').error).toBeTruthy();
    expect(run('1 + 1').value).toBe(2);
  });
  it('writes values the way they’re typed', () => {
    expect(writeValue({ rain: true, n: [1, 'a'] })).toBe('{rain: true, n: [1, "a"]}');
    expect(valueKey({ b: 1, a: 2 })).toBe(valueKey({ a: 2, b: 1 }));
  });
});
