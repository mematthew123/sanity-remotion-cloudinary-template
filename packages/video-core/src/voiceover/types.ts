// Dependency-free so it's importable from both the React-free registry and the Remotion components.

export type Chunk = {
  text: string
}

/** Seconds relative to its own chunk's MP3; captions.vtt adds the chunk's cumulative offset. */
export type WordTiming = {
  text: string
  start: number
  end: number
}

/** `id` is hashed in generate-voiceover.ts to keep `node:crypto` out of browser-safe video-core. */
export type ResolvedChunk = Chunk & {
  id: string
  audioUrl: string
  durationSeconds: number
  /** Absent if alignment was skipped or failed. */
  words?: WordTiming[]
}
