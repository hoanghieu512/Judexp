import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import QuickRateSheet from './QuickRateSheet';
import { applyEvents, emptyState } from '../domain/reduce';
import type { EntityRef, JudexpEvent } from '../domain/events';

function setup(kind: 'driver' | 'place' = 'driver', extra: Record<string, unknown> = {}) {
  const onSave = vi.fn<(e: JudexpEvent) => void>();
  render(<QuickRateSheet kind={kind} author="huynh" device="zflip4" onSave={onSave} {...extra} />);
  return { onSave };
}

const saveButton = () => screen.getByRole('button', { name: /lưu/i });

describe('QuickRateSheet, kind chips', () => {
  it('puts a 28dp icon on each kind chip and keeps the chip names', () => {
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={vi.fn()} />);
    for (const [name, kind] of [[/^xe$/i, 'driver'], [/^quán$/i, 'restaurant'], [/^món$/i, 'dish'], [/^địa điểm$/i, 'place']] as const) {
      const chip = screen.getByRole('button', { name });
      expect(chip.querySelector(`img[data-kind="${kind}"]`)).toHaveAttribute('width', '28');
    }
  });
});

describe('QuickRateSheet', () => {
  it('requires a verdict before saving', () => {
    setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    expect(saveButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    expect(saveButton()).toBeEnabled();
  });

  it('requires an entity before saving', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    expect(saveButton()).toBeDisabled();
  });

  it('writes an encounter event with the chosen verdict, tags and normalized key', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    fireEvent.click(screen.getByRole('button', { name: 'chạy ẩu' }));
    fireEvent.click(saveButton());

    expect(onSave).toHaveBeenCalledTimes(1);
    const event = onSave.mock.calls[0][0];
    expect(event.type).toBe('encounter');
    expect(event.verdict).toBe('bad');
    expect(event.tags).toEqual(['chạy ẩu']);
    expect(event.entityRef).toMatchObject({ kind: 'driver', key: '59H123456' });
    expect(event.source).toMatchObject({ kind: 'manual' });
    expect(event.author).toBe('huynh');
    expect(event.device).toBe('zflip4');
  });

  it('keeps a free-typed tag that is not in the vocabulary', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.change(screen.getByLabelText(/tag riêng/i), { target: { value: 'mũ bảo hiểm thơm' } });
    fireEvent.click(screen.getByRole('button', { name: /thêm tag/i }));
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].tags).toEqual(['mũ bảo hiểm thơm']);
  });

  it('toggles a tag off when tapped twice', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm ổn' }));
    fireEvent.click(screen.getByRole('button', { name: 'chạy ẩu' }));
    fireEvent.click(screen.getByRole('button', { name: 'chạy ẩu' }));
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].tags).toEqual([]);
  });

  it('attaches coordinates and their accuracy for a place', async () => {
    const getPosition = vi.fn().mockResolvedValue({ lat: 10.77, lng: 106.7, accuracy: 12 });
    const { onSave } = setup('place', { getPosition });
    fireEvent.change(screen.getByLabelText(/tên/i), { target: { value: 'Bún Bò Huế 14' } });
    fireEvent.click(screen.getByRole('button', { name: /toạ độ/i }));
    await screen.findByText(/đã lấy toạ độ/i);
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].context?.geo).toEqual({ lat: 10.77, lng: 106.7, accuracy: 12 });
  });
});

