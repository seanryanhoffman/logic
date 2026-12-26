// Makes content/probability/facts.json: the facts behind "How sure are you?". The things are picked by
// hand here, by the title of their English Wikipedia article; the numbers come from Wikidata (public
// domain), each with the id of its entry. Needs a connection. A value Wikidata itself is unsure about
// (several that differ) is left out and listed. Left out by hand, as wrong or shaky there: Tokyo Tower,
// the Empire State Building, Saudi Arabia's area, and people whose year depends on the old calendar.
//   node scripts/build-facts.mjs
import { writeFileSync } from 'node:fs';

const AGENT = 'logic-app-build/1.0';
const names = (s) => s.split(';').map((x) => x.trim()).filter(Boolean).map((x) => { const [title, shown] = x.split('='); return { title, shown: (shown ?? title).replaceAll("'", '’') }; });
const the = (s) => names(s).map((n) => ({ ...n, shown: `the ${n.shown}` }));

const COUNTRIES = names('France;Germany;Italy;Spain;Portugal;Poland;Austria;Hungary;Greece;Turkey;Norway;Sweden;Finland;Denmark;Iceland;Switzerland;Belgium;Ukraine;Romania;Bulgaria;Serbia;Croatia;Estonia;Latvia;Lithuania;Russia;China;Japan;South Korea;North Korea;Mongolia;Vietnam;Thailand;Indonesia;Malaysia;Singapore;India;Pakistan;Bangladesh;Nepal;Sri Lanka;Iran;Iraq;Saudi Arabia;Yemen;Israel;Egypt;Libya;Algeria;Morocco;Tunisia;Sudan;Ethiopia;Kenya;Tanzania;Uganda;Nigeria;Ghana;Angola;South Africa;Madagascar;Canada;Mexico;Cuba;Guatemala;Colombia;Venezuela;Peru;Ecuador;Bolivia;Brazil;Argentina;Chile;Uruguay;Paraguay;Australia;New Zealand;Papua New Guinea;Kazakhstan;Uzbekistan;Afghanistan;Syria;Jordan')
  .concat(the('United States;United Kingdom;Philippines;Czech Republic;Democratic Republic of the Congo'), [{ title: 'Netherlands', shown: 'the Netherlands' }, { title: 'Republic of Ireland', shown: 'Ireland' }]);

