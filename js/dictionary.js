/**
 * Diccionario interactivo instantáneo (hover / tap) para cualquier palabra en inglés
 * en toda la página. Usa diccionario base integrado + glosario de lectura + biblioteca
 * del usuario + caché en localStorage + respaldo automático con Gemini si no está en caché.
 */

const CACHE_KEY = 'vocab_dict_cache_v1';

// Diccionario base de palabras frecuentes A1-B1 (respuesta en 0ms sin gastar API)
const BASE_DICT = {
  i: ['yo', 'ai'],
  you: ['tú / usted', 'iu'],
  he: ['él', 'ji'],
  she: ['ella', 'shi'],
  it: ['eso / ello', 'it'],
  we: ['nosotros', 'ui'],
  they: ['ellos / ellas', 'dei'],
  my: ['mi', 'mai'],
  your: ['tu / su', 'ior'],
  his: ['su (de él)', 'jis'],
  her: ['su (de ella)', 'jer'],
  our: ['nuestro', 'áuer'],
  their: ['su (de ellos)', 'der'],
  me: ['me / mí', 'mi'],
  him: ['lo / él', 'jim'],
  them: ['los / ellos', 'dem'],
  us: ['nos / nosotros', 'as'],
  the: ['el / la / los / las', 'de / di'],
  a: ['un / una', 'a'],
  an: ['un / una', 'an'],
  this: ['este / esta', 'dis'],
  that: ['ese / esa / que', 'dat'],
  these: ['estos / estas', 'dis'],
  those: ['esos / esas', 'dous'],
  and: ['y', 'and'],
  or: ['o', 'or'],
  but: ['pero', 'bat'],
  because: ['porque', 'bi-kós'],
  so: ['así que / tan', 'sou'],
  if: ['si (condicional)', 'if'],
  when: ['cuando', 'uen'],
  while: ['mientras', 'uáil'],
  where: ['donde', 'uer'],
  who: ['quién', 'ju'],
  what: ['qué', 'uat'],
  why: ['por qué', 'uai'],
  how: ['cómo', 'jau'],
  in: ['en / dentro de', 'in'],
  on: ['en / sobre', 'on'],
  at: ['en / a las', 'at'],
  to: ['a / para', 'tu'],
  for: ['para / por', 'for'],
  with: ['con', 'uid'],
  without: ['sin', 'ui-dáut'],
  from: ['de / desde', 'from'],
  of: ['de', 'ov'],
  about: ['sobre / acerca de', 'a-báut'],
  into: ['hacia adentro', 'ín-tu'],
  after: ['después de', 'áf-ter'],
  before: ['antes de', 'bi-fór'],
  during: ['durante', 'diú-rin'],
  under: ['debajo de', 'án-der'],
  over: ['sobre / encima', 'óu-ver'],
  between: ['entre', 'bi-tuín'],
  through: ['a través de', 'zru'],
  is: ['es / está', 'is'],
  am: ['soy / estoy', 'am'],
  are: ['eres / son / están', 'ar'],
  was: ['era / estaba / fue', 'uos'],
  were: ['eran / estaban / fueron', 'uer'],
  be: ['ser / estar', 'bi'],
  been: ['sido / estado', 'bin'],
  have: ['tener / haber', 'jav'],
  has: ['tiene / ha', 'jas'],
  had: ['tuvo / había', 'jad'],
  do: ['hacer', 'du'],
  does: ['hace', 'das'],
  did: ['hizo', 'did'],
  done: ['hecho', 'dan'],
  can: ['poder', 'kan'],
  could: ['podría / pudo', 'kud'],
  will: ['auxiliar futuro', 'uil'],
  would: ['auxiliar condicional', 'uud'],
  should: ['debería', 'shud'],
  must: ['debe', 'mast'],
  not: ['no', 'not'],
  no: ['no / ningún', 'nou'],
  yes: ['sí', 'ies'],
  go: ['ir', 'gou'],
  goes: ['va', 'gous'],
  went: ['fue', 'uent'],
  going: ['yendo / voy a', 'góu-in'],
  gone: ['ido', 'gon'],
  come: ['venir', 'kam'],
  came: ['vino', 'keim'],
  see: ['ver', 'si'],
  saw: ['vio', 'so'],
  seen: ['visto', 'sin'],
  look: ['mirar', 'luk'],
  looked: ['miró', 'lukt'],
  watch: ['ver / observar', 'uoch'],
  make: ['hacer / fabricar', 'meik'],
  made: ['hizo / hecho', 'meid'],
  take: ['tomar / llevar', 'teik'],
  took: ['tomó', 'tuk'],
  taken: ['tomado', 'téi-ken'],
  get: ['obtener / conseguir', 'guet'],
  got: ['obtuvo / consiguió', 'got'],
  give: ['dar', 'guiv'],
  gave: ['dio', 'gueiv'],
  say: ['decir', 'sei'],
  said: ['dijo', 'sed'],
  tell: ['contar / decir', 'tel'],
  told: ['contó / dijo', 'tould'],
  know: ['saber / conocer', 'nou'],
  knew: ['supo', 'niu'],
  think: ['pensar / creer', 'zink'],
  thought: ['pensó', 'zot'],
  want: ['querer', 'uont'],
  need: ['necesitar', 'nid'],
  like: ['gustar / como', 'laik'],
  love: ['amar / encantar', 'lav'],
  work: ['trabajar / trabajo', 'uerk'],
  worked: ['trabajó', 'uerkt'],
  play: ['jugar / tocar', 'plei'],
  run: ['correr / operar', 'ran'],
  ran: ['corrió / operó', 'raen'],
  walk: ['caminar', 'uok'],
  walked: ['caminó', 'uokt'],
  eat: ['comer', 'it'],
  ate: ['comió', 'eit'],
  drink: ['beber', 'drink'],
  sleep: ['dormir', 'slip'],
  open: ['abrir / abierto', 'óu-pen'],
  opened: ['abrió', 'óu-pend'],
  close: ['cerrar / cerca', 'klous'],
  start: ['empezar / arrancar', 'start'],
  started: ['empezó', 'stár-ted'],
  stop: ['parar / detener', 'stop'],
  check: ['revisar / verificar', 'chek'],
  checked: ['revisó', 'chekt'],
  find: ['encontrar', 'faind'],
  found: ['encontró', 'faund'],
  hear: ['escuchar / oír', 'jir'],
  heard: ['escuchó', 'jerd'],
  feel: ['sentir', 'fil'],
  felt: ['sintió', 'felt'],
  read: ['leer', 'rid'],
  write: ['escribir', 'rait'],
  wrote: ['escribió', 'rout'],
  good: ['bueno / bien', 'gud'],
  bad: ['malo', 'bad'],
  new: ['nuevo', 'niu'],
  old: ['viejo / antiguo', 'ould'],
  big: ['grande', 'big'],
  small: ['pequeño', 'smol'],
  long: ['largo', 'long'],
  short: ['corto', 'short'],
  fast: ['rápido', 'fast'],
  slow: ['lento', 'slou'],
  hot: ['caliente', 'jot'],
  cold: ['frío', 'kould'],
  dark: ['oscuro', 'dark'],
  light: ['luz / ligero', 'lait'],
  very: ['muy', 'vé-ri'],
  really: ['realmente', 'rí-a-li'],
  always: ['siempre', 'ól-ueis'],
  never: ['nunca', 'né-ver'],
  sometimes: ['a veces', 'sám-taims'],
  today: ['hoy', 'tu-déi'],
  yesterday: ['ayer', 'iés-ter-dei'],
  tomorrow: ['mañana', 'tu-mó-rou'],
  now: ['ahora', 'nau'],
  then: ['entonces / luego', 'den'],
  here: ['aquí', 'jir'],
  there: ['allí / hay', 'der'],
  every: ['cada / todos', 'év-ri'],
  all: ['todo / todos', 'ol'],
  some: ['algunos / algo de', 'sam'],
  many: ['muchos', 'mé-ni'],
  much: ['mucho', 'mach'],
  more: ['más', 'mor'],
  only: ['solo / solamente', 'óun-li'],
  also: ['también', 'ól-sou'],
  too: ['también / demasiado', 'tu'],
  again: ['otra vez / de nuevo', 'a-guén'],
  time: ['tiempo / vez', 'taim'],
  day: ['día', 'dei'],
  night: ['noche', 'nait'],
  morning: ['mañana', 'mór-nin'],
  evening: ['tarde / noche', 'ív-nin'],
  home: ['casa / hogar', 'joum'],
  house: ['casa', 'jaus'],
  room: ['cuarto / habitación', 'rum'],
  door: ['puerta', 'dor'],
  window: ['ventana', 'uín-dou'],
  water: ['agua', 'uó-ter'],
  food: ['comida', 'fud'],
  lunch: ['almuerzo', 'lanch'],
  dinner: ['cena', 'dí-ner'],
  coffee: ['café', 'kó-fi'],
  friend: ['amigo', 'frend'],
  people: ['gente / personas', 'pí-pol'],
  man: ['hombre', 'man'],
  woman: ['mujer', 'uú-man'],
  engine: ['motor', 'én-yin'],
  boat: ['barco / bote', 'bout'],
  ship: ['barco / buque', 'ship'],
  river: ['río', 'rí-ver'],
  city: ['ciudad', 'sí-ti'],
  world: ['mundo', 'uerld'],
  story: ['historia / cuento', 'stó-ri'],
  book: ['libro', 'buk'],
  music: ['música', 'miú-sik'],
  song: ['canción', 'song'],
  movie: ['película', 'mú-vi'],
  please: ['por favor', 'plis'],
  thank: ['agradecer', 'zank'],
  thanks: ['gracias', 'zanks'],
  hello: ['hola', 'je-lóu'],
  sorry: ['lo siento / perdón', 'só-ri'],
  one: ['uno', 'uan'],
  two: ['dos', 'tu'],
  three: ['tres', 'zri'],
  four: ['cuatro', 'for'],
  five: ['cinco', 'faiv'],
};

