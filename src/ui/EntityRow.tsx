import { displayName } from '../domain/displayName';
import { entityColor, meetingCount, type EntityColor } from '../domain/color';
import type { Entity } from '../domain/reduce';
import { relativeTime } from './relativeTime';
import VerdictMark from './VerdictMark';
import KindIcon from './KindIcon';

/** Colour is never the only signal: every state carries a mark too. */
export const COLOR_MARKS: Record<EntityColor, string> = {
  green: '\u2714',
  yellow: '\u2013',
  red: '\u2715',
  grey: '?',
};

export const COLOR_LABELS: Record<EntityColor, string> = {
  green: 'tốt',
  yellow: 'tạm',
  red: 'xấu',
  grey: 'chưa chấm',
};

/** The three tags this entity picked up most often, most frequent first. */
function topTags(entity: Entity, limit = 3): string[] {
  const counts = new Map<string, number>();
  for (const enc of entity.encounters) {
    for (const tag of enc.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag]) => tag);
}

export default function EntityRow({
  entity,
  now,
  onOpen,
}: {
  entity: Entity;
  now: Date;
  onOpen?: (key: string) => void;
}) {
  const color = entityColor(entity);
  const meetings = meetingCount(entity);
  const isPlate = entity.kind === 'driver';
  const rated = entity.encounters.some((e) => e.verdict !== null);
  const latestLabel = entity.labels[entity.labels.length - 1];
  const shown = isPlate ? entity.key : displayName(entity);
  const eatenAt = entity.restaurantLabel ? `ở ${entity.restaurantLabel}` : '';
  const tags = topTags(entity);
  // What a screen reader says, and what the e2e smoke tests find a row by:
  // what it opens, the colour in words, how often it was met, and the tags
  // the row shows (a label replaces the content a reader would read).
  const name = [
    `Mở ${shown}${eatenAt && ` ${eatenAt}`}`,
    COLOR_LABELS[color],
    `${meetings} lần gặp`,
    ...(rated ? [relativeTime(entity.lastSeen, now)] : []),
    ...tags,
  ].join(', ');

  return (
    <button
      type="button"
      className="jx-row"
      data-testid={`entity-${entity.key}`}
      data-color={color}
      aria-label={name}
      onClick={() => onOpen?.(entity.key)}
    >
      <KindIcon kind={entity.kind} size={40} />
      <span className="jx-row-text">
        <span
          className={isPlate ? 'jx-plate' : 'jx-name'}
          data-testid={`entity-key-${entity.key}`}
        >
          {shown}
        </span>
        <span className="jx-sub">
          {' '}
          {isPlate && latestLabel ? `${latestLabel}, ` : ''}
          {eatenAt && `${eatenAt}, `}
          {meetings} lần gặp, {rated ? relativeTime(entity.lastSeen, now) : 'chưa chấm lần nào'}
        </span>
        {tags.length > 0 && (
          <span className="jx-tags">
            {tags.map((tag) => (
              <span className="jx-tag" data-testid="tag" key={tag}>
                {tag}
              </span>
            ))}
          </span>
        )}
      </span>
      <VerdictMark color={color} glyph={COLOR_MARKS[color]} label={COLOR_LABELS[color]} />
    </button>
  );
}