const TOPICS = [
  {
    id: 'mountain', property: 'P2044', per: 1, digits: 0, unit: 'metres', title: 'Mountains',
    ask: 'How high is {x}?', more: '{x} is higher than {y}.', over: '{x} is more than {n} metres high.', under: '{x} is less than {n} metres high.', says: '{x} is {n} metres high.',
    things: names('Mount Everest;Mount Fuji;Mount Vesuvius;Mont Blanc;Mount Etna;Aconcagua;Mount Elbrus;Mount Ararat;K2;Mount Olympus;Teide;Kangchenjunga;Denali;Nanga Parbat;Mount Kenya;Mauna Kea;Lhotse;Mount Kosciuszko;Chimborazo;Mount St. Helens;Ben Nevis;Mount Logan;Zugspitze;Mount Tambora;Table Mountain;Popocatépetl;Mount Pinatubo;Mount Erebus;Mount Rainier;Cotopaxi;Triglav;Mount Whitney;Grossglockner;Hekla;Mount Roraima;Mount Kinabalu;Mount Kilimanjaro').concat(the('Matterhorn')),
  },
  {
    id: 'river', property: 'P2043', per: 1000, digits: 0, unit: 'kilometres', title: 'Rivers',
    ask: 'How long is {x}?', more: '{x} is longer than {y}.', over: '{x} is more than {n} kilometres long.', under: '{x} is less than {n} kilometres long.', says: '{x} is {n} kilometres long.',
    things: the('Nile;Amazon River=Amazon;Danube;Rhine;Volga;Mississippi River=Mississippi;Ganges;Congo River=Congo;Yangtze;Indus River=Indus;Niger River=Niger;Yellow River;Euphrates;Seine;River Thames=Thames;Tigris;Dnieper;Jordan River=Jordan;Elbe;Vistula;Mekong;Amur;Ob River=Ob;Brahmaputra River=Brahmaputra;Lena River=Lena;Ural (river)=Ural;Po (river)=Po;Don (river)=Don;Missouri River=Missouri;Loire;Rhône;Oder;Tiber;Yenisei;Tagus;Orinoco;Colorado River=Colorado;Yukon River=Yukon;Hudson River=Hudson;Ebro;Rio Grande;Columbia River=Columbia;Zambezi;Limpopo River=Limpopo;Orange River;Moselle;Murray River=Murray;Neckar;Main (river)=Main;Garonne;Guadalquivir;Mackenzie River=Mackenzie'),
  },
  {
    id: 'area', property: 'P2046', per: 1e6, digits: 0, unit: 'square kilometres', title: 'Countries: size',
    ask: 'How large is {x}?', more: '{x} is larger than {y}, by area.', over: '{x} covers more than {n} square kilometres.', under: '{x} covers less than {n} square kilometres.', says: '{x} covers {n} square kilometres.',
    things: COUNTRIES.filter((c) => c.title !== 'Saudi Arabia'),
  },
  {
    id: 'people', property: 'P1082', per: 1e6, digits: 1, unit: 'million people', title: 'Countries: people', dated: true,
    ask: 'How many people live in {x}?', more: 'More people live in {x} than in {y}.', over: 'More than {n} million people live in {x}.', under: 'Fewer than {n} million people live in {x}.', says: '{x} has {n} million people.',
    things: COUNTRIES,
  },
  {
    id: 'born', property: 'P569', year: true, unit: '', title: 'People: when they were born',
    ask: 'In what year was {x} born?', more: '{x} was born after {y}.', over: '{x} was born after {n}.', under: '{x} was born before {n}.', says: '{x} was born in {n}.',
    things: names('Leonardo da Vinci;Michelangelo;Galileo Galilei;Gottfried Wilhelm Leibniz;Johann Sebastian Bach;Wolfgang Amadeus Mozart;Ludwig van Beethoven;Napoleon;Jane Austen;Charles Darwin;Abraham Lincoln;Karl Marx;Florence Nightingale;Leo Tolstoy;Fyodor Dostoevsky;Friedrich Nietzsche;Vincent van Gogh;Sigmund Freud;Nikola Tesla;Marie Curie;Mahatma Gandhi;Vladimir Lenin;Winston Churchill;Albert Einstein;Pablo Picasso;Franz Kafka;Virginia Woolf;Charlie Chaplin;Agatha Christie;J. R. R. Tolkien;Ernest Hemingway;Walt Disney;Salvador Dalí;Frida Kahlo;Alan Turing;Nelson Mandela;Rosa Parks;Marilyn Monroe;Anne Frank;Martin Luther King Jr.;Elvis Presley;John Lennon;Bruce Lee;Yuri Gagarin;Ada Lovelace;George Boole;Gottlob Frege;Bertrand Russell;Kurt Gödel;Ludwig Wittgenstein;René Descartes;Immanuel Kant;Voltaire;Blaise Pascal;Carl Friedrich Gauss;Leonhard Euler;Pierre-Simon Laplace;Rembrandt;Nicolaus Copernicus;Martin Luther;Benjamin Franklin;George Washington;Frédéric Chopin;Pyotr Ilyich Tchaikovsky;Oscar Wilde;Mark Twain;Charles Dickens;Victor Hugo;Louis Pasteur;Thomas Edison;Alexander Graham Bell;Grace Hopper;John von Neumann;Srinivasa Ramanujan;Emmy Noether;Andrey Kolmogorov'),
  },
  {
    id: 'film', property: 'P577', year: true, first: true, unit: '', title: 'Films',
    ask: 'In what year did “{x}” come out?', more: '“{x}” came out after “{y}”.', over: '“{x}” came out after {n}.', under: '“{x}” came out before {n}.', says: '“{x}” came out in {n}.',
    things: names('Metropolis (1927 film)=Metropolis;Modern Times (film)=Modern Times;Snow White and the Seven Dwarfs (film)=Snow White and the Seven Dwarfs;Gone with the Wind (film)=Gone with the Wind;Citizen Kane;Casablanca (film)=Casablanca;Seven Samurai;Singin\' in the Rain;Psycho (1960 film)=Psycho;Vertigo (film)=Vertigo;The Good, the Bad and the Ugly;2001: A Space Odyssey;A Clockwork Orange (film)=A Clockwork Orange;The Godfather;Jaws (film)=Jaws;Star Wars (film)=Star Wars;Alien (film)=Alien;Apocalypse Now;The Shining (film)=The Shining;Blade Runner;E.T. the Extra-Terrestrial;Back to the Future;My Neighbor Totoro;Die Hard;Goodfellas;The Silence of the Lambs (film)=The Silence of the Lambs;Jurassic Park (1993 film)=Jurassic Park;Schindler\'s List;The Lion King;Pulp Fiction;Forrest Gump;The Shawshank Redemption;Toy Story;Titanic (1997 film)=Titanic;The Matrix;Fight Club;Gladiator (2000 film)=Gladiator;Spirited Away;Amélie;The Pianist (2002 film)=The Pianist;Finding Nemo;Shrek;The Dark Knight;WALL-E;Avatar (2009 film)=Avatar;Inception;Interstellar (film)=Interstellar;Frozen (2013 film)=Frozen;Parasite (2019 film)=Parasite'),
  },
  {
    id: 'building', property: 'P2048', per: 1, digits: 0, unit: 'metres', title: 'Buildings',
    ask: 'How tall is {x}?', more: '{x} is taller than {y}.', over: '{x} is more than {n} metres tall.', under: '{x} is less than {n} metres tall.', says: '{x} is {n} metres tall.',
    things: names('Burj Khalifa;Cologne Cathedral;Big Ben;Tokyo Skytree;Willis Tower;Merdeka 118').concat(the('Eiffel Tower;Shanghai Tower;Great Pyramid of Giza;Leaning Tower of Pisa;Fernsehturm Berlin=Berlin TV tower;Space Needle;Washington Monument;Gateway Arch;Atomium;Woolworth Building;Ostankino Tower=Ostankino Tower in Moscow;Oriental Pearl Tower;Arc de Triomphe;Brandenburg Gate')),
  },
  {
    id: 'element', property: 'P1086', per: 1, digits: 0, unit: '', title: 'Elements',
    ask: 'What is the atomic number of {x}? (That’s how many protons it has.)', more: 'The atomic number of {x} is higher than that of {y}.', over: 'The atomic number of {x} is above {n}.', under: 'The atomic number of {x} is below {n}.', says: 'The atomic number of {x} is {n}.',
    things: names('Helium;Lithium;Carbon;Nitrogen;Oxygen;Fluorine;Neon;Sodium;Magnesium;Aluminium;Silicon;Phosphorus;Sulfur;Chlorine;Potassium;Calcium;Titanium;Chromium;Manganese;Iron;Cobalt;Nickel;Copper;Zinc;Arsenic;Bromine;Krypton;Silver;Tin;Iodine;Xenon;Barium;Tungsten;Platinum;Gold;Mercury (element)=Mercury;Lead;Bismuth;Radon;Radium;Uranium;Plutonium').map((n) => ({ ...n, shown: n.shown.toLowerCase() })),
  },
];
const CITIES = names('London;Paris;Berlin;Madrid;Rome;Lisbon;Vienna;Warsaw;Moscow;Kyiv;Istanbul;Athens;Cairo;Stockholm;Oslo;Helsinki;Reykjavík;Dublin;Amsterdam;New York City=New York;Los Angeles;Chicago;Mexico City;Havana;Bogotá;Lima;Buenos Aires;Rio de Janeiro;Santiago;Lagos;Nairobi;Cape Town;Addis Ababa;Dakar;Casablanca;Tehran;Baghdad;Dubai;Karachi;Mumbai;Delhi;Bangkok;Singapore;Jakarta;Manila;Hong Kong;Beijing;Shanghai;Seoul;Tokyo;Sydney;Perth;Auckland;Honolulu;Anchorage, Alaska=Anchorage');

