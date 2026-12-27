import { useEffect, useMemo, useState } from 'react';
import { newEncounter, type EntityKind, type Geo, type JudexpEvent, type Verdict } from '../domain/events';
import { displayName } from '../domain/displayName';
import { couldBePlate, dishKey, foldName, looksLikeFullPlate, looksLikePlate, normalizePlate, restaurantKey } from '../domain/keys';
import { restaurantsIn, sameNameRestaurants } from '../domain/restaurants';
import { emptyState, instant, type Entity, type State } from '../domain/reduce';
import { searchEntities } from '../search/fuzzy';
import { entityColor, meetingCount } from '../domain/color';
import { tagsFor } from '../domain/tags';
import { COLOR_LABELS } from './EntityRow';
import KindIcon from './KindIcon';
import MarkGlyph from './MarkGlyph';
import { isUntouched, newDraft, tagsOf, withoutTag, withTag, type RateDraft } from './rateDraft';
import { clockTime, relativeTime } from './relativeTime';
import './ui.css';

export const VERDICTS: { value: Verdict; label: string; mark: string }[] = [
  { value: 'good', label: 'Tốt', mark: '✔' },
  { value: 'ok', label: 'Ổn', mark: '–' },
  { value: 'bad', label: 'Xấu', mark: '✕' },
];

const FIELD_LABEL: Record<EntityKind, string> = {
  driver: 'Biển số',
  restaurant: 'Tên quán',
  dish: 'Tên món',
  place: 'Tên địa điểm',
};

const KINDS: { value: EntityKind; label: string }[] = [
  { value: 'driver', label: 'Xe' },
  { value: 'restaurant', label: 'Quán' },
  { value: 'dish', label: 'Món' },
  { value: 'place', label: 'Địa điểm' },
];

const NO_STATE = emptyState();
const MAX_RESTAURANTS_OFFERED = 5;
const MAX_NOTE_SHOWN = 40;

/**
 * A place keeps a generated key rather than its name (§6): names get retyped
 * and two different places share one often enough that a name key would
 * either split one place in two or fold two into one.
 */
function keyFor(kind: EntityKind, raw: string, placeKey: string, keyOfRestaurant: string): string {
  if (kind === 'driver') return looksLikePlate(raw) ? normalizePlate(raw) : '';
  if (looksLikeFullPlate(raw)) return '';
  if (kind === 'restaurant') return restaurantKey(raw);
  if (kind === 'dish') return dishKey(keyOfRestaurant, raw);
  return raw.trim() === '' ? '' : placeKey;
}

function placesNamed(state: State, raw: string): Entity[] {
  const name = foldName(raw);
  if (name === '') return [];
  return [...state.entities.values()].filter(
    (e) => e.kind === 'place' && !e.mergedInto && e.labels.some((label) => foldName(label) === name),
  );
}

function latestMeeting(place: Entity) {
  return [...place.encounters].sort((a, b) => instant(b.happenedAt) - instant(a.happenedAt))[0];
}

function shortNote(note: string | undefined): string[] {
  if (!note) return [];
  const letters = [...note];
  return [letters.length > MAX_NOTE_SHOWN ? `"${letters.slice(0, MAX_NOTE_SHOWN).join('')}..."` : `"${note}"`];
}

function describePlaces(places: Entity[], now: Date): string[] {
  const plain = places.map((place) => describePlace(place, now));
  return plain.map((text, i) => {
    const latest = latestMeeting(places[i]);
    const isRepeated = plain.filter((other) => other === text).length > 1;
    return isRepeated && latest ? `${text}, lúc ${clockTime(new Date(latest.happenedAt))}` : text;
  });
}

function describePlace(place: Entity, now: Date): string {
  const latest = latestMeeting(place);
  return [
    displayName(place),
    `${meetingCount(place)} lần gặp`,
    COLOR_LABELS[entityColor(place)],
    ...(latest ? [relativeTime(latest.happenedAt, now), ...latest.tags, ...shortNote(latest.note)] : []),
  ].join(', ');
}

