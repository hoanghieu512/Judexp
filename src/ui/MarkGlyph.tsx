const DRAWN: Record<string, string> = {
  '✔': 'M4 13 L9.5 18.5 L20 6',
  '✕': 'M5.5 5.5 L18.5 18.5 M18.5 5.5 L5.5 18.5',
};

export default function MarkGlyph({ mark }: { mark: string }) {
  const path = DRAWN[mark];
  if (!path) return <>{mark}</>;
  return (
    <>
      <svg className="jx-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
      <span className="jx-glyph-text">{mark}</span>
    </>
  );
}
