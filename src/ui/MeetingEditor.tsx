import { useState } from 'react';
import type { EntityKind, JudexpEvent, Verdict } from '../domain/events';
import type { Encounter } from '../domain/reduce';
import TagPicker from './TagPicker';
import VerdictPicker from './VerdictPicker';

export type MeetingChanges = Pick<JudexpEvent, 'verdict' | 'tags' | 'note'>;

function isSameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag) => b.includes(tag));
}

export default function MeetingEditor({
  meeting,
  kind,
  isOnlyOne,
  onSave,
  onDelete,
  onClose,
}: {
  meeting: Encounter;
  kind: EntityKind;
  isOnlyOne: boolean;
  onSave: (changes: MeetingChanges) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [verdict, setVerdict] = useState<Verdict | null>(meeting.verdict);
  const [tags, setTags] = useState(meeting.tags);
  const [ownTag, setOwnTag] = useState('');
  const [note, setNote] = useState(meeting.note ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const typedTag = ownTag.trim();
  const allTags = typedTag === '' || tags.includes(typedTag) ? tags : [...tags, typedTag];
  const changes: MeetingChanges = {
    ...(verdict !== null && verdict !== meeting.verdict && { verdict }),
    ...(!isSameTags(allTags, meeting.tags) && { tags: allTags }),
    ...(note.trim() !== (meeting.note ?? '').trim() && { note: note.trim() }),
  };

  return (
    <div className="jx-prompt" data-testid="meeting-editor">
      <VerdictPicker verdict={verdict} onPick={setVerdict} />
      <TagPicker
        id="jx-edit-own-tag"
        kind={kind}
        tags={tags}
        onToggle={(tag) =>
          setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]))
        }
        ownTag={ownTag}
        onOwnTag={setOwnTag}
        onAddOwn={() => {
          setTags(allTags);
          setOwnTag('');
        }}
      />
      <label className="jx-sub" htmlFor="jx-edit-note">
        Ghi chú
      </label>
      <input id="jx-edit-note" className="jx-search" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="jx-prompt-actions">
        <button
          type="button"
          className="jx-row jx-save"
          disabled={Object.keys(changes).length === 0}
          onClick={() => onSave(changes)}
        >
          Lưu
        </button>
        <button type="button" className="jx-row jx-centered" onClick={onClose}>
          Thôi
        </button>
      </div>
      {confirmingDelete ? (
        <div className="jx-prompt">
          <p className="jx-sub">
            Xóa lần gặp này? Trong app không lấy lại được.
            {isOnlyOne && ' Đây là lần gặp duy nhất, nên hồ sơ này cũng mất theo.'}
          </p>
          <div className="jx-prompt-actions">
            <button type="button" className="jx-row jx-centered" onClick={onDelete}>
              Xóa
            </button>
            <button type="button" className="jx-row jx-centered" onClick={() => setConfirmingDelete(false)}>
              Giữ lại
            </button>
          </div>
        </div>
      ) : (
        <div className="jx-tags">
          <button type="button" className="jx-tag" onClick={() => setConfirmingDelete(true)}>
            Xóa lần gặp này
          </button>
        </div>
      )}
    </div>
  );
}
