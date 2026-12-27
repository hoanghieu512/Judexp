import type { ReactNode } from 'react';

export function SettingsGroup({
  id,
  title,
  summary,
  summaryId,
  mark,
  open,
  onToggle,
  foot,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  summaryId?: string;
  mark?: ReactNode;
  open: boolean;
  onToggle: () => void;
  foot?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="jx-group">
      <h2 className="jx-group-heading">
        <button
          type="button"
          className="jx-group-head"
          aria-expanded={open}
          aria-controls={`jx-group-${id}`}
          aria-label={`${title}: ${summary}`}
          onClick={onToggle}
        >
          <span className="jx-row-text">
            <span className="jx-name">{title}</span>
            <span className="jx-sub jx-group-summary" data-testid={summaryId}>
              {summary}
            </span>
          </span>
          {mark}
          <svg className="jx-chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6 L8 11 L13 6" />
          </svg>
        </button>
      </h2>
      {foot}
      <div id={`jx-group-${id}`} className="jx-group-body" hidden={!open}>
        {open && children}
      </div>
    </section>
  );
}

export function SwitchRow({
  title,
  on,
  disabled,
  onToggle,
  children,
}: {
  title: string;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="jx-group">
      <button
        type="button"
        role="switch"
        className="jx-group-head"
        aria-checked={on}
        aria-label={title}
        disabled={disabled}
        onClick={onToggle}
      >
        <span className="jx-row-text jx-name">{title}</span>
        <span className="jx-switch" aria-hidden="true">
          <span className="jx-switch-thumb" />
        </span>
      </button>
      {children && <div className="jx-group-body">{children}</div>}
    </section>
  );
}