let dynamicCache = loadCache();

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(dynamicCache));
  } catch {
    // ignorar si localStorage está lleno
  }
}

/**
 * Registra palabras en caché local (ej. glosario de lectura o vocabulario Firestore del usuario).
 * @param {Array<{ word: string, translationEs: string, phoneticEs: string }>} entries
 */
export function registerDictionaryEntries(entries) {
  if (!Array.isArray(entries)) return;
  let changed = false;
  for (const item of entries) {
    const key = normalizeLookupWord(item?.word);
    if (!key || !item?.translationEs) continue;
    dynamicCache[key] = {
      translationEs: String(item.translationEs).trim(),
      phoneticEs: String(item.phoneticEs || '').trim(),
    };
    changed = true;
  }
  if (changed) saveCache();
}

export function normalizeLookupWord(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[^a-z']+|[^a-z']+$/g, '')
    .trim();
}

/**
 * Busca una palabra en caché local y diccionario base (0ms).
 */
export function lookupWordLocal(rawWord) {
  const key = normalizeLookupWord(rawWord);
  if (!key) return null;

  if (dynamicCache[key]) {
    return { word: key, ...dynamicCache[key] };
  }

  if (BASE_DICT[key]) {
    return {
      word: key,
      translationEs: BASE_DICT[key][0],
      phoneticEs: BASE_DICT[key][1],
    };
  }

  // Intentar forma singular simple si termina en 's' (ej. dishes -> dish, engines -> engine)
  if (key.endsWith('s') && key.length > 3) {
    const singular = key.slice(0, -1);
    if (dynamicCache[singular]) return { word: key, ...dynamicCache[singular] };
    if (BASE_DICT[singular]) {
      return { word: key, translationEs: BASE_DICT[singular][0], phoneticEs: BASE_DICT[singular][1] };
    }
  }

  return null;
}

/**
 * Envuelve cada palabra en inglés dentro de un texto plano con `<span class="dict-word">`
 * preservando espacios y puntuación, escapando HTML de forma segura.
 */
export function wrapEnglishWords(text) {
  const safe = String(text ?? '');
  return safe
    .split(/([A-Za-z][A-Za-z'-]*)/g)
    .map((part) => {
      if (/^[A-Za-z][A-Za-z'-]*$/.test(part)) {
        const clean = part.replace(/"/g, '&quot;');
        return `<span class="dict-word" data-dict-word="${clean}">${escapeHtml(part)}</span>`;
      }
      return escapeHtml(part);
    })
    .join('');
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
