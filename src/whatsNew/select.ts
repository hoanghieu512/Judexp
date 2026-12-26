export type NoteKind = 'new' | 'fix' | 'improve';

export interface ReleaseNote {
  version: string;
  date: string;
  items: { kind: NoteKind; text: string }[];
}

const MAX_VERSIONS = 3;

export function compareVersions(a: string, b: string): number {
  const [left, right] = [a, b].map((version) => version.split('.').map((part) => parseInt(part, 10) || 0));
  for (let i = 0; i < 3; i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function recentNotes(notes: ReleaseNote[], current: string): ReleaseNote[] {
  return notes.filter((n) => compareVersions(n.version, current) <= 0).slice(0, MAX_VERSIONS);
}

export function unseenNotes(notes: ReleaseNote[], seen: string | null, current: string): ReleaseNote[] {
  const recent = recentNotes(notes, current);
  return seen === null
    ? recent.filter((n) => compareVersions(n.version, current) === 0)
    : recent.filter((n) => compareVersions(n.version, seen) > 0);
}
