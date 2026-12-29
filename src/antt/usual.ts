/** The names that contracts and proofs mostly need. An AnTT file brings in nothing by itself. */
export const USUAL = [
  'from Prim.Native.Nat use suc, zero, ℕ, ◌%◌, ◌*◌, ◌+◌, ◌-◌, ◌/◌, ◌<◌, ◌≤◌, ◌^◌',
  'from native.Bool use eqb, leb, ltb',
  'from native.List use drop, elements, get_elem?, get_or, length, lengths, set, take',
  'from std.Bool use Bool, cond, false, true, ◌&&◌, ◌||◌',
  'from std.List use List, [], append-nil, append_assoc, ◌++◌, ◌∷◌',
  'from std.Logic use inl, inr, ◌≢◌, ◌⊎◌',
  'from std.Option use Option, none, some',
  'from std.Path use ap, refl, sym, ◌∙◌, ◌≡◌',
];
