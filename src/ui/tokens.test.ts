import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { entityColor } from '../domain/color';
import type { Entity } from '../domain/reduce';

// vitest runs from the project root.
const css = readFileSync('src/ui/ui.css', 'utf-8');

/**
 * jsdom does not apply stylesheets, so a component test can assert
 * data-color="red" and still ship a badge with no colour at all. This reads
 * the stylesheet and checks that every value the code can emit is a value
 * the stylesheet styles.
 */
describe('mark colours have a stylesheet rule', () => {
  const colours = ['green', 'yellow', 'red', 'grey'];
  const verdicts = ['good', 'ok', 'bad'];

  it.each(colours)('styles the entity colour %s', (colour) => {
    expect(css).toContain(`.jx-mark[data-color='${colour}']`);
  });

  it.each(verdicts)('styles the encounter verdict %s', (verdict) => {
    expect(css).toContain(`.jx-mark[data-color='${verdict}']`);
  });

  it('covers every colour entityColor can return', () => {
    const base: Entity = {
      key: 'k',
      kind: 'driver',
      labels: [],
      firstSeen: '2026-10-16T10:00:00Z',
      lastSeen: '2026-10-16T10:00:00Z',
      encounters: [],
    };
    const enc = (verdict: 'good' | 'ok' | 'bad' | null, day: number) => ({
      eventId: `e${day}`,
      verdict,
      tags: [],
      happenedAt: `2026-10-${String(day).padStart(2, '0')}T10:00:00Z`,
    });

    const cases: Entity[] = [
      base,
      { ...base, encounters: [enc('good', 1)] },
      { ...base, encounters: [enc('ok', 1)] },
      { ...base, encounters: [enc('bad', 1)] },
    ];
    for (const entity of cases) {
      expect(colours).toContain(entityColor(entity));
      expect(css).toContain(`.jx-mark[data-color='${entityColor(entity)}']`);
    }
  });
});

/**
 * Ionic pins ion-app to the viewport and hides its overflow, so a screen made
 * of plain divs has no scroll container at all: on a 720x720 phone the
 * settings screen simply stops at the bottom edge. jsdom does no layout, so
 * only the stylesheet can be checked here.
 */
describe('the app has somewhere to scroll', () => {
  it('gives the app shell a scrollable full-height container', () => {
    expect(css).toMatch(/\.jx-app\s*{[^}]*height:\s*100%/);
    expect(css).toMatch(/\.jx-app\s*{[^}]*overflow-y:\s*auto/);
  });

  it('lets that container fill the page', () => {
    expect(css).toMatch(/html,\s*body,\s*#root\s*{[^}]*height:\s*100%/);
  });
})

describe('navigation is thumb sized', () => {
  it('gives the nav buttons the touch target the tokens promise', () => {
    expect(css).toMatch(/\.jx-nav-item\s*{[^}]*min-height:\s*var\(--jx-touch-min\)/);
  });
});

/** The first rule for exactly this selector, as text. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[}\\s])${escaped}\\s*{([^}]*)}`).exec(css)?.[2] ?? '';
}

describe('Watercolor frame', () => {
  it('lets the washes show through the screen', () => {
    const app = rule('.jx-app');
    expect(app).toMatch(/radial-gradient/);
    for (const wash of ['peach', 'sky', 'mint']) expect(app).toContain(`var(--jx-wash-${wash})`);
    expect(rule('.jx-screen')).toMatch(/background:\s*transparent/);
    expect(rule('.jx-nav')).toMatch(/background:\s*transparent/);
  });

  it('does not uppercase section titles with CSS', () => {
    // Uppercase from CSS reaches the accessibility tree (e2e/README.md, Bẫy).
    expect(css).not.toMatch(/text-transform:\s*uppercase/);
  });

  it('takes no text from CSS', () => {
    expect(css).not.toMatch(/(^|[\s{;])content\s*:/);
  });

  it('keeps the code fields and plates mono', () => {
    expect(rule('.jx-search.jx-code')).toMatch(/font-family:\s*var\(--jx-font-mono\)/);
    expect(rule('.jx-plate')).toMatch(/font-family:\s*var\(--jx-font-mono\)/);
  });

  it('gives every verdict mark a shape with a border in its colour', () => {
    // Without a border the soft fill is all but invisible on a card (W15).
    expect(css).toMatch(/\.jx-mark\[data-color='good'\]\s*{[^}]*border:\s*2px solid var\(--jx-good\)/);
    expect(css).toMatch(/\.jx-mark\[data-color='ok'\]\s*{[^}]*border:\s*2px solid var\(--jx-ok\)/);
    expect(css).toMatch(/\.jx-mark\[data-color='unrated'\]\s*{[^}]*border:\s*2px dashed var\(--jx-unrated\)/);
  });

  it('never clips a mark, which would cut its border off', () => {
    expect(css).not.toMatch(/clip-path/);
  });

  it('marks the error banner without a thick side stripe', () => {
    expect(rule('.jx-problem')).not.toMatch(/border-left/);
    expect(rule('.jx-problem')).toMatch(/background:\s*var\(--jx-bad-soft\)/);
  });
});

describe('long names and tight rows', () => {
  it('breaks a name without spaces instead of letting it run out of its card', () => {
    expect(rule('.jx-screen')).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('keeps short button labels on one line', () => {
    expect(rule('.jx-nav-item')).toMatch(/white-space:\s*nowrap/);
    expect(rule('.jx-add-tag')).toMatch(/white-space:\s*nowrap/);
  });

  it('shows whether the save button can be used', () => {
    expect(rule('.jx-save')).toMatch(/background:\s*var\(--jx-accent\)/);
    expect(css).toMatch(/\.jx-save:disabled\s*{[^}]*border:[^;]*dashed/);
  });
});

describe('rows and wide screens', () => {
  it('lets the text of a row take the spare width and wrap', () => {
    expect(rule('.jx-row-text')).toMatch(/flex:\s*1/);
    expect(rule('.jx-row-text')).toMatch(/min-width:\s*0/);
  });

  it('keeps the menu, every screen and the error banner in one centred column', () => {
    for (const selector of ['.jx-screen', '.jx-nav']) {
      expect(rule(selector)).toMatch(/max-width:\s*var\(--jx-content-max\)/);
      expect(rule(selector)).toMatch(/margin:\s*0 auto/);
    }
    expect(rule('.jx-form')).toMatch(/margin:\s*0 auto/);
    expect(rule('.jx-problem')).toMatch(/var\(--jx-content-max\)/);
  });
});

describe('the rating form on a small phone', () => {
  it('makes tags that can be tapped taller than tags that are only read', () => {
    expect(css).toMatch(/button\.jx-tag\s*{[^}]*min-height:\s*var\(--jx-touch-tag\)/);
    expect(rule('.jx-tag')).not.toMatch(/min-height/);
    expect(readFileSync('src/ui/theme/tokens.css', 'utf-8')).toMatch(/--jx-touch-tag:\s*32px/);
  });

  it('pins the save button to the bottom and keeps a focused field clear of it', () => {
    expect(rule('.jx-save-bar')).toMatch(/position:\s*sticky/);
    expect(rule('.jx-app')).toMatch(/padding-bottom:\s*var\(--jx-space-6\)/);
    expect(rule('.jx-save-bar')).toMatch(/bottom:\s*calc\(-1 \* var\(--jx-space-6\)\)/);
    expect(css).toMatch(/\.jx-form \.jx-search\s*{[^}]*scroll-margin-bottom/);
  });
});
