// Sentence suites: one sentence per line, "#" for a comment, on its own line or after a sentence.

export interface SuiteLine {
  text: string;
  note: string;
}

export function readSuite(file: string): SuiteLine[] {
  return file
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const [text, ...note] = l.split(/\s+#\s*/);
      return { text: text!.trim(), note: note.join(' # ').trim() };
    });
}

/** A line of structure.txt: the sentence, and for each predicate which words fill which places. */
export interface PlacesLine {
  text: string;
  places: { word: string; fill: Record<number, string> }[];
  note: string;
}

export function readPlaces(file: string): PlacesLine[] {
  return readSuite(file).map(({ text: line, note }) => {
    const [text, spec = ''] = line.split(/\s*\|\s*/);
    const places = spec.split(/\s*;\s*/).map((p) => {
      const [word, fills = ''] = p.split(':');
      const fill = Object.fromEntries([...fills.matchAll(/(\d)=([^,]+)/g)].map((m) => [Number(m[1]), m[2]!.trim()]));
      return { word: word!.trim(), fill };
    });
    return { text: text!, places, note };
  });
}
