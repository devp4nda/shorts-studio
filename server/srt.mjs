function formatSrtTimestamp(ms) {
  const safeMs = Math.max(0, Math.round(ms));
  const hours = Math.floor(safeMs / 3_600_000);
  const minutes = Math.floor((safeMs % 3_600_000) / 60_000);
  const seconds = Math.floor((safeMs % 60_000) / 1000);
  const millis = safeMs % 1000;
  return (
    `${String(hours).padStart(2, '0')}:` +
    `${String(minutes).padStart(2, '0')}:` +
    `${String(seconds).padStart(2, '0')},` +
    `${String(millis).padStart(3, '0')}`
  );
}

/**
 * Group @remotion/captions word tokens into standard SRT subtitle cues.
 */
export function captionsToSrt(captions, maxWords = 6, maxChars = 42) {
  if (!Array.isArray(captions) || captions.length === 0) {
    return '';
  }

  const cues = [];
  let bucket = [];
  let currentLen = 0;

  for (const item of captions) {
    const token = String(item?.text ?? '');
    if (!token.trim()) continue;

    const prev = bucket[bucket.length - 1];
    const shouldFlush =
      bucket.length > 0 &&
      (bucket.length >= maxWords ||
        currentLen + token.length > maxChars ||
        item.startMs - prev.endMs > 700);

    if (shouldFlush) {
      const text = bucket
        .map((w) => w.text)
        .join('')
        .trim();
      cues.push([bucket[0].startMs, prev.endMs, text]);
      bucket = [];
      currentLen = 0;
    }

    bucket.push(item);
    currentLen += token.length;
  }

  if (bucket.length > 0) {
    const text = bucket
      .map((w) => w.text)
      .join('')
      .trim();
    cues.push([bucket[0].startMs, bucket[bucket.length - 1].endMs, text]);
  }

  return cues
    .map(
      ([startMs, endMs, text], idx) =>
        `${idx + 1}\n${formatSrtTimestamp(startMs)} --> ${formatSrtTimestamp(endMs)}\n${text}\n`
    )
    .join('\n');
}
