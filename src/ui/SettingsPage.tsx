import { useEffect, useState } from 'react';
import type { SyncState } from '../sync/status';
import type { KhoChoice } from '../profile/settings';
import { isLikelyDeviceId, looksLikeDeviceId, type SyncConfig } from '../sync/status';
import VerdictMark, { type MarkColor } from './VerdictMark';
import LogoLockup from './LogoLockup';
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
  notifications,
  onAskNotifications,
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
  onPin: (pin: string | null) => void;
  onAuthor: (author: string) => void;
  onPickKho: () => void;
  onSyncConfig: (cfg: SyncConfig) => Promise<SyncState>;
  onRebuild: () => Promise<void>;
  onDeviceId: (name: string) => void;
  /** Whether reminder notifications can be shown; 'unknown' until asked. */
  notifications: 'on' | 'off' | 'unknown';
  onAskNotifications: () => void;
}) {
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

  return (
    <div className="jx-screen">
      {/* Also the first-run screen and the kho error screen, so the logo greets all three. */}
      <LogoLockup variant="header" />
      <h2 className="jx-section-title">Kho</h2>
      <div className="jx-row">
        <span className="jx-name" data-testid="kho-label">
          {kho ? kho.label : 'Chưa chọn kho'}
        </span>
      </div>
      <button type="button" className="jx-row" onClick={onPickKho}>
        Chọn folder kho
      </button>

      <h2 className="jx-section-title">Đồng bộ</h2>
      <div className="jx-row" data-testid="sync-light" data-status={status}>
        <VerdictMark color={LIGHT_COLOR[status]} glyph={LIGHT_MARK[status]} />
        <span className="jx-name">{LIGHT[status]}</span>
      </div>

      {skipped.length > 0 && (
        <p className="jx-sub" data-testid="skipped">
          {skipped.length} file event đọc không được, đã bỏ qua: {skipped.join(', ')}
        </p>
      )}

      <label className="jx-sub" htmlFor="jx-st-url">
        Địa chỉ Syncthing trên máy này
      </label>
      <input
        id="jx-st-url"
        className="jx-search jx-code"
        value={draft.baseUrl}
        onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value.trim() })}
      />

      <label className="jx-sub" htmlFor="jx-st-key">
        API key Syncthing của MÁY NÀY
      </label>
      <input
        id="jx-st-key"
        className="jx-search jx-code"
        value={draft.apiKey}
        onChange={(e) => setDraft({ ...draft, apiKey: e.target.value.trim() })}
      />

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

      <h2 className="jx-section-title">Máy này</h2>
      <label className="jx-sub" htmlFor="jx-author">
        Người ghi, đứng tên trên mọi lần chấm từ máy này
      </label>
      <input
        id="jx-author"
        className="jx-search"
        defaultValue={author}
        onBlur={(e) => onAuthor(e.target.value)}
      />

      <label className="jx-sub" htmlFor="jx-device">
        Tên máy, dùng trong tên file event
      </label>
      <input
        id="jx-device"
        className="jx-search"
        defaultValue={deviceId}
        onBlur={(e) => onDeviceId(e.target.value)}
      />

      <label className="jx-sub" htmlFor="jx-pin-set">
        PIN mở app, để trống là không dùng
      </label>
      <input
        id="jx-pin-set"
        className="jx-search"
        type="password"
        inputMode="numeric"
        defaultValue={pin ?? ''}
        onBlur={(e) => onPin(e.target.value.trim() === '' ? null : e.target.value.trim())}
      />
      <p className="jx-sub">PIN chỉ chặn người cầm máy, nó không mã hoá dữ liệu trong kho.</p>
      <WhatsNewEntry />

      {notifications !== 'unknown' && (
        <>
          <h2 className="jx-section-title">Nhắc chấm</h2>
          {notifications === 'on' ? (
            <p className="jx-sub">Thông báo nhắc chấm đang bật: 90 phút sau mỗi lần tra sẽ hỏi chấm.</p>
          ) : (
            <>
              <p className="jx-sub">Thông báo nhắc chấm đang tắt, chỉ còn hộp Chờ chấm.</p>
              <button type="button" className="jx-row" onClick={onAskNotifications}>
                Bật thông báo
              </button>
              <p className="jx-sub">Bấm mà không thấy hỏi thì bật trong Cài đặt Android, mục Ứng dụng, Judexp, Thông báo.</p>
            </>
          )}
        </>
      )}

      <h2 className="jx-section-title">Index</h2>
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

      <h2 className="jx-section-title">Log kho</h2>
      <pre className="jx-sub" data-testid="kho-log">
        {khoLog.length === 0 ? 'Chưa có gì đáng nói.' : khoLog.join('\n')}
      </pre>

      <h2 className="jx-section-title">Log worker</h2>
      <pre className="jx-sub" data-testid="worker-log">
        {workerLog === '' ? 'Chưa có log, worker chưa chạy.' : workerLog}
      </pre>
    </div>
  );
}
