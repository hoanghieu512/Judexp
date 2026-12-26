import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WhatsNewEntry, WhatsNewNotice } from './WhatsNew';
import { RELEASE_NOTES } from '../whatsNew/notes';
import type { PrefsStore } from '../profile/settings';

const SEEN = 'judexp.whatsNewSeen';

function prefsWith(seen: string | null) {
  const data = new Map<string, string>(seen === null ? [] : [[SEEN, seen]]);
  const prefs: PrefsStore = {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => void data.set(key, value),
    remove: async (key) => void data.delete(key),
  };
  return { data, prefs };
}

const settled = () => new Promise((r) => setTimeout(r, 0));
const heading = (i: number) => `Phiên bản ${RELEASE_NOTES[i].version}, ${RELEASE_NOTES[i].date}`;

describe('WhatsNewNotice', () => {
  it('opens after an update with the versions not seen yet, and records them once closed', async () => {
    const { data, prefs } = prefsWith(RELEASE_NOTES[2].version);
    render(<WhatsNewNotice prefs={prefs} />);
    const sheet = await screen.findByRole('dialog', { name: 'Có gì mới' });
    expect(within(sheet).getByRole('heading', { name: heading(0) })).toBeInTheDocument();
    expect(within(sheet).getByRole('heading', { name: heading(1) })).toBeInTheDocument();
    expect(within(sheet).queryByRole('heading', { name: heading(2) })).toBeNull();
    expect(data.get(SEEN)).toBe(RELEASE_NOTES[2].version);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Đã hiểu' }));
    await waitFor(() => expect(data.get(SEEN)).toBe(__APP_VERSION__));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays away once this version was seen', async () => {
    render(<WhatsNewNotice prefs={prefsWith(__APP_VERSION__).prefs} />);
    await settled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays away when the phone cannot say what was seen', async () => {
    const prefs = { ...prefsWith(null).prefs, get: async () => Promise.reject(new Error('storage')) };
    render(<WhatsNewNotice prefs={prefs} />);
    await settled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('WhatsNewEntry', () => {
  it('opens the three latest versions from Settings', () => {
    render(<WhatsNewEntry />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Xem có gì mới, phiên bản ${__APP_VERSION__}` }));
    const sheet = screen.getByRole('dialog', { name: 'Có gì mới' });
    for (const i of [0, 1, 2]) expect(within(sheet).getByRole('heading', { name: heading(i) })).toBeInTheDocument();
    for (const { text } of RELEASE_NOTES[0].items) expect(within(sheet).getByText(text)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
