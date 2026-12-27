import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PinGate from './PinGate';

describe('PinGate', () => {
  it('lets everything through when no pin is set', () => {
    render(
      <PinGate pin={null}>
        <p>kho</p>
      </PinGate>,
    );
    expect(screen.getByText('kho')).toBeInTheDocument();
  });

  it('asks for the pin and hides the app until it matches', () => {
    render(
      <PinGate pin="1234">
        <p>kho</p>
      </PinGate>,
    );
    expect(screen.queryByText('kho')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/pin/i), { target: { value: '9999' } });
    expect(screen.queryByText('kho')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/pin/i), { target: { value: '1234' } });
    expect(screen.getByText('kho')).toBeInTheDocument();
  });

  it('says plainly that the pin does not encrypt anything', () => {
    render(
      <PinGate pin="1234">
        <p>kho</p>
      </PinGate>,
    );
    expect(screen.getByText(/không mã hoá/i)).toBeInTheDocument();
  });
});

describe('PinGate, a wrong pin', () => {
  const open = () => {
    render(
      <PinGate pin="1234">
        <p>kho</p>
      </PinGate>,
    );
    return screen.getByLabelText(/^pin$/i);
  };
  const type = (value: string) => fireEvent.change(screen.getByLabelText(/^pin$/i), { target: { value } });

  it('is called wrong once it is as long as the real one, not while it is being typed', () => {
    open();
    type('111');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    type('1111');
    expect(screen.getByRole('alert')).toHaveTextContent('PIN chưa đúng');
    type('111');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('is called wrong on Enter, unless nothing was typed', () => {
    const box = open();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    type('12');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('alert')).toHaveTextContent('PIN chưa đúng');
    type('123');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('PinGate, a pin set while the app is open', () => {
  it('does not lock the person who just set or changed it out', () => {
    const { rerender } = render(<PinGate pin={null}>kho</PinGate>);
    rerender(<PinGate pin="1234">kho</PinGate>);
    expect(screen.getByText('kho')).toBeInTheDocument();
  });

  it('stays open when the pin is changed after unlocking', () => {
    const { rerender } = render(<PinGate pin="1234">kho</PinGate>);
    fireEvent.change(screen.getByLabelText(/^pin$/i), { target: { value: '1234' } });
    rerender(<PinGate pin="5678">kho</PinGate>);
    expect(screen.getByText('kho')).toBeInTheDocument();
  });
});
