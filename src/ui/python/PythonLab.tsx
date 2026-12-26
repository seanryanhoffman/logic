import { Files } from './PyCode';
import { PyPlayground } from './PyPlayground';

/** The Lojban word list from the course, ready to be opened by any program. */
const FILES = { 'words.tsv': '@words.tsv' };

const FIRST = `# Count the letters of a word.
def letters(word):
    counts = {}
    for letter in word:
        counts[letter] = counts.get(letter, 0) + 1
    return counts

print(letters("lojban"))
`;

/** Free Python: write a program, run it, look at what it made. */
export function PythonLab({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  return (
    <section className="panel" aria-label="Python">
      <p className="muted small">Python 3.14, running inside the app, with its standard library. Each run starts afresh. A program that never ends is stopped after a while. The course’s Lojban word list is in its folder.</p>
      <Files files={FILES} />
      <PyPlayground program={value ?? FIRST} onProgram={onChange} files={FILES} line={value === null ? 'letters("gerku")' : ''} />
    </section>
  );
}
