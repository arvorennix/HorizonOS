/**
 * dictionary.js — compact English word list for Horizon Keys suggestions,
 * spelling detection, and autocorrect. No network needed.
 */

const WORDS = `
hello hi hey thanks thank you okay ok sorry welcome
i a an to going within about above across act action add after again against age ago agree air all allow almost alone along already also although always am among amount and another answer any anyone anything appear apple apply April area aren arm around arrive art as ask at August away baby back bad bag ball bank base be because become bed been before begin behind being believe bell best better between big bill bit black block blue board boat body book both box boy break bring brother build bus business but buy by call camera can car card care carry case cat catch cause cell center certain chair chance change check child choose church city class clean clear clock close cloud coffee cold college color come common company computer control cool corner cost could country course cover create cross crowd cup cut dark data day dead deal dear December decide deep did die different dinner do doctor dog door down draw dream drive drop dry during each ear early earth easy eat edge effect egg eight either else end enough enter even ever every everyone everything example eye face fact fall family far farm fast father feel feet few field figure file fill find fine fire first fish five floor fly follow food foot for force forest forget form found four free fresh Friday friend from front full fun game garden gas gave get girl give glad glass go gold good got government great green ground group grow guess gun had hair half hand happen happy hard has hat have he head hear heart heat heavy help her here high him his history hit hold home hope horse hospital hot hour house how however huge human hundred hurt idea if important in include info inside instead interest into is island issue it item its job join just keep key kid kill kind king kitchen knew know known lady lake land large last late later laugh law lay lead learn leave left leg less let letter level lie life light like line list listen little live long look lose lot loud love low machine made main major make man many map mark market master match material matter may maybe me mean measure meat meet member memory message method middle might mile milk mind mine minute miss modern moment Monday money month more morning most mother mountain move much music must my name nation natural near necessary need never new news next nice night nine no noise none noon normal north nose not note nothing notice now number of off offer office often oil old on once one only open or order other our out outside over own page paper parent part party pass past people perhaps person phone photo pick picture piece place plan plant play please point police policy poor pop position possible power practice prepare present press pretty price print probably problem process produce program promise public pull push put question quick quiet quite race radio rain raise ran range rather reach read ready real reason receive record red remember repeat report rest result return rich right ring river road rock room round rule run safe said same save saw say school science score sea season seat second see seem seen sell send sense sentence September serve set seven several shall she short should show side sign simple since sing single sister sit six size sky sleep slow small smile snow so social soft some someone something sometimes son song soon sound south space speak special spell spend spring stand star start state station stay step still stone stop store story street strong student study stuff style subject success such sudden sugar summer sun Sunday sure surface system table take talk tall teach team tell ten term test than thank that the their them then there these they thing think third this those though thought three through throw Thursday time tire title today together told tomorrow tone too took top total touch toward town track trade train travel tree trip trouble true try Tuesday turn two type under understand unit until up upon us use usually value very voice wait walk wall want war warm wash watch water way we wear weather Wednesday week weight well went were west what when where whether which while white who whole why wide wife will win wind window winter wish with without woman wonder wood word work world would write wrong yard yeah year yellow yes yesterday yet you young your
i'm it's don't can't won't i'll i've i'd you're you've you'll we're we've they're they've he's she's that's what's there's here's let's isn't aren't wasn't weren't doesn't didn't couldn't wouldn't shouldn't haven't hasn't hadn't
hello hi hey thanks thank okay ok please sorry welcome morning afternoon evening night goodbye bye awesome great good nice cool fine happy sad angry tired excited ready busy free easy hard fast slow quick early late new old big small long short high low hot cold warm wet dry clean dirty full empty open closed rich dark light bright safe loud quiet soft sweet sour fresh beautiful pretty ugly funny boring fun interesting important special different same similar simple difficult possible impossible correct wrong right true false real fake whole half
today tomorrow yesterday week weekend month year hour minute second moment time clock alarm timer stopwatch
morning noon afternoon evening tonight
january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday
red orange yellow green blue purple pink black white gray grey brown gold silver
one two three four five six seven eight nine ten eleven twelve twenty thirty forty fifty hundred thousand million
zero first second third last next
north south east west left right up down near far
home house room kitchen bedroom bathroom garden door window wall floor roof stairs table chair bed sofa desk lamp mirror clock shelf drawer box bag key lock
water coffee tea milk juice food bread rice egg meat fish fruit apple banana orange cake sugar salt soup pizza burger
school class teacher student lesson book pen pencil paper note notebook test exam homework
work office job boss meeting email message phone call computer laptop screen keyboard mouse tablet camera photo picture video music song movie game
friend family mother father mom dad brother sister son daughter baby child kid parent grandmother grandfather cousin uncle aunt
dog cat bird fish horse cow sheep pig animal
car bus train bike plane boat ship road street city town village country world
weather sun moon star sky cloud rain snow wind storm thunder hot cold sunny cloudy windy
book story news article paper magazine letter
money price cost buy sell shop store market pay card coin
health doctor hospital medicine pain hurt sick well ill
travel trip journey holiday vacation hotel map ticket
happy sad love like hate want need wish hope feel think know understand remember forget learn teach believe guess mean
go come walk run jump sit stand sleep wake eat drink cook read write draw sing dance play work study learn talk speak listen hear see look watch
make do get give take put bring carry send receive find lose keep hold open close start stop begin finish continue wait stay leave arrive return turn move change grow
say tell ask answer call reply shout whisper
can could will would shall should may might must
am is are was were be been being have has had do does did done
this that these those here there where when why how what which who whom whose
very really quite too also just only even still already yet again once
and but or so because if then than as while until unless although though since before after during
in on at by for with about from into onto over under above below between among through across along around near behind beside
not no yes maybe perhaps always never often sometimes usually rarely
all any some none every each both few many much more most less least other another such same own
`;

