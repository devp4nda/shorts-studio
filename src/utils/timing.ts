/**
 * Find the currently active timed item (step or scene) for a given playback time in seconds.
 */
export function findActiveTimedItem<T extends { startSec: number; endSec: number }>(
  items: T[],
  timeSec: number
): T | undefined {
  if (items.length === 0) return undefined;

  const exact = items.find((item) => timeSec >= item.startSec && timeSec < item.endSec);
  if (exact) return exact;

  if (timeSec < items[0].startSec) return items[0];
  return items[items.length - 1];
}

/**
 * Convert a hex color (#RRGGBB) to rgba(..., alpha) for subtle tinted surfaces.
 */
export function hexWithAlpha(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(16, 185, 129, ${alpha})`;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
