// Same cumulative clock as captions.ts, but word times are absolute seconds on the audio timeline.

import type { CaptionChunk } from './captions';

export type TranscriptWord = { text: string; start: number; end: number };
export type TranscriptParagraph = {
  index: number;
  start: number;
  end: number;
  text: string;
  words: TranscriptWord[];
};

export function buildTranscript(chunks: CaptionChunk[]): TranscriptParagraph[] {
  const paragraphs: TranscriptParagraph[] = [];
  let clock = 0;

  for (const chunk of chunks) {
    const duration = chunk.durationSeconds ?? 0;
    if (duration <= 0) continue;

    const start = clock;
    const end = clock + duration;
    clock = end;

    const text = chunk.text?.trim();
    if (!text) continue;

    const words: TranscriptWord[] = (chunk.words ?? [])
      .filter(
        (w): w is { text: string; start: number; end: number } =>
          typeof w.text === 'string' &&
          w.text.trim().length > 0 &&
          typeof w.start === 'number' &&
          typeof w.end === 'number',
      )
      .map((w) => ({ text: w.text.trim(), start: start + w.start, end: start + w.end }));

    paragraphs.push({ index: paragraphs.length, start, end, text, words });
  }

  return paragraphs;
}
