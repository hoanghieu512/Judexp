import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import EntityRow from './EntityRow';
import type { Entity } from '../domain/reduce';

const NOW = new Date('2026-10-18T13:20:00Z');
const restaurant: Entity = {
  key: 'quán bún bò',
  kind: 'restaurant',
  labels: ['Quán Bún Bò'],
  firstSeen: '2026-10-17T10:00:00Z',
  lastSeen: '2026-10-17T10:00:00Z',
  encounters: [{ eventId: 'e1', verdict: 'good', tags: ['ngon'], happenedAt: '2026-10-17T10:00:00Z' }],
};

describe('EntityRow', () => {
  it('leads with a 40dp kind icon and ends with the verdict mark', () => {
    render(<EntityRow entity={restaurant} now={NOW} />);
    const row = screen.getByRole('button');
    expect(row.firstElementChild).toHaveAttribute('data-kind', 'restaurant');
    expect(row.firstElementChild).toHaveAttribute('width', '40');
    expect(row.lastElementChild).toHaveClass('jx-mark');
    expect(row.lastElementChild).toHaveAttribute('data-color', 'green');
  });

  it('gives the text all the room between them, so the marks line up', () => {
    render(<EntityRow entity={restaurant} now={NOW} />);
    const text = screen.getByRole('button').children[1];
    expect(text).toHaveClass('jx-row-text');
    expect(text).toHaveTextContent('Quán Bún Bò');
    expect(text).toHaveTextContent('ngon');
  });

  it('is still announced with the name first, then the colour', () => {
    render(<EntityRow entity={restaurant} now={NOW} />);
    expect(screen.getByRole('button', { name: /^Mở Quán Bún Bò, tốt, 1 lần gặp/i })).toBeInTheDocument();
  });
});
