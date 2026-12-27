import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AppShell from './AppShell';
import { Saf } from './plugins/saf';
import type { KhoDeps } from './storage/kho';
import type { PrefsStore } from './profile/settings';
import type { SafEntry } from './plugins/saf';

// AppShell calls the folder picker straight on the plugin; everything else goes through deps.
vi.mock('./plugins/saf', () => ({ Saf: { pickFolder: vi.fn(async () => ({ uri: 'content://kho' })) } }));
import type { SnapshotStore } from './index/snapshotStore';
import type { ReminderNativePlugin, ReminderSchedule } from './plugins/reminders';
import type { ReminderAnswer, ReminderStore } from './reminders/reminderStore';
import { eventIdForLookup, reminderFor, type Reminder } from './domain/reminders';

const NOW = new Date('2026-10-16T12:00:00Z');

const ROOT_URI = 'content://kho';

/** A kho that remembers what the app writes into it. */
function fakeKho() {
  const files = new Map<string, string>();
  const folders: string[] = [];
  /** Set to mimic Android hiding the kho's children, as seen on dGen1. */
  const view = { hidden: false };
  const entries = () =>
    [...files.keys()].map<SafEntry>((name) => ({
      name,
      isDirectory: false,
      uri: `content://kho/events/${name}`,
      size: files.get(name)!.length,
      lastModified: 1,
    }));

  const deps: KhoDeps = {
    saf: {
      async ensureDir({ parentUri, name }) {
        if (!folders.includes(name)) folders.push(name);
        return { uri: `${parentUri}/${name}` };
      },
      // Like a real kho, the root lists its folders as well as loose files.
      async listFolder({ uri }) {
        if (view.hidden) return { entries: [] };
        if (uri !== ROOT_URI) return { entries: entries() };
        const dirs = folders.map<SafEntry>((name) => ({ name, isDirectory: true, uri: `${ROOT_URI}/${name}` }));
        return { entries: [...dirs, ...entries()] };
      },
      async readFile({ uri }) {
        return { data: files.get(uri.split('/').pop()!)! };
      },
      async writeFile({ dirUri, name, content }) {
        files.set(name, content);
        return { uri: `${dirUri}/${name}` };
      },
    },
    log: () => {},
  };
  return { deps, files, view };
}

function fakePrefs(seed: Record<string, string> = {}): PrefsStore {
  const data = new Map(Object.entries(seed));
  return {
    async get(key) {
      return data.get(key) ?? null;
    },
    async set(key, value) {
      data.set(key, value);
    },
    async remove(key) {
      data.delete(key);
    },
  };
}

/** The index snapshot store, kept in memory instead of a file. */
function memorySnapshots(seed: string | null = null): SnapshotStore & { stored: () => string | null } {
  let stored = seed;
  return {
    async read() {
      return stored;
    },
    async write(json) {
      stored = json;
    },
    stored: () => stored,
  };
}

/** Native reminders and their files, in memory, recording every call. */
function fakeReminders(opts: { granted?: boolean; grantedOnAsk?: boolean; pending?: Reminder[]; answers?: ReminderAnswer[] } = {}) {
  const calls = { schedule: [] as ReminderSchedule[], cancel: [] as number[], requested: 0 };
  const state = { pending: [...(opts.pending ?? [])], answers: [...(opts.answers ?? [])] };
  let granted = opts.granted ?? true;
  const native: ReminderNativePlugin = {
    async permission() {
      return { granted };
    },
    async requestPermission() {
      calls.requested += 1;
      granted = opts.grantedOnAsk ?? granted;
      return { granted };
    },
    async schedule(o) {
      calls.schedule.push(o);
    },
    async cancel({ notificationId }) {
      calls.cancel.push(notificationId);
    },
  };
  const store: ReminderStore = {
    async load() {
      return state.pending;
    },
    async save(list) {
      state.pending = list;
    },
    async answers() {
      return state.answers;
    },
    async clearAnswer(id) {
      state.answers = state.answers.filter((a) => a.answerId !== id);
    },
  };
  return { reminders: { native, store }, calls, state };
}

const noReminders = () => fakeReminders().reminders;

describe('AppShell', () => {
  it('asks for a kho folder before anything else', async () => {
    const { deps } = fakeKho();
    render(<AppShell reminders={noReminders()} deps={deps} prefs={fakePrefs()} snapshots={memorySnapshots()} clock={() => NOW} />);
    expect(await screen.findByRole('button', { name: /chọn folder kho/i })).toBeInTheDocument();
  });

  it('writes a rating into the kho and finds it again by plate', async () => {
    const { deps, files } = fakeKho();
    const prefs = fakePrefs({
      'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }),
      'judexp.device': 'dgen1',
    });

    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);

    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    fireEvent.click(screen.getByRole('button', { name: 'chạy ẩu' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));

    await waitFor(() => expect(files.size).toBe(1));
    const written = JSON.parse([...files.values()][0]);
    expect(written.entityRef.key).toBe('59H123456');
    expect(written.author).toBe('hieu');
    expect(written.device).toBe('dgen1');

    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '23456' } });
    expect(await screen.findByTestId('entity-59H123456')).toHaveAttribute('data-color', 'red');
  });
});

describe('AppShell, while the kho opens', () => {
  it('shows the logo and leaves the moment the kho is ready', async () => {
    const { deps } = fakeKho();
    const base = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }) });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    // The first thing start-up does; holding it keeps the app opening.
    const prefs: PrefsStore = {
      ...base,
      async remove(key) {
        await gate;
        return base.remove(key);
      },
    };

    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);
    expect(screen.getByText('Judexp')).toBeInTheDocument();
    expect(screen.getByText('Đang mở kho...')).toBeInTheDocument();

    await act(async () => release());
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByText('Đang mở kho...')).not.toBeInTheDocument();
  });
});

describe('AppShell, index snapshot', () => {
  it('keeps the index snapshot out of Preferences', async () => {
    const { deps } = fakeKho();
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }) });
    const snapshots = memorySnapshots();
    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={snapshots} clock={() => NOW} />);

    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));

    await waitFor(() => expect(JSON.parse(snapshots.stored() ?? '{}').events).toHaveLength(1));
    expect(await prefs.get('judexp.snapshot')).toBeNull();
  });

  it('drops the snapshot an older version left in Preferences', async () => {
    const { deps } = fakeKho();
    const prefs = fakePrefs({
      'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }),
      'judexp.snapshot': JSON.stringify({ schemaVersion: 1, cursor: {}, events: [] }),
    });
    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);
    await screen.findByRole('searchbox');
    await waitFor(async () => expect(await prefs.get('judexp.snapshot')).toBeNull());
  });
});

