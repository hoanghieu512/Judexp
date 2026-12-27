import { useMemo, useState } from 'react';
import { entityColor } from '../domain/color';
import { displayName } from '../domain/displayName';
import { normalizePlate } from '../domain/keys';
import { COLOR_LABELS, COLOR_MARKS } from './EntityRow';
import { mergeCandidates, pairId } from '../domain/merge';
import { newEncounter, type JudexpEvent, type Verdict } from '../domain/events';
import { instant, type State } from '../domain/reduce';
import MergePrompt from './MergePrompt';
import { relativeTime } from './relativeTime';
import VerdictMark from './VerdictMark';
import KindIcon from './KindIcon';
import './ui.css';

const VERDICT_MARKS: Record<string, string> = { good: '✔', ok: '–', bad: '✕', grey: '?' };

const NO_PAIRS: string[] = [];

/** Everything known about one entity, newest first. */
export default function EntityPage({
  state,
  entityKey,
  now,
  author,
  device,
  onSave,
  notSame = NO_PAIRS,
  onNotSame = () => {},
  onBack,
}: {
  state: State;
  entityKey: string;
  now: Date;
  author: string;
  device: string;
  onSave: (event: JudexpEvent) => void;
  notSame?: string[];
  onNotSame?: (pair: string) => void;
  onBack?: () => void;
}) {
  const entity = state.entities.get(entityKey);
  const [editing, setEditing] = useState<string | null>(null);

  const candidates = useMemo(
    () => (entity ? mergeCandidates(state, entity).filter((c) => !notSame.includes(pairId(entity.key, c.entity.key))) : []),
    [state, entity, notSame],
  );

  const back = onBack && (
    <button type="button" className="jx-tag jx-back" onClick={onBack}>
      Quay lại
    </button>
  );
  if (!entity) {
    return (
      <div className="jx-screen">
        {back}
        <p className="jx-empty">Không còn hồ sơ này.</p>
      </div>
    );
  }
  const survivor = entity.mergedInto && state.entities.get(entity.mergedInto);

  const encounters = [...entity.encounters].sort((a, b) => instant(b.happenedAt) - instant(a.happenedAt));

  const title = entity.kind === 'driver' ? entityKey : displayName(entity);
  const otherNames = entity.labels.filter((label) =>
    entity.kind === 'driver' ? normalizePlate(label) !== entityKey : label.trim() !== title,
  );

  /** Corrections are new events; the file already written is never touched. */
  function amend(targetEventId: string, verdict: Verdict) {
    onSave({
      ...newEncounter({ author, device }),
      type: 'amend',
      targetEventId,
      verdict,
      entityRef: null,
    });
    setEditing(null);
  }

  /** Undoing a merge is tombstoning the merge event, exactly as §14 says. */
  function undoMerge() {
    const mergeEvent = [...state.events]
      .reverse()
      .find((e) => e.type === 'merge' && e.fromKey === entityKey);
    if (!mergeEvent) return;
    onSave({
      ...newEncounter({ author, device }),
      type: 'tombstone',
      targetEventId: mergeEvent.eventId,
      entityRef: null,
      verdict: undefined,
    });
  }

  function confirmMerge(fromKey: string) {
    onSave({
      ...newEncounter({ author, device }),
      type: 'merge',
      fromKey,
      intoKey: entityKey,
      entityRef: null,
      verdict: undefined,
    });
  }

  return (
    <div className="jx-screen">
      {back}
      <div className="jx-row">
        <KindIcon kind={entity.kind} size={40} />
        <span className="jx-row-text">
          <span className={entity.kind === 'driver' ? 'jx-plate' : 'jx-name'} data-testid="entity-title">
            {title}
          </span>
          {(entity.restaurantLabel || otherNames.length > 0) && (
            <span className="jx-sub" data-testid="labels">
              {' '}
              {entity.restaurantLabel && `ở ${entity.restaurantLabel}. `}
              {otherNames.length > 0 && `Từng thấy tên: ${otherNames.join(', ')}`}
            </span>
          )}
        </span>
        <VerdictMark
          color={entityColor(entity)}
          glyph={COLOR_MARKS[entityColor(entity)]}
          label={COLOR_LABELS[entityColor(entity)]}
        />
      </div>

      {candidates.map((candidate) => (
        <MergePrompt
          key={candidate.entity.key}
          candidate={candidate}
          onConfirm={() => confirmMerge(candidate.entity.key)}
          onDismiss={() => onNotSame(pairId(entityKey, candidate.entity.key))}
        />
      ))}

      {entity.mergedInto && (
        <div className="jx-prompt">
          <p className="jx-sub">Đã gộp vào {survivor ? displayName(survivor) : entity.mergedInto}.</p>
          <button type="button" className="jx-row" onClick={undoMerge}>
            Gỡ gộp
          </button>
        </div>
      )}

      <h2 className="jx-section-title">Các lần gặp</h2>
      {encounters.map((enc) => (
        <div key={enc.eventId}>
        <button
          type="button"
          className="jx-row"
          data-testid="encounter"
          data-verdict={enc.verdict ?? 'unrated'}
          onClick={() => setEditing(editing === enc.eventId ? null : enc.eventId)}
        >
          <VerdictMark color={enc.verdict ?? 'grey'} glyph={VERDICT_MARKS[enc.verdict ?? 'grey']} />
          <span>
            <span className="jx-sub">{relativeTime(enc.happenedAt, now)}</span>
            {enc.tags.length > 0 && (
              <span className="jx-tags">
                {enc.tags.map((tag) => (
                  <span className="jx-tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </span>
            )}
            {enc.note && <span className="jx-sub"> {enc.note}</span>}
          </span>
        </button>
        {editing === enc.eventId && (
          <div className="jx-verdicts">
            {(['good', 'ok', 'bad'] as Verdict[]).map((v) => (
              <button
                key={v}
                type="button"
                className="jx-verdict"
                data-color={v}
                onClick={() => amend(enc.eventId, v)}
              >
                {v === 'good' ? 'Tốt' : v === 'ok' ? 'Ổn' : 'Xấu'}
              </button>
            ))}
          </div>
        )}
        </div>
      ))}
    </div>
  );
}
