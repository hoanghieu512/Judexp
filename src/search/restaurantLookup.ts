import { displayName } from '../domain/displayName';
import { couldBePlate, restaurantKey } from '../domain/keys';
import type { Entity, State } from '../domain/reduce';
import { searchHits } from './fuzzy';
import { lookupTarget } from './lookupTarget';

export function nameToRate(restaurant: Entity): string {
  const name = displayName(restaurant);
  return restaurantKey(name) === restaurant.key ? name : '';
}

export function restaurantLookedUp(state: State, query: string): string {
  const typed = query.trim();
  if (couldBePlate(typed) || restaurantKey(typed) === '') return '';
  const hits = searchHits(state, typed);
  const target = lookupTarget(typed, hits);
  if (target) {
    const found = target.kind === 'restaurant' ? state.entities.get(target.key) : undefined;
    return found ? nameToRate(found) : '';
  }
  return hits.every((hit) => hit.similar && !hit.dishOf) ? typed : '';
}
