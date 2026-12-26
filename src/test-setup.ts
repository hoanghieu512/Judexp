import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Explicit imports mean vitest globals are off, so auto-cleanup never
// registers itself. Without this every render stacks onto the previous
// test's DOM and queries start finding two of everything.
afterEach(cleanup);

document.elementFromPoint ??= () => null;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event('close'));
};
