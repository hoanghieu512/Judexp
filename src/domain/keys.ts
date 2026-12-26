/**
 * Entity key normalization.
 *
 * A key is the thing that does not change; a label is the thing you see.
 * Keys are what lookups and merges compare, so they must be stable across
 * the many ways the same entity gets written down.
 */

/** Generic shop words that carry no identity, stripped only at the start. */
const GENERIC_PREFIXES = ['nha hang', 'cua hang', 'quan', 'tiem'];

const STROKED_D_OR_ETH = /[đĐðÐ]/g;
const PLATE_TEXT = /^[0-9a-zA-ZđĐðÐ\s.\-]+$/;
const WRITTEN_GENERIC_PREFIX =
  /^[^\p{L}\p{N}]*(?:(?:nhà|nha|cửa|cua)[^\p{L}\p{N}]+(?:hàng|hang)|quán|quan|tiệm|tiem)(?![\p{L}\p{M}\p{N}])/iu;
const LONE_LETTER_THEN_NUMBER = /(^| )(\p{L}) (?=\p{N})/gu;
const LONE_LETTER_JOINED_TO_NUMBER = /(^| )(\p{L})(?=\p{N})/gu;
const VIETNAMESE_MARKS = /[\u0300-\u036fđĐðÐ]/;

/**
 * Plate key: keep letters and digits only, upper case.
 * `59H1-234.56`, `59-H1 23456` and ` 59h1 234 56 ` all collapse to `59H123456`.
 */
export function normalizePlate(raw: string): string {
  return raw.replace(STROKED_D_OR_ETH, 'D').replace(/[^0-9a-zA-Z]/g, '').toUpperCase();
}

/**
 * Whether typed text reads as (part of) a plate rather than a name: plate
 * characters and separators only, at least two digits, and at most two
 * letters, since a Vietnamese plate carries one or two (`59H1`, `29LD`).
 * Only wording depends on this; search treats every query both ways.
 */
export function looksLikePlate(raw: string): boolean {
  if (!PLATE_TEXT.test(raw.trim())) return false;
  const compact = normalizePlate(raw);
  const digits = compact.replace(/[^0-9]/g, '').length;
  const letters = compact.length - digits;
  return digits >= 2 && letters <= 2;
}

/**
 * Whether typed text is a whole Vietnamese plate, not a fragment: two
 * province digits, one or two series letters, then four to six digits
 * (`51A1234`, `51A12345`, `59H123456`, `29LD12345`). Only a whole plate can
 * name a driver nobody has met yet.
 */
export function looksLikeFullPlate(raw: string): boolean {
  if (!PLATE_TEXT.test(raw.trim())) return false;
  return /^\d{2}[A-Z]{1,2}\d{4,6}$/.test(normalizePlate(raw));
}

/**
 * A name folded to plain words: drop diacritics, lower case, turn punctuation
 * into word breaks, collapse whitespace. `đ` needs its own rule: it is not a
 * composed character, so NFD leaves it untouched.
 *
 * Punctuation is how the same sign gets typed differently ("Ba Ghi - Q7",
 * "Ba Ghi Q7"), so it carries no identity. Apostrophes are dropped instead of
 * breaking the word, so "McDonald's" stays one word.
 */
export function foldName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(STROKED_D_OR_ETH, 'd')
    .toLowerCase()
    .replace(/['’‘]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LONE_LETTER_THEN_NUMBER, '$1$2');
}

export function separateLetterFromNumber(folded: string): string {
  return folded.replace(LONE_LETTER_JOINED_TO_NUMBER, '$1$2 ');
}

export function hasVietnameseMarks(raw: string): boolean {
  return VIETNAMESE_MARKS.test(raw.normalize('NFD'));
}

/** Strip one leading generic prefix ("quan", "nha hang"...) from a folded name. */
function stripGenericPrefix(folded: string): string {
  for (const prefix of GENERIC_PREFIXES) {
    if (folded.startsWith(prefix + ' ')) return folded.slice(prefix.length + 1);
  }
  return folded;
}

/**
 * Name key: the folded name without its leading generic prefix. Keys live in
 * the kho for good, so any change here or in `foldName` splits entities
 * already written.
 */
export function normalizeName(raw: string): string {
  const folded = foldName(raw);
  return WRITTEN_GENERIC_PREFIX.test(raw.normalize('NFC')) ? stripGenericPrefix(folded) : folded;
}

/**
 * Restaurant key is the normalized name alone. Coordinates stay out of the
 * key on purpose: GPS reads differently on every visit, so a key holding it
 * would turn one place into a new entity each time. Coordinates are used to
 * *suggest* a merge instead.
 */
export function restaurantKey(name: string): string {
  return normalizeName(name);
}

/** A dish does not exist apart from its restaurant, so its key carries it. */
export function dishKey(restaurant: string, dish: string): string {
  return `${normalizeName(restaurant)}::${normalizeName(dish)}`;
}