/**
 * Rating and identifying are two separate jobs. This sheet does the rating:
 * one tap on a verdict is already a saved event, and anything else on the
 * screen is optional.
 */
export default function QuickRateSheet({
  kind: fixedKind,
  author,
  device,
  onSave,
  getPosition,
  state = NO_STATE,
  now,
  draft: savedDraft,
  onDraft,
  saving = false,
}: {
  /** Fix the kind to hide the picker; leave it out to let huynh choose. */
  kind?: EntityKind;
  author: string;
  device: string;
  onSave: (event: JudexpEvent) => void;
  getPosition?: () => Promise<Geo>;
  state?: State;
  now?: Date;
  draft?: RateDraft;
  onDraft?: (draft: RateDraft) => void;
  saving?: boolean;
}) {
  const [draft, setDraft] = useState<RateDraft>(() => savedDraft ?? newDraft(fixedKind));
  const change = (changes: Partial<RateDraft>) => setDraft((current) => ({ ...current, ...changes }));
  useEffect(() => onDraft?.(draft), [draft, onDraft]);
  const { newPlaceKey, restaurant, pickedRestaurant, raw, verdict, ownTag, note, lookedUp } = draft;
  const kind = fixedKind ?? draft.kind;
  const tags = tagsOf(draft, kind);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [confirmingDrop, setConfirmingDrop] = useState(false);

  const vocabulary = [...tagsFor(kind).good, ...tagsFor(kind).bad];
  const samePlaces = kind === 'place' ? placesNamed(state, raw) : [];
  const placeTexts = describePlaces(samePlaces, now ?? new Date());
  const isOffered = draft.pickedPlace === newPlaceKey || samePlaces.some((place) => place.key === draft.pickedPlace);
  const pickedPlace = isOffered ? draft.pickedPlace : '';
  const placeKey = samePlaces.length > 0 ? pickedPlace : newPlaceKey;
  const restaurants = useMemo(() => restaurantsIn(state), [state]);
  const typedRestaurantKey = restaurantKey(restaurant);
  const sameRestaurants = kind === 'dish' ? sameNameRestaurants(restaurants, restaurant) : [];
  const likeRestaurants =
    kind === 'dish' && (pickedRestaurant === '' || pickedRestaurant === typedRestaurantKey)
      ? searchEntities(restaurants, restaurant).slice(0, MAX_RESTAURANTS_OFFERED)
      : [];
  const offered = sameRestaurants.length > 0 ? sameRestaurants : likeRestaurants;
  const mustPick =
    kind === 'dish' && typedRestaurantKey !== '' && offered.length > 0 && !restaurants.entities.has(typedRestaurantKey);
  const keyOfRestaurant = pickedRestaurant || (mustPick ? '' : typedRestaurantKey);
  const key = keyFor(kind, raw, placeKey, keyOfRestaurant);
  const isPlateAsName = kind !== 'driver' && looksLikeFullPlate(raw);
  const isAsking = lookedUp !== '';
  const canSave = verdict !== null && key !== '' && !isAsking;
  const notAPlate = kind === 'driver' && !couldBePlate(raw);
  const missing = [
    ...(isAsking ? ['chọn chấm xe nào'] : []),
    ...(key === '' ? [missingName()] : []),
    ...(verdict === null ? ['Tốt, Ổn hay Xấu'] : []),
  ].join(', ');

  function missingName(): string {
    if (isPlateAsName) return FIELD_LABEL[kind].toLowerCase();
    if (kind === 'dish' && foldName(raw) !== '') return 'quán có món này';
    if (samePlaces.length > 0) return 'địa điểm cũ hay nơi khác';
    return FIELD_LABEL[kind].toLowerCase();
  }

  function toggle(tag: string) {
    setDraft((current) =>
      tagsOf(current, kind).includes(tag) ? withoutTag(current, kind, tag) : withTag(current, kind, tag),
    );
  }

  function startOver(next: RateDraft) {
    setDraft(next);
    setGeo(null);
    setConfirmingDrop(false);
  }

  function save() {
    if (!canSave) return;
    onSave(
      newEncounter({
        author,
        device,
        entityRef: {
          kind,
          key,
          label: raw.trim(),
          ...(kind === 'dish' && { restaurantLabel: restaurant.trim() }),
        },
        verdict,
        tags: tagsOf(withTag(draft, kind, ownTag.trim()), kind),
        note: note.trim() === '' ? undefined : note.trim(),
        context: geo ? { geo } : undefined,
        source: { kind: 'manual' },
      }),
    );
  }

  return (
    <fieldset className="jx-screen jx-form" disabled={saving}>
      {isAsking && (
        <div className="jx-prompt">
          <p className="jx-sub jx-asked-line">{raw.trim() === '' ? 'Đang chấm dở, chưa ghi tên.' : `Đang chấm dở ${raw.trim()}.`}</p>
          <p className="jx-sub jx-asked-line">{`Vừa tra ${lookedUp}.`}</p>
          <div className="jx-prompt-actions">
            <button type="button" className="jx-row" onClick={() => startOver(newDraft('driver', lookedUp))}>
              Chấm xe vừa tra
            </button>
            <button type="button" className="jx-row" onClick={() => change({ lookedUp: '' })}>
              Giữ bản đang dở
            </button>
          </div>
        </div>
      )}
      {!fixedKind && (
        <div className="jx-tags">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              className="jx-tag jx-kind-chip"
              data-selected={kind === k.value}
              aria-pressed={kind === k.value}
              onClick={() => {
                change({ kind: k.value, pickedPlace: '' });
              }}
            >
              <KindIcon kind={k.value} size={28} />
              {k.label}
            </button>
          ))}
        </div>
      )}

      <label className="jx-sub" htmlFor="jx-entity">
        {FIELD_LABEL[kind]}
      </label>
      <input
        id="jx-entity"
        className={kind === 'driver' ? 'jx-search jx-plate' : 'jx-search'}
        value={raw}
        onChange={(e) => {
          change({ raw: e.target.value, pickedPlace: '' });
        }}
      />

      {notAPlate && (
        <div>
          <p className="jx-sub">Chữ này không giống biển số. Chọn đúng loại ở trên rồi lưu.</p>
          {!fixedKind && (
            <button type="button" className="jx-tag" onClick={() => change({ kind: 'restaurant' })}>
              Đây là quán
            </button>
          )}
        </div>
      )}

      {isPlateAsName && (
        <div>
          <p className="jx-sub">Chữ này giống biển số xe. Chọn đúng loại ở trên rồi lưu.</p>
          {!fixedKind && (
            <button type="button" className="jx-tag" onClick={() => change({ kind: 'driver', pickedPlace: '' })}>
              Đây là xe
            </button>
          )}
        </div>
      )}

      {samePlaces.length > 0 && (
        <div>
          <p className="jx-sub">Đã có địa điểm tên này. Chấm tiếp vào đó, hay là nơi khác?</p>
          <div className="jx-tags">
            {samePlaces.map((place, i) => (
              <button
                key={place.key}
                type="button"
                className="jx-tag"
                data-selected={pickedPlace === place.key}
                aria-pressed={pickedPlace === place.key}
                onClick={() => change({ pickedPlace: place.key })}
              >
                {placeTexts[i]}
              </button>
            ))}
            <button
              type="button"
              className="jx-tag"
              data-selected={pickedPlace === newPlaceKey}
              aria-pressed={pickedPlace === newPlaceKey}
              onClick={() => change({ pickedPlace: newPlaceKey })}
            >
              Địa điểm khác, trùng tên
            </button>
          </div>
        </div>
      )}

      {kind === 'dish' && (
        <>
          <label className="jx-sub" htmlFor="jx-restaurant">
            Quán có món này
          </label>
          <input
            id="jx-restaurant"
            className="jx-search"
            value={restaurant}
            onChange={(e) => {
              change({ restaurant: e.target.value, pickedRestaurant: '' });
            }}
          />
          {mustPick && (
            <p className="jx-sub">Đã có quán tên gần như vậy. Món này ở quán đó, hay ở quán khác?</p>
          )}
          {offered.length > 0 && (
            <div className="jx-tags">
              {offered.map((known) => (
                <button
                  key={known.key}
                  type="button"
                  className="jx-tag"
                  onClick={() => {
                    change({ restaurant: displayName(known), pickedRestaurant: known.key });
                  }}
                >
                  {displayName(known)}
                </button>
              ))}
              {mustPick && (
                <button
                  type="button"
                  className="jx-tag"
                  data-selected={pickedRestaurant === typedRestaurantKey}
                  aria-pressed={pickedRestaurant === typedRestaurantKey}
                  onClick={() => change({ pickedRestaurant: typedRestaurantKey })}
                >
                  {sameRestaurants.length > 0 ? 'Quán khác, gần trùng tên' : 'Quán khác'}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {kind === 'place' && getPosition !== undefined && (
        <div>
          <button
            type="button"
            className="jx-row"
            onClick={async () => setGeo(await getPosition())}
          >
            Lấy toạ độ hiện tại
          </button>
          {geo && <p className="jx-sub">Đã lấy toạ độ, sai số {Math.round(geo.accuracy ?? 0)}m</p>}
        </div>
      )}

      <div className="jx-verdicts">
        {VERDICTS.map((v) => (
          <button
            key={v.value}
            type="button"
            className="jx-verdict"
            data-color={v.value}
            data-selected={verdict === v.value}
            aria-label={`Chấm ${v.label.toLowerCase()}`}
            aria-pressed={verdict === v.value}
            onClick={() => change({ verdict: v.value })}
          >
            <span aria-hidden="true">
              <MarkGlyph mark={v.mark} />
            </span>
            {v.label}
          </button>
        ))}
      </div>

      <div className="jx-tags">
        {[...vocabulary, ...tags.filter((tag) => !vocabulary.includes(tag))].map((tag) => (
          <button
            key={tag}
            type="button"
            className="jx-tag"
            data-selected={tags.includes(tag)}
            aria-pressed={tags.includes(tag)}
            onClick={() => toggle(tag)}
          >
            {tag}
          </button>
        ))}
      </div>

      <label className="jx-sub" htmlFor="jx-own-tag">
        Tag riêng
      </label>
      <div className="jx-row">
        <input id="jx-own-tag" className="jx-search" value={ownTag} onChange={(e) => change({ ownTag: e.target.value })} />
        <button type="button" className="jx-tag jx-add-tag" onClick={() => setDraft((current) => ({ ...withTag(current, kind, ownTag.trim()), ownTag: '' }))}>
          Thêm tag
        </button>
      </div>

      <label className="jx-sub" htmlFor="jx-note">
        Ghi chú
      </label>
      <input id="jx-note" className="jx-search" value={note} onChange={(e) => change({ note: e.target.value })} />

      {saving && <p className="jx-sub">Đang lưu...</p>}
      {!saving && missing !== '' && (
        <p className="jx-sub" data-testid="missing">
          Còn thiếu: {missing}.
        </p>
      )}
      <button type="button" className="jx-row jx-save" disabled={!canSave} onClick={save}>
        Lưu
      </button>

      {!isUntouched(draft) &&
        (confirmingDrop ? (
          <div className="jx-prompt">
            <p className="jx-sub">Xóa hết chữ, điểm và tag đang chấm dở?</p>
            <div className="jx-prompt-actions">
              <button type="button" className="jx-row" onClick={() => startOver(newDraft(kind))}>
                Xóa hết
              </button>
              <button type="button" className="jx-row" onClick={() => setConfirmingDrop(false)}>
                Thôi
              </button>
            </div>
          </div>
        ) : (
          <div className="jx-tags">
            <button type="button" className="jx-tag" onClick={() => setConfirmingDrop(true)}>
              Xóa nháp
            </button>
          </div>
        ))}
    </fieldset>
  );
}
