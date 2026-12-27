import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import QuickRateSheet from './QuickRateSheet';
import { draftAfterLookup, newDraft } from './rateDraft';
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

describe('QuickRateSheet, a name typed as a plate', () => {
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('does not save it, and moves it to a restaurant in one tap', () => {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={onSave} />);
    type(/biển số/i, 'Phở Cồ Huế');
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText(/không giống biển số/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Đây là quán' }));
    expect(screen.getByLabelText(/tên quán/i)).toHaveValue('Phở Cồ Huế');
    expect(screen.queryByText(/không giống biển số/i)).toBeNull();
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].entityRef).toMatchObject({ kind: 'restaurant', key: 'pho co hue' });
  });

  it('says nothing while a plate is being typed, but waits for enough of it', () => {
    setup();
    type(/biển số/i, '5');
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(screen.queryByText(/không giống biển số/i)).toBeNull();
    expect(saveButton()).toBeDisabled();
  });
});

describe('QuickRateSheet, what is still missing', () => {
  const missing = () => screen.queryByTestId('missing')?.textContent ?? null;

  it('says it next to the save button until everything is there', () => {
    setup();
    expect(missing()).toBe('Còn thiếu: biển số, Tốt, Ổn hay Xấu.');
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(missing()).toBe('Còn thiếu: biển số.');
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    expect(missing()).toBeNull();
  });

  it('names the restaurant of a dish', () => {
    render(<QuickRateSheet kind="dish" author="huynh" device="zflip4" onSave={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/tên món/i), { target: { value: 'Phở bò' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(missing()).toBe('Còn thiếu: quán có món này.');
  });
});

describe('QuickRateSheet, own tags', () => {
  const ownTag = (value: string) => fireEvent.change(screen.getByLabelText(/tag riêng/i), { target: { value } });

  it('shows a tag once added, and drops it again on a tap', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    for (const tag of ['xe thơm', 'nhạc hay']) {
      ownTag(tag);
      fireEvent.click(screen.getByRole('button', { name: 'Thêm tag' }));
    }
    expect(screen.getByRole('button', { name: 'xe thơm' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'xe thơm' }));
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].tags).toEqual(['nhạc hay']);
  });

  it('keeps both tags when two taps land before the form is drawn again', () => {
    setup();
    act(() => {
      screen.getByRole('button', { name: 'đúng đường' }).click();
      screen.getByRole('button', { name: 'chạy ẩu' }).click();
    });
    expect(screen.getByRole('button', { name: 'đúng đường' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'chạy ẩu' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves a tag typed but not added yet', () => {
    const { onSave } = setup();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    ownTag(' tài xế vui ');
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].tags).toEqual(['tài xế vui']);
  });
});

describe('QuickRateSheet, two places with one name', () => {
  it('tells them apart by colour, last meeting and tags', () => {
    const place = (key: string, createdAt: string, verdict: 'good' | 'bad', tags: string[]): JudexpEvent => ({
      schemaVersion: 1,
      eventId: key,
      type: 'encounter',
      author: 'huynh',
      device: 'zflip4',
      createdAt,
      visibility: 'private',
      entityRef: { kind: 'place', key, label: 'Công viên Hoa' },
      verdict,
      tags,
    });
    const state = applyEvents(emptyState(), [
      place('place-1', '2026-10-16T10:00:00Z', 'good', []),
      place('place-2', '2026-10-15T10:00:00Z', 'bad', ['ồn']),
    ]);
    setup('place', { state, now: new Date('2026-10-16T12:00:00Z') });
    fireEvent.change(screen.getByLabelText(/tên địa điểm/i), { target: { value: 'Công viên Hoa' } });
    expect(screen.getByRole('button', { name: 'Công viên Hoa, 1 lần gặp, tốt, hôm nay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Công viên Hoa, 1 lần gặp, xấu, hôm qua, ồn' })).toBeInTheDocument();
  });
});

describe('QuickRateSheet, a kept draft', () => {
  it('forgets a picked place that this kho does not have', () => {
    const known: JudexpEvent = {
      schemaVersion: 1,
      eventId: 'here',
      type: 'encounter',
      author: 'huynh',
      device: 'zflip4',
      createdAt: '2026-10-16T10:00:00Z',
      visibility: 'private',
      entityRef: { kind: 'place', key: 'place-here', label: 'Công viên Hoa' },
      verdict: 'good',
      tags: [],
    };
    const draft = { ...newDraft('place'), raw: 'Công viên Hoa', pickedPlace: 'place-elsewhere', verdict: 'good' as const };
    setup('place', { state: applyEvents(emptyState(), [known]), draft });
    expect(saveButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Địa điểm khác, trùng tên' }));
    expect(saveButton()).toBeEnabled();
  });

  it('cannot be changed while it is being saved', () => {
    setup('driver', { saving: true, draft: { ...newDraft(), raw: '59H1-234.56', verdict: 'good' as const } });
    expect(saveButton()).toBeDisabled();
    expect(screen.getByLabelText(/biển số/i)).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Chấm xấu' })).toBeDisabled();
    expect(screen.getByText('Đang lưu...')).toBeInTheDocument();
  });
});

describe('QuickRateSheet, emoji-only names', () => {
  it('does not take an emoji with a hidden character as a name', () => {
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quán' }));
    fireEvent.change(screen.getByLabelText(/tên quán/i), { target: { value: '\u{1F355}\u2744\uFE0F' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(saveButton()).toBeDisabled();
    expect(screen.getByTestId('missing')).toHaveTextContent('Còn thiếu: tên quán.');
  });
});

describe('QuickRateSheet, tags when the kind changes', () => {
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const open = () => {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={onSave} />);
    return onSave;
  };
  const addOwn = (tag: string) => {
    fireEvent.change(screen.getByLabelText(/tag riêng/i), { target: { value: tag } });
    click('Thêm tag');
  };

  it('keeps an own tag after "Đây là quán" and leaves the driver tags behind', () => {
    const onSave = open();
    fireEvent.change(screen.getByLabelText(/biển số/i), { target: { value: 'Cà phê Mộc' } });
    click('chạy êm');
    addOwn('ít đường');
    click('Chấm tốt');
    click('Đây là quán');
    expect(screen.getByRole('button', { name: 'ít đường' })).toHaveAttribute('aria-pressed', 'true');
    click('Lưu');
    expect(onSave.mock.calls[0][0].tags).toEqual(['ít đường']);
  });

  it('has the tags of a kind still chosen when coming back to it', () => {
    open();
    click('chạy êm');
    click('Quán');
    expect(screen.queryByRole('button', { name: 'chạy êm' })).not.toBeInTheDocument();
    click('Xe');
    expect(screen.getByRole('button', { name: 'chạy êm' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps an own tag that another kind has in its list, and forgets one taken off', () => {
    open();
    addOwn('nhanh');
    addOwn('vui');
    click('Quán');
    click('vui');
    click('Xe');
    expect(screen.getByRole('button', { name: 'nhanh' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: 'vui' })).not.toBeInTheDocument();
  });
});

describe('QuickRateSheet, another plate looked up over an unfinished rating', () => {
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const unfinished = { ...newDraft('driver'), raw: '51F-777.77', verdict: 'bad' as const, note: 'quên trả tiền thừa' };

  it('blocks saving until one of the two is chosen', () => {
    const { onSave } = setup('driver', { draft: draftAfterLookup(unfinished, '60B-999.99') });
    expect(screen.getByText('Đang chấm dở 51F-777.77.')).toBeInTheDocument();
    expect(screen.getByText('Vừa tra 60B-999.99.')).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByTestId('missing')).toHaveTextContent('chọn chấm xe nào');
    click('Giữ bản đang dở');
    click('Lưu');
    expect(onSave.mock.calls[0][0].entityRef?.key).toBe('51F77777');
  });

  it('starts over with the plate looked up', () => {
    setup('driver', { draft: draftAfterLookup(unfinished, '60B-999.99') });
    click('Chấm xe vừa tra');
    expect(screen.getByLabelText(/biển số/i)).toHaveValue('60B-999.99');
    expect(screen.getByLabelText(/ghi chú/i)).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Chấm xấu' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/đang chấm dở/i)).not.toBeInTheDocument();
  });

  it('does not ask about the same plate written another way, or about words', () => {
    for (const query of ['51f77777', 'phở', '']) {
      expect(draftAfterLookup(unfinished, query).lookedUp, query).toBe('');
    }
  });

  it('keeps asking when the form is reopened without looking anything else up', () => {
    const asking = draftAfterLookup(unfinished, '60B-999.99');
    expect(draftAfterLookup(asking, '').lookedUp).toBe('60B-999.99');
    expect(draftAfterLookup(asking, '51F-777.77').lookedUp).toBe('');
  });
});

describe('QuickRateSheet, dropping a draft', () => {
  it('offers it only once something is typed, and asks first', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Xóa nháp' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/ghi chú/i), { target: { value: 'xe thơm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xóa nháp' }));
    expect(screen.getByLabelText(/ghi chú/i)).toHaveValue('xe thơm');
    fireEvent.click(screen.getByRole('button', { name: 'Xóa hết' }));
    expect(screen.getByLabelText(/ghi chú/i)).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Xóa nháp' })).not.toBeInTheDocument();
  });
});

describe('QuickRateSheet, places that look the same', () => {
  const place = (key: string, createdAt: string, note?: string): JudexpEvent => ({
    schemaVersion: 1,
    eventId: key,
    type: 'encounter',
    author: 'huynh',
    device: 'zflip4',
    createdAt,
    visibility: 'private',
    entityRef: { kind: 'place', key, label: 'Công viên Hoa' },
    verdict: 'good',
    tags: [],
    note,
  });
  const choices = (events: JudexpEvent[]) => {
    setup('place', { state: applyEvents(emptyState(), events), now: new Date('2026-10-16T12:00:00Z') });
    fireEvent.change(screen.getByLabelText(/tên địa điểm/i), { target: { value: 'Công viên Hoa' } });
    return screen.getAllByRole('button', { name: /^Công viên Hoa/ }).map((button) => button.textContent);
  };

  it('are told apart by the latest note, cut short', () => {
    const [first, second] = choices([
      place('place-1', '2026-10-16T10:00:00Z', 'cái ở Thủ Đức'),
      place('place-2', '2026-10-16T10:00:00Z', 'x'.repeat(80)),
    ]);
    expect(first).toBe('Công viên Hoa, 1 lần gặp, tốt, hôm nay, "cái ở Thủ Đức"');
    expect(second).toBe(`Công viên Hoa, 1 lần gặp, tốt, hôm nay, "${'x'.repeat(40)}..."`);
  });

  it('fall back to the time of the last meeting, down to the second', () => {
    const labels = choices([place('place-1', '2026-10-16T10:00:05Z'), place('place-2', '2026-10-16T10:00:40Z')]);
    expect(labels[0]).toMatch(/hôm nay, lúc \d\d:00:05$/);
    expect(labels[1]).toMatch(/hôm nay, lúc \d\d:00:40$/);
  });
});

describe('QuickRateSheet, a dish at a restaurant that only looks known', () => {
  const pasteur: JudexpEvent = {
    schemaVersion: 1,
    eventId: 'pasteur',
    type: 'encounter',
    author: 'huynh',
    device: 'zflip4',
    createdAt: '2026-10-16T10:00:00Z',
    visibility: 'private',
    entityRef: { kind: 'restaurant', key: 'pho hoa pasteur', label: 'Phở Hòa Pasteur' },
    verdict: 'good',
    tags: [],
  };
  const open = (restaurant: string) => {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet kind="dish" author="huynh" device="zflip4" onSave={onSave} state={applyEvents(emptyState(), [pasteur])} />);
    fireEvent.change(screen.getByLabelText(/tên món/i), { target: { value: 'Phở bò' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    fireEvent.change(screen.getByLabelText(/quán có món này/i), { target: { value: restaurant } });
    return onSave;
  };

  it('asks before making a new restaurant', () => {
    const onSave = open('Phở Hòa');
    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Phở Hòa Pasteur' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quán khác' }));
    expect(screen.getByRole('button', { name: 'Quán khác' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].entityRef?.key).toBe('pho hoa::pho bo');
  });

  it('does not ask about one typed in full, or one unlike any other', () => {
    open('Phở Hòa Pasteur');
    expect(saveButton()).toBeEnabled();
    fireEvent.change(screen.getByLabelText(/quán có món này/i), { target: { value: 'Bún Chả Obama' } });
    expect(saveButton()).toBeEnabled();
  });
});

describe('QuickRateSheet, a plate typed as a name', () => {
  it('does not save it, and moves it to a car in one tap', () => {
    const onSave = vi.fn<(e: JudexpEvent) => void>();
    render(<QuickRateSheet author="huynh" device="zflip4" onSave={onSave} draft={newDraft('restaurant')} />);
    fireEvent.change(screen.getByLabelText(/tên quán/i), { target: { value: '59H1-234.56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chấm tốt' }));
    expect(saveButton()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Đây là xe' }));
    fireEvent.click(saveButton());
    expect(onSave.mock.calls[0][0].entityRef).toMatchObject({ kind: 'driver', key: '59H123456' });
  });
});

describe('QuickRateSheet, the pinned bar', () => {
  it('holds what is missing and the save button, and nothing that deletes', () => {
    setup();
    fireEvent.change(screen.getByLabelText(/ghi chú/i), { target: { value: 'xe thơm' } });
    const bar = document.querySelector('.jx-save-bar') as HTMLElement;
    expect(bar).toContainElement(saveButton());
    expect(bar).toContainElement(screen.getByTestId('missing'));
    expect(bar).not.toContainElement(screen.getByRole('button', { name: 'Xóa nháp' }));
  });
});
