// React-free so registry.ts reads the same poster frame — still-frame variants can't drift from the animation.
// The title is fully on screen inside the first 3s — the `site-preview-gif` variant is a loop of exactly that window.
export const AUTHORED_FPS = 30

export const PROMO_TIMELINE = {
  duration: 240, // 8s
  curtainOpen: {at: 5, for: 22},
  image: {at: 14, for: 28},
  kicker: {at: 26, for: 16},
  title: {at: 22, for: 26},
  titleStagger: 5,
  quote: {at: 62, for: 24},
  author: {at: 80, for: 22},
  cta: {at: 94, for: 24},
  poster: 165,
  /** Curtain drops back to the ident this many frames before the end. */
  curtainClose: {before: 34, for: 22},
} as const

export const TEASER_TIMELINE = {
  duration: 210, // 7s
  curtainOpen: {at: 5, for: 22},
  kicker: {at: 24, for: 18},
  title: {at: 18, for: 26},
  titleStagger: 5,
  highlight: {at: 56, for: 16},
  stamp: {at: 70, for: 7},
  quote: {at: 86, for: 16},
  author: {at: 118, for: 20},
  cta: {at: 128, for: 24},
  poster: 165,
  curtainClose: {before: 32, for: 22},
} as const

export const NARRATED_TIMELINE = {
  intro: 96,
  introExit: 20,
  outro: 96,
  fadeOut: 14,
  /** Half-length of a b-roll cross-dissolve (centred on the scene boundary). */
  sceneFade: 24,
  chapterCard: 120,
  poster: 54,
} as const

export function posterSecondsOf(timeline: {poster: number}): number {
  return timeline.poster / AUTHORED_FPS
}
