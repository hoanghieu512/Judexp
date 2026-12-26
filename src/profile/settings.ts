/**
 * Profile settings.
 *
 * This is called a profile, never a login: there is no server to
 * authenticate against. Choosing a profile means choosing which kho folder
 * to read, and the PIN only stops someone holding the unlocked phone. The
 * event files themselves are not encrypted, and the UI says so.
 */

import { Preferences } from '@capacitor/preferences';
import { normalizeName } from '../domain/keys';
import { inTurn } from '../storage/inTurn';
import type { SyncConfig } from '../sync/status';

export interface PrefsStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** The real store. Tests pass a fake instead of mocking the plugin. */
export const capacitorStore: PrefsStore = {
  async get(key) {
    return (await Preferences.get({ key })).value;
  },
  async set(key, value) {
    await Preferences.set({ key, value });
  },
  async remove(key) {
    await Preferences.remove({ key });
  },
};

const KEY_KHO = 'judexp.kho';
const KEY_DEVICE = 'judexp.device';
const KEY_PIN = 'judexp.pin';
const KEY_AUTHOR = 'judexp.author';
const KEY_SYNC = 'judexp.syncthing';
const KEY_NOT_SAME = 'judexp.notSame';
const KEY_WHATS_NEW_SEEN = 'judexp.whatsNewSeen';

export interface KhoChoice {
  /** SAF tree uri of the kho root, the folder Syncthing replicates. */
  rootUri: string;
  /** What to call it on screen, for example "QA" or "Prod huynh". */
  label: string;
}

export async function getKho(store: PrefsStore = capacitorStore): Promise<KhoChoice | null> {
  const raw = await store.get(KEY_KHO);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<KhoChoice>;
    if (typeof value.rootUri !== 'string' || typeof value.label !== 'string') return null;
    return { rootUri: value.rootUri, label: value.label };
  } catch {
    return null;
  }
}

export async function setKho(choice: KhoChoice, store: PrefsStore = capacitorStore): Promise<void> {
  await store.set(KEY_KHO, JSON.stringify(choice));
}

async function readNotSame(store: PrefsStore): Promise<Record<string, string[]>> {
  try {
    const value: unknown = JSON.parse((await store.get(KEY_NOT_SAME)) ?? '{}');
    return typeof value === 'object' && value !== null ? (value as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

export async function getNotSame(khoUri: string, store: PrefsStore = capacitorStore): Promise<string[]> {
  const pairs = (await readNotSame(store))[khoUri];
  return Array.isArray(pairs) ? pairs : [];
}

export function addNotSame(khoUri: string, pair: string, store: PrefsStore = capacitorStore): Promise<string[]> {
  return inTurn(store, async () => {
    const pairs = [...new Set([...(await getNotSame(khoUri, store)), pair])];
    await store.set(KEY_NOT_SAME, JSON.stringify({ ...(await readNotSame(store)), [khoUri]: pairs }));
    return pairs;
  });
}

/** Keep only what is safe inside an event file name. */
function sanitizeDeviceId(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * The device id goes into every event file name, so it is both an identity
 * and something a person reads. It starts as a random token and huynh can
 * replace it with a name like `zflip4` in Settings.
 */
export async function getDeviceId(store: PrefsStore = capacitorStore): Promise<string> {
  const existing = await store.get(KEY_DEVICE);
  if (existing) return existing;
  const generated = crypto.randomUUID().replace(/-/g, '').slice(0, 6);
  await store.set(KEY_DEVICE, generated);
  return generated;
}

export async function setDeviceId(name: string, store: PrefsStore = capacitorStore): Promise<void> {
  const clean = sanitizeDeviceId(name);
  if (clean === '') return;
  await store.set(KEY_DEVICE, clean);
}

export async function getSeenVersion(store: PrefsStore = capacitorStore): Promise<string | null> {
  return store.get(KEY_WHATS_NEW_SEEN);
}

export async function setSeenVersion(version: string, store: PrefsStore = capacitorStore): Promise<void> {
  await store.set(KEY_WHATS_NEW_SEEN, version);
}

export async function getPin(store: PrefsStore = capacitorStore): Promise<string | null> {
  return store.get(KEY_PIN);
}

export async function setPin(pin: string | null, store: PrefsStore = capacitorStore): Promise<void> {
  if (pin === null) await store.remove(KEY_PIN);
  else await store.set(KEY_PIN, pin);
}

/**
 * Who every event on this phone is written by. It defaults to the kho label
 * rather than to a name baked into the code, so Gú's phone never writes
 * events signed by huynh.
 */
export async function getAuthor(store: PrefsStore = capacitorStore): Promise<string> {
  const explicit = await store.get(KEY_AUTHOR);
  if (explicit) return explicit;
  const kho = await getKho(store);
  return kho ? normalizeName(kho.label) : '';
}

export async function setAuthor(author: string, store: PrefsStore = capacitorStore): Promise<void> {
  const clean = normalizeName(author);
  if (clean === '') return;
  await store.set(KEY_AUTHOR, clean);
}

/**
 * A readable name for a kho picked through SAF. The uri looks like
 * `.../tree/primary%3AJudexp%2FHieu%2Fkho`, so the useful name is the
 * folder holding `kho`, which is the profile: Hieu, Gu.
 */
export function khoLabelFromUri(uri: string): string {
  const tail = decodeURIComponent(uri.split('/').pop() ?? '');
  const parts = tail.split(/[:/]/).filter((p) => p !== '');
  const last = parts[parts.length - 1];
  if (last === undefined) return 'kho';
  if (last.toLowerCase() === 'kho') return parts[parts.length - 2] ?? 'kho';
  return last;
}

const DEFAULT_SYNC: SyncConfig = {
  baseUrl: 'https://127.0.0.1:8384',
  apiKey: '',
  folderId: '',
  atommanDeviceId: '',
};

/** Syncthing settings are per device: the api key belongs to THIS phone. */
export async function getSyncConfig(store: PrefsStore = capacitorStore): Promise<SyncConfig> {
  const raw = await store.get(KEY_SYNC);
  if (!raw) return { ...DEFAULT_SYNC };
  try {
    return { ...DEFAULT_SYNC, ...(JSON.parse(raw) as Partial<SyncConfig>) };
  } catch {
    return { ...DEFAULT_SYNC };
  }
}

export async function setSyncConfig(cfg: SyncConfig, store: PrefsStore = capacitorStore): Promise<void> {
  await store.set(KEY_SYNC, JSON.stringify(cfg));
}
