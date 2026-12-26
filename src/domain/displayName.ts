import { DISH_SEPARATOR, foldName, hasVietnameseMarks, restaurantKey } from './keys';
import type { Entity } from './reduce';

function isOwnName(entity: Entity, label: string): boolean {
  if (entity.kind === 'restaurant') return restaurantKey(label) === entity.key;
  if (entity.kind === 'dish') return entity.key.endsWith(DISH_SEPARATOR + foldName(label));
  return true;
}

export function displayName(entity: Entity): string {
  if (entity.labels.length === 0) return entity.key;
  if (entity.kind === 'driver') return entity.labels[entity.labels.length - 1];
  const own = entity.labels.filter((label) => isOwnName(entity, label));
  const names = own.length > 0 ? own : entity.labels;
  return names.find(hasVietnameseMarks) ?? names[0];
}
