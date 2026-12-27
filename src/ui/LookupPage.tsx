import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { searchHits } from '../search/fuzzy';
import { lookupTarget, targetOf } from '../search/lookupTarget';
import type { LookupTarget, Reminder } from '../domain/reminders';
import type { Answer } from '../reminders/reminderStore';
import PendingBox from './PendingBox';
import { instant, type Entity, type State } from '../domain/reduce';
import DecisionCard from './DecisionCard';
import EntityRow from './EntityRow';
import './ui.css';

const RECENT_LIMIT = 10;
/** How long the box must stay still before a lookup counts as finished. */
export const SETTLE_MS = 2500;

/** Entities met most recently, for the screen before anything is typed. */
function recentlyMet(state: State, limit = RECENT_LIMIT): Entity[] {
  return [...state.entities.values()]
    .filter((e) => !e.mergedInto && e.encounters.length > 0)
    .sort((a, b) => instant(b.lastSeen) - instant(a.lastSeen))
    .slice(0, limit);
}

function lookupMark(typed: string, key: string): string {
  return `${typed}\u0000${key}`;
}

const UNRATED_LIMIT = 10;

/** Entities met at least once without a rating, most recent first. */
function unratedMeetings(state: State, limit = UNRATED_LIMIT): Entity[] {
  return [...state.entities.values()]
    .filter((e) => !e.mergedInto && e.encounters.some((enc) => enc.verdict === null))
    .sort((a, b) => instant(b.lastSeen) - instant(a.lastSeen))
    .slice(0, limit);
}

/**
 * The default screen. Nine times out of ten the app is opened to look
 * something up, so the keyboard is already waiting.
 */
export default function LookupPage({
  state,
  now,
  onOpen,
  onLookup,
  reminders = [],
  onAnswer = () => {},
  question,
  onQuery,
  returningTo,
}: {
  state: State;
  now: Date;
  onOpen?: (key: string) => void;
  question?: ReactNode;
  onQuery?: (query: string) => void;
  returningTo?: { query: string; opened: string };
  reminders?: Reminder[];
  onAnswer?: (reminder: Reminder, answer: Answer) => void;
  /** A lookup that clearly names one entity has finished (§9.3 reminder). */
  onLookup?: (target: LookupTarget) => void;
}) {
  const [query, setQuery] = useState(returningTo?.query ?? '');
  const isBackUnchanged = useRef(returningTo !== undefined);
  const box = useRef<HTMLInputElement>(null);
  // `${query}\u0000${key}` of the last report, so a refresh of the index or a
  // tap on the row already reported does not report the same lookup again.
  const reported = useRef<string | null>(returningTo ? lookupMark(returningTo.query.trim(), returningTo.opened) : null);
  const report = useRef(onLookup);
  useEffect(() => {
    report.current = onLookup;
  });

  useEffect(() => {
    if (!isBackUnchanged.current) box.current?.focus();
    // The end mark of a cold start (scripts/cold-start.sh): the box has the
    // caret. Build only, so test runs stay quiet.
    if (import.meta.env.PROD) console.info('[judexp] lookup-ready');
  }, []);

  const hits = useMemo(() => searchHits(state, query), [state, query]);
  const results = useMemo(() => hits.map((hit) => hit.entity), [hits]);
  const recent = useMemo(() => recentlyMet(state), [state]);
  const unrated = useMemo(() => unratedMeetings(state), [state]);
  const typing = query.trim() !== '';

  function reportOnce(typed: string, target: LookupTarget) {
    const mark = lookupMark(typed, target.key);
    if (reported.current === mark) return;
    reported.current = mark;
    report.current?.(target);
  }

  // A lookup is finished once the box stays still: typing "2345" on the way to
  // "23456" must not leave a reminder for whatever "2345" matched.
  useEffect(() => {
    const typed = query.trim();
    if (typed === '') {
      // A cleared box ends the lookup: the same words typed later are a new one.
      reported.current = null;
      return;
    }
    if (isBackUnchanged.current) return;
    const timer = setTimeout(() => {
      const target = lookupTarget(typed, hits);
      if (target) reportOnce(typed, target);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [query, hits]);

  // Opening a result is the clearest sign of which one was meant.
  function openResult(key: string) {
    const typed = query.trim();
    const entity = results.find((e) => e.key === key);
    if (typed !== '' && entity) {
      reportOnce(typed, targetOf(entity));
    }
    onOpen?.(key);
  }

  return (
    <div className="jx-screen">
      <input
        ref={box}
        type="search"
        className="jx-search"
        placeholder="Biển số hoặc tên quán"
        value={query}
        onChange={(e) => {
          isBackUnchanged.current = false;
          setQuery(e.target.value);
          onQuery?.(e.target.value);
        }}
      />

      {typing ? (
        <DecisionCard query={query} hits={hits} now={now} onOpen={openResult} />
      ) : (
        <>
          {question}
          <PendingBox reminders={reminders} unrated={unrated} now={now} onAnswer={onAnswer} onOpen={(key) => onOpen?.(key)} />
          <h2 className="jx-section-title">Gặp gần đây</h2>
          {recent.map((entity) => (
            <EntityRow key={entity.key} entity={entity} now={now} onOpen={onOpen} />
          ))}
        </>
      )}
    </div>
  );
}
