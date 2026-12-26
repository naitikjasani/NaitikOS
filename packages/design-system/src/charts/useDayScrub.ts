import { useState, type KeyboardEvent, type PointerEvent } from 'react';

export type DayScrub = {
  readonly activeDay: number | null;
  /** Spread onto the plot's `<svg>`. */
  readonly handlers: {
    readonly onKeyDown: (event: KeyboardEvent<SVGSVGElement>) => void;
    readonly onBlur: () => void;
    readonly onPointerMove: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerDown: (event: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerLeave: () => void;
  };
};

/**
 * Pointing at one day of a plot, by finger, mouse or arrow key.
 *
 * @param days - day indices that carry a reading, ascending.
 * @param x - the plot's own scale from day index to pixels.
 */
export function useDayScrub(days: readonly number[], x: (day: number) => number): DayScrub {
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const clear = (): void => {
    setActiveDay(null);
  };

  const onPointer = (event: PointerEvent<SVGSVGElement>): void => {
    const pointerX = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let nearest: number | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const day of days) {
      const distance = Math.abs(x(day) - pointerX);
      if (distance < best) {
        best = distance;
        nearest = day;
      }
    }
    setActiveDay(nearest);
  };

  /*
   * Keyboard scrubbing: the same crosshair and readout, moved one reading at a
   * time. Without it the readout is pointer-only.
   */
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>): void => {
    if (days.length === 0) return;
    const last = days.length - 1;
    const current = activeDay === null ? -1 : days.indexOf(activeDay);
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = current < 0 ? last : Math.min(last, current + 1);
    else if (event.key === 'ArrowLeft') next = current < 0 ? last : Math.max(0, current - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else if (event.key === 'Escape') {
      clear();
      return;
    }
    if (next === null) return;
    event.preventDefault();
    setActiveDay(days[next] ?? null);
  };

  return {
    activeDay,
    handlers: {
      onKeyDown,
      onBlur: clear,
      onPointerMove: onPointer,
      onPointerDown: onPointer,
      onPointerLeave: clear,
    },
  };
}
