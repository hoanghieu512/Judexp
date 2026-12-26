/**
 * Merge suggestions.
 *
 * The app never merges on its own. Merging two places wrongly tangles two
 * histories and untangling them is painful, so the most this module does is
 * hand the screen a question to ask.
 */

import type { Geo } from './events';
import type { Entity, State } from './reduce';
import { displayName } from './displayName';
import { normalizeName, separateLetterFromNumber } from './keys';

/** Above this, a position is too vague to argue about 150m. */
const MAX_USEFUL_ACCURACY_M = 100;
const SAME_PLACE_M = 150;
const SIMILAR_NAME = 0.45;
/** Shorter than this, a name is a word like "an", not something that identifies a place. */
const MIN_CONTAINED_NAME = 4;

export interface MergeCandidate {
  entity: Entity;
  /** 'nearby' means names and positions agree; 'name-only' means no usable position. */
  basis: 'nearby' | 'name-only';
  sameName: boolean;
}

function trigrams(value: string): Set<string> {
  const padded = `  ${value} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i += 1) out.add(padded.slice(i, i + 3));
  return out;
}

/**
 * One name is the other plus words, like "com tam ba ghi" and "com tam ba ghi q7".
 * Whole words only, and only for a name long enough to identify something:
 * otherwise "an" sits inside "banh" and every name in the kho looks alike.
 */
function containsName(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < MIN_CONTAINED_NAME) return false;
  return ` ${long} `.includes(` ${short} `);
}

function nameSimilarity(a: string, b: string): number {
  if (a === '' || b === '') return 0;
  if (containsName(a, b)) return 1;
  const ta = trigrams(a);
  const tb = trigrams(b);
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / (ta.size + tb.size - shared);
}

/** Metres between two points, flat-earth is plenty at this scale. */
export function distanceMeters(a: Geo, b: Geo): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng) * Math.cos(toRad((a.lat + b.lat) / 2));
  return Math.sqrt(dLat * dLat + dLng * dLng) * R;
}

/**
 * The most recent position recorded for an entity that is accurate enough.
 * A vague reading is skipped rather than trusted or allowed to hide an older
 * accurate one: a place does not move, so an old good fix still holds.
 */
function usablePosition(entity: Entity): Geo | null {
  for (let i = entity.encounters.length - 1; i >= 0; i -= 1) {
    const geo = entity.encounters[i].context?.geo;
    if (!geo) continue;
    if (geo.accuracy !== undefined && geo.accuracy > MAX_USEFUL_ACCURACY_M) continue;
    return geo;
  }
  return null;
}

function comparableName(entity: Entity): string {
  return separateLetterFromNumber(normalizeName(displayName(entity)));
}

export function pairId(a: string, b: string): string {
  return JSON.stringify([a, b].sort());
}

export function mergeCandidates(state: State, entity: Entity): MergeCandidate[] {
  if (entity.mergedInto) return [];
  // Only places get suggestions. A plate is an identity, not a name: two
  // plates one character apart are two vehicles, and §6 asks this question
  // for restaurants, whose names genuinely drift and duplicate.
  if (entity.kind !== 'restaurant') return [];

  const myName = comparableName(entity);
  const myPosition = usablePosition(entity);
  const found: MergeCandidate[] = [];

  for (const other of state.entities.values()) {
    if (other.key === entity.key) continue;
    if (other.kind !== entity.kind) continue;
    if (other.mergedInto) continue;

    const otherName = comparableName(other);
    if (nameSimilarity(myName, otherName) < SIMILAR_NAME) continue;

    const sameName = myName === otherName;
    const otherPosition = usablePosition(other);
    if (myPosition && otherPosition) {
      if (distanceMeters(myPosition, otherPosition) <= SAME_PLACE_M) {
        found.push({ entity: other, basis: 'nearby', sameName });
      }
      continue;
    }
    // No usable position on at least one side: the spec says compare names
    // alone, and the prompt must say the position is unknown.
    found.push({ entity: other, basis: 'name-only', sameName });
  }

  return found.sort((a, b) => Number(b.sameName) - Number(a.sameName));
}
