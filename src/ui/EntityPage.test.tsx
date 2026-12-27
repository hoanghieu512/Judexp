import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import EntityPage from './EntityPage';
import { pairId } from '../domain/merge';
import { applyEvents, emptyState, type State } from '../domain/reduce';
import type { Geo, JudexpEvent, Verdict } from '../domain/events';

const NOW = new Date('2026-10-16T12:00:00Z');

let seq = 0;
function met(key: string, label: string, verdict: Verdict | null, over: Partial<JudexpEvent> = {}): JudexpEvent {
  seq += 1;
  return {
    schemaVersion: 1,
    eventId: `p${seq}`,
    type: 'encounter',
    author: 'huynh',
    device: 'zflip4',
    createdAt: '2026-10-10T12:00:00Z',
    visibility: 'private',
    entityRef: { kind: 'restaurant', key, label },
    verdict,
    tags: [],
    ...over,
  };
}

function stateWith(...events: JudexpEvent[]): State {
  return applyEvents(emptyState(), events);
}

const near: Geo = { lat: 10.7769, lng: 106.7009, accuracy: 10 };
const alsoNear: Geo = { lat: 10.7777, lng: 106.7009, accuracy: 10 };

function show(state: State, key: string) {
  const onSave = vi.fn<(e: JudexpEvent) => void>();
  render(<EntityPage state={state} entityKey={key} now={NOW} author="huynh" device="zflip4" onSave={onSave} />);
  return { onSave };
}

describe('EntityPage, kind icon', () => {
  it('opens like a list row: the kind icon first, the mark last', () => {
    show(stateWith(met('bun bo hue 14', 'Bún Bò Huế 14', 'good')), 'bun bo hue 14');
    const head = document.querySelector('.jx-screen > .jx-row') as HTMLElement;
    const [picture, text] = [...head.children];
    expect(head.lastElementChild).toHaveClass('jx-mark');
    expect(text).toHaveClass('jx-row-text');
    expect(picture).toHaveAttribute('data-kind', 'restaurant');
    expect(picture).toHaveAttribute('width', '40');
  });
});

