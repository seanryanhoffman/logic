/** Programs in Sprig for the Lab, each with its name. */
export const EXAMPLES: [string, string][] = [
  ['Prime numbers', `// Prints the prime numbers below n.
let n = 50;
let prime = list(n, true);
for i in 2..n {
  if prime[i] {
    print(i);
    let k = i + i;
    while k < n {
      prime[k] = false;
      k = k + i;
    }
  }
}`],
  ['Fibonacci', `fn fib(n) {
  if n < 2 { return n; }
  return fib(n - 1) + fib(n - 2);
}
print(fib(15));`],
  ['A circle', `// Lights every dot that's about 6 away from the middle.
for y in 0..16 {
  for x in 0..16 {
    let a = 2 * x - 15;
    let b = 2 * y - 15;
    let far = a * a + b * b;
    if far > 120 and far < 180 { dot(x, y); }
  }
}`],
  ['Sorting', `fn sort(x) {
  for i in 1..len(x) {
    let v = x[i];
    let k = i;
    while k > 0 and x[k - 1] > v {
      x[k] = x[k - 1];
      k = k - 1;
    }
    x[k] = v;
  }
}
let numbers = [5, 3, 9, 1, 7];
sort(numbers);
for i in 0..len(numbers) { print(numbers[i]); }`],
];

/** The same in Spati, the language in Lojban words. camxes accepts each of them (tests/sprig.test.ts). */
export const SPATI_EXAMPLES: [string, string][] = [
  ['Prime numbers', `li ma'o py boi ny zo'u tu'e
  li re goi dy
  .i ca'o lo nu li dy pi'i dy na zmadu li ny zo'u tu'e
    va'o lo nu li ny na'u ve dilcu te'u dy du li no zo'u tu'e li no danfu tu'u
    .i dy binxo li dy su'i pa
  tu'u
  .i li pa danfu
tu'u
.i li re goi ny
.i ca'o lo nu li ny mleca li muno zo'u tu'e
  va'o lo nu li ma'o py boi ny du li pa zo'u tu'e ko ciska li ny tu'u
  .i ny binxo li ny su'i pa
tu'u`],
  ['Fibonacci', `li ma'o fy boi ny zo'u tu'e
  va'o lo nu li ny mleca li re zo'u tu'e li ny danfu tu'u
  .i li ma'o fy boi vei ny vu'u pa ve'o ku'e su'i ma'o fy boi vei ny vu'u re danfu
tu'u
.i ko ciska li ma'o fy boi pamu`],
  ['Greeting', `ko ciska lu coi munje li'u
.i li ci goi ny
.i ca'o lo nu li ny zmadu li no zo'u tu'e
  ko ciska li ny
  .i ny binxo li ny vu'u pa
tu'u
.i ko ciska lu co'o munje li'u`],
  ['A line of dots', `li no goi xy
.i ca'o lo nu li xy mleca li paxa zo'u tu'e
  ko ciska lo mokca be li xy ce'o li xy
  .i ko ciska lo mokca be li xy ce'o li pamu vu'u xy
  .i xy binxo li xy su'i pa
tu'u`],
];
