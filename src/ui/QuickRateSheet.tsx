import { useMemo, useRef, useState } from 'react';
import { newEncounter, type EntityKind, type Geo, type JudexpEvent, type Verdict } from '../domain/events';
import { displayName } from '../domain/displayName';
import { dishKey, foldName, normalizePlate, restaurantKey } from '../domain/keys';
import { restaurantsIn, sameNameRestaurants } from '../domain/restaurants';
import { emptyState, type Entity, type State } from '../domain/reduce';
import { searchEntities } from '../search/fuzzy';
import { meetingCount } from '../domain/color';
import { tagsFor } from '../domain/tags';
import KindIcon from './KindIcon';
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

/**
 * A place keeps a generated key rather than its name (§6): names get retyped
 * and two different places share one often enough that a name key would
 * either split one place in two or fold two into one.
 */
function keyFor(kind: EntityKind, raw: string, placeKey: string, keyOfRestaurant: string): string {
  if (kind === 'driver') return normalizePlate(raw);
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
}: {
  /** Fix the kind to hide the picker; leave it out to let huynh choose. */
  kind?: EntityKind;
  author: string;
  device: string;
  onSave: (event: JudexpEvent) => void;
  getPosition?: () => Promise<Geo>;
  state?: State;
}) {
  const [chosenKind, setChosenKind] = useState<EntityKind>(fixedKind ?? 'driver');
  const kind = fixedKind ?? chosenKind;
  const newPlaceKey = useRef(`place-${crypto.randomUUID().replace(/-/g, '')}`);
  const [pickedPlace, setPickedPlace] = useState('');
  const [restaurant, setRestaurant] = useState('');
  const [pickedRestaurant, setPickedRestaurant] = useState('');
  const [raw, setRaw] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [ownTag, setOwnTag] = useState('');
  const [note, setNote] = useState('');
  const [geo, setGeo] = useState<Geo | null>(null);

  const vocabulary = tagsFor(kind);
  const samePlaces = kind === 'place' ? placesNamed(state, raw) : [];
  const placeKey = samePlaces.length > 0 ? pickedPlace : newPlaceKey.current;
  const restaurants = useMemo(() => restaurantsIn(state), [state]);
  const typedRestaurantKey = restaurantKey(restaurant);
  const sameRestaurants = kind === 'dish' ? sameNameRestaurants(restaurants, restaurant) : [];
  const keyOfRestaurant = pickedRestaurant || (sameRestaurants.length > 0 ? '' : typedRestaurantKey);
  const key = keyFor(kind, raw, placeKey, keyOfRestaurant);
  const likeRestaurants =
    kind === 'dish' && pickedRestaurant === ''
      ? searchEntities(restaurants, restaurant).slice(0, MAX_RESTAURANTS_OFFERED)
      : [];
  const offered = sameRestaurants.length > 0 ? sameRestaurants : likeRestaurants;
  const canSave = verdict !== null && key !== '';

  function toggle(tag: string) {
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]));
  }

  function addOwnTag() {
    const tag = ownTag.trim();
    if (tag === '') return;
    if (!tags.includes(tag)) setTags([...tags, tag]);
    setOwnTag('');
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
        tags,
        note: note.trim() === '' ? undefined : note.trim(),
        context: geo ? { geo } : undefined,
        source: { kind: 'manual' },
      }),
    );
  }

  return (
    <div className="jx-screen">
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
                setChosenKind(k.value);
                setTags([]);
                setPickedPlace('');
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
          setRaw(e.target.value);
          setPickedPlace('');
        }}
      />

      {samePlaces.length > 0 && (
        <div>
          <p className="jx-sub">Đã có địa điểm tên này. Chấm tiếp vào đó, hay là nơi khác?</p>
          <div className="jx-tags">
            {samePlaces.map((place) => (
              <button
                key={place.key}
                type="button"
                className="jx-tag"
                data-selected={pickedPlace === place.key}
                aria-pressed={pickedPlace === place.key}
                onClick={() => setPickedPlace(place.key)}
              >
                {displayName(place)}, {meetingCount(place)} lần gặp
              </button>
            ))}
            <button
              type="button"
              className="jx-tag"
              data-selected={pickedPlace === newPlaceKey.current}
              aria-pressed={pickedPlace === newPlaceKey.current}
              onClick={() => setPickedPlace(newPlaceKey.current)}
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
              setRestaurant(e.target.value);
              setPickedRestaurant('');
            }}
          />
          {sameRestaurants.length > 0 && (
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
                    setRestaurant(displayName(known));
                    setPickedRestaurant(known.key);
                  }}
                >
                  {displayName(known)}
                </button>
              ))}
              {sameRestaurants.length > 0 && (
                <button
                  type="button"
                  className="jx-tag"
                  data-selected={pickedRestaurant === typedRestaurantKey}
                  aria-pressed={pickedRestaurant === typedRestaurantKey}
                  onClick={() => setPickedRestaurant(typedRestaurantKey)}
                >
                  Quán khác, gần trùng tên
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
            onClick={() => setVerdict(v.value)}
          >
            <span aria-hidden="true">{v.mark}</span>
            {v.label}
          </button>
        ))}
      </div>

      <div className="jx-tags">
        {[...vocabulary.good, ...vocabulary.bad].map((tag) => (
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
        <input id="jx-own-tag" className="jx-search" value={ownTag} onChange={(e) => setOwnTag(e.target.value)} />
        <button type="button" className="jx-tag" onClick={addOwnTag}>
          Thêm tag
        </button>
      </div>

      <label className="jx-sub" htmlFor="jx-note">
        Ghi chú
      </label>
      <input id="jx-note" className="jx-search" value={note} onChange={(e) => setNote(e.target.value)} />

      <button type="button" className="jx-row" disabled={!canSave} onClick={save}>
        Lưu
      </button>
    </div>
  );
}