export const WORD_LIST = [...new Set(WORDS.split(/\s+/).filter(Boolean))];
export const WORD_SET = new Set(WORD_LIST);

/** Contracted forms keep the apostrophe */
const CONTRACTIONS = WORD_LIST.filter((w) => w.includes("'"));

const CONTRACTION_BY_BARE = new Map(CONTRACTIONS.map((w) => [w.replace(/'/g, ''), w]));

/** Common typos that general rules should not have to guess. */
const TYPOS = {
  teh: 'the', hte: 'the', adn: 'and', nad: 'and', taht: 'that', thier: 'their',
  recieve: 'receive', seperate: 'separate', definately: 'definitely', wich: 'which',
  waht: 'what', yuo: 'you', nto: 'not', ot: 'to', si: 'is', becuase: 'because',
  beacuse: 'because', freind: 'friend', occured: 'occurred', untill: 'until',
  allready: 'already', tomorow: 'tomorrow', wierd: 'weird', beleive: 'believe',
  calender: 'calendar', foriegn: 'foreign', goverment: 'government', enviroment: 'environment',
  truely: 'truly', writting: 'writing', begining: 'beginning', wrok: 'work', tiem: 'time',
  htey: 'they', yoru: 'your', dont: "don't",
};

export function isWord(word) {
  if (!word) return false;
  const w = word.toLowerCase();
  if (WORD_SET.has(w)) return true;
  if (w.length > 3 && w.endsWith('s') && WORD_SET.has(w.slice(0, -1))) return true;
  if (w.length > 4 && w.endsWith('es') && WORD_SET.has(w.slice(0, -2))) return true;
  if (w.length > 5 && w.endsWith('ed') && WORD_SET.has(w.slice(0, -2))) return true;
  if (w.length > 5 && w.endsWith('ed') && WORD_SET.has(w.slice(0, -1))) return true;
  if (w.length > 5 && w.endsWith('ing') && WORD_SET.has(w.slice(0, -3))) return true;
  if (w.length > 4 && w.endsWith('ly') && WORD_SET.has(w.slice(0, -2))) return true;
  if (w.length > 5 && w.endsWith('er') && WORD_SET.has(w.slice(0, -2))) return true;
  if (w.length > 5 && w.endsWith('er') && WORD_SET.has(w.slice(0, -1))) return true;
  if (w.length > 5 && w.endsWith('est') && WORD_SET.has(w.slice(0, -3))) return true;
  return false;
}

const FREQ = new Map(WORD_LIST.map((w, i) => [w, i]));

/** Words that start with prefix. An exact word comes first, then completions in frequency order. */
export function suggestPrefix(prefix, limit = 3) {
  const p = String(prefix || '').toLowerCase();
  if (!p) return [];
  const out = [];
  if (WORD_SET.has(p)) out.push(p);
  for (const w of WORD_LIST) {
    if (out.length >= limit) break;
    if (w === p || !w.startsWith(p)) continue;
    out.push(w);
  }
  return out.slice(0, limit);
}

function matchCase(raw, cand) {
  if (raw.length > 1 && raw === raw.toUpperCase()) return cand.toUpperCase();
  if (/^[A-Z]/.test(raw)) return cand.charAt(0).toUpperCase() + cand.slice(1);
  return cand;
}

/** True when `a` and `b` differ by exactly one adjacent letter swap (teh -> the). */
function isAdjacentSwap(a, b) {
  if (a.length !== b.length) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (i + 1 >= a.length) return false;
  if (a[i] !== b[i + 1] || a[i + 1] !== b[i]) return false;
  return a.slice(i + 2) === b.slice(i + 2);
}

/** True when one string is the other plus exactly one extra letter. */
function oneLetterApart(a, b) {
  const short = a.length <= b.length ? a : b;
  const long = a.length <= b.length ? b : a;
  if (long.length !== short.length + 1) return false;
  let i = 0;
  let j = 0;
  let gaps = 0;
  while (i < short.length && j < long.length) {
    if (short[i] === long[j]) { i++; j++; } else { gaps++; j++; if (gaps > 1) return false; }
  }
  return true;
}

/** Damerau-Levenshtein distance, capped for speed. */
function editDistance(a, b) {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 2) return 9;
  const d = Array.from({ length: la + 1 }, (_, i) => [i]);
  for (let j = 1; j <= lb; j++) d[0][j] = j;
  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + cost);
      d[i][j] = v;
    }
  }
  return d[la][lb];
}

