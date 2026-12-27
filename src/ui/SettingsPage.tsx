import { useEffect, useState, type ReactNode } from 'react';
import type { SyncState } from '../sync/status';
import type { KhoChoice } from '../profile/settings';
import { isLikelyDeviceId, looksLikeDeviceId, type SyncConfig } from '../sync/status';
import VerdictMark, { type MarkColor } from './VerdictMark';
import LogoLockup from './LogoLockup';
import PinSettings from './PinSettings';
import { SettingsGroup, SwitchRow } from './SettingsGroup';
import { WhatsNewEntry } from './WhatsNew';
import { clockTime } from './relativeTime';
import './ui.css';

const LIGHT: Record<SyncState, string> = {
  synced: 'Đã đẩy hết sang Atomman',
  pending: 'Đang đẩy sang Atomman',
  'atomman-offline': 'Chưa thấy Atomman',
  'bad-api-key': 'API key sai, Syncthing từ chối',
  'no-syncthing': 'Không đọc được Syncthing trên máy này',
  unconfigured: 'Chưa cấu hình Syncthing',
};

const ADVICE: Partial<Record<SyncState, string>> = {
  'atomman-offline': 'Xem Atomman có đang bật và có mạng không.',
  'bad-api-key': 'Bấm để sửa.',
  'no-syncthing': 'Mở app Syncthing, hoặc bấm để xem lại địa chỉ.',
  unconfigured: 'Bấm để điền.',
};

export type NotificationState = 'on' | 'off' | 'blocked' | 'unknown';

type GroupName = 'kho' | 'sync' | 'phone' | 'repair';

function ApiKeyField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [shown, setShown] = useState(false);
  return (
    <>
      <label className="jx-sub" htmlFor="jx-st-key">
        API key Syncthing của MÁY NÀY
      </label>
      <input
        id="jx-st-key"
        className="jx-search jx-code"
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      <div className="jx-tags">
        <button type="button" className="jx-tag" onClick={() => setShown(!shown)}>
          {shown ? 'Giấu API key' : 'Hiện API key'}
        </button>
      </div>
    </>
  );
}

// The light borrows the verdict marks, so a red light is a triangle too: "something is wrong".
const LIGHT_COLOR: Record<SyncState, MarkColor> = {
  synced: 'good',
  pending: 'ok',
  'atomman-offline': 'bad',
  'bad-api-key': 'bad',
  'no-syncthing': 'bad',
  unconfigured: 'grey',
};

const LIGHT_MARK: Record<SyncState, string> = {
  synced: '\u2714',
  pending: '\u2013',
  'atomman-offline': '\u2715',
  'bad-api-key': '\u2715',
  'no-syncthing': '\u2715',
  unconfigured: '?',
};