describe('AppShell, worker log', () => {
  it('shows what the worker wrote in _worker.log when Settings opens', async () => {
    const { deps, files } = fakeKho();
    files.set('_worker.log', '2026-10-16 22:00 parsed 3 images\n');
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }) });
    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);

    fireEvent.click(await screen.findByRole('button', { name: /cài đặt/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Sửa lỗi: / }));
    await waitFor(() => expect(screen.getByTestId('worker-log')).toHaveTextContent('parsed 3 images'));
  });
});

describe('AppShell, when the app stays open across midnight', () => {
  function seededKho() {
    const kho = fakeKho();
    kho.files.set(
      '20261016T100000Z_dgen1_a3f9c21.json',
      JSON.stringify({
        schemaVersion: 1,
        eventId: 'a3f9c21d-7b44-4c2e-9f10-2c7a51d9e001',
        type: 'encounter',
        author: 'hieu',
        device: 'dgen1',
        createdAt: '2026-10-16T10:00:00Z',
        visibility: 'private',
        entityRef: { kind: 'driver', key: '59H123456', label: '59H1-234.56' },
        verdict: 'good',
        tags: [],
      }),
    );
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }) });
    return { ...kho, prefs };
  }

  it('reads the clock again when the app comes back to the foreground', async () => {
    const { deps, prefs } = seededKho();
    let current = NOW;
    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => current} />);
    expect(await screen.findByTestId('entity-59H123456')).toHaveTextContent('hôm nay');

    current = new Date('2026-10-17T12:00:00Z');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByTestId('entity-59H123456')).toHaveTextContent('hôm qua');
  });

  it('reads the clock again every minute while it stays in the foreground', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { deps, prefs } = seededKho();
      let current = NOW;
      render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => current} />);
      expect(await screen.findByTestId('entity-59H123456')).toHaveTextContent('hôm nay');

      current = new Date('2026-10-17T12:00:00Z');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(screen.getByTestId('entity-59H123456')).toHaveTextContent('hôm qua');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('AppShell, when Android hides what is in the kho', () => {
  const khoPrefs = () => fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }) });

  it('says to restart the phone and offers no way to write', async () => {
    const { deps, files, view } = fakeKho();
    view.hidden = true;
    render(<AppShell reminders={noReminders()} deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} clock={() => NOW} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/khởi động lại máy/i);
    expect(screen.queryByRole('button', { name: /chấm nhanh/i })).toBeNull();
    expect(files.size).toBe(0);
    // The kho is still the chosen one, it just cannot be read right now.
    expect(screen.getByTestId('kho-label')).toHaveTextContent('Hieu');
  });

  it('keeps the index instead of rebuilding it from a folder that lists nothing', async () => {
    const { deps, files, view } = fakeKho();
    files.set(
      '20261016T100000Z_dgen1_a3f9c21.json',
      JSON.stringify({
        schemaVersion: 1,
        eventId: 'a3f9c21d-7b44-4c2e-9f10-2c7a51d9e001',
        type: 'encounter',
        author: 'hieu',
        device: 'dgen1',
        createdAt: '2026-10-16T10:00:00Z',
        visibility: 'private',
        entityRef: { kind: 'driver', key: '59H123456', label: '59H1-234.56' },
        verdict: 'bad',
        tags: [],
      }),
    );
    render(<AppShell reminders={noReminders()} deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} clock={() => NOW} />);
    expect(await screen.findByTestId('entity-59H123456')).toBeInTheDocument();

    view.hidden = true;
    fireEvent.click(screen.getByRole('button', { name: /cài đặt/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Sửa lỗi: / }));
    fireEvent.click(screen.getByRole('button', { name: /dựng lại index/i }));
    fireEvent.click(screen.getByRole('button', { name: /chắc chắn/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/khởi động lại máy/i);

    fireEvent.click(screen.getByRole('button', { name: /tra cứu/i }));
    expect(await screen.findByTestId('entity-59H123456')).toBeInTheDocument();
  });
});

describe('AppShell, when the kho cannot be opened', () => {
  it('still reaches a screen huynh can act on instead of hanging on the splash', async () => {
    const { deps } = fakeKho();
    deps.saf.ensureDir = async () => {
      throw new Error('bad parent');
    };
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://gone', label: 'Hieu' }) });

    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);

    expect(await screen.findByText(/không mở được kho/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /chọn folder kho/i })).toBeInTheDocument();
    expect(screen.queryByText(/đang mở kho/i)).not.toBeInTheDocument();
    // Settings doubles as the kho error screen: the logo heads it, the banner stays.
    expect(screen.getByText('Judexp')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  // Reading `.message` off a bare rejection threw inside the catch, so no
  // banner showed at all.
  it('still says the kho did not open when the plugin rejects with nothing', async () => {
    const { deps } = fakeKho();
    deps.saf.ensureDir = async () => {
      throw undefined;
    };
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://gone', label: 'Hieu' }) });

    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);

    expect(await screen.findByText(/không mở được kho/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /chọn folder kho/i })).toBeInTheDocument();
  });

  it('survives a snapshot that cannot be parsed', async () => {
    const { deps } = fakeKho();
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }) });
    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots('{broken')} clock={() => NOW} />);
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
  });
});

describe('AppShell, when a rating cannot be written', () => {
  it('says so instead of looking like nothing happened', async () => {
    const { deps } = fakeKho();
    deps.saf.writeFile = async () => {
      throw new Error('permission revoked');
    };
    const prefs = fakePrefs({
      'judexp.kho': JSON.stringify({ rootUri: 'content://kho', label: 'Hieu' }),
      'judexp.device': 'dgen1',
    });

    render(<AppShell reminders={noReminders()} deps={deps} prefs={prefs} snapshots={memorySnapshots()} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));

    expect(await screen.findByText(/chưa ghi được/i)).toBeInTheDocument();
  });
});

describe('AppShell, when the index cannot be saved or re-read', () => {
  const khoPrefs = () =>
    fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.device': 'dgen1' });

  /** A snapshot store on a full disk: reading works, writing throws. */
  function fullDisk(): SnapshotStore {
    return {
      async read() {
        return null;
      },
      async write() {
        throw new Error('ENOSPC');
      },
    };
  }

  async function rateOnce() {
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));
  }

  it('still opens the kho when the snapshot cannot be saved', async () => {
    const { deps } = fakeKho();
    render(<AppShell reminders={noReminders()} deps={deps} prefs={khoPrefs()} snapshots={fullDisk()} clock={() => NOW} />);
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('does not call a written rating unwritten when only the snapshot failed', async () => {
    const { deps, files } = fakeKho();
    render(<AppShell reminders={noReminders()} deps={deps} prefs={khoPrefs()} snapshots={fullDisk()} clock={() => NOW} />);
    await rateOnce();
    await waitFor(() => expect(files.size).toBe(1));
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByText(/chưa ghi được/i)).toBeNull();
  });

  // A second tap on "Lưu" would write a second event for the same ride, so a
  // rating that is in the kho must never be reported as not written.
  it('says the rating was written when only re-reading the kho failed afterwards', async () => {
    const { deps, files } = fakeKho();
    render(<AppShell reminders={noReminders()} deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} clock={() => NOW} />);
    await screen.findByRole('searchbox');
    const write = deps.saf.writeFile;
    deps.saf.writeFile = async (opts) => {
      const result = await write(opts);
      deps.saf.listFolder = async () => {
        throw new Error('provider gone');
      };
      return result;
    };

    await rateOnce();
    expect(await screen.findByRole('alert')).toHaveTextContent(/đã ghi/i);
    expect(screen.queryByText(/chưa ghi được/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /lưu/i })).toBeNull();
    expect(files.size).toBe(1);
  });
});

