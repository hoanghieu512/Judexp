import type { EntityKind } from '../domain/events';
import { tagsFor } from '../domain/tags';

export default function TagPicker({
  id,
  kind,
  tags,
  onToggle,
  ownTag,
  onOwnTag,
  onAddOwn,
}: {
  id: string;
  kind: EntityKind;
  tags: string[];
  onToggle: (tag: string) => void;
  ownTag: string;
  onOwnTag: (typed: string) => void;
  onAddOwn: () => void;
}) {
  const vocabulary = [...tagsFor(kind).good, ...tagsFor(kind).bad];
  return (
    <>
      <div className="jx-tags">
        {[...vocabulary, ...tags.filter((tag) => !vocabulary.includes(tag))].map((tag) => (
          <button
            key={tag}
            type="button"
            className="jx-tag"
            data-selected={tags.includes(tag)}
            aria-pressed={tags.includes(tag)}
            onClick={() => onToggle(tag)}
          >
            {tag}
          </button>
        ))}
      </div>

      <label className="jx-sub" htmlFor={id}>
        Tag riêng
      </label>
      <div className="jx-row">
        <input id={id} className="jx-search" value={ownTag} onChange={(e) => onOwnTag(e.target.value)} />
        <button type="button" className="jx-tag jx-add-tag" onClick={onAddOwn}>
          Thêm tag
        </button>
      </div>
    </>
  );
}
