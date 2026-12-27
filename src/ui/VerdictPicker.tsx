import type { Verdict } from '../domain/events';
import MarkGlyph from './MarkGlyph';

export const VERDICTS: { value: Verdict; label: string; mark: string }[] = [
  { value: 'good', label: 'Tốt', mark: '✔' },
  { value: 'ok', label: 'Ổn', mark: '–' },
  { value: 'bad', label: 'Xấu', mark: '✕' },
];

export default function VerdictPicker({
  verdict,
  onPick,
}: {
  verdict: Verdict | null;
  onPick: (verdict: Verdict) => void;
}) {
  return (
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
          onClick={() => onPick(v.value)}
        >
          <span aria-hidden="true">
            <MarkGlyph mark={v.mark} />
          </span>
          {v.label}
        </button>
      ))}
    </div>
  );
}
