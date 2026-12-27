import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import LookupPage from './ui/LookupPage';
import QuickRateSheet from './ui/QuickRateSheet';
import { draftAfterLookup, newDraft, type RateDraft } from './ui/rateDraft';
import { blockStraySecondTaps } from './ui/strayTap';
import EntityPage from './ui/EntityPage';
import SettingsPage, { type NotificationState } from './ui/SettingsPage';
import MergePrompt from './ui/MergePrompt';
import PinGate from './ui/PinGate';
import { WhatsNewNotice } from './ui/WhatsNew';
import BootScreen from './ui/BootScreen';
import { ensureKhoLayout, KhoUnreadableError, readWorkerLog, writeEvent, type KhoDeps, type KhoDirs } from './storage/kho';
import { createWriteQueue } from './storage/writeQueue';
import { loadIndex, rebuildIndex, type Snapshot } from './index/store';
import type { SnapshotStore } from './index/snapshotStore';
import type { ReminderNativePlugin } from './plugins/reminders';
import { updatePending, type Answer, type ReminderStore } from './reminders/reminderStore';
import { eventFromAnswer, settleAnswers, type Identity } from './reminders/settle';
import { remember, SAME_MEETING_MS, stillPending, type LookupTarget, type Reminder } from './domain/reminders';
import { displayName } from './domain/displayName';
import { mergeCandidates, pairId } from './domain/merge';
import { looksLikeFullPlate } from './domain/keys';
import { emptyState, survivingKey, type Entity, type State } from './domain/reduce';
import { nameToRate, restaurantLookedUp } from './search/restaurantLookup';
import {
  addNotSame,
  getAuthor,
  getDeviceId,
  getKho,
  getNotSame,
  getPin,
  getSyncConfig,
  khoLabelFromUri,
  setSyncConfig,
  setAuthor,
  setDeviceId,
  setKho,
  setPin,
  type KhoChoice,
  type PrefsStore,
} from './profile/settings';
import { Saf } from './plugins/saf';
import { Syncthing } from './plugins/syncthing';
import { syncStatus, type SyncConfig, type SyncState } from './sync/status';
import { newEncounter, type EntityKind, type JudexpEvent } from './domain/events';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import './ui/ui.css';

const PICKER_CLOSED = 'cancelled';

/** Set once the app has asked for notifications, so it never nags on every launch. */
const NOTIFICATIONS_ASKED_KEY = 'judexp.notificationsAsked';
const NOTIFICATIONS_OFF_KEY = 'judexp.notificationsOff';

/** Where v0.1.0 kept the snapshot; removed on start to shrink Preferences. */
const LEGACY_SNAPSHOT_KEY = 'judexp.snapshot';

/** Re-read at most this often while the app stays on screen. */
const CLOCK_TICK_MS = 60_000;

/**
 * "Today" as of now, not as of when the app was opened. A phone keeps the
 * app alive in the background for days, so the clock is read again when it
 * comes back to the foreground and once a minute while it stays there.
 */
