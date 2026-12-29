// Turns a crate as the app writes it (src/engine/types.ts, Crate) into the files that Rattle wants.
// The app leaves out what's the same every time: the imports above each AnTT file and the headers.

/** What an AnTT file of a crate mostly needs, as Rattle's own guide for whole crates lists it. */
const IMPORTS = `from Prim.Native.Nat use suc, zero
from RattleGenerated.Prelude use
    Bool, Err, List, None, Ok, Option, Result, Some, [], bit_and, bit_or, bit_xor, cond, drop, eqb, false,
    inl, inr, leb, length, ltb, max, min, not, pos, refl, take, true, ℕ, ℤ, ⊤, ◌%◌, ◌&&◌, ◌*◌, ◌*ℤ◌, ◌++◌,
    ◌+◌, ◌+ℤ◌, ◌-◌, ◌-ℤ◌, ◌/◌, ◌<◌, ◌<ℤ◌, ◌>◌, ◌^◌, ◌||◌, ◌↔◌, ◌∷◌, ◌≡◌, ◌≢◌, ◌≤◌, ◌≤ℤ◌, ◌≥◌, ◌⊎◌
from Rattle.core.specs.Lemmas.Unsafe.Elements use
    at_back, at_bound, at_front, at_set, at_set_other, at_set_same, at_take, drop_next, has_some,
    swap_permutes, take_next
from native.List use
    elements, get_elem?, get_elem?-eq-get_or, get_elem?-eq-none, get_or, lengths, replicate, set
from std.List use Perm, append-nil, append_assoc, map, reverse
from std.Path use ap, subst, sym, ◌∙◌`.split('\n');

/** Names that a file defines or brings in itself can't be imported as well. */
function importsWithout(lines) {
  const own = new Set();
  for (const l of lines) {
    const def = /^(?:(?:abbrev|unfoldable|pub|ruleset)\s+)*([^\s:(){}]+)(?=\s*(?:\{[^}]*\}\s*)?[:=])/.exec(l);
    if (def) own.add(def[1]);
    const use = /^(?:pub )?from \S+ use (.+)$/.exec(l);
    if (use) for (const n of use[1].split(',')) own.add(n.trim());
  }
  const text = IMPORTS.join('\n').replace(/use\n\s*/g, 'use ').replace(/,\n\s*/g, ', ');
  return text.split('\n').flatMap((l) => {
    const [, head, names] = /^(from \S+ use )(.+)$/.exec(l);
    const left = names.split(', ').filter((n) => !own.has(n));
    return left.length ? [head + left.join(', ')] : [];
  });
}
const defined = (lines) => lines.flatMap((l) => /^(?:abbrev )?pub (?:abbrev )?([^\s:(){}]+)\s*:/.exec(l)?.[1] ?? []);
const uses = (lines, of) => [...new Set(lines.join('\n').match(new RegExp(`(?<![\\w-])[\\w-]+-${of}(?![\\w-])`, 'g')) ?? [])];

const DIALECT = '#![dialect(Rust)]';
const TARGET = '#![targets("x86_64-linux")]';

/**
 * The files of a crate called `name`: { files: { path: text }, skip: how many lines stand above the program, main: whether it runs }.
 * `rattle` is the name under which Bazel knows Rattle's own repository.
 */
export function filesOf(crate, name = 'app', rattle = '@rattle') {
  const top = crate.rust ? [DIALECT] : crate.program.some((l) => l.startsWith('#![targets')) ? [] : [TARGET];
  const program = [...top, ...crate.program];
  const main = crate.program.some((l) => /^(pub )?fn main\(/.test(l.trim()));
  const kind = main ? 'rattle_binary' : 'rattle_library';
  const files = {
    'BUILD.bazel': `load("${rattle}//bazel:rules.bzl", "${kind}")\n\n${kind}(name = "${name}", deps = ["${rattle}//library/std"])\n`,
    [`src/${main ? 'main' : 'lib'}.rt`]: program.join('\n') + '\n',
  };
  const specs = crate.specs;
  if (specs) files['specs/Lib.antt'] = [...importsWithout(specs), '', ...specs].join('\n') + '\n';
  const names = specs ? defined(specs) : [];
  const fromSpecs = (lines) => {
    // A program writes specs.name, an AnTT file imports the name.
    const used = lines.map((l) => l.replace(/\bspecs\.([\w-]+)/g, '$1'));
    const wanted = names.filter((n) => used.some((l) => l.split(/[^\w-]+/).includes(n)));
    return [used, wanted.length ? [`from Rattle.${name}.specs use ${wanted.join(', ')}`] : []];
  };
  const headed = (mod, lines, more) => {
    const [used, spec] = fromSpecs(lines);
    return ['from RattleGenerated.Prelude use ThisTarget', `mod ${mod} ⦃this_target : ThisTarget⦄ where`, '', ...more, ...spec, ...importsWithout([...used, ...spec]), '', ...used].join('\n') + '\n';
  };
  if (crate.invariants) {
    const given = uses(crate.invariants, 'given');
    files['proofs/Invariants.antt'] = headed('invariants', crate.invariants, given.length ? [`from Rattle.${name}.crate.given use ${given.join(', ')}`] : []);
  }
  const auto = ['pub ruleset default_tactic = (auto, append-nil, append_assoc)'];
  if (crate.proofs || crate.auto) {
    const lines = [...(crate.auto && !crate.proofs?.some((l) => l.includes('default_tactic')) ? auto : []), ...(crate.proofs ?? [])];
    const goals = uses(lines, 'goal');
    files['proofs/Lib.antt'] = headed('proofs', lines, ['from Rattle.core.specs.Lemmas.Auto use auto', ...(goals.length ? [`from Rattle.${name}.crate.needs use ${goals.join(', ')}`] : [])]);
  }
  return { files, skip: top.length, main };
}
