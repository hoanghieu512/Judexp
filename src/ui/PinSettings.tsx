import { useState } from 'react';
import { SwitchRow } from './SettingsGroup';

type Task = 'set' | 'change' | 'remove';

const EMPTY = { current: '', next: '', repeat: '' };

export default function PinSettings({ pin, onPin }: { pin: string | null; onPin: (pin: string | null) => Promise<void> }) {
  const [task, setTask] = useState<Task | null>(null);
  const [typed, setTyped] = useState(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function start(next: Task | null) {
    setTask(next);
    setTyped(EMPTY);
    setProblem(null);
  }

  const next = typed.next.trim();
  const repeat = typed.repeat.trim();
  const differs = repeat !== '' && repeat.length >= next.length && repeat !== next;
  const canSave = task === 'remove' ? typed.current !== '' : next !== '' && next === repeat;

  async function submit() {
    if (!canSave || saving) return;
    if (task !== 'set' && typed.current.trim() !== pin) {
      setProblem('PIN chưa đúng.');
      return;
    }
    setSaving(true);
    try {
      await onPin(task === 'remove' ? null : next);
      start(null);
    } catch (err) {
      setProblem(`Chưa lưu được: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  }

  const field = (name: keyof typeof EMPTY, label: string) => (
    <>
      <label className="jx-sub" htmlFor={`jx-pin-${name}`}>
        {label}
      </label>
      <input
        id={`jx-pin-${name}`}
        className="jx-search"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        value={typed[name]}
        onChange={(e) => {
          setProblem(null);
          setTyped({ ...typed, [name]: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }}
      />
    </>
  );

  return (
    <SwitchRow title="PIN mở app" on={pin !== null} onToggle={() => start(task ? null : pin === null ? 'set' : 'remove')}>
      {task === null && pin !== null && (
        <div className="jx-tags">
          <button type="button" className="jx-tag" onClick={() => start('change')}>
            Đổi PIN
          </button>
        </div>
      )}
      {task !== null && (
        <>
          {task !== 'set' && field('current', 'PIN hiện tại')}
          {task !== 'remove' && field('next', 'PIN mới')}
          {task !== 'remove' && field('repeat', 'Gõ lại PIN mới')}
          {(problem !== null || differs) && (
            <p className="jx-sub" role="alert">
              {problem ?? 'Hai lần gõ chưa giống nhau.'}
            </p>
          )}
          <p className="jx-sub">PIN chỉ chặn người cầm máy, nó không mã hoá dữ liệu trong kho.</p>
          <div className="jx-prompt-actions">
            <button type="button" className="jx-row jx-save" disabled={!canSave || saving} onClick={submit}>
              {task === 'remove' ? 'Tắt PIN' : 'Lưu PIN'}
            </button>
            <button type="button" className="jx-row jx-centered" onClick={() => start(null)}>
              Thôi
            </button>
          </div>
        </>
      )}
    </SwitchRow>
  );
}