describe('QuickRateSheet, choosing what is being rated', () => {
  function open() {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={onSave} />);
    return { onSave };
  }

  it('names each verdict button by what it does and says which one is chosen', () => {
    open();
    const bad = screen.getByRole('button', { name: 'Chấm xấu' });
    expect(bad).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(bad);
    expect(bad).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^xe$/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('offers all four kinds, not drivers alone', () => {
    open();
    for (const label of [/^xe$/i, /^quán$/i, /^món$/i, /^địa điểm$/i]) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('switches the field label and the tag vocabulary with the kind', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /^quán$/i }));
    expect(screen.getByLabelText(/tên quán/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ship lâu' })).toBeInTheDocument();
  });

  it('writes a restaurant with its normalized key', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: /^quán$/i }));
    fireEvent.change(screen.getByLabelText(/tên quán/i), { target: { value: 'Quán Bún Bò Huế 14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));
    expect(onSave.mock.calls[0][0].entityRef).toMatchObject({ kind: 'restaurant', key: 'quán bun bo hue 14' });
  });

  // §6: a place keeps a generated key, so renaming it does not create a new one
  // and two places sharing a name do not collapse into one.
  it('gives a place a generated key and keeps the typed name as its label', () => {
    const { onSave } = open();
    fireEvent.click(screen.getByRole('button', { name: /^địa điểm$/i }));
    fireEvent.change(screen.getByLabelText(/tên địa điểm/i), { target: { value: 'Chỗ ngồi hóng gió' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.click(screen.getByRole('button', { name: /lưu/i }));
    const ref = onSave.mock.calls[0][0].entityRef!;
    expect(ref.kind).toBe('place');
    expect(ref.key).toMatch(/^place-[0-9a-f]{8,}/);
    expect(ref.label).toBe('Chỗ ngồi hóng gió');
  });
});

describe('QuickRateSheet, things already in the kho', () => {
  let seq = 0;
  function met(entityRef: EntityRef): JudexpEvent {
    seq += 1;
    return {
      schemaVersion: 1,
      eventId: `q${seq}`,
      type: 'encounter',
      author: 'huynh',
      device: 'zflip4',
      createdAt: '2026-10-10T12:00:00Z',
      visibility: 'private',
      entityRef,
      verdict: 'good',
    };
  }
  const merge = (fromKey: string, intoKey: string): JudexpEvent => ({
    ...met({ kind: 'restaurant', key: fromKey }),
    type: 'merge',
    entityRef: null,
    createdAt: '2026-10-11T12:00:00Z',
    fromKey,
    intoKey,
  });

  function open(kind: RegExp, ...events: JudexpEvent[]) {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={onSave} state={applyEvents(emptyState(), events)} />);
    fireEvent.click(screen.getByRole('button', { name: kind }));
    fireEvent.click(screen.getByRole('button', { name: 'Chấm xấu' }));
    return { onSave };
  }
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const savedRef = (onSave: ReturnType<typeof open>['onSave']) => onSave.mock.calls[0][0].entityRef;

  const park = met({ kind: 'place', key: 'place-0a1b2c3d', label: 'Công viên Tao Đàn' });

  it('asks which place is meant when the name is already taken, before anything can be saved', () => {
    open(/^địa điểm$/i, park);
    type(/tên địa điểm/i, 'cong vien tao dan');
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: /công viên tao đàn, 1 lần gặp/i })).toBeInTheDocument();
  });

  it('adds the meeting to the place that was picked', () => {
    const { onSave } = open(/^địa điểm$/i, park);
    type(/tên địa điểm/i, 'Công viên Tao Đàn');
    fireEvent.click(screen.getByRole('button', { name: /công viên tao đàn, 1 lần gặp/i }));
    fireEvent.click(saveButton());
    expect(savedRef(onSave)).toMatchObject({ kind: 'place', key: 'place-0a1b2c3d' });
  });

  it('still lets another place carry the same name', () => {
    const { onSave } = open(/^địa điểm$/i, park);
    type(/tên địa điểm/i, 'Công viên Tao Đàn');
    fireEvent.click(screen.getByRole('button', { name: /địa điểm khác/i }));
    fireEvent.click(saveButton());
    expect(savedRef(onSave)?.key).toMatch(/^place-[0-9a-f]{32}$/);
  });

  it('forgets the picked place once the name changes', () => {
    open(/^địa điểm$/i, park);
    type(/tên địa điểm/i, 'Công viên Tao Đàn');
    fireEvent.click(screen.getByRole('button', { name: /công viên tao đàn, 1 lần gặp/i }));
    type(/tên địa điểm/i, 'Công viên Gia Định');
    type(/tên địa điểm/i, 'Công viên Tao Đàn');
    expect(saveButton()).toBeDisabled();
  });

  it('asks nothing about a place with a new name', () => {
    open(/^địa điểm$/i, park);
    type(/tên địa điểm/i, 'Công viên Gia Định');
    expect(screen.queryByRole('button', { name: /địa điểm khác/i })).not.toBeInTheDocument();
    expect(saveButton()).toBeEnabled();
  });

  it('does not save a dish without its restaurant', () => {
    open(/^món$/i);
    type(/tên món/i, 'Phở bò');
    expect(saveButton()).toBeDisabled();
    type(/quán có món này/i, 'Phở Hòa');
    expect(saveButton()).toBeEnabled();
  });

  it('writes a dish under its restaurant, with the name of both', () => {
    const { onSave } = open(/^món$/i);
    type(/tên món/i, 'Phở bò');
    type(/quán có món này/i, 'Quán Ngon');
    fireEvent.click(saveButton());
    expect(savedRef(onSave)).toEqual({ kind: 'dish', key: 'quán ngon::pho bo', label: 'Phở bò', restaurantLabel: 'Quán Ngon' });
  });

  it('offers the restaurants already known and uses the key of the one picked', () => {
    const { onSave } = open(/^món$/i, met({ kind: 'restaurant', key: 'quán com tam ba ghi', label: 'Quán Cơm Tấm Ba Ghi' }));
    type(/tên món/i, 'Sườn bì chả');
    type(/quán có món này/i, 'ba ghi');
    fireEvent.click(screen.getByRole('button', { name: 'Quán Cơm Tấm Ba Ghi' }));
    expect(screen.getByLabelText(/quán có món này/i)).toHaveValue('Quán Cơm Tấm Ba Ghi');
    fireEvent.click(saveButton());
    expect(savedRef(onSave)?.key).toBe('quán com tam ba ghi::suon bi cha');
  });

  it('writes a dish under the restaurant as typed, and lets the merge move it', () => {
    const events = [
      met({ kind: 'restaurant', key: 'quán ngon', label: 'Quán Ngon' }),
      met({ kind: 'restaurant', key: 'nhà hàng ngon', label: 'Nhà hàng Ngon' }),
    ];
    const merged = merge('quán ngon', 'nhà hàng ngon');
    const { onSave } = open(/^món$/i, ...events, merged);
    type(/tên món/i, 'Phở bò');
    type(/quán có món này/i, 'Quán Ngon');
    fireEvent.click(saveButton());
    const saved = onSave.mock.calls[0][0];
    expect(saved.entityRef?.key).toBe('quán ngon::pho bo');
    const whileMerged = applyEvents(emptyState(), [...events, merged, saved]);
    expect(whileMerged.entities.has('nhà hàng ngon::pho bo')).toBe(true);
    const undone = applyEvents(emptyState(), [...events, saved]);
    expect(undone.entities.has('quán ngon::pho bo')).toBe(true);
  });

  const ngon = met({ kind: 'restaurant', key: 'quán ngon', label: 'Quán Ngon' });

  it('asks which restaurant is meant when only the generic prefix differs', () => {
    const { onSave } = open(/^món$/i, ngon);
    type(/tên món/i, 'Phở bò');
    type(/quán có món này/i, 'Ngon');
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText(/đã có quán tên gần như vậy/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quán Ngon' }));
    fireEvent.click(saveButton());
    expect(savedRef(onSave)).toMatchObject({ key: 'quán ngon::pho bo', restaurantLabel: 'Quán Ngon' });
  });

  it('still lets it be another restaurant', () => {
    const { onSave } = open(/^món$/i, ngon);
    type(/tên món/i, 'Phở bò');
    type(/quán có món này/i, 'Nhà hàng Ngon');
    fireEvent.click(screen.getByRole('button', { name: /quán khác/i }));
    fireEvent.click(saveButton());
    expect(savedRef(onSave)).toMatchObject({ key: 'nhà hàng ngon::pho bo', restaurantLabel: 'Nhà hàng Ngon' });
  });

  it('does not ask when the restaurant typed is already known, even by a merged name', () => {
    open(/^món$/i, ngon, met({ kind: 'restaurant', key: 'ngon', label: 'Ngon' }), merge('ngon', 'quán ngon'));
    type(/tên món/i, 'Phở bò');
    for (const name of ['Quán Ngon', 'Ngon']) {
      type(/quán có món này/i, name);
      expect(saveButton(), name).toBeEnabled();
    }
  });

  it('knows a restaurant that only has dishes', () => {
    const { onSave } = open(
      /^món$/i,
      met({ kind: 'dish', key: 'quán ngon::pho bo', label: 'Phở bò', restaurantLabel: 'Quán Ngon' }),
    );
    type(/tên món/i, 'Bún chả');
    type(/quán có món này/i, 'ngon');
    expect(saveButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quán Ngon' }));
    fireEvent.click(saveButton());
    expect(savedRef(onSave)?.key).toBe('quán ngon::bun cha');
  });
});
