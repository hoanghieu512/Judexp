import type { EntityKind, Verdict } from '../domain/events';
import { looksLikeFullPlate, normalizePlate } from '../domain/keys';
import { tagsFor } from '../domain/tags';

export interface RateDraft {
  kind: EntityKind;
  raw: string;
  prefilled: string;
  newPlaceKey: string;
  pickedPlace: string;
  restaurant: string;
  pickedRestaurant: string;
  verdict: Verdict | null;
  pickedTags: Partial<Record<EntityKind, string[]>>;
  ownTags: string[];
  ownTag: string;
  note: string;
  lookedUp: string;
}

export function newDraft(kind: EntityKind = 'driver', prefilled = ''): RateDraft {
  return {
    kind,
    raw: prefilled,
    prefilled,
    newPlaceKey: `place-${crypto.randomUUID().replace(/-/g, '')}`,
    pickedPlace: '',
    restaurant: '',
    pickedRestaurant: '',
    verdict: null,
    pickedTags: {},
    ownTags: [],
    ownTag: '',
    note: '',
    lookedUp: '',
  };
}

export function isUntouched(draft: RateDraft): boolean {
  return (
    draft.raw === draft.prefilled &&
    draft.restaurant === '' &&
    draft.verdict === null &&
    draft.ownTags.length === 0 &&
    Object.values(draft.pickedTags).every((tags) => tags.length === 0) &&
    draft.ownTag === '' &&
    draft.note === ''
  );
}

export function tagsOf(draft: RateDraft, kind: EntityKind): string[] {
  return [...new Set([...(draft.pickedTags[kind] ?? []), ...draft.ownTags])];
}

export function withTag(draft: RateDraft, kind: EntityKind, tag: string): RateDraft {
  if (tag === '' || tagsOf(draft, kind).includes(tag)) return draft;
  const { good, bad } = tagsFor(kind);
  if (!good.includes(tag) && !bad.includes(tag)) return { ...draft, ownTags: [...draft.ownTags, tag] };
  return { ...draft, pickedTags: { ...draft.pickedTags, [kind]: [...(draft.pickedTags[kind] ?? []), tag] } };
}

export function withoutTag(draft: RateDraft, kind: EntityKind, tag: string): RateDraft {
  return {
    ...draft,
    ownTags: draft.ownTags.filter((t) => t !== tag),
    pickedTags: { ...draft.pickedTags, [kind]: (draft.pickedTags[kind] ?? []).filter((t) => t !== tag) },
  };
}

function isAbout(draft: RateDraft, plate: string): boolean {
  return draft.kind === 'driver' && normalizePlate(draft.raw) === normalizePlate(plate);
}

export function draftAfterLookup(draft: RateDraft, query: string, restaurant = ''): RateDraft {
  if (!isUntouched(draft)) {
    if (query.trim() === '') return draft;
    const isAnother = looksLikeFullPlate(query) && !isAbout(draft, query);
    return { ...draft, lookedUp: isAnother ? query.trim() : '' };
  }
  if (looksLikeFullPlate(query)) return newDraft('driver', query.trim());
  return restaurant === '' ? newDraft(draft.kind) : newDraft('restaurant', restaurant);
}