describe('AppShell, reminders', () => {
  const khoPrefs = () =>
    fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.device': 'dgen1' });

  async function lookUp(value: string) {
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
  }

  function answer(over: Partial<ReminderAnswer> = {}): ReminderAnswer {
    return {
      answerId: 'b7c1e2f0-1111-4c2e-9f10-2c7a51d9e002',
      reminderId: 'driver:59H123456',
      kind: 'driver',
      key: '59H123456',
      label: '59H1-234.56',
      lookedUpAt: '2026-10-16T10:00:00.000Z',
      expiresAt: '2026-10-18T10:00:00.000Z',
      answer: 'good',
      answeredAt: '2026-10-16T11:45:00.000Z',
      khoUri: ROOT_URI,
      ...over,
    };
  }

  it('a finished lookup saves a reminder and schedules it 90 minutes later', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { deps } = fakeKho();
      const r = fakeReminders();
      render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
      await lookUp('51A99999');
      await waitFor(() => expect(r.calls.schedule).toHaveLength(1));
      expect(r.calls.schedule[0].at).toBe(NOW.getTime() + 90 * 60_000);
      expect(r.calls.schedule[0].reminderId).toBe('driver:51A99999');
      expect(r.state.pending.map((p) => p.id)).toEqual(['driver:51A99999']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks for notifications once when the kho opens, never during a lookup', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { deps } = fakeKho();
      const prefs = khoPrefs();
      const r = fakeReminders({ granted: false });
      const first = render(<AppShell deps={deps} prefs={prefs} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
      await screen.findByRole('searchbox');
      await waitFor(() => expect(r.calls.requested).toBe(1));
      await lookUp('51A99999');
      await waitFor(() => expect(r.state.pending).toHaveLength(1));
      expect(r.calls.requested).toBe(1);
      first.unmount();
      render(<AppShell deps={deps} prefs={prefs} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
      await screen.findByRole('searchbox');
      expect(r.calls.requested).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the reminder for Chờ chấm when notifications are refused', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { deps } = fakeKho();
      const r = fakeReminders({ granted: false });
      render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
      await lookUp('51A99999');
      await waitFor(() => expect(r.state.pending).toHaveLength(1));
      expect(r.calls.schedule).toEqual([]);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
      expect(await screen.findByTestId('reminder-driver:51A99999')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('turns an answer tapped on the notification into an event when the app opens', async () => {
    const { deps, files } = fakeKho();
    const r = fakeReminders({ answers: [answer()] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await waitFor(() => expect(files.size).toBe(1));
    const written = JSON.parse([...files.values()][0]);
    expect(written.verdict).toBe('good');
    expect(written.eventId).toBe(eventIdForLookup('driver:59H123456', '2026-10-16T10:00:00.000Z'));
    expect(written.source).toEqual({ kind: 'reminder' });
    await waitFor(() => expect(r.state.answers).toEqual([]));
  });

  it('answering in Chờ chấm writes one event and cancels the notification', async () => {
    const { deps, files } = fakeKho();
    const pending = reminderFor({ kind: 'driver', key: '59H123456', label: '59H1-234.56' }, NOW, ROOT_URI);
    const r = fakeReminders({ pending: [pending] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    const row = await screen.findByTestId('reminder-driver:59H123456');
    fireEvent.click(within(row).getByRole('button', { name: /xấu/i }));
    await waitFor(() => expect(files.size).toBe(1));
    expect(JSON.parse([...files.values()][0]).verdict).toBe('bad');
    await waitFor(() => expect(r.state.pending).toEqual([]));
    expect(r.calls.cancel).toEqual([pending.notificationId]);
  });

  it('asks for notifications once a kho is picked for the first time', async () => {
    const { deps } = fakeKho();
    const r = fakeReminders({ granted: false });
    render(<AppShell deps={deps} prefs={fakePrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /chọn folder kho/i }));
    await screen.findByRole('searchbox');
    await waitFor(() => expect(r.calls.requested).toBe(1));
  });

  it('does not write again from Chờ chấm what was already answered on the notification', async () => {
    const { deps, files } = fakeKho();
    const pending = reminderFor({ kind: 'driver', key: '59H123456', label: '59H1-234.56' }, NOW, ROOT_URI);
    const r = fakeReminders({ pending: [pending] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    const row = await screen.findByTestId('reminder-driver:59H123456');
    // Tapped on the notification while the app stayed open: queued, not settled yet.
    r.state.answers.push(answer({ lookedUpAt: pending.lookedUpAt, expiresAt: pending.expiresAt, answeredAt: '2026-10-16T12:00:30.000Z' }));
    fireEvent.click(within(row).getByRole('button', { name: /xấu/i }));
    await waitFor(() => expect(r.state.pending).toEqual([]));
    await waitFor(() => expect(files.size).toBe(1));
    expect(JSON.parse([...files.values()][0]).verdict).toBe('good');
  });

  it('a double tap in Chờ chấm writes one event', async () => {
    const { deps, files } = fakeKho();
    const write = deps.saf.writeFile;
    deps.saf.writeFile = async (opts) => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      return write(opts);
    };
    const pending = reminderFor({ kind: 'driver', key: '59H123456', label: '59H1-234.56' }, NOW, ROOT_URI);
    const r = fakeReminders({ pending: [pending] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    const row = await screen.findByTestId('reminder-driver:59H123456');
    const bad = within(row).getByRole('button', { name: /xấu/i });
    fireEvent.click(bad);
    fireEvent.click(bad);
    await waitFor(() => expect(r.state.pending).toEqual([]));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(files.size).toBe(1);
  });

  it('shows only the reminders of the kho in use', async () => {
    const { deps } = fakeKho();
    const elsewhere = reminderFor({ kind: 'driver', key: '59H123456', label: '59H1-234.56' }, NOW, 'content://kho-qa');
    const r = fakeReminders({ pending: [elsewhere] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await screen.findByRole('searchbox');
    expect(screen.queryByTestId('reminder-driver:59H123456')).toBeNull();
  });

  it('Không đi in Chờ chấm writes nothing', async () => {
    const { deps, files } = fakeKho();
    const pending = reminderFor({ kind: 'driver', key: '59H123456', label: '59H1-234.56' }, NOW, ROOT_URI);
    const r = fakeReminders({ pending: [pending] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    const row = await screen.findByTestId('reminder-driver:59H123456');
    fireEvent.click(within(row).getByRole('button', { name: /không đi/i }));
    await waitFor(() => expect(r.state.pending).toEqual([]));
    expect(files.size).toBe(0);
  });
});

describe('AppShell, a rating clears the reminder it answers', () => {
  const khoPrefs = () => fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.device': 'dgen1' });
  const target = { kind: 'driver' as const, key: '59H123456', label: '59H1-234.56' };
  const other = { kind: 'driver' as const, key: '51A99999', label: '51A-999.99' };

  async function quickRate(plate: string) {
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: plate } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));
  }

  it('after a quick rating, and leaves every other reminder alone', async () => {
    const { deps, files } = fakeKho();
    const mine = reminderFor(target, NOW, ROOT_URI);
    const kept = [reminderFor(other, NOW, ROOT_URI), reminderFor(target, NOW, 'content://kho-qa')];
    const r = fakeReminders({ pending: [mine, ...kept] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await quickRate('59H1-234.56');
    await waitFor(() => expect(r.state.pending).toEqual(kept));
    expect(r.calls.cancel).toEqual([mine.notificationId]);
    expect(files.size).toBe(1);
    await waitFor(() => expect(screen.queryByTestId('reminder-driver:59H123456')).not.toBeInTheDocument());
    expect(screen.getByTestId('reminder-driver:51A99999')).toBeInTheDocument();
  });

  it('after a past rating is corrected', async () => {
    const { deps } = fakeKho();
    const r = fakeReminders();
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await quickRate('59H1-234.56');
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '59H123456' } });
    fireEvent.click(await screen.findByTestId('entity-59H123456'));
    await waitFor(() => expect(r.state.pending).toHaveLength(1));
    fireEvent.click((await screen.findAllByTestId('encounter'))[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(r.state.pending).toEqual([]));
  });

  it('but not after only the note of a past rating is corrected', async () => {
    const { deps, files } = fakeKho();
    const r = fakeReminders();
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await quickRate('59H1-234.56');
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '59H123456' } });
    fireEvent.click(await screen.findByTestId('entity-59H123456'));
    await waitFor(() => expect(r.state.pending).toHaveLength(1));
    fireEvent.click((await screen.findAllByTestId('encounter'))[0]);
    fireEvent.change(screen.getByLabelText(/ghi chú/i), { target: { value: 'đòi thêm 20k' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByRole('searchbox');
    expect(files.size).toBe(2);
    expect(r.state.pending).toHaveLength(1);
  });

  const tapped = (lookedUpAt: string): ReminderAnswer => ({
    answerId: `answer-${lookedUpAt}`,
    reminderId: 'driver:59H123456',
    kind: 'driver',
    key: '59H123456',
    label: '59H1-234.56',
    lookedUpAt,
    expiresAt: '2026-10-18T10:00:00.000Z',
    answer: 'good',
    answeredAt: '2026-10-16T11:59:50.000Z',
    khoUri: ROOT_URI,
  });

  it('drops the answer just tapped on the notification for the same ride, and keeps one from another day', async () => {
    const { deps, files } = fakeKho();
    const r = fakeReminders();
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await screen.findByRole('searchbox');
    await act(() => new Promise((r) => setTimeout(r, 0)));
    const yesterday = tapped('2026-10-15T12:00:00.000Z');
    r.state.answers.push(tapped('2026-10-16T10:00:00.000Z'), yesterday);
    await quickRate('59H1-234.56');
    await waitFor(() => expect(r.state.answers).toEqual([yesterday]));
    expect([...files.values()].map((f) => JSON.parse(f).source.kind)).toEqual(['manual']);
  });

  it('keeps the reminder when the rating could not be written', async () => {
    const { deps } = fakeKho();
    deps.saf.writeFile = async () => {
      throw new Error('disk full');
    };
    const r = fakeReminders({ pending: [reminderFor(target, NOW, ROOT_URI)] });
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await quickRate('59H1-234.56');
    await screen.findByRole('alert');
    expect(r.state.pending).toHaveLength(1);
  });
});

describe('AppShell, a new restaurant that may be a known one', () => {
  const khoPrefs = () => fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.device': 'dgen1' });
  const question = /có phải cùng một quán/i;

  async function rateRestaurant(name: string) {
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.click(screen.getByRole('button', { name: /^quán$/i }));
    fireEvent.change(screen.getByLabelText(/tên quán/i), { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));
    await screen.findByRole('searchbox');
  }
  const written = (files: Map<string, string>) => [...files.values()].map((f) => JSON.parse(f));
  const open = (deps: KhoDeps, prefs: PrefsStore) =>
    render(<AppShell deps={deps} prefs={prefs} snapshots={memorySnapshots()} reminders={noReminders()} clock={() => NOW} />);

  it('asks right after saving and merges the new one into the known one', async () => {
    const { deps, files } = fakeKho();
    open(deps, khoPrefs());
    await rateRestaurant('Nhà hàng Ngon');
    await screen.findByTestId('entity-nhà hàng ngon');
    expect(screen.queryByText(question)).not.toBeInTheDocument();
    await rateRestaurant('Quán Ngon');
    const asked = await screen.findByText(question);
    expect(asked).toHaveTextContent('Quán Ngon');
    expect(asked).toHaveTextContent('Nhà hàng Ngon');
    expect(screen.getByTestId('entity-quán ngon')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /đúng, gộp/i }));
    await waitFor(() => expect(files.size).toBe(3));
    expect(written(files).find((e) => e.type === 'merge')).toMatchObject({ fromKey: 'quán ngon', intoKey: 'nhà hàng ngon' });
    await waitFor(() => expect(screen.queryByTestId('entity-quán ngon')).not.toBeInTheDocument());
    expect(screen.queryByText(question)).not.toBeInTheDocument();
    expect(screen.getByTestId('entity-key-nhà hàng ngon')).toHaveTextContent('Nhà hàng Ngon');
  });

  it('remembers "Không phải" after the app is closed, and never asks about that pair again', async () => {
    const { deps, files } = fakeKho();
    const prefs = khoPrefs();
    const first = open(deps, prefs);
    await rateRestaurant('Nhà hàng Ngon');
    await screen.findByTestId('entity-nhà hàng ngon');
    await rateRestaurant('Quán Ngon');
    await screen.findByText(question);
    fireEvent.click(screen.getByRole('button', { name: /không phải/i }));
    await waitFor(() => expect(screen.queryByText(question)).not.toBeInTheDocument());
    expect(files.size).toBe(2);
    first.unmount();

    open(deps, prefs);
    fireEvent.click(await screen.findByTestId('entity-quán ngon'));
    await screen.findAllByTestId('encounter');
    expect(screen.queryByText(question)).not.toBeInTheDocument();
  });

  it('clears the reminder of the known restaurant when the one just rated is merged into it', async () => {
    const { deps } = fakeKho();
    const r = fakeReminders();
    render(<AppShell deps={deps} prefs={khoPrefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    await rateRestaurant('Quán Ngon');
    await screen.findByTestId('entity-quán ngon');
    r.state.pending = [
      reminderFor({ kind: 'restaurant', key: 'quán ngon', label: 'Quán Ngon' }, NOW, ROOT_URI),
      reminderFor({ kind: 'restaurant', key: 'pho hoa', label: 'Phở Hòa' }, NOW, ROOT_URI),
    ];
    await rateRestaurant('Ngon');
    await screen.findByText(question);
    expect(r.state.pending).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: /đúng, gộp/i }));
    await waitFor(() => expect(r.state.pending.map((p) => p.key)).toEqual(['pho hoa']));
  });

  it('does not interrupt a save over a name that is only alike', async () => {
    const { deps, files } = fakeKho();
    open(deps, khoPrefs());
    await rateRestaurant('Phở Ngon Q1');
    await screen.findByTestId('entity-pho ngon q1');
    await rateRestaurant('Quán Ngon');
    await waitFor(() => expect(files.size).toBe(2));
    fireEvent.click(await screen.findByTestId('entity-quán ngon'));
    expect(await screen.findByText(question)).toHaveTextContent('Phở Ngon Q1');
    fireEvent.click(screen.getByRole('button', { name: /tra cứu/i }));
    await screen.findByTestId('entity-quán ngon');
    expect(screen.queryByText(question)).not.toBeInTheDocument();
  });

  it('does not ask when a known restaurant is rated again', async () => {
    const { deps, files } = fakeKho();
    open(deps, khoPrefs());
    await rateRestaurant('Nhà hàng Ngon');
    await screen.findByTestId('entity-nhà hàng ngon');
    await rateRestaurant('Quán Ngon');
    await screen.findByText(question);
    await rateRestaurant('Nhà hàng Ngon');
    await waitFor(() => expect(files.size).toBe(3));
    await waitFor(() => expect(screen.queryByText(question)).not.toBeInTheDocument());
  });
});

describe('AppShell, what is new', () => {
  const kho = { 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }) };
  const open = (seed: Record<string, string>) =>
    render(
      <AppShell reminders={noReminders()} deps={fakeKho().deps} prefs={fakePrefs(seed)} snapshots={memorySnapshots()} clock={() => NOW} />,
    );

  it('tells it once the kho is open, but never before the PIN', async () => {
    open({ ...kho, 'judexp.pin': '1234' });
    const pin = await screen.findByLabelText('PIN');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.change(pin, { target: { value: '1234' } });
    expect(await screen.findByRole('dialog', { name: 'Có gì mới' })).toBeInTheDocument();
  });

  it('does not greet a phone that has no kho yet', async () => {
    open({});
    await screen.findByRole('button', { name: /chọn folder kho/i });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('AppShell, hurried taps', () => {
  const prefs = () => fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.whatsNewSeen': __APP_VERSION__ });
  const tap = (element: HTMLElement, timeStamp: number) => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 100, clientY: 100, detail: 1 });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    fireEvent(element, event);
  };

  it('writes one rating when the save button is tapped twice on a slow kho', async () => {
    const { deps, files } = fakeKho();
    const write = deps.saf.writeFile;
    let release: () => void = () => {};
    const slow = new Promise<void>((r) => {
      release = r;
    });
    deps.saf.writeFile = async (...args: Parameters<typeof write>) => {
      await slow;
      return write(...args);
    };
    render(<AppShell deps={deps} prefs={prefs()} snapshots={memorySnapshots()} reminders={noReminders()} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '51F-777.78' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await act(() => new Promise((r) => setTimeout(r, 0)));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    release();
    await screen.findByTestId('entity-51F77778');
    expect(files.size).toBe(1);
  });

  it('can save again after a write that failed', async () => {
    const { deps, files } = fakeKho();
    const write = deps.saf.writeFile;
    deps.saf.writeFile = async () => {
      deps.saf.writeFile = write;
      throw new Error('disk full');
    };
    render(<AppShell deps={deps} prefs={prefs()} snapshots={memorySnapshots()} reminders={noReminders()} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /chấm nhanh/i }));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '51F-777.78' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByText(/chưa ghi được/i);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByTestId('entity-51F77778');
    expect(files.size).toBe(1);
  });

  it('does not rate the next reminder with the second tap', async () => {
    const { deps, files } = fakeKho();
    const waiting = ['59H1-234.56', '51F-990.01'].map((label, i) =>
      reminderFor({ kind: 'driver', key: label.replace(/[^0-9A-Z]/g, ''), label }, new Date(NOW.getTime() - i * 60_000), ROOT_URI),
    );
    const r = fakeReminders({ pending: waiting });
    render(<AppShell deps={deps} prefs={prefs()} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    tap(await screen.findByRole('button', { name: 'Chấm xấu cho 59H1-234.56' }), 1000);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Chấm xấu cho 59H1-234.56' })).toBeNull());
    tap(screen.getByRole('button', { name: 'Chấm xấu cho 51F-990.01' }), 1250);
    await act(() => new Promise((r) => setTimeout(r, 0)));
    expect(files.size).toBe(1);
    expect(r.state.pending.map((p) => p.label)).toEqual(['51F-990.01']);
  });
});

describe('AppShell, moving between screens', () => {
  const go = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const open = async () => {
    const kho = fakeKho();
    render(
      <AppShell
        deps={kho.deps}
        prefs={fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.whatsNewSeen': __APP_VERSION__ })}
        snapshots={memorySnapshots()}
        reminders={noReminders()}
        clock={() => NOW}
      />,
    );
    await screen.findByRole('searchbox');
    return kho;
  };
  const plate = () => screen.getByLabelText(/biển số/i);
  const look = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });

  it('keeps what was typed in the rating sheet, until it is saved', async () => {
    await open();
    go(/chấm nhanh/i);
    fireEvent.change(plate(), { target: { value: '51F-777.77' } });
    fireEvent.change(screen.getByLabelText(/ghi chú/i), { target: { value: 'xe thơm' } });
    go(/tra cứu/i);
    look('phở');
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('51F-777.77');
    expect(screen.getByLabelText(/ghi chú/i)).toHaveValue('xe thơm');
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByTestId('entity-51F77777');
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('');
  });

  it('starts the rating sheet with the plate just looked up, never with an older one', async () => {
    await open();
    look('60B-123.45');
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('60B-123.45');
    go(/tra cứu/i);
    look('51F-777.77');
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('51F-777.77');
    go(/tra cứu/i);
    look('phở');
    go(/chấm nhanh/i);
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('phở');
  });

  it('knows the plate of an opened record even when its last label is a person', async () => {
    const kho = await open();
    kho.files.set('a.json', JSON.stringify({
      schemaVersion: 1, eventId: 'a', type: 'encounter', author: 'hieu', device: 'dgen1', createdAt: '2026-10-15T12:00:00Z',
      visibility: 'private', entityRef: { kind: 'driver', key: '60B99999', label: 'Nguyễn Văn Tâm' }, verdict: 'good', tags: [],
    }));
    await rate('Xe', '59H1-234.56', '59H123456');
    fireEvent.click(await screen.findByTestId('entity-60B99999'));
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('60B99999');
  });

  it('starts the rating sheet with the restaurant of an opened record', async () => {
    await open();
    await rate('Quán', 'Phở Lý', 'pho ly');
    fireEvent.click(screen.getByTestId('entity-pho ly'));
    go(/chấm nhanh/i);
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('Phở Lý');
  });

  const rate = async (kind: string, name: string, key: string) => {
    go(/chấm nhanh/i);
    go(new RegExp(`^${kind}$`, 'i'));
    fireEvent.change(document.querySelector('#jx-entity') as HTMLElement, { target: { value: name } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByTestId(`entity-${key}`);
  };

  it('keeps the kind just rated for the next rating, unless a plate was looked up', async () => {
    await open();
    await rate('Quán', 'Phở Lý', 'pho ly');
    go(/chấm nhanh/i);
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('');
    go(/tra cứu/i);
    look('60B-123.45');
    go(/chấm nhanh/i);
    expect(plate()).toHaveValue('60B-123.45');
  });

  it('starts the rating sheet with the restaurant just looked up when it is clear which one', async () => {
    await open();
    await rate('Quán', 'Phở Hòa Pasteur', 'pho hoa pasteur');
    look('pasteur');
    go(/chấm nhanh/i);
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('Phở Hòa Pasteur');
    go(/tra cứu/i);
    await rate('Quán', 'Phở Lý', 'pho ly');
    look('phở');
    go(/chấm nhanh/i);
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('');
  });

  it('comes back from a record to the same words and the same place in the list', async () => {
    await open();
    await rate('Quán', 'Phở Lý', 'pho ly');
    look('phở');
    const shell = document.querySelector('.jx-app') as HTMLElement;
    shell.scrollTop = 340;
    fireEvent.click(screen.getByTestId('entity-pho ly'));
    expect(shell.scrollTop).toBe(0);
    go(/quay lại/i);
    expect(screen.getByRole('searchbox')).toHaveValue('phở');
    expect(shell.scrollTop).toBe(340);
    fireEvent.click(screen.getByTestId('entity-pho ly'));
    go(/tra cứu/i);
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(shell.scrollTop).toBe(0);
  });

  it('asks which car is meant when another plate was looked up over an unfinished rating', async () => {
    await open();
    go(/chấm nhanh/i);
    fireEvent.change(plate(), { target: { value: '51F-777.77' } });
    go(/tra cứu/i);
    look('51F77777');
    go(/chấm nhanh/i);
    expect(screen.queryByText(/đang chấm dở/i)).not.toBeInTheDocument();
    go(/tra cứu/i);
    look('60B-999.99');
    go(/chấm nhanh/i);
    expect(screen.getByText(/đang chấm dở/i)).toBeInTheDocument();
    go(/chấm xe vừa tra/i);
    expect(plate()).toHaveValue('60B-999.99');
  });

  it('takes the car of an opened record as the one just looked up', async () => {
    await open();
    go(/chấm nhanh/i);
    fireEvent.change(plate(), { target: { value: '60B-999.99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await screen.findByTestId('entity-60B99999');
    go(/chấm nhanh/i);
    fireEvent.change(plate(), { target: { value: '51F-777.77' } });
    go(/tra cứu/i);
    fireEvent.click(await screen.findByTestId('entity-60B99999'));
    go(/chấm nhanh/i);
    expect(screen.getByText('Đang chấm dở 51F-777.77.')).toBeInTheDocument();
    expect(screen.getByText('Vừa tra 60B-999.99.')).toBeInTheDocument();
  });

  it('opens every screen from its top, and leads back from a record', async () => {
    await open();
    go(/chấm nhanh/i);
    fireEvent.change(plate(), { target: { value: '51F-777.77' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    const row = await screen.findByTestId('entity-51F77777');
    const shell = document.querySelector('.jx-app') as HTMLElement;
    shell.scrollTop = 600;
    fireEvent.click(row);
    expect(screen.getByTestId('entity-title')).toHaveTextContent('51F77777');
    expect(shell.scrollTop).toBe(0);
    go(/quay lại/i);
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });
});

describe('AppShell, while the kho is still writing', () => {
  const settled = () => act(() => new Promise((r) => setTimeout(r, 0)));
  const button = (name: string | RegExp) => screen.getByRole('button', { name });

  async function open(pending: Reminder[] = []) {
    const { deps, files } = fakeKho();
    const write = deps.saf.writeFile;
    const gates: Array<{ pass: () => void; fail: () => void }> = [];
    let slow = false;
    deps.saf.writeFile = async (...args: Parameters<typeof write>) => {
      if (slow) await new Promise<void>((pass, reject) => gates.push({ pass, fail: () => reject(new Error('disk full')) }));
      return write(...args);
    };
    const r = fakeReminders({ pending });
    render(
      <AppShell
        deps={deps}
        prefs={fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.whatsNewSeen': __APP_VERSION__ })}
        snapshots={memorySnapshots()}
        reminders={r.reminders}
        clock={() => NOW}
      />,
    );
    await screen.findByRole('searchbox');
    return {
      gates,
      reminders: r.state,
      slowDown: () => {
        slow = true;
      },
      events: () => [...files.values()].map((content) => JSON.parse(content)),
    };
  }

  async function rate(plate: string) {
    fireEvent.click(button(/chấm nhanh/i));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: plate } });
    fireEvent.click(button('Chấm tốt'));
    fireEvent.click(button('Lưu'));
    await settled();
  }

  async function correctToBad(key: string) {
    fireEvent.click(button(/tra cứu/i));
    fireEvent.click(screen.getByTestId(`entity-${key}`));
    fireEvent.click(screen.getByTestId('encounter'));
    fireEvent.click(button('Chấm xấu'));
    fireEvent.click(button('Lưu'));
    await settled();
  }

  it('locks the form, also after leaving it and coming back, and opens it again when the write fails', async () => {
    const kho = await open();
    kho.slowDown();
    await rate('51F-777.78');
    expect(button('Chấm xấu')).toBeDisabled();
    fireEvent.click(button(/tra cứu/i));
    fireEvent.click(button(/chấm nhanh/i));
    expect(button('Chấm xấu')).toBeDisabled();
    kho.gates[0].fail();
    await screen.findByText(/chưa ghi được/i);
    expect(button('Chấm xấu')).toBeEnabled();
    expect(screen.getByLabelText(/biển số/i)).toHaveValue('51F-777.78');
  });

  it('writes a correction made meanwhile, and stays on the record until then', async () => {
    const kho = await open();
    await rate('60B-123.45');
    await screen.findByTestId('entity-60B12345');
    kho.slowDown();
    await rate('51F-777.78');
    await correctToBad('60B12345');
    kho.gates[0].pass();
    await waitFor(() => expect(kho.gates).toHaveLength(2));
    await settled();
    expect(screen.getByTestId('entity-title')).toHaveTextContent('60B12345');
    kho.gates[1].pass();
    await screen.findByTestId('entity-51F77778');
    expect(kho.events().map((e) => e.type)).toEqual(['encounter', 'encounter', 'amend']);
  });

  it('keeps a correction on screen when it could not be written', async () => {
    const kho = await open();
    await rate('60B-123.45');
    await screen.findByTestId('entity-60B12345');
    kho.slowDown();
    await correctToBad('60B12345');
    kho.gates[0].fail();
    await screen.findByText(/chưa ghi được/i);
    expect(button('Chấm xấu')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Lưu')).toBeEnabled();
  });

  it('deletes a meeting by hiding it, and the record goes with the last one', async () => {
    const kho = await open();
    await rate('60B-123.45');
    fireEvent.click(await screen.findByTestId('entity-60B12345'));
    fireEvent.click(screen.getByTestId('encounter'));
    fireEvent.click(button('Xóa lần gặp này'));
    fireEvent.click(button('Xóa'));
    await screen.findByRole('searchbox');
    await waitFor(() => expect(screen.queryByTestId('entity-60B12345')).not.toBeInTheDocument());
    const [rating, removal] = kho.events();
    expect(removal).toMatchObject({ type: 'tombstone', targetEventId: rating.eventId });
  });

  it('keeps saying that one write failed when the next one goes through', async () => {
    const kho = await open();
    await rate('60B-123.45');
    await screen.findByTestId('entity-60B12345');
    kho.slowDown();
    await rate('51F-777.78');
    await correctToBad('60B12345');
    kho.gates[0].fail();
    await waitFor(() => expect(kho.gates).toHaveLength(2));
    kho.gates[1].pass();
    await waitFor(() => expect(kho.events()).toHaveLength(2));
    await settled();
    await settled();
    expect(screen.getByText(/chưa ghi được/i)).toBeInTheDocument();
  });

  it('counts one ride once when it is rated by hand and in Chờ chấm', async () => {
    const kho = await open([reminderFor({ kind: 'driver', key: '51F77778', label: '51F-777.78' }, NOW, ROOT_URI)]);
    kho.slowDown();
    await rate('51F-777.78');
    fireEvent.click(button(/tra cứu/i));
    fireEvent.click(button('Chấm xấu cho 51F-777.78'));
    await settled();
    kho.gates[0].pass();
    await screen.findByTestId('entity-51F77778');
    await settled();
    await settled();
    expect(kho.gates).toHaveLength(1);
    expect(kho.events().map((e) => e.verdict)).toEqual(['good']);
    expect(kho.reminders.pending).toEqual([]);
  });
});

describe('AppShell, changing kho', () => {
  const OTHER = 'content://kho-b';
  const settled = () => act(() => new Promise((r) => setTimeout(r, 0)));
  const button = (name: string | RegExp) => screen.getByRole('button', { name });

  async function open({ readable }: { readable: boolean }) {
    const { deps, files } = fakeKho();
    const { listFolder, writeFile } = deps.saf;
    const other = { readable };
    const written: string[] = [];
    deps.saf.listFolder = async (o) => {
      if (o.uri === `${OTHER}/events`) throw new Error('gone');
      if (o.uri !== OTHER) return listFolder(o);
      return other.readable ? listFolder({ ...o, uri: ROOT_URI }) : { entries: [] };
    };
    deps.saf.writeFile = async (o) => {
      written.push(o.dirUri);
      return writeFile(o);
    };
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.whatsNewSeen': __APP_VERSION__ });
    render(<AppShell deps={deps} prefs={prefs} snapshots={memorySnapshots()} reminders={noReminders()} clock={() => NOW} />);
    await screen.findByRole('searchbox');
    return { prefs, written, files };
  }

  async function pickOther() {
    fireEvent.click(button(/cài đặt/i));
    vi.mocked(Saf.pickFolder).mockResolvedValueOnce({ uri: OTHER });
    fireEvent.click(button(/^Kho: /));
    fireEvent.click(button('Chọn folder kho'));
    await settled();
    await settled();
  }

  async function rate(plate: string) {
    fireEvent.click(button(/chấm nhanh/i));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: plate } });
    fireEvent.click(button('Chấm tốt'));
    fireEvent.click(button('Lưu'));
    await settled();
    await settled();
  }

  it('stays with the kho in use, and says so, when the new one cannot be read', async () => {
    const { prefs, written } = await open({ readable: false });
    fireEvent.click(button(/chấm nhanh/i));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '51F-777.77' } });
    await pickOther();
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa đổi được kho');
    expect(screen.getByRole('alert')).toHaveTextContent('Vẫn đang dùng kho Hieu');
    expect(JSON.parse((await prefs.get('judexp.kho'))!)).toEqual({ rootUri: ROOT_URI, label: 'Hieu' });
    fireEvent.click(button(/chấm nhanh/i));
    expect(screen.getByLabelText(/biển số/i)).toHaveValue('51F-777.77');
    await rate('51F-777.77');
    expect(written).toEqual([`${ROOT_URI}/events`]);
  });

  it('says nothing when the folder picker is closed without a choice', async () => {
    const { prefs } = await open({ readable: true });
    fireEvent.click(button(/cài đặt/i));
    vi.mocked(Saf.pickFolder).mockRejectedValueOnce(new Error('cancelled'));
    fireEvent.click(button(/^Kho: /));
    fireEvent.click(button('Chọn folder kho'));
    await settled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(JSON.parse((await prefs.get('judexp.kho'))!).rootUri).toBe(ROOT_URI);
  });

  it('moves to the new kho as a whole: empty form, no old record, new folder for writes', async () => {
    const { prefs, written } = await open({ readable: true });
    await rate('60B-123.45');
    fireEvent.click(button(/chấm nhanh/i));
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '51F-777.77' } });
    await pickOther();
    expect(JSON.parse((await prefs.get('judexp.kho'))!).rootUri).toBe(OTHER);
    fireEvent.click(button(/tra cứu/i));
    expect(screen.queryByTestId('entity-60B12345')).toBeNull();
    fireEvent.click(button(/chấm nhanh/i));
    expect(screen.getByLabelText(/biển số/i)).toHaveValue('');
    await rate('51F-777.78');
    expect(written).toEqual([`${ROOT_URI}/events`, `${OTHER}/events`]);
  });
});

describe('AppShell, an old notification answer that could not be written', () => {
  it('gives way to the answer picked in the app', async () => {
    const { deps, files } = fakeKho();
    const write = deps.saf.writeFile;
    const waiting = reminderFor({ kind: 'driver', key: '51F77778', label: '51F-777.78' }, NOW, ROOT_URI);
    const r = fakeReminders({
      pending: [waiting],
      answers: [
        {
          answerId: 'tapped',
          reminderId: waiting.id,
          kind: waiting.kind,
          key: waiting.key,
          label: waiting.label,
          lookedUpAt: waiting.lookedUpAt,
          expiresAt: waiting.expiresAt,
          answer: 'good',
          answeredAt: NOW.toISOString(),
          khoUri: ROOT_URI,
        },
      ],
    });
    deps.saf.writeFile = async (o) => {
      if (JSON.parse(o.content).verdict === 'good') throw new Error('disk full');
      return write(o);
    };
    render(
      <AppShell
        deps={deps}
        prefs={fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.whatsNewSeen': __APP_VERSION__ })}
        snapshots={memorySnapshots()}
        reminders={r.reminders}
        clock={() => NOW}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Chấm xấu cho 51F-777.78' }));
    await screen.findByTestId('entity-51F77778');
    expect(files.size).toBe(1);
    expect(r.state.answers).toEqual([]);
  });
});

describe('AppShell, the reminder switch', () => {
  const target = { kind: 'driver' as const, key: '59H123456', label: '59H1-234.56' };
  const seeded = (more: Record<string, string> = {}) =>
    fakePrefs({
      'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }),
      'judexp.device': 'dgen1',
      'judexp.notificationsAsked': '1',
      ...more,
    });
  const toggle = () => screen.findByRole('switch', { name: 'Thông báo nhắc chấm' });

  async function openSettings(prefs: PrefsStore, r: ReturnType<typeof fakeReminders>) {
    render(<AppShell deps={fakeKho().deps} prefs={prefs} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /cài đặt/i }));
    return toggle();
  }

  it('takes back what was scheduled when turned off, and schedules it again when turned on', async () => {
    const prefs = seeded();
    const waiting = reminderFor(target, NOW, ROOT_URI);
    const overdue = reminderFor({ ...target, key: '51A99999' }, new Date(NOW.getTime() - 3 * 60 * 60_000), ROOT_URI);
    const r = fakeReminders({ pending: [overdue, waiting] });
    fireEvent.click(await openSettings(prefs, r));
    await waitFor(async () => expect(await toggle()).not.toBeChecked());
    expect(r.calls.cancel).toEqual([overdue.notificationId, waiting.notificationId]);
    expect(r.state.pending).toHaveLength(2);
    expect(await prefs.get('judexp.notificationsOff')).toBe('1');

    fireEvent.click(await toggle());
    await waitFor(async () => expect(await toggle()).toBeChecked());
    expect(r.calls.schedule.map((s) => s.reminderId)).toEqual([waiting.id]);
    expect(await prefs.get('judexp.notificationsOff')).toBeNull();
  });

  it('stays off on the next start: no permission question, no notification for a lookup', async () => {
    const r = fakeReminders({ granted: false });
    const prefs = fakePrefs({ 'judexp.kho': JSON.stringify({ rootUri: ROOT_URI, label: 'Hieu' }), 'judexp.notificationsOff': '1' });
    expect(await openSettings(prefs, r)).not.toBeChecked();
    expect(r.calls.requested).toBe(0);
  });

  it('schedules nothing for a lookup while off, but keeps it in Chờ chấm', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const r = fakeReminders();
      render(
        <AppShell deps={fakeKho().deps} prefs={seeded({ 'judexp.notificationsOff': '1' })} snapshots={memorySnapshots()} reminders={r.reminders} clock={() => NOW} />,
      );
      fireEvent.change(await screen.findByRole('searchbox'), { target: { value: '51A99999' } });
      await act(() => vi.advanceTimersByTimeAsync(3000));
      await waitFor(() => expect(r.state.pending).toHaveLength(1));
      expect(r.calls.schedule).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('goes back to off when Android refuses', async () => {
    const r = fakeReminders({ granted: false });
    fireEvent.click(await openSettings(seeded(), r));
    await waitFor(() => expect(r.calls.requested).toBe(1));
    expect(await toggle()).not.toBeChecked();
    expect(screen.getByText(/android đang chặn/i)).toBeInTheDocument();
  });

  it('turns on when Android allows it', async () => {
    const r = fakeReminders({ granted: false, grantedOnAsk: true });
    fireEvent.click(await openSettings(seeded(), r));
    await waitFor(async () => expect(await toggle()).toBeChecked());
  });

  it('is honoured by the Android side too, which sets alarms again after a reboot or an update', () => {
    const java = (name: string) => readFileSync(`android/app/src/main/java/com/judexp/app/${name}.java`, 'utf-8');
    expect(java('ReminderAlarmReceiver')).toContain('"judexp.notificationsOff"');
    expect(java('ReminderAlarmReceiver').split('public void onReceive')[1]).toMatch(/if \(isTurnedOff\(ctx\)\) return;/);
    expect(java('ReminderBootReceiver')).toMatch(/if \(ReminderAlarmReceiver\.isTurnedOff\(ctx\)\) return;/);
  });
});

describe('AppShell, settings before a kho is open', () => {
  it('really saves the name of the phone', async () => {
    const prefs = fakePrefs({ 'judexp.device': 'abc123' });
    render(<AppShell deps={fakeKho().deps} prefs={prefs} snapshots={memorySnapshots()} reminders={noReminders()} clock={() => NOW} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Máy này: / }));
    fireEvent.change(screen.getByLabelText(/tên máy/i), { target: { value: 'Z Flip4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(screen.getByLabelText(/tên máy/i)).toHaveValue('zflip4'));
    expect(await prefs.get('judexp.device')).toBe('zflip4');
  });
});