async function sparql(query) {
  for (let i = 0; ; i++) {
    const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', headers: { 'User-Agent': AGENT, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }) });
    if (r.ok) return (await r.json()).results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
    if (i === 4) throw new Error(`Wikidata answered ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)));
  }
}
const find = (things) => `VALUES ?title { ${things.map((t) => `${JSON.stringify(t.title)}@en`).join(' ')} } ?page schema:name ?title; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?item.`;
const idOf = (url) => url.split('/').pop();
const dropped = [];

const topics = [];
for (const { id, property, per, digits, year, first, dated, things, ...words } of TOPICS) {
  const time = `psv:${property} ?n. ?n wikibase:timeValue ?v; wikibase:timePrecision ?pr. FILTER(?pr >= 9)`;
  const amount = property === 'P1082' || property === 'P1086' ? `ps:${property} ?v.` : `psn:${property}/wikibase:quantityAmount ?v.`;
  const rows = await sparql(`SELECT ?title ?item ?v ?when WHERE { ${find(things)} ?item p:${property} ?st. ?st ${first ? '' : 'a wikibase:BestRank;'} ${year ? time : amount} OPTIONAL { ?st pq:P585 ?when } }`);
  const facts = [];
  for (const t of things) {
    const mine = rows.filter((r) => r.title === t.title);
    const values = mine.map((r) => (year ? Number(/^-?\d+/.exec(r.v)[0]) : Number(r.v) / per));
    if (!values.length) { dropped.push(`${id}: ${t.title}: no value`); continue; }
    if (first) values.splice(0, values.length, Math.min(...values));
    if (year ? new Set(values).size > 1 : Math.max(...values) > Math.min(...values) * 1.02) { dropped.push(`${id}: ${t.title}: ${values.join(' or ')}`); continue; }
    const when = mine[0].when?.slice(0, 4);
    if (dated && !(Number(when) >= 2019)) { dropped.push(`${id}: ${t.title}: from ${when ?? 'an unknown year'}`); continue; }
    facts.push([idOf(mine[0].item), t.shown, year ? values[0] : Number(values[0].toFixed(digits)), ...(dated ? [Number(when)] : [])]);
  }
  topics.push({ id, ...words, ...(year ? { year } : {}), facts });
}

// Distances are worked out from where the cities are, along the shortest way over the globe.
const places = await sparql(`SELECT ?title ?item ?lat ?lon WHERE { ${find(CITIES)} ?item p:P625 ?st. ?st a wikibase:BestRank; psv:P625 ?g. ?g wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon. }`);
const at = CITIES.flatMap((c) => { const p = places.find((r) => r.title === c.title); if (!p) dropped.push(`distance: ${c.title}`); return p ? [{ id: idOf(p.item), shown: c.shown, lat: (Number(p.lat) * Math.PI) / 180, lon: (Number(p.lon) * Math.PI) / 180 }] : []; });
const km = (a, b) => 2 * 6371 * Math.asin(Math.sqrt(Math.sin((a.lat - b.lat) / 2) ** 2 + Math.cos(a.lat) * Math.cos(b.lat) * Math.sin((a.lon - b.lon) / 2) ** 2));
const pairs = [];
for (let i = 0; i < at.length; i++) for (const step of [1, 7, 16, 23]) { const [a, b] = [at[i], at[(i + step) % at.length]]; pairs.push([`${a.id}-${b.id}`, `${a.shown} to ${b.shown}`, Math.round(km(a, b) / 10) * 10]); }
topics.push({ id: 'distance', title: 'Distances', unit: 'kilometres', ask: 'How far is it from {x}, as the crow flies?', more: 'As the crow flies, it’s further from {x} than from {y}.', over: 'As the crow flies, it’s more than {n} kilometres from {x}.', under: 'As the crow flies, it’s less than {n} kilometres from {x}.', says: 'From {x} it’s {n} kilometres.', facts: pairs });

const file = { source: { name: 'Wikidata', url: 'https://www.wikidata.org', license: 'CC0 (public domain)', retrieved: new Date().toISOString().slice(0, 10) }, topics };
writeFileSync('content/probability/facts.json', `${JSON.stringify(file, null, 1).replace(/\[\s+("Q[^\]]*?)\s+\]/g, (_, x) => `[${x.replace(/\s*\n\s*/g, ' ')}]`)}\n`);
console.log(topics.map((t) => `${t.id} ${t.facts.length}`).join(', '));
console.log(`Left out:\n${dropped.join('\n')}`);
