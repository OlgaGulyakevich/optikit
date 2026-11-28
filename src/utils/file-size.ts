/** A size as people read it: whole KB below 1 MB, MB with two decimals above. Decimal units, as file managers show. */
export const formatBytes = (bytes: number): string =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(2)} MB` : `${Math.round(bytes / 1000)} KB`;

/** "3.41 MB → 494 KB, 86% smaller": what a re-encode did, so nobody needs ffprobe to report it. */
export const describeShrink = (before: number, after: number): string => {
  const change = Math.round((1 - after / before) * 100);
  const direction = change >= 0 ? `${change}% smaller` : `${-change}% larger`;
  return `${formatBytes(before)} → ${formatBytes(after)}, ${direction}`;
};