describe('EntityPage', () => {
  it('lists encounters newest first with verdict and tags', () => {
    const state = stateWith(
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { createdAt: '2026-10-01T12:00:00Z', tags: ['ngon'] }),
      met('bun bo hue 14', 'Bún Bò Huế 14', 'bad', { createdAt: '2026-10-14T12:00:00Z', tags: ['nguội'] }),
    );
    show(state, 'bun bo hue 14');
    const rows = screen.getAllByTestId('encounter');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('data-verdict', 'bad');
    expect(within(rows[0]).getByText('nguội')).toBeInTheDocument();
    expect(rows[1]).toHaveAttribute('data-verdict', 'good');
  });

  it('lists encounters newest first by instant, even when offsets differ', () => {
    const state = stateWith(
      // 10:00+07:00 is 03:00Z, two hours before the good visit.
      met('bun bo hue 14', 'Bún Bò Huế 14', 'bad', { createdAt: '2026-10-14T10:00:00+07:00' }),
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { createdAt: '2026-10-14T05:00:00Z' }),
    );
    show(state, 'bun bo hue 14');
    const rows = screen.getAllByTestId('encounter');
    expect(rows.map((r) => r.dataset.verdict)).toEqual(['good', 'bad']);
  });

  it('says nothing about names when the title is the only one', () => {
    show(stateWith(met('pho ly', 'Phở Lý', 'good')), 'pho ly');
    expect(screen.queryByText(/từng thấy tên/i)).not.toBeInTheDocument();
  });

  it('leaves the title out of the other names', () => {
    const state = stateWith(met('pho ly', 'Phở Lý', 'good'), met('pho ly', 'PHỞ LÝ', 'good', { createdAt: '2026-10-14T12:00:00Z' }));
    show(state, 'pho ly');
    expect(screen.getByTestId('labels').textContent?.trim()).toBe('Từng thấy tên: PHỞ LÝ');
  });

  it('does not count the plate itself as a name of the driver', () => {
    const driver = (label: string) => met('59H123456', label, 'good', { entityRef: { kind: 'driver', key: '59H123456', label } });
    show(stateWith(driver('59H1-234.56'), driver('Nguyễn Văn Tâm')), '59H123456');
    expect(screen.getByTestId('labels').textContent?.trim()).toBe('Từng thấy tên: Nguyễn Văn Tâm');
  });

  it('lists every label the entity has ever had', () => {
    const state = stateWith(
      met('bun bo hue 14', 'Bún Bò Cô Ba', 'good'),
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { createdAt: '2026-10-14T12:00:00Z' }),
    );
    show(state, 'bun bo hue 14');
    expect(screen.getByTestId('entity-title')).toHaveTextContent('Bún Bò Huế 14');
    expect(screen.getByTestId('labels')).toHaveTextContent('Bún Bò Cô Ba');
  });

  it('asks about a nearby similar place and writes nothing on its own', () => {
    const state = stateWith(
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { context: { geo: near } }),
      met('bun bo 14', 'Bún Bò 14', 'good', { context: { geo: alsoNear } }),
    );
    const { onSave } = show(state, 'bun bo hue 14');
    expect(screen.getByText(/có phải cùng một quán/i)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('writes a merge event only after the user confirms', () => {
    const state = stateWith(
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { context: { geo: near } }),
      met('bun bo 14', 'Bún Bò 14', 'good', { context: { geo: alsoNear } }),
    );
    const { onSave } = show(state, 'bun bo hue 14');
    fireEvent.click(screen.getByRole('button', { name: /đúng, gộp/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const event = onSave.mock.calls[0][0];
    expect(event.type).toBe('merge');
    expect(event.fromKey).toBe('bun bo 14');
    expect(event.intoKey).toBe('bun bo hue 14');
  });

  it('warns that it cannot tell whether a name-only match is the same place', () => {
    const state = stateWith(
      met('bun bo hue 14', 'Bún Bò Huế 14', 'good', { context: { geo: near } }),
      met('bun bo 14', 'Bún Bò 14', 'good'),
    );
    show(state, 'bun bo hue 14');
    expect(screen.getByText(/chưa biết có cùng chỗ/i)).toBeInTheDocument();
  });

  it('says nothing about merging when there is no candidate', () => {
    const state = stateWith(met('bun bo hue 14', 'Bún Bò Huế 14', 'good'));
    show(state, 'bun bo hue 14');
    expect(screen.queryByText(/có phải cùng một quán/i)).not.toBeInTheDocument();
  });
});

describe('EntityPage, correcting what is already written', () => {
  it('re-rates an encounter by writing an amend, never by editing the old file', () => {
    const e = met('bun bo hue 14', 'Bún Bò Huế 14', 'good');
    const { onSave } = show(stateWith(e), 'bun bo hue 14');
    fireEvent.click(screen.getAllByTestId('encounter')[0]);
    click('Chấm xấu');
    expect(onSave).not.toHaveBeenCalled();
    click('Lưu');
    const event = onSave.mock.calls[0][0];
    expect(event.type).toBe('amend');
    expect(event.targetEventId).toBe(e.eventId);
    expect(event.verdict).toBe('bad');
    expect(event).not.toHaveProperty('tags');
    expect(event).not.toHaveProperty('note');
  });

  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const rated = () => met('bun bo hue 14', 'Bún Bò Huế 14', 'bad', { tags: ['mặn', 'ít bún'], note: 'đợi 40 phút' });

  it('corrects the tags and the note along with the verdict', () => {
    const e = rated();
    const { onSave } = show(stateWith(e), 'bun bo hue 14');
    fireEvent.click(screen.getByTestId('encounter'));
    expect(screen.getByRole('button', { name: 'Chấm xấu' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/ghi chú/i)).toHaveValue('đợi 40 phút');
    click('Chấm tốt');
    click('mặn');
    click('ít bún');
    click('ngon');
    type(/tag riêng/i, 'nước trong');
    type(/ghi chú/i, '');
    click('Lưu');
    const saved = onSave.mock.calls[0][0];
    expect(saved).toMatchObject({ verdict: 'good', tags: ['ngon', 'nước trong'], note: '' });
    const [after] = applyEvents(emptyState(), [e, saved]).entities.get('bun bo hue 14')!.encounters;
    expect(after).toMatchObject({ verdict: 'good', tags: ['ngon', 'nước trong'], note: '' });
  });

  it('has nothing to save until something differs', () => {
    show(stateWith(rated()), 'bun bo hue 14');
    fireEvent.click(screen.getByTestId('encounter'));
    const save = screen.getByRole('button', { name: 'Lưu' });
    expect(save).toBeDisabled();
    click('ngon');
    expect(save).toBeEnabled();
    click('ngon');
    expect(save).toBeDisabled();
    click('Thôi');
    expect(screen.queryByLabelText(/ghi chú/i)).not.toBeInTheDocument();
  });

  it('adds tags to a meeting that was never rated without rating it', () => {
    const { onSave } = show(stateWith(met('bun bo hue 14', 'Bún Bò Huế 14', null)), 'bun bo hue 14');
    fireEvent.click(screen.getByTestId('encounter'));
    click('ngon');
    click('Lưu');
    expect(onSave.mock.calls[0][0]).toMatchObject({ type: 'amend', tags: ['ngon'] });
    expect(onSave.mock.calls[0][0]).not.toHaveProperty('verdict');
  });

  it('deletes a meeting only after asking, and says when the record goes with it', () => {
    const first = rated();
    const { onSave } = show(stateWith(first), 'bun bo hue 14');
    fireEvent.click(screen.getByTestId('encounter'));
    click('Xóa lần gặp này');
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/lần gặp duy nhất/i)).toBeInTheDocument();
    click('Xóa');
    const event = onSave.mock.calls[0][0];
    expect(event).toMatchObject({ type: 'tombstone', targetEventId: first.eventId, entityRef: null });
    expect(event.verdict).toBeUndefined();
  });

  it('does not speak of losing the record while other meetings remain', () => {
    show(stateWith(rated(), met('bun bo hue 14', 'Bún Bò Huế 14', 'good')), 'bun bo hue 14');
    fireEvent.click(screen.getAllByTestId('encounter')[0]);
    click('Xóa lần gặp này');
    expect(screen.getByText(/không lấy lại được/i)).toBeInTheDocument();
    expect(screen.queryByText(/lần gặp duy nhất/i)).not.toBeInTheDocument();
  });

  it('offers to undo a merge and writes a tombstone on the merge event', () => {
    const a = met('bun bo hue 14', 'Bún Bò Huế 14', 'good');
    const b = met('bun bo 14', 'Bún Bò 14', 'good');
    const merge: JudexpEvent = {
      ...met('bun bo 14', 'Bún Bò 14', null),
      type: 'merge',
      fromKey: 'bun bo 14',
      intoKey: 'bun bo hue 14',
      createdAt: '2026-10-15T12:00:00Z',
    };
    const { onSave } = show(stateWith(a, b, merge), 'bun bo 14');
    fireEvent.click(screen.getByRole('button', { name: /gỡ gộp/i }));
    const event = onSave.mock.calls[0][0];
    expect(event.type).toBe('tombstone');
    expect(event.targetEventId).toBe(merge.eventId);
  });

  it('does not offer to undo a merge on an entity that was never merged', () => {
    show(stateWith(met('bun bo hue 14', 'Bún Bò Huế 14', 'good')), 'bun bo hue 14');
    expect(screen.queryByRole('button', { name: /gỡ gộp/i })).not.toBeInTheDocument();
  });
});

describe('EntityPage, "Không phải"', () => {
  const state = stateWith(met('bun bo hue 14', 'Bún Bò Huế 14', 'good'), met('bun bo 14', 'Bún Bò 14', 'good'));
  const page = (notSame: string[], onNotSame = vi.fn()) => {
    render(
      <EntityPage state={state} entityKey="bun bo hue 14" now={NOW} author="huynh" device="zflip4" onSave={vi.fn()} notSame={notSame} onNotSame={onNotSame} />,
    );
    return onNotSame;
  };

  it('reports the pair, so the answer can be kept', () => {
    const onNotSame = page([]);
    fireEvent.click(screen.getByRole('button', { name: /không phải/i }));
    expect(onNotSame).toHaveBeenCalledWith(pairId('bun bo 14', 'bun bo hue 14'));
  });

  it('does not ask again about a pair already answered', () => {
    page([pairId('bun bo 14', 'bun bo hue 14')]);
    expect(screen.queryByText(/có phải cùng một quán/i)).not.toBeInTheDocument();
  });
});

describe('EntityPage, the head', () => {
  const head = () => screen.getByTestId('entity-title');

  it('is titled by name, not by key', () => {
    show(stateWith(met('pho hoa pasteur', 'Phở Hòa Pasteur', 'good')), 'pho hoa pasteur');
    expect(head()).toHaveTextContent('Phở Hòa Pasteur');
  });

  it('says where a dish is eaten', () => {
    const entityRef = { kind: 'dish' as const, key: 'quán ngon::pho bo', label: 'Phở bò', restaurantLabel: 'Quán Ngon' };
    show(stateWith(met(entityRef.key, 'Phở bò', 'good', { entityRef })), entityRef.key);
    expect(head()).toHaveTextContent('Phở bò');
    expect(screen.getByTestId('labels')).toHaveTextContent('ở Quán Ngon');
  });

  it('keeps the plate as the title of a driver', () => {
    const entityRef = { kind: 'driver' as const, key: '59H123456', label: 'Nguyễn Văn Tâm' };
    show(stateWith(met('59H123456', 'Nguyễn Văn Tâm', 'good', { entityRef })), '59H123456');
    expect(head()).toHaveTextContent('59H123456');
  });

  it('names the restaurant it was merged into', () => {
    const merge = met('', '', null, { type: 'merge', fromKey: 'ngon', intoKey: 'quán ngon', entityRef: null, verdict: undefined });
    show(stateWith(met('ngon', 'Ngon', 'good'), met('quán ngon', 'Quán Ngon', 'good'), merge), 'ngon');
    expect(screen.getByText('Đã gộp vào Quán Ngon.')).toBeInTheDocument();
  });

  it('has a way back', () => {
    const onBack = vi.fn();
    const state = stateWith(met('pho hoa', 'Phở Hòa', 'good'));
    render(<EntityPage state={state} entityKey="pho hoa" now={NOW} author="huynh" device="zflip4" onSave={vi.fn()} onBack={onBack} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
