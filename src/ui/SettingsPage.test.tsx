import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import SettingsPage from './SettingsPage';
import type { SyncState } from '../sync/status';

const group = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}: `) });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

function show(over: Record<string, unknown> = {}) {
  const props = showFolded(over);
  for (const title of ['Kho', 'Đồng bộ', 'Máy này', 'Sửa lỗi']) {
    if (group(title).getAttribute('aria-expanded') === 'false') fireEvent.click(group(title));
  }
  return props;
}

function showFolded(over: Record<string, unknown> = {}) {
  const props = {
    kho: { rootUri: 'content://kho/huynh', label: 'Prod huynh' },
    status: 'synced' as const,
    deviceId: 'zflip4',
    skipped: [] as string[],
    workerLog: '',
    syncConfig: { baseUrl: 'https://127.0.0.1:8384', apiKey: 'k', folderId: 'judexp-hieu-qa', atommanDeviceId: 'A' },
    onSyncConfig: vi.fn(async (): Promise<SyncState> => 'synced'),
    pin: null as string | null,
    khoLog: [] as string[],
    author: 'hieu',
    onAuthor: vi.fn(async () => {}),
    onPin: vi.fn(async () => {}),
    onPickKho: vi.fn(),
    onRebuild: vi.fn(),
    onDeviceId: vi.fn(async () => {}),
    needsKho: false,
    checkedAt: null as Date | null,
    onCheckSync: vi.fn(async (): Promise<SyncState> => 'synced'),
    notifications: 'on' as const,
    onNotifications: vi.fn(async () => {}),
    ...over,
  };
  render(<SettingsPage {...props} />);
  return props;
}

describe('SettingsPage', () => {
  it('shows which kho is in use', () => {
    show();
    expect(screen.getByTestId('kho-label')).toHaveTextContent('Prod huynh');
  });

  it('says Atomman is the one missing when that is the fault', () => {
    show({ status: 'atomman-offline' });
    expect(screen.getByTestId('sync-light')).toHaveTextContent(/chưa thấy atomman/i);
  });

  it('names a wrong api key as the fault when that is what it is', () => {
    show({ status: 'bad-api-key' });
    expect(screen.getByTestId('sync-light')).toHaveTextContent(/api key/i);
  });

  it('blames Syncthing on this phone when that is the fault instead', () => {
    show({ status: 'no-syncthing' });
    expect(screen.getByTestId('sync-light')).toHaveTextContent(/syncthing trên máy này/i);
  });

  it('lets huynh fix the Syncthing address when it is not the default', () => {
    const props = show();
    fireEvent.change(screen.getByLabelText(/địa chỉ syncthing/i), { target: { value: 'https://127.0.0.1:9999' } });
    fireEvent.click(screen.getByRole('button', { name: /lưu và kiểm tra/i }));
    expect(props.onSyncConfig).toHaveBeenCalledWith(expect.objectContaining({ baseUrl: 'https://127.0.0.1:9999' }));
  });

  it('asks before rebuilding the index and only then calls back', () => {
    const props = show();
    fireEvent.click(screen.getByRole('button', { name: /dựng lại index/i }));
    expect(props.onRebuild).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /chắc chắn/i }));
    expect(props.onRebuild).toHaveBeenCalledTimes(1);
  });

  it('shows the rebuild running, allows no second one, and says when it is done', async () => {
    let finish!: () => void;
    const onRebuild = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    show({ onRebuild });
    fireEvent.click(screen.getByRole('button', { name: /dựng lại index/i }));
    fireEvent.click(screen.getByRole('button', { name: /chắc chắn/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/đang dựng lại/i);
    expect(screen.queryByRole('button', { name: /dựng lại index/i })).toBeNull();

    await act(async () => finish());
    expect(screen.getByRole('status')).toHaveTextContent(/đã dựng lại xong/i);
    expect(screen.getByRole('button', { name: /dựng lại index/i })).toBeInTheDocument();
    expect(onRebuild).toHaveBeenCalledTimes(1);
  });

  it('says what went wrong when the rebuild fails', async () => {
    const onRebuild = vi.fn(() => Promise.reject(new Error('kho đã bị rút')));
    show({ onRebuild });
    fireEvent.click(screen.getByRole('button', { name: /dựng lại index/i }));
    fireEvent.click(screen.getByRole('button', { name: /chắc chắn/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('kho đã bị rút');
  });

  it('says the light is unconfigured rather than blaming Atomman', () => {
    show({ status: 'unconfigured' });
    expect(screen.getByTestId('sync-light')).toHaveTextContent(/chưa cấu hình syncthing/i);
  });

  it('saves the Atomman device id huynh types, once the save button is tapped', () => {
    const props = show();
    fireEvent.change(screen.getByLabelText(/device id của atomman/i), { target: { value: 'ATOM-1' } });
    fireEvent.click(screen.getByRole('button', { name: /lưu và kiểm tra/i }));
    expect(props.onSyncConfig).toHaveBeenCalledWith(expect.objectContaining({ atommanDeviceId: 'ATOM-1' }));
  });

  it('surfaces event files that could not be read instead of swallowing them', () => {
    show({ skipped: ['broken.json', 'half.json'] });
    expect(screen.getByTestId('skipped')).toHaveTextContent('2 file');
  });

  it('says nothing about skipped files when there are none', () => {
    show();
    expect(screen.queryByTestId('skipped')).not.toBeInTheDocument();
  });
});

describe('SettingsPage, logo', () => {
  it('puts the logo, without stars, above the Kho heading', () => {
    showFolded({ kho: null, status: 'unconfigured', needsKho: true, notifications: 'unknown' });
    const word = screen.getByText('Judexp');
    const heading = screen.getByRole('heading', { name: /^Kho/ });
    expect(word.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('.jx-star')).toBeNull();
  });
});

describe('SettingsPage, fonts of the fields', () => {
  it('sets the Syncthing code fields in mono and the name fields not', () => {
    // Codes are where 0 against O and 1 against l really bite (W13).
    show();
    for (const label of [/địa chỉ syncthing/i, /api key syncthing/i, /device id của atomman/i, /folder id của kho/i]) {
      expect(screen.getByLabelText(label)).toHaveClass('jx-code');
    }
    for (const label of [/người ghi/i, /tên máy/i]) {
      expect(screen.getByLabelText(label)).not.toHaveClass('jx-code');
    }
  });
});

describe('SettingsPage, logs', () => {
  it('shows the kho log so a sync-conflict is not swallowed', () => {
    show({ khoLog: ['skipping sync-conflict file: a.sync-conflict-x.json'] });
    expect(screen.getByTestId('kho-log')).toHaveTextContent(/sync-conflict/i);
  });
});

describe('SettingsPage, author', () => {
  it('shows who events on this phone are written by', () => {
    show({ author: 'hieu' });
    expect(screen.getByLabelText(/người ghi/i)).toHaveValue('hieu');
  });

  it('saves the name and the phone together, only once Lưu is tapped', async () => {
    const props = show({ author: 'judexp-hieu' });
    expect(button('Lưu')).toBeDisabled();
    type(/người ghi/i, 'Hieu');
    type(/tên máy/i, 'ubs1');
    fireEvent.blur(screen.getByLabelText(/tên máy/i));
    expect(props.onAuthor).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button('Lưu')));
    expect(props.onAuthor).toHaveBeenCalledWith('Hieu');
    expect(props.onDeviceId).toHaveBeenCalledWith('ubs1');
  });

  it('writes only the one that changed, and never an empty name', async () => {
    const props = show();
    type(/người ghi/i, '  ');
    expect(button('Lưu')).toBeDisabled();
    type(/người ghi/i, 'gu');
    await act(async () => fireEvent.click(button('Lưu')));
    expect(props.onAuthor).toHaveBeenCalledWith('gu');
    expect(props.onDeviceId).not.toHaveBeenCalled();
  });

  it('says so when the names could not be saved, and keeps what was typed', async () => {
    show({ onAuthor: () => Promise.reject(new Error('disk full')) });
    type(/người ghi/i, 'gu');
    await act(async () => fireEvent.click(button('Lưu')));
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu được: disk full');
    expect(screen.getByLabelText(/người ghi/i)).toHaveValue('gu');
  });
});

describe('SettingsPage, saving and testing the connection', () => {
  it('saves every field at once and tests, without needing each one to lose focus', () => {
    const props = show({ syncConfig: { baseUrl: 'https://127.0.0.1:8384', apiKey: '', folderId: '', atommanDeviceId: '' } });
    fireEvent.change(screen.getByLabelText(/api key/i), { target: { value: 'KEY-1' } });
    fireEvent.change(screen.getByLabelText(/device id của atomman/i), { target: { value: 'ATOM-FULL' } });
    fireEvent.change(screen.getByLabelText(/folder id/i), { target: { value: 'judexp-hieu-qa' } });
    fireEvent.click(screen.getByRole('button', { name: /lưu và kiểm tra/i }));

    expect(props.onSyncConfig).toHaveBeenCalledWith({
      baseUrl: 'https://127.0.0.1:8384',
      apiKey: 'KEY-1',
      atommanDeviceId: 'ATOM-FULL',
      folderId: 'judexp-hieu-qa',
    });
  });

  it('warns when the Atomman id is only part of one', () => {
    show({ syncConfig: { baseUrl: 'https://127.0.0.1:8384', apiKey: 'k', folderId: 'f', atommanDeviceId: 'KTW2JAW' } });
    expect(screen.getByTestId('atomman-hint')).toHaveTextContent(/ngắn hơn/i);
  });

  it('says nothing about the id once it is complete', () => {
    show({
      syncConfig: {
        baseUrl: 'https://127.0.0.1:8384',
        apiKey: 'k',
        folderId: 'f',
        atommanDeviceId: 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2',
      },
    });
    expect(screen.queryByTestId('atomman-hint')).not.toBeInTheDocument();
  });
});

describe('SettingsPage, the api key field', () => {
  it('warns when a device id was pasted into the api key', () => {
    show({
      syncConfig: {
        baseUrl: 'https://127.0.0.1:8384',
        apiKey: 'N2YBQN5-3SSVHJD-55UCV6F-QEKAOBD',
        folderId: 'f',
        atommanDeviceId: 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2',
      },
    });
    expect(screen.getByTestId('apikey-hint')).toHaveTextContent(/device id/i);
  });

  it('says nothing for a real api key', () => {
    show({
      syncConfig: {
        baseUrl: 'https://127.0.0.1:8384',
        apiKey: 'tP3mXq8ZfLb2Rw9KdNc5VhJy7Gs4Au6E',
        folderId: 'f',
        atommanDeviceId: 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2',
      },
    });
    expect(screen.queryByTestId('apikey-hint')).not.toBeInTheDocument();
  });
});

describe('SettingsPage, a draft that is not in use yet', () => {
  const saved = {
    baseUrl: 'https://127.0.0.1:8384',
    apiKey: 'old-key',
    folderId: 'judexp-hieu-qa',
    atommanDeviceId: 'P56IOI7-MZJNU2Y-IQGDREY-DM2MGTI-MGL3BXN-PQ6W5BM-TBBZ4TJ-XZWICQ2',
  };

  // Typing a correct value and seeing the light still red is the exact
  // confusion this avoids: the screen must say the typed value is not live.
  it('says the typed values are not saved yet', () => {
    show({ syncConfig: saved });
    expect(screen.queryByTestId('unsaved')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/api key/i), { target: { value: 'new-key' } });
    expect(screen.getByTestId('unsaved')).toHaveTextContent(/chưa lưu/i);
  });

  it('stops saying it once the values are saved', () => {
    const props = show({ syncConfig: saved });
    fireEvent.change(screen.getByLabelText(/api key/i), { target: { value: 'new-key' } });
    fireEvent.click(screen.getByRole('button', { name: /lưu và kiểm tra/i }));
    expect(props.onSyncConfig).toHaveBeenCalledWith({ ...saved, apiKey: 'new-key' });
  });
});

describe('SettingsPage, version', () => {
  it('says which version is installed, the one in package.json', () => {
    const { version } = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { version: string };
    show();
    expect(screen.getByRole('button', { name: `Xem có gì mới, phiên bản ${version}` })).toBeInTheDocument();
  });
});

describe('SettingsPage, checking the connection', () => {
  const check = () => screen.getByRole('button', { name: /lưu và kiểm tra/i });

  it('says it is checking, then the result with its time, even when nothing changed', async () => {
    const answers: Array<(state: SyncState) => void> = [];
    show({ status: 'atomman-offline', onSyncConfig: () => new Promise<SyncState>((resolve) => answers.push(resolve)) });
    for (let round = 0; round < 2; round += 1) {
      fireEvent.click(check());
      expect(screen.getByTestId('sync-check')).toHaveTextContent('Đang kiểm tra...');
      expect(check()).toBeDisabled();
      await act(async () => answers[round]('atomman-offline'));
      expect(screen.getByTestId('sync-check')).toHaveTextContent(/^Chưa thấy Atomman, kiểm tra lúc \d\d:\d\d:\d\d\.$/);
      expect(check()).toBeEnabled();
    }
    expect(screen.getByTestId('sync-check')).toHaveAttribute('role', 'status');
  });

  it('says so when the settings could not be saved', async () => {
    show({ onSyncConfig: () => Promise.reject(new Error('disk full')) });
    fireEvent.click(check());
    expect(await screen.findByText('Chưa lưu được: disk full')).toBeInTheDocument();
    expect(check()).toBeEnabled();
  });
});

describe('SettingsPage, folded groups', () => {
  it('starts with every group folded and the main facts readable', () => {
    showFolded({ status: 'synced', author: 'hieu', deviceId: 'ubs1' });
    expect(group('Kho')).toHaveTextContent('Prod huynh');
    expect(group('Đồng bộ')).toHaveTextContent('Đã đẩy hết sang Atomman');
    expect(group('Máy này')).toHaveTextContent('hieu, ubs1');
    expect(group('Sửa lỗi')).toHaveTextContent('Bình thường');
    for (const title of ['Kho', 'Đồng bộ', 'Máy này', 'Sửa lỗi']) expect(group(title)).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByTestId('kho-log')).not.toBeInTheDocument();
  });

  it('opens on a tap and folds on the next one', () => {
    showFolded();
    fireEvent.click(group('Máy này'));
    expect(group('Máy này')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText(/người ghi/i)).toBeInTheDocument();
    fireEvent.click(group('Máy này'));
    expect(screen.queryByLabelText(/người ghi/i)).not.toBeInTheDocument();
  });

  it('opens Kho by itself while there is no kho to read', () => {
    showFolded({ kho: null, needsKho: true });
    expect(group('Kho')).toHaveTextContent('Chưa chọn kho');
    expect(button('Chọn folder kho')).toBeInTheDocument();
  });

  it('names a kho that cannot be read as such', () => {
    showFolded({ needsKho: true });
    expect(group('Kho')).toHaveTextContent('Prod huynh, không đọc được');
  });

  it.each([
    ['bad-api-key', /bấm để sửa/i],
    ['no-syncthing', /mở app syncthing/i],
    ['atomman-offline', /atomman có đang bật/i],
    ['unconfigured', /bấm để điền/i],
  ])('says what to do about %s without opening', (status, advice) => {
    showFolded({ status });
    expect(group('Đồng bộ')).toHaveTextContent(advice);
  });

  it('counts unreadable files, and says when a log has something', () => {
    showFolded({ skipped: ['a.json', 'b.json'] });
    expect(group('Sửa lỗi')).toHaveTextContent('2 file không đọc được');
  });

  it('says when the kho log has something', () => {
    showFolded({ khoLog: ['skipping sync-conflict file: x.json'] });
    expect(group('Sửa lỗi')).toHaveTextContent('1 dòng log');
  });

  it('keeps what was typed when folded, and says it is not saved', () => {
    showFolded();
    fireEvent.click(group('Đồng bộ'));
    type(/folder id/i, 'judexp-moi');
    fireEvent.click(group('Đồng bộ'));
    expect(group('Đồng bộ')).toHaveTextContent('Chưa lưu');
    fireEvent.click(group('Đồng bộ'));
    expect(screen.getByLabelText(/folder id/i)).toHaveValue('judexp-moi');
    fireEvent.click(group('Máy này'));
    type(/tên máy/i, 'ubs1');
    fireEvent.click(group('Máy này'));
    expect(group('Máy này')).toHaveTextContent('Chưa lưu');
  });

  it('checks the saved connection again without opening, and never saves the draft', async () => {
    const props = showFolded({ checkedAt: new Date(2026, 9, 16, 15, 20, 5) });
    expect(screen.getByTestId('sync-checked')).toHaveTextContent('Kiểm tra lúc 15:20:05');
    fireEvent.click(button('Kiểm tra lại'));
    expect(screen.getByTestId('sync-checked')).toHaveTextContent('Đang kiểm tra...');
    await act(async () => {});
    expect(props.onCheckSync).toHaveBeenCalledTimes(1);
    expect(props.onSyncConfig).not.toHaveBeenCalled();
    expect(screen.getByTestId('sync-checked')).toHaveTextContent('Kiểm tra lúc');
  });

  it('has nothing to check again before Syncthing is set up', () => {
    showFolded({ status: 'unconfigured', checkedAt: new Date() });
    expect(screen.queryByRole('button', { name: 'Kiểm tra lại' })).not.toBeInTheDocument();
  });

  it('hides the api key until asked, and again after folding', () => {
    showFolded();
    fireEvent.click(group('Đồng bộ'));
    const key = () => screen.getByLabelText(/api key syncthing/i);
    expect(key()).toHaveAttribute('type', 'password');
    fireEvent.click(button('Hiện API key'));
    expect(key()).toHaveAttribute('type', 'text');
    fireEvent.click(button('Giấu API key'));
    expect(key()).toHaveAttribute('type', 'password');
    fireEvent.click(button('Hiện API key'));
    fireEvent.click(group('Đồng bộ'));
    fireEvent.click(group('Đồng bộ'));
    expect(key()).toHaveAttribute('type', 'password');
  });
});

describe('SettingsPage, the reminder switch', () => {
  const toggle = () => screen.getByRole('switch', { name: 'Thông báo nhắc chấm' });

  it('shows and flips the state', async () => {
    const props = showFolded({ notifications: 'on' });
    expect(toggle()).toBeChecked();
    await act(async () => fireEvent.click(toggle()));
    expect(props.onNotifications).toHaveBeenCalledWith(false);
  });

  it('reads off, with the way out, when Android blocks notifications', async () => {
    const props = showFolded({ notifications: 'blocked' });
    expect(toggle()).not.toBeChecked();
    expect(screen.getByText(/android đang chặn/i)).toBeInTheDocument();
    await act(async () => fireEvent.click(toggle()));
    expect(props.onNotifications).toHaveBeenCalledWith(true);
  });

  it('says Chờ chấm still works when off, and is absent before it is known', () => {
    showFolded({ notifications: 'off' });
    expect(toggle()).not.toBeChecked();
    expect(screen.getByText(/chỉ còn hộp chờ chấm/i)).toBeInTheDocument();
    expect(screen.queryByText(/android đang chặn/i)).not.toBeInTheDocument();
  });

  it('is absent while the state is unknown', () => {
    showFolded({ notifications: 'unknown' });
    expect(screen.queryByRole('switch', { name: 'Thông báo nhắc chấm' })).not.toBeInTheDocument();
  });
});

describe('SettingsPage, the PIN switch', () => {
  const toggle = () => screen.getByRole('switch', { name: 'PIN mở app' });

  it('turns on only after the same PIN was typed twice', async () => {
    const props = showFolded();
    fireEvent.click(toggle());
    expect(toggle()).not.toBeChecked();
    type('PIN mới', '1234');
    type('Gõ lại PIN mới', '1243');
    expect(screen.getByRole('alert')).toHaveTextContent('Hai lần gõ chưa giống nhau');
    expect(button('Lưu PIN')).toBeDisabled();
    type('Gõ lại PIN mới', '1234');
    await act(async () => fireEvent.click(button('Lưu PIN')));
    expect(props.onPin).toHaveBeenCalledWith('1234');
    expect(screen.queryByLabelText('PIN mới')).not.toBeInTheDocument();
  });

  it('asks for the current PIN before turning off', async () => {
    const props = showFolded({ pin: '1234' });
    expect(toggle()).toBeChecked();
    fireEvent.click(toggle());
    type('PIN hiện tại', '9999');
    fireEvent.click(button('Tắt PIN'));
    expect(screen.getByRole('alert')).toHaveTextContent('PIN chưa đúng');
    expect(props.onPin).not.toHaveBeenCalled();
    type('PIN hiện tại', '1234');
    await act(async () => fireEvent.click(button('Tắt PIN')));
    expect(props.onPin).toHaveBeenCalledWith(null);
  });

  it('changes the PIN only for someone who knows the current one', async () => {
    const props = showFolded({ pin: '1234' });
    fireEvent.click(button('Đổi PIN'));
    type('PIN hiện tại', '1111');
    type('PIN mới', '5678');
    type('Gõ lại PIN mới', '5678');
    fireEvent.click(button('Lưu PIN'));
    expect(props.onPin).not.toHaveBeenCalled();
    type('PIN hiện tại', '1234');
    await act(async () => fireEvent.click(button('Lưu PIN')));
    expect(props.onPin).toHaveBeenCalledWith('5678');
  });

  it('leaves everything as it was on Thôi, and says when it could not be saved', async () => {
    const props = showFolded({ onPin: vi.fn(() => Promise.reject(new Error('disk full'))) });
    fireEvent.click(toggle());
    fireEvent.click(button('Thôi'));
    expect(props.onPin).not.toHaveBeenCalled();
    fireEvent.click(toggle());
    type('PIN mới', '12');
    type('Gõ lại PIN mới', '12');
    await act(async () => fireEvent.click(button('Lưu PIN')));
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu được: disk full');
  });
});
