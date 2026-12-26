import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { blockStraySecondTaps } from './strayTap';

let stop: () => void;
const tapped = vi.fn<(name: string) => void>();

beforeEach(() => {
  document.body.innerHTML = '<button id="a"><span id="in-a">A</span></button><button id="b">B</button><p id="text">x</p>';
  for (const id of ['a', 'b']) document.getElementById(id)!.addEventListener('click', () => tapped(id));
  stop = blockStraySecondTaps(document);
});

afterEach(() => {
  stop();
  tapped.mockReset();
  document.body.innerHTML = '';
});

function tap(id: string, timeStamp: number, clientX = 100, detail = 1) {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY: 100, detail });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  fireEvent(document.getElementById(id)!, event);
}

const names = () => tapped.mock.calls.map(([name]) => name);

describe('blockStraySecondTaps', () => {
  it('drops the second tap when another control slid under the finger', () => {
    tap('a', 1000);
    tap('b', 1200);
    tap('b', 1400);
    expect(names()).toEqual(['a']);
  });

  it('lets a double tap on one control through, whichever part of it was hit', () => {
    tap('a', 1000);
    tap('in-a', 1200);
    expect(names()).toEqual(['a', 'a']);
  });

  it('lets through a tap elsewhere, or a later one', () => {
    tap('a', 1000, 100);
    tap('b', 1200, 200);
    tap('a', 2000, 200);
    expect(names()).toEqual(['a', 'b', 'a']);
  });

  it('leaves keyboard and screen reader clicks alone', () => {
    tap('a', 1000, 0, 0);
    tap('b', 1010, 0, 0);
    expect(names()).toEqual(['a', 'b']);
  });

  it('does not count a tap on plain text', () => {
    tap('text', 1000);
    tap('b', 1200);
    expect(names()).toEqual(['b']);
  });

  it('lets a quick tap on a neighbour through while the first control is still in its place', () => {
    const place = vi.spyOn(document, 'elementFromPoint').mockImplementation((x) => document.getElementById(x < 110 ? 'in-a' : 'b'));
    tap('a', 1000, 100);
    tap('b', 1200, 120);
    expect(names()).toEqual(['a', 'b']);
    place.mockRestore();
  });

  it('drops the second tap when something opened over the first control', () => {
    const place = vi.spyOn(document, 'elementFromPoint').mockImplementation(() => document.getElementById('b'));
    tap('a', 1000);
    tap('b', 1200);
    expect(names()).toEqual(['a']);
    place.mockRestore();
  });
});