/** Best spelling correction for a typed word, or null when it is already fine. */
export function correctWord(word) {
  const w = String(word || '').toLowerCase();
  if (!w || /\d/.test(w)) return null;
  if (TYPOS[w]) return TYPOS[w];
  if (WORD_SET.has(w) || isWord(w) || w.includes("'")) return null;
  // Missing apostrophe in a contraction: dont -> don't, cant -> can't, im -> i'm.
  if (CONTRACTION_BY_BARE.has(w)) return CONTRACTION_BY_BARE.get(w);
  if (w.length < 3) return null;
  const maxDiff = w.length >= 7 ? 2 : 1;
  let best = null;
  let bestScore = Infinity;
  for (const cand of WORD_LIST) {
    if (cand.includes("'") || cand[0] !== w[0]) continue;
    if (Math.abs(cand.length - w.length) > maxDiff) continue;
    let rank = -1;
    if (cand.length === w.length && isAdjacentSwap(w, cand)) {
      rank = 0; // recieve -> receive
    } else if (oneLetterApart(w, cand)) {
      const long = cand.length > w.length ? cand : w;
      let doubled = false;
      if (long.length > 1) {
        for (let i = 1; i < long.length; i++) if (long[i] === long[i - 1]) { doubled = true; break; }
      }
      if (doubled) rank = 0; // helo -> hello
      else if (w.length >= 4) rank = 1; // wich -> which
    }
    if (rank < 0) continue;
    const score = rank * 100000 + (FREQ.get(cand) || 0);
    if (score < bestScore) { bestScore = score; best = cand; }
  }
  return best;
}

/**
 * Bar suggestions for the current word being typed.
 * A correctly typed word gets completions only. A partial or misspelled word
 * gets a spelling fix first, then completions. Returns [{ label, value, kind }].
 */
export function barSuggestions(token, limit = 3) {
  const raw = String(token || '');
  if (!raw) return [];
  const lower = raw.toLowerCase();
  const valid = isWord(lower) || lower === 'i';
  const out = [];
  const seen = new Set();
  const push = (value, kind) => {
    if (!value || out.length >= limit) return;
    const key = value.toLowerCase();
    if (seen.has(key) || key === lower) return;
    seen.add(key);
    out.push({ label: value, value, kind });
  };
  if (!valid) {
    const fix = correctWord(lower);
    if (fix) push(matchCase(raw, fix), 'fix');
  }
  suggestPrefix(lower, limit + 1).forEach((w) => push(matchCase(raw, w), 'word'));
  return out;
}

/**
 * What the spacebar should commit for the current word token, or null when the
 * token must stay as typed. One rule for both the suggestion bar and space:
 * valid words and unknown words are left alone; typos are corrected; partial
 * words complete to the top suggestion.
 */
export function commitToken(token) {
  const raw = String(token || '');
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === 'i') return raw === 'I' ? null : 'I';
  if (isWord(lower)) return null;
  const fix = correctWord(lower);
  if (fix) return matchCase(raw, fix);
  const prefix = suggestPrefix(lower, 2);
  if (prefix.length && prefix[0].toLowerCase() !== lower) return matchCase(raw, prefix[0]);
  return null;
}

export default { WORD_LIST, WORD_SET, isWord, suggestPrefix, correctWord, barSuggestions, commitToken };