function useNow(clock: () => Date): Date {
  const [now, setNow] = useState(clock);
  // Held in a ref so a new clock function on each render does not restart
  // the timer, which would keep a busy screen from ever ticking.
  const latest = useRef(clock);
  useEffect(() => {
    latest.current = clock;
  });
  useEffect(() => {
    const tick = () => setNow(latest.current());
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(tick, CLOCK_TICK_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, []);
  return now;
}

/** Reminders still waiting, for the kho in use only. */
function pendingIn(list: Reminder[], khoUri: string, now: Date): Reminder[] {
  return stillPending(list, now).filter((r) => r.khoUri === khoUri);
}

/**
 * What to tell huynh when the kho will not open. A hidden kho is the phone's
 * fault, not the folder's, so picking the folder again would not help.
 */
function khoProblem(err: unknown, fallback: string): string {
  if (err instanceof KhoUnreadableError) {
    return 'Android đang không cho app đọc folder kho, thường do máy khởi động lỗi. Khởi động lại máy rồi mở lại app. Trong lúc này app không ghi gì vào kho.';
  }
  return `Không mở được kho: ${err instanceof Error ? err.message : String(err)}.${fallback}`;
}

function khoNotChanged(err: unknown, current: string): string {
  const reason = err instanceof KhoUnreadableError ? 'Android không cho app đọc folder vừa chọn' : err instanceof Error ? err.message : String(err);
  return `Chưa đổi được kho: ${reason}. Vẫn đang dùng kho ${current}.`;
}

interface LookupPlace {
  query: string;
  opened: string;
  scroll: number;
}

type View =
  | { name: 'lookup'; returningTo?: LookupPlace }
  | { name: 'rate' }
  | { name: 'entity'; key: string; from: LookupPlace }
  | { name: 'settings' };

function plateOf(driver: Entity): string {
  return driver.labels.filter(looksLikeFullPlate).at(-1) ?? driver.key;
}

function isSameView(a: View, b: View): boolean {
  return a.name === b.name && (a.name !== 'entity' || b.name !== 'entity' || a.key === b.key);
}

function contentOf(event: JudexpEvent): string {
  return JSON.stringify({ ...event, eventId: '', createdAt: '' });
}

/**
 * What holds the app together: pick a kho, build the index from it, show a
 * screen, and append every rating back into the same folder. Navigation is
 * plain state rather than a router because there are four screens and no
 * deep links; the kho and the index are the only real moving parts.
 */
export default function AppShell({
  deps: rawDeps,
  prefs,
  snapshots,
  reminders,
  clock = () => new Date(),
}: {
  deps: KhoDeps;
  prefs: PrefsStore;
  snapshots: SnapshotStore;
  /** Native scheduling plus the app-private files reminders and answers live in (§9.3). */
  reminders: { native: ReminderNativePlugin; store: ReminderStore };
  /** Injectable so tests can move time; the app reads the real clock. */
  clock?: () => Date;
}) {
  const now = useNow(clock);
  const latestClock = useRef(clock);
  useEffect(() => {
    latestClock.current = clock;
  });
  const [pending, setPending] = useState<Reminder[]>([]);
  const [notifications, setNotifications] = useState<NotificationState>('unknown');
  // One settle at a time: two at once could write the same answer twice.
  const settling = useRef(false);
  // Chờ chấm answers in flight: each button rates on touch, so a double tap is easy.
  const answering = useRef(new Set<string>());
  const [kho, setKhoChoice] = useState<KhoChoice | null>(null);
  const [dirs, setDirs] = useState<KhoDirs | null>(null);
  const [state, setState] = useState<State>(emptyState());
  const [skipped, setSkipped] = useState<string[]>([]);
  const [device, setDevice] = useState('');
  const [author, setAuthorName] = useState('');
  const [pin, setPinValue] = useState<string | null>(null);
  const [view, setView] = useState<View>({ name: 'lookup' });
  const shell = useRef<HTMLDivElement>(null);
  const [inTurn] = useState(createWriteQueue);
  const beingWritten = useRef(new Set<string>());
  const failedWrites = useRef(0);
  const openEvents = useRef<string | null>(null);
  const refreshes = useRef({ started: 0, shown: 0 });
  const [saving, setSaving] = useState(false);
  const draft = useRef<RateDraft>(newDraft());
  const query = useRef('');
  const keepDraft = useCallback((changed: RateDraft) => {
    draft.current = changed;
  }, []);
  useEffect(() => blockStraySecondTaps(document), []);
  useLayoutEffect(() => {
    const returningTo = view.name === 'lookup' ? view.returningTo : undefined;
    if (shell.current) shell.current.scrollTop = returningTo?.scroll ?? 0;
    if (view.name !== 'lookup') query.current = '';
    if (returningTo) query.current = returningTo.query;
  }, [view]);
  const [notSame, setNotSame] = useState<string[]>([]);
  const [newRestaurant, setNewRestaurant] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [khoLog, setKhoLog] = useState<string[]>([]);
  const [workerLog, setWorkerLog] = useState('');
  const [sync, setSync] = useState<SyncConfig>({
    baseUrl: 'https://127.0.0.1:8384',
    apiKey: '',
    folderId: '',
    atommanDeviceId: '',
  });
  const [syncState, setSyncState] = useState<SyncState>('unconfigured');
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);

  // Keep what the kho layer reports where huynh can see it, not only in a
  // console nobody on a phone can open.
  const deps = useMemo<KhoDeps>(
    () => ({
      saf: rawDeps.saf,
      log: (msg) => {
        rawDeps.log(msg);
        setKhoLog((lines) => [...lines.slice(-49), msg]);
      },
    }),
    [rawDeps],
  );

  const openKho = useCallback((layout: KhoDirs | null) => {
    openEvents.current = layout?.events ?? null;
    setDirs(layout);
  }, []);

  const refresh = useCallback(
    async (layout: KhoDirs, fromScratch = false) => {
      if (openEvents.current !== layout.events) return;
      const turn = ++refreshes.current.started;
      const stored = await snapshots.read();
      let snapshot: Snapshot | null = null;
      if (!fromScratch && stored) {
        try {
          snapshot = JSON.parse(stored) as Snapshot;
        } catch {
          // A snapshot is derived data. If it is unreadable, rebuild from the
          // kho rather than refusing to open.
          snapshot = null;
        }
      }
      const result = fromScratch
        ? await rebuildIndex(deps, layout.events)
        : await loadIndex(deps, layout.events, snapshot);
      if (openEvents.current !== layout.events || turn < refreshes.current.shown) return;
      refreshes.current.shown = turn;
      setState(result.state);
      setSkipped(result.skipped);
      try {
        await snapshots.write(JSON.stringify(result.snapshot));
      } catch (err) {
        // The snapshot only makes the next launch faster. Failing to save it
        // (a full disk, say) must neither lock the kho nor fail a rating.
        deps.log(`could not save index snapshot: ${(err as Error).message}`);
      }
    },
    [deps, snapshots],
  );

  // Answers tapped on notifications become events here, the next time the app
  // is open with a readable kho. A failure keeps the answer for the next try.
  const writeAnswers = useCallback(
    async (layout: KhoDirs, who: Identity, khoUri: string) => {
      const { written } = await settleAnswers(reminders.store, (e) => writeEvent(deps, layout.events, e), who, khoUri);
      return written > 0;
    },
    [deps, reminders],
  );

  const settle = useCallback(
    async (layout: KhoDirs, who: Identity, khoUri: string) => {
      if (settling.current) return;
      settling.current = true;
      try {
        if (await inTurn(() => writeAnswers(layout, who, khoUri))) await refresh(layout);
        const waiting = await reminders.store.load();
        if (openEvents.current === layout.events) setPending(pendingIn(waiting, khoUri, latestClock.current()));
      } catch (err) {
        deps.log(`could not settle reminder answers: ${(err as Error).message}`);
      } finally {
        settling.current = false;
      }
    },
    [deps, inTurn, refresh, reminders, writeAnswers],
  );

  const readNotifications = useCallback(async (): Promise<NotificationState> => {
    if ((await prefs.get(NOTIFICATIONS_OFF_KEY)) !== null) return 'off';
    return (await reminders.native.permission()).granted ? 'on' : 'blocked';
  }, [prefs, reminders]);

  // Asked once, right after the kho opens: never in the middle of a lookup,
  // when huynh is on the street with a driver waiting.
  const askNotificationsOnce = useCallback(async () => {
    try {
      const current = await readNotifications();
      if (current === 'blocked' && (await prefs.get(NOTIFICATIONS_ASKED_KEY)) === null) {
        await prefs.set(NOTIFICATIONS_ASKED_KEY, '1');
        setNotifications((await reminders.native.requestPermission()).granted ? 'on' : 'blocked');
        return;
      }
      setNotifications(current);
    } catch (err) {
      deps.log(`could not check notification permission: ${(err as Error).message}`);
    }
  }, [deps, prefs, reminders, readNotifications]);

  useEffect(() => {
    (async () => {
      // Whatever happens here, the app must end up on a screen huynh can act
      // on. A tree uri goes stale when the kho folder is renamed, moved or
      // unplugged, and being stuck on the splash would leave no way back in.
      try {
        // Derived data, so dropping it costs one read of the kho at most.
        await prefs.remove(LEGACY_SNAPSHOT_KEY);
        const deviceId = await getDeviceId(prefs);
        setDevice(deviceId);
        setPinValue(await getPin(prefs));
        setSync(await getSyncConfig(prefs));
        const chosen = await getKho(prefs);
        setKhoChoice(chosen);
        const authorName = await getAuthor(prefs);
        setAuthorName(authorName);
        if (chosen) {
          setNotSame(await getNotSame(chosen.rootUri, prefs));
          const layout = await ensureKhoLayout(deps, chosen.rootUri);
          openKho(layout);
          await refresh(layout);
          await settle(layout, { author: authorName, device: deviceId }, chosen.rootUri);
          await askNotificationsOnce();
        }
      } catch (err) {
        setProblem(khoProblem(err, ' Chọn lại folder kho bên dưới.'));
        openKho(null);
      } finally {
        setReady(true);
      }
    })();
  }, [deps, prefs, openKho, refresh, settle, askNotificationsOnce]);

  // The app comes back to the foreground, or a minute passes: an answer may
  // have been tapped on a notification meanwhile.
  useEffect(() => {
    if (!ready || !dirs || !kho) return;
    settle(dirs, { author, device }, kho.rootUri);
  }, [now, ready, dirs, kho, author, device, settle]);

  // Poll rather than subscribe: ten seconds is plenty for a light that
  // answers "is what I just wrote already on Atomman?".
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const read = async () => {
      const state = await syncStatus({ request: (o) => Syncthing.request(o) }, sync);
      if (!alive) return;
      setSyncState(state);
      setCheckedAt(latestClock.current());
    };
    read();
    const timer = setInterval(read, 10_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [ready, sync]);

  // Read on every visit to Settings: the worker on Atomman appends to the
  // log while the app is open, and Settings is the only place it is shown.
  const rootUri = kho?.rootUri;
  useEffect(() => {
    if (view.name !== 'settings' || !rootUri) return;
    let alive = true;
    readWorkerLog(deps, rootUri).then((log) => {
      if (alive) setWorkerLog(log);
    });
    return () => {
      alive = false;
    };
  }, [view.name, rootUri, deps]);

  useEffect(() => {
    if (view.name !== 'settings' || !dirs) return;
    let alive = true;
    readNotifications().then(
      (current) => {
        if (alive) setNotifications(current);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [view.name, dirs, now, readNotifications]);

  async function pickKho() {
    let layout: KhoDirs | null = null;
    try {
      const { uri } = await Saf.pickFolder();
      const choice: KhoChoice = { rootUri: uri, label: khoLabelFromUri(uri) };
      if (!dirs) await rememberKho(choice);
      layout = await ensureKhoLayout(deps, uri);
      const pairs = await getNotSame(uri, prefs);
      const name = await getAuthor(prefs);
      await rememberKho(choice);
      setNotSame(pairs);
      setNewRestaurant(null);
      setAuthorName(name);
      if (openEvents.current !== layout.events) {
        draft.current = newDraft();
        setState(emptyState());
        setSkipped([]);
        setPending([]);
      }
      openKho(layout);
      await refresh(layout);
      // A first run reaches a kho here, not at start, so this is where it asks.
      await askNotificationsOnce();
      setProblem(null);
    } catch (err) {
      if (!layout && err instanceof Error && err.message === PICKER_CLOSED) return;
      setProblem(dirs && kho && !layout ? khoNotChanged(err, kho.label) : khoProblem(err, ''));
    }
  }

  async function rememberKho(choice: KhoChoice) {
    await setKho(choice, prefs);
    setKhoChoice(choice);
  }

  function scheduleReminder(reminder: Reminder) {
    return reminders.native.schedule({ ...reminder, reminderId: reminder.id, at: Date.parse(reminder.dueAt) });
  }

  async function onLookup(target: LookupTarget) {
    if (!kho) return;
    try {
      const list = await updatePending(reminders.store, (before) =>
        remember(before, target, latestClock.current(), kho.rootUri),
      );
      setPending(pendingIn(list, kho.rootUri, latestClock.current()));
      const reminder = list[list.length - 1];
      const current = await readNotifications();
      setNotifications(current);
      // Without permission the reminder still waits in Chờ chấm.
      if (current === 'on') await scheduleReminder(reminder);
    } catch (err) {
      deps.log(`could not schedule a reminder: ${(err as Error).message}`);
    }
  }

  async function answerReminder(reminder: Reminder, answer: Answer) {
    if (!dirs) return;
    const lookup = `${reminder.id}|${reminder.lookedUpAt}`;
    if (answering.current.has(lookup)) return;
    answering.current.add(lookup);
    try {
      await answerReminderOnce(reminder, answer, dirs);
    } finally {
      answering.current.delete(lookup);
    }
  }

  async function answerReminderOnce(reminder: Reminder, answer: Answer, dirs: KhoDirs) {
    const failuresBefore = failedWrites.current;
    const isThisLookup = (r: Reminder) =>
      r.id === reminder.id && r.lookedUpAt === reminder.lookedUpAt && r.khoUri === reminder.khoUri;
    const showPending = (list: Reminder[]) => {
      if (openEvents.current === dirs.events) setPending(pendingIn(list, reminder.khoUri, latestClock.current()));
    };
    const wrote = await inTurn(async () => {
      let settled = false;
      // An answer may already be queued from the notification: settle it first,
      // and if that answered this lookup, do not write a second rating for it.
      try {
        settled = await writeAnswers(dirs, { author, device }, reminder.khoUri);
      } catch (err) {
        deps.log(`could not settle reminder answers: ${(err as Error).message}`);
      }
      const waiting = await reminders.store.load();
      if (!waiting.some(isThisLookup)) {
        showPending(waiting);
        await reminders.native.cancel({ notificationId: reminder.notificationId }).catch(() => {});
        return settled;
      }
      const event = eventFromAnswer(
        {
          answerId: crypto.randomUUID(),
          reminderId: reminder.id,
          kind: reminder.kind,
          key: reminder.key,
          label: reminder.label,
          lookedUpAt: reminder.lookedUpAt,
          expiresAt: reminder.expiresAt,
          answer,
          answeredAt: latestClock.current().toISOString(),
          khoUri: reminder.khoUri,
        },
        { author, device },
      );
      if (event) {
        try {
          await writeEvent(deps, dirs.events, event);
        } catch (err) {
          // The reminder stays, so the same tap can be made again later.
          failedWrites.current += 1;
          setProblem(`Chưa ghi được lần chấm này: ${(err as Error).message}. Thử lại khi kho đọc được.`);
          return settled;
        }
      }
      for (const older of await reminders.store.answers()) {
        const isSameLookup =
          older.reminderId === reminder.id && older.lookedUpAt === reminder.lookedUpAt && older.khoUri === reminder.khoUri;
        if (isSameLookup) await reminders.store.clearAnswer(older.answerId);
      }
      showPending(await updatePending(reminders.store, (list) => list.filter((r) => !isThisLookup(r))));
      await reminders.native.cancel({ notificationId: reminder.notificationId }).catch(() => {});
      return settled || event !== null;
    });
    if (wrote) await showWritten(dirs, failuresBefore);
  }

  async function showWritten(dirs: KhoDirs, failuresBefore: number) {
    try {
      await refresh(dirs);
      if (failedWrites.current === failuresBefore) setProblem(null);
    } catch (err) {
      setProblem(
        `Đã ghi lần chấm này vào kho, nhưng chưa đọc lại được kho: ${(err as Error).message}. Nó sẽ hiện khi mở lại app.`,
      );
    }
  }

  function ratedBy(event: JudexpEvent): { kind: EntityKind; keys: string[] } | null {
    if (event.type === 'encounter' && event.entityRef) {
      return { kind: event.entityRef.kind, keys: [event.entityRef.key] };
    }
    if (event.type === 'amend' && event.verdict !== undefined) {
      const amended = [...state.entities.values()].find((e) =>
        e.encounters.some((enc) => enc.eventId === event.targetEventId),
      );
      return amended ? { kind: amended.kind, keys: [amended.key] } : null;
    }
    if (event.type === 'merge' && event.fromKey && event.intoKey) {
      const keys = [event.fromKey, event.intoKey];
      return newRestaurant !== null && keys.includes(newRestaurant) ? { kind: 'restaurant', keys } : null;
    }
    return null;
  }

  async function forgetReminderAnsweredBy(event: JudexpEvent) {
    const rated = ratedBy(event);
    if (!kho || !rated) return;
    const ratedKeys = rated.keys.map((key) => survivingKey(state, key));
    const isAnswered = (r: { khoUri: string; kind: EntityKind; key: string }) =>
      r.khoUri === kho.rootUri && r.kind === rated.kind && ratedKeys.includes(survivingKey(state, r.key));
    const isSameMeeting = (a: { lookedUpAt: string }) =>
      latestClock.current().getTime() - Date.parse(a.lookedUpAt) < SAME_MEETING_MS;
    try {
      if (event.type === 'encounter') {
        for (const tapped of await reminders.store.answers()) {
          if (isAnswered(tapped) && isSameMeeting(tapped)) await reminders.store.clearAnswer(tapped.answerId);
        }
      }
      let answered: Reminder[] = [];
      const rest = await updatePending(reminders.store, (list) => {
        answered = list.filter(isAnswered);
        return answered.length === 0 ? list : list.filter((r) => !isAnswered(r));
      });
      if (answered.length === 0) return;
      if (openEvents.current === dirs?.events) setPending(pendingIn(rest, kho.rootUri, latestClock.current()));
      for (const r of answered) await reminders.native.cancel({ notificationId: r.notificationId });
    } catch (err) {
      deps.log(`could not clear an answered reminder: ${(err as Error).message}`);
    }
  }

  async function rememberNotSame(pair: string) {
    if (!kho) return;
    setNotSame((pairs) => [...pairs, pair]);
    try {
      await addNotSame(kho.rootUri, pair, prefs);
    } catch (err) {
      deps.log(`could not keep a "not the same place" answer: ${(err as Error).message}`);
    }
  }

  async function saveAndCheckSync(cfg: SyncConfig): Promise<SyncState> {
    await setSyncConfig(cfg, prefs);
    setSync(cfg);
    const result = await syncStatus({ request: (o) => Syncthing.request(o) }, cfg);
    setSyncState(result);
    setCheckedAt(latestClock.current());
    return result;
  }

  async function checkSync(): Promise<SyncState> {
    const result = await syncStatus({ request: (o) => Syncthing.request(o) }, sync);
    setSyncState(result);
    setCheckedAt(latestClock.current());
    return result;
  }

  async function switchNotifications(on: boolean) {
    try {
      if (!on) {
        await prefs.set(NOTIFICATIONS_OFF_KEY, '1');
        setNotifications('off');
        for (const waiting of await reminders.store.load()) {
          await reminders.native.cancel({ notificationId: waiting.notificationId });
        }
        return;
      }
      await prefs.remove(NOTIFICATIONS_OFF_KEY);
      await prefs.set(NOTIFICATIONS_ASKED_KEY, '1');
      const { granted } = await reminders.native.requestPermission();
      setNotifications(granted ? 'on' : 'blocked');
      if (!granted) return;
      for (const waiting of await reminders.store.load()) {
        if (Date.parse(waiting.dueAt) > latestClock.current().getTime()) await scheduleReminder(waiting);
      }
    } catch (err) {
      setProblem(`Chưa đổi xong thông báo nhắc chấm: ${(err as Error).message}`);
    }
  }

  async function save(event: JudexpEvent) {
    if (!dirs) {
      setProblem('Chưa ghi được: chưa chọn kho.');
      return;
    }
    const content = contentOf(event);
    if (beingWritten.current.has(content)) return;
    beingWritten.current.add(content);
    const isRating = event.type === 'encounter';
    const ratedDraft = draft.current.newPlaceKey;
    const failuresBefore = failedWrites.current;
    if (isRating) setSaving(true);
    try {
      const written = await inTurn(async () => {
        try {
          await writeEvent(deps, dirs.events, event);
        } catch (err) {
          // Staying on the sheet matters: a silent failure invites a second tap,
          // and the second tap would write a second event for the same ride.
          failedWrites.current += 1;
          setProblem(`Chưa ghi được lần chấm này: ${(err as Error).message}. Thử lại khi kho đọc được.`);
          return false;
        }

        // From here the rating is in the kho. Whatever fails next must not read
        // as "not written", or the second tap writes the same ride twice.
        if (isRating && draft.current.newPlaceKey === ratedDraft) draft.current = newDraft(event.entityRef?.kind);
        setView((current) => (isSameView(current, view) ? { name: 'lookup' } : current));
        if (openEvents.current === dirs.events) {
          if (event.type === 'merge') setNewRestaurant(null);
          if (isRating) {
            const ref = event.entityRef;
            setNewRestaurant(ref?.kind === 'restaurant' && !state.entities.has(ref.key) ? ref.key : null);
          }
        }
        await forgetReminderAnsweredBy(event);
        return true;
      });
      if (!written) return;
    } finally {
      beingWritten.current.delete(content);
      if (isRating) setSaving(false);
    }
    await showWritten(dirs, failuresBefore);
  }

  const asked = newRestaurant === null ? undefined : state.entities.get(newRestaurant);
  const known = asked && mergeCandidates(state, asked).find((c) => c.sameName && !notSame.includes(pairId(asked.key, c.entity.key)));
  const mergeQuestion = asked && known && (
    <MergePrompt
      candidate={known}
      asking={displayName(asked)}
      onConfirm={() =>
        save({
          ...newEncounter({ author, device }),
          type: 'merge',
          fromKey: asked.key,
          intoKey: known.entity.key,
          entityRef: null,
          verdict: undefined,
        })
      }
      onDismiss={() => rememberNotSame(pairId(asked.key, known.entity.key))}
    />
  );

  if (!ready) return <BootScreen />;

  const banner = problem ? (
    <p className="jx-problem" role="alert">
      {problem}
    </p>
  ) : null;

  const settings = {
    kho,
    status: syncState,
    deviceId: device,
    syncConfig: sync,
    pin,
    author,
    khoLog,
    checkedAt,
    notifications,
    onNotifications: switchNotifications,
    onPin: async (value: string | null) => {
      await setPin(value, prefs);
      setPinValue(value);
    },
    onAuthor: async (value: string) => {
      await setAuthor(value, prefs);
      setAuthorName(await getAuthor(prefs));
    },
    onDeviceId: async (name: string) => {
      await setDeviceId(name, prefs);
      setDevice(await getDeviceId(prefs));
    },
    onPickKho: pickKho,
    onSyncConfig: saveAndCheckSync,
    onCheckSync: checkSync,
  };

  if (!kho || !dirs) {
    return (
      <div className="jx-app">
        {banner}
        <SettingsPage {...settings} needsKho skipped={[]} workerLog="" onRebuild={async () => {}} />
      </div>
    );
  }

  const openRating = () => {
    if (view.name === 'lookup') {
      draft.current = draftAfterLookup(draft.current, query.current, restaurantLookedUp(state, query.current));
    }
    const opened = view.name === 'entity' ? state.entities.get(view.key) : undefined;
    if (opened?.kind === 'driver') draft.current = draftAfterLookup(draft.current, plateOf(opened));
    if (opened?.kind === 'restaurant') draft.current = draftAfterLookup(draft.current, displayName(opened), nameToRate(opened));
    setView({ name: 'rate' });
  };
  const openLookup = () => setView({ name: 'lookup' });

  return (
    <PinGate pin={pin}>
      <WhatsNewNotice prefs={prefs} />
      <div className="jx-app" ref={shell}>
      <nav className="jx-nav">
        <button type="button" className="jx-nav-item" data-selected={view.name === 'lookup'} onClick={openLookup}>
          Tra cứu
        </button>
        <button type="button" className="jx-nav-item" data-selected={view.name === 'rate'} onClick={openRating}>
          Chấm nhanh
        </button>
        <button type="button" className="jx-nav-item" data-selected={view.name === 'settings'} onClick={() => setView({ name: 'settings' })}>
          Cài đặt
        </button>
      </nav>
      {banner}

      {view.name === 'lookup' && (
        <LookupPage
          state={state}
          now={now}
          returningTo={view.returningTo}
          onOpen={(key) =>
            setView({
              name: 'entity',
              key,
              from: { query: query.current, opened: key, scroll: shell.current?.scrollTop ?? 0 },
            })
          }
          onLookup={onLookup}
          reminders={pending}
          onAnswer={answerReminder}
          question={mergeQuestion}
          onQuery={(typed) => {
            query.current = typed;
          }}
        />
      )}

      {view.name === 'rate' && (
        <QuickRateSheet
          author={author}
          device={device}
          onSave={save}
          state={state}
          now={now}
          draft={draft.current}
          onDraft={keepDraft}
          saving={saving}
        />
      )}

      {view.name === 'entity' && (
        <EntityPage
          state={state}
          entityKey={view.key}
          now={now}
          author={author}
          device={device}
          onSave={save}
          notSame={notSame}
          onNotSame={rememberNotSame}
          onBack={() => setView({ name: 'lookup', returningTo: view.from })}
        />
      )}

      {view.name === 'settings' && (
        <SettingsPage
          {...settings}
          needsKho={false}
          skipped={skipped}
          workerLog={workerLog}
          onRebuild={async () => {
            // Check the kho still lists before throwing the index away: a
            // hidden kho reads as empty, and rebuilding from it wipes the index.
            try {
              await ensureKhoLayout(deps, kho.rootUri);
            } catch (err) {
              throw new Error(khoProblem(err, ''));
            }
            await refresh(dirs, true);
          }}
        />
      )}
      </div>
    </PinGate>
  );
}