export default function SettingsPage({
  kho,
  status,
  deviceId,
  skipped,
  workerLog,
  syncConfig,
  pin,
  author,
  khoLog,
  onPin,
  onAuthor,
  onPickKho,
  onRebuild,
  onDeviceId,
  onSyncConfig,
  needsKho,
  checkedAt,
  onCheckSync,
  notifications,
  onNotifications,
}: {
  kho: KhoChoice | null;
  status: SyncState;
  deviceId: string;
  skipped: string[];
  workerLog: string;
  syncConfig: SyncConfig;
  pin: string | null;
  author: string;
  khoLog: string[];
  onPin: (pin: string | null) => Promise<void>;
  onAuthor: (author: string) => Promise<void>;
  onPickKho: () => void;
  onSyncConfig: (cfg: SyncConfig) => Promise<SyncState>;
  onRebuild: () => Promise<void>;
  onDeviceId: (name: string) => Promise<void>;
  needsKho: boolean;
  checkedAt: Date | null;
  onCheckSync: () => Promise<SyncState>;
  /** Whether reminder notifications can be shown; 'unknown' until asked. */
  notifications: NotificationState;
  onNotifications: (on: boolean) => Promise<void>;
}) {
  const [open, setOpen] = useState<GroupName[]>(needsKho ? ['kho'] : []);
  const folding = (name: GroupName) => ({
    id: name,
    open: open.includes(name),
    onToggle: () => setOpen((now) => (now.includes(name) ? now.filter((n) => n !== name) : [...now, name])),
  });

  const [rechecking, setRechecking] = useState(false);
  async function recheck() {
    setRechecking(true);
    try {
      await onCheckSync();
    } finally {
      setRechecking(false);
    }
  }

  const [switching, setSwitching] = useState(false);
  async function switchNotifications() {
    setSwitching(true);
    try {
      await onNotifications(notifications !== 'on');
    } finally {
      setSwitching(false);
    }
  }

  const [names, setNames] = useState<{ author?: string; deviceId?: string }>({});
  const [namesProblem, setNamesProblem] = useState<string | null>(null);
  const [savingNames, setSavingNames] = useState(false);
  const typedAuthor = names.author ?? author;
  const typedDevice = names.deviceId ?? deviceId;
  const authorChanged = typedAuthor !== author;
  const deviceChanged = typedDevice !== deviceId;
  const namesUnsaved = authorChanged || deviceChanged;
  const blanked = (authorChanged && typedAuthor.trim() === '') || (deviceChanged && typedDevice.trim() === '');
  const canSaveNames = namesUnsaved && !blanked && !savingNames;
  async function saveNames() {
    setSavingNames(true);
    setNamesProblem(null);
    try {
      if (authorChanged) await onAuthor(typedAuthor);
      if (deviceChanged) await onDeviceId(typedDevice);
      setNames({});
    } catch (err) {
      setNamesProblem((err as Error).message);
    } finally {
      setSavingNames(false);
    }
  }

  const [confirmingRebuild, setConfirmingRebuild] = useState(false);
  const [rebuild, setRebuild] = useState<{ phase: 'idle' | 'running' | 'done' } | { phase: 'failed'; reason: string }>({
    phase: 'idle',
  });

  // Reading a whole kho over SAF takes seconds on a real phone. Without a
  // visible state the button looks dead and invites a second tap.
  async function runRebuild() {
    setConfirmingRebuild(false);
    setRebuild({ phase: 'running' });
    try {
      await onRebuild();
      setRebuild({ phase: 'done' });
    } catch (err) {
      setRebuild({ phase: 'failed', reason: (err as Error).message });
    }
  }
  const [syncCheck, setSyncCheck] = useState<
    { phase: 'idle' | 'running' } | { phase: 'done'; result: SyncState; at: Date } | { phase: 'failed'; reason: string }
  >({ phase: 'idle' });

  async function runSyncCheck() {
    setSyncCheck({ phase: 'running' });
    try {
      const result = await onSyncConfig(draft);
      setSyncCheck({ phase: 'done', result, at: new Date() });
    } catch (err) {
      setSyncCheck({ phase: 'failed', reason: (err as Error).message });
    }
  }
  // A draft, so nothing depends on a field losing focus: on a phone the
  // keyboard often covers everything and the last field never blurs.
  const [draft, setDraft] = useState<SyncConfig>(syncConfig);
  useEffect(() => setDraft(syncConfig), [syncConfig]);
  const idLooksShort = draft.atommanDeviceId !== '' && !isLikelyDeviceId(draft.atommanDeviceId);
  // The two values sit next to each other in Syncthing's own UI and are easy
  // to swap; a device id in the api key field would just fail quietly.
  const keyLooksLikeId = looksLikeDeviceId(draft.apiKey);
  // Typed is not the same as in use: without this, a correct value typed into
  // a field reads as broken because the light still reflects the saved one.
  const unsaved =
    draft.baseUrl !== syncConfig.baseUrl ||
    draft.apiKey !== syncConfig.apiKey ||
    draft.folderId !== syncConfig.folderId ||
    draft.atommanDeviceId !== syncConfig.atommanDeviceId;

  const khoSummary = !kho ? 'Chưa chọn kho' : needsKho ? `${kho.label}, không đọc được, chọn lại` : kho.label;
  const syncSummary = [`${LIGHT[status]}.`, ADVICE[status], unsaved && 'Chưa lưu.'].filter(Boolean).join(' ');
  const phoneSummary = `${[author, deviceId].filter(Boolean).join(', ')}${namesUnsaved ? '. Chưa lưu.' : ''}`;
  const repairSummary =
    rebuild.phase === 'running'
      ? 'Đang dựng lại...'
      : skipped.length > 0
        ? `${skipped.length} file không đọc được`
        : khoLog.length > 0
          ? `${khoLog.length} dòng log`
          : 'Bình thường';

  const lastCheck: ReactNode = status !== 'unconfigured' && (
    <div className="jx-group-foot">
      <span className="jx-sub" data-testid="sync-checked">
        {rechecking ? 'Đang kiểm tra...' : checkedAt && `Kiểm tra lúc ${clockTime(checkedAt)}`}
      </span>
      <button type="button" className="jx-tag" disabled={rechecking} onClick={recheck}>
        Kiểm tra lại
      </button>
    </div>
  );

  return (
    <div className="jx-screen jx-settings">
      {/* Also the first-run screen and the kho error screen, so the logo greets all three. */}
      <LogoLockup variant="header" />

      <SettingsGroup {...folding('kho')} title="Kho" summary={khoSummary} summaryId="kho-label">
        <button type="button" className="jx-row" onClick={onPickKho}>
          Chọn folder kho
        </button>
      </SettingsGroup>

      <SettingsGroup
        {...folding('sync')}
        title="Đồng bộ"
        summary={syncSummary}
        summaryId="sync-light"
        mark={<VerdictMark color={LIGHT_COLOR[status]} glyph={LIGHT_MARK[status]} />}
        foot={lastCheck}
      >
        <label className="jx-sub" htmlFor="jx-st-url">
          Địa chỉ Syncthing trên máy này
        </label>
        <input
          id="jx-st-url"
          className="jx-search jx-code"
          value={draft.baseUrl}
          onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value.trim() })}
        />

        <ApiKeyField value={draft.apiKey} onChange={(apiKey) => setDraft({ ...draft, apiKey })} />

        {keyLooksLikeId && (
          <p className="jx-sub" data-testid="apikey-hint">
            Chuỗi này trông như một Device ID chứ không phải API key. API key nằm ở Syncthing trên chính máy này,
            Settings rồi tab GUI, là một chuỗi liền không có dấu gạch.
          </p>
        )}

        <label className="jx-sub" htmlFor="jx-st-atomman">
          Device ID của Atomman
        </label>
        <input
          id="jx-st-atomman"
          className="jx-search jx-code"
          value={draft.atommanDeviceId}
          onChange={(e) => setDraft({ ...draft, atommanDeviceId: e.target.value.trim() })}
        />

        <label className="jx-sub" htmlFor="jx-st-folder">
          Folder ID của kho
        </label>
        <input
          id="jx-st-folder"
          className="jx-search jx-code"
          value={draft.folderId}
          onChange={(e) => setDraft({ ...draft, folderId: e.target.value.trim() })}
        />

        {idLooksShort && (
          <p className="jx-sub" data-testid="atomman-hint">
            Device ID này ngắn hơn một Device ID của Syncthing, vốn gồm tám nhóm bảy ký tự. Chép lại đủ cả chuỗi
            từ Atomman, Actions rồi Show ID.
          </p>
        )}

        {unsaved && (
          <p className="jx-sub" data-testid="unsaved">
            Chưa lưu. Đèn ở trên vẫn đang theo giá trị cũ cho tới khi bấm nút bên dưới.
          </p>
        )}

        <button
          type="button"
          className="jx-row"
          data-selected={unsaved}
          disabled={syncCheck.phase === 'running'}
          onClick={runSyncCheck}
        >
          Lưu và kiểm tra kết nối
        </button>
        {(syncCheck.phase === 'running' || syncCheck.phase === 'done') && (
          <p className="jx-sub" role="status" data-testid="sync-check">
            {syncCheck.phase === 'done'
              ? `${LIGHT[syncCheck.result]}, kiểm tra lúc ${clockTime(syncCheck.at)}.`
              : 'Đang kiểm tra...'}
          </p>
        )}
        {syncCheck.phase === 'failed' && (
          <p className="jx-problem" role="alert">
            Chưa lưu được: {syncCheck.reason}
          </p>
        )}
      </SettingsGroup>

      <SettingsGroup {...folding('phone')} title="Máy này" summary={phoneSummary}>
        <label className="jx-sub" htmlFor="jx-author">
          Người ghi, đứng tên trên mọi lần chấm từ máy này
        </label>
        <input
          id="jx-author"
          className="jx-search"
          value={typedAuthor}
          onChange={(e) => setNames({ ...names, author: e.target.value })}
        />
        <label className="jx-sub" htmlFor="jx-device">
          Tên máy, dùng trong tên file event
        </label>
        <input
          id="jx-device"
          className="jx-search"
          value={typedDevice}
          onChange={(e) => setNames({ ...names, deviceId: e.target.value })}
        />
        {namesProblem !== null && (
          <p className="jx-problem" role="alert">
            Chưa lưu được: {namesProblem}
          </p>
        )}
        <button type="button" className="jx-row jx-save" disabled={!canSaveNames} onClick={saveNames}>
          Lưu
        </button>
      </SettingsGroup>

      {notifications !== 'unknown' && (
        <SwitchRow title="Thông báo nhắc chấm" on={notifications === 'on'} disabled={switching} onToggle={switchNotifications}>
          <p className="jx-sub">
            {notifications === 'on' && 'Hỏi chấm 90 phút sau mỗi lần tra.'}
            {notifications === 'off' && 'Đang tắt, chỉ còn hộp Chờ chấm.'}
            {notifications === 'blocked' &&
              'Android đang chặn, chỉ còn hộp Chờ chấm. Gạt mà không thấy hỏi thì bật trong Cài đặt Android, mục Ứng dụng, Judexp, Thông báo.'}
          </p>
        </SwitchRow>
      )}

      <PinSettings pin={pin} onPin={onPin} />

      <WhatsNewEntry />

      <SettingsGroup {...folding('repair')} title="Sửa lỗi" summary={repairSummary}>
        {skipped.length > 0 && (
          <p className="jx-sub" data-testid="skipped">
            {skipped.length} file event đọc không được, đã bỏ qua: {skipped.join(', ')}
          </p>
        )}

        {rebuild.phase === 'running' && (
          <p className="jx-sub" role="status">
            Đang dựng lại index, đang đọc toàn bộ kho...
          </p>
        )}
        {rebuild.phase === 'done' && (
          <p className="jx-sub" role="status">
            Đã dựng lại xong.
          </p>
        )}
        {rebuild.phase === 'failed' && (
          <p className="jx-problem" role="alert">
            Dựng lại không xong: {rebuild.reason}
          </p>
        )}
        {rebuild.phase === 'running' ? null : confirmingRebuild ? (
          <div className="jx-prompt">
            <p className="jx-sub">Dựng lại index đọc toàn bộ kho, có thể mất một lúc. Dữ liệu không mất gì.</p>
            <div className="jx-prompt-actions">
              <button type="button" className="jx-row" onClick={runRebuild}>
                Chắc chắn
              </button>
              <button type="button" className="jx-row" onClick={() => setConfirmingRebuild(false)}>
                Thôi
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="jx-row" onClick={() => setConfirmingRebuild(true)}>
            Dựng lại index
          </button>
        )}

        <h3 className="jx-sub jx-log-title">Log kho</h3>
        <pre className="jx-sub jx-log" data-testid="kho-log">
          {khoLog.length === 0 ? 'Chưa có gì đáng nói.' : khoLog.join('\n')}
        </pre>

        <h3 className="jx-sub jx-log-title">Log worker</h3>
        <pre className="jx-sub jx-log" data-testid="worker-log">
          {workerLog === '' ? 'Chưa có log, worker chưa chạy.' : workerLog}
        </pre>
      </SettingsGroup>
    </div>
  );
}
