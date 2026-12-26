const DOUBLE_TAP_MS = 500;
const SAME_SPOT_PX = 30;

interface Tap {
  control: Element;
  at: number;
  x: number;
  y: number;
}

export function blockStraySecondTaps(root: Document): () => void {
  let last: Tap | null = null;

  const isStillInPlace = (tap: Tap) => {
    const onTop = root.elementFromPoint(tap.x, tap.y);
    return onTop !== null && tap.control.contains(onTop);
  };

  const onClick = (event: MouseEvent) => {
    if (event.detail === 0) return;
    const control = event.target instanceof Element ? event.target.closest('button, a, input, select, textarea') : null;
    if (!control) return;
    const tap: Tap = { control, at: event.timeStamp, x: event.clientX, y: event.clientY };
    const isSecondTap =
      last !== null &&
      tap.at - last.at < DOUBLE_TAP_MS &&
      Math.abs(tap.x - last.x) < SAME_SPOT_PX &&
      Math.abs(tap.y - last.y) < SAME_SPOT_PX;
    if (last !== null && isSecondTap && last.control !== control && !isStillInPlace(last)) {
      event.preventDefault();
      event.stopPropagation();
      last = { ...tap, control: last.control };
      return;
    }
    last = tap;
  };

  root.addEventListener('click', onClick, true);
  return () => root.removeEventListener('click', onClick, true);
}
