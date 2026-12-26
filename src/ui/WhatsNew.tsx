import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getSeenVersion, setSeenVersion, type PrefsStore } from '../profile/settings';
import { RELEASE_NOTES } from '../whatsNew/notes';
import { recentNotes, unseenNotes, type NoteKind, type ReleaseNote } from '../whatsNew/select';
import './ui.css';

const KIND_LABEL: Record<NoteKind, string> = { new: 'Mới', fix: 'Sửa lỗi', improve: 'Cải thiện' };

function WhatsNewSheet({ notes, closeLabel, onClose }: { notes: ReleaseNote[]; closeLabel: string; onClose: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => sheet.current?.showModal(), []);
  return (
    <dialog ref={sheet} className="jx-sheet" aria-labelledby="jx-news-title" onClose={onClose}>
      <h2 className="jx-section-title" id="jx-news-title">
        Có gì mới
      </h2>
      <div className="jx-sheet-body">
        {notes.map((note) => (
          <section key={note.version}>
            <h3 className="jx-name">{`Phiên bản ${note.version}, ${note.date}`}</h3>
            <ul className="jx-news">
              {note.items.map((item) => (
                <li key={item.text}>
                  <span className="jx-tag" data-kind={item.kind}>
                    {KIND_LABEL[item.kind]}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button type="button" className="jx-row jx-sheet-close" onClick={() => sheet.current?.close()}>
        {closeLabel}
      </button>
    </dialog>
  );
}

export function WhatsNewNotice({ prefs }: { prefs: PrefsStore }) {
  const [notes, setNotes] = useState<ReleaseNote[]>([]);
  useEffect(() => {
    let alive = true;
    getSeenVersion(prefs).then(
      (seen) => {
        if (alive) setNotes(unseenNotes(RELEASE_NOTES, seen, __APP_VERSION__));
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [prefs]);

  if (notes.length === 0) return null;
  const close = () => {
    setNotes([]);
    setSeenVersion(__APP_VERSION__, prefs).catch(() => undefined);
  };
  return <WhatsNewSheet notes={notes} closeLabel="Đã hiểu" onClose={close} />;
}

export function WhatsNewEntry() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="jx-row"
        aria-label={`Xem có gì mới, phiên bản ${__APP_VERSION__}`}
        onClick={() => setOpen(true)}
      >
        <span className="jx-name">Có gì mới</span>
        <span className="jx-sub">Phiên bản {__APP_VERSION__}</span>
      </button>
      {open && (
        <WhatsNewSheet notes={recentNotes(RELEASE_NOTES, __APP_VERSION__)} closeLabel="Đóng" onClose={() => setOpen(false)} />
      )}
    </>
  );
}
