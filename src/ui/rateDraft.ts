import type { EntityKind, Verdict } from '../domain/events';
import { looksLikeFullPlate } from '../domain/keys';

export interface RateDraft {
  kind: EntityKind;
  raw: string;
  prefilled: string;
  newPlaceKey: string;
  pickedPlace: string;
  restaurant: string;
  pickedRestaurant: string;
  verdict: Verdict | null;
  tags: string[];
  ownTag: string;
  note: string;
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
    tags: [],
    ownTag: '',
    note: '',
  };
}

function isUntouched(draft: RateDraft): boolean {
  return (
    draft.raw === draft.prefilled &&
    draft.restaurant === '' &&
    draft.verdict === null &&
    draft.tags.length === 0 &&
    draft.ownTag === '' &&
    draft.note === ''
  );
}

export function draftAfterLookup(draft: RateDraft, query: string): RateDraft {
  if (!isUntouched(draft)) return draft;
  return looksLikeFullPlate(query) ? newDraft('driver', query.trim()) : newDraft(draft.kind);
}
