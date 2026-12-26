import { bareRestaurantKey, normalizeName, restaurantKey, restaurantOfDish } from './keys';
import { survivingKey, type Entity, type State } from './reduce';

export function restaurantsIn(state: State): State {
  const entities = new Map<string, Entity>();
  for (const e of state.entities.values()) if (e.kind === 'restaurant') entities.set(e.key, e);
  for (const dish of state.entities.values()) {
    const key = restaurantOfDish(dish.key);
    if (dish.kind !== 'dish' || key === '' || entities.has(key)) continue;
    entities.set(key, { ...dish, key, kind: 'restaurant', labels: [dish.restaurantLabel ?? key], encounters: [] });
  }
  return { events: [], entities, pending: new Map() };
}

export function sameNameRestaurants(restaurants: State, typed: string): Entity[] {
  const bare = normalizeName(typed);
  if (bare === '' || restaurants.entities.has(restaurantKey(typed))) return [];
  const found = new Set<Entity>();
  for (const key of restaurants.entities.keys()) {
    if (bareRestaurantKey(key) !== bare) continue;
    const survivor = restaurants.entities.get(survivingKey(restaurants, key));
    if (survivor) found.add(survivor);
  }
  return [...found];
}
