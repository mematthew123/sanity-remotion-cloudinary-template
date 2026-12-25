import type {Chunk} from './types'

// Loose Portable Text shape: `@sanity/types` would pull a Node dep tree into the Studio's Vite bundle.
type PtSpan = {_type: 'span'; text?: string; marks?: string[]}
type PtBlock = {_type: 'block'; style?: string; children?: PtSpan[]}

function isPtBlock(node: unknown): node is PtBlock {
  return (
    typeof node === 'object' &&
    node !== null &&
    '_type' in node &&
    (node as {_type: unknown})._type === 'block'
  )
}

function blockText(block: PtBlock): string {
  return (block.children ?? [])
    .filter((s): s is PtSpan => s?._type === 'span' && typeof s.text === 'string')
    .map((s) => s.text ?? '')
    .join('')
    .trim()
}

/** One chunk per block; empty blocks are dropped so we don't pay ElevenLabs for silence. */
export function chunkPortableTextForNarration(
  body: unknown[] | null | undefined,
): Chunk[] {
  if (!body || !Array.isArray(body)) return []
  return body
    .filter(isPtBlock)
    .map((block): Chunk => ({text: blockText(block)}))
    .filter((c) => c.text.length > 0)
}

export type NarrationChapter = {title: string; chunkIndex: number}
/** `afterChunkIndex` -1 = before the first chunk. */
export type NarrationImage = {url: string; afterChunkIndex: number}
export type NarrationScenes = {chapters: NarrationChapter[]; images: NarrationImage[]}

// Headings are narrated too, so a chapter's `chunkIndex` is the heading's own chunk.
const HEADING_STYLES = new Set(['h1', 'h2', 'h3'])

/** Indices stay in lockstep with the chunker; image URLs must be pre-resolved via GROQ (`asset->url`). */
export function extractNarrationScenes(
  body: unknown[] | null | undefined,
): NarrationScenes {
  const chapters: NarrationChapter[] = []
  const images: NarrationImage[] = []
  if (!body || !Array.isArray(body)) return {chapters, images}

  let chunkIndex = 0
  for (const node of body) {
    if (isPtBlock(node)) {
      const text = blockText(node)
      if (text.length === 0) continue // dropped by the chunker too — keep indices aligned
      if (node.style && HEADING_STYLES.has(node.style)) {
        chapters.push({title: text, chunkIndex})
      }
      chunkIndex += 1
    } else if (
      typeof node === 'object' &&
      node !== null &&
      (node as {_type?: unknown})._type === 'image'
    ) {
      const url = (node as {imageUrl?: unknown}).imageUrl
      if (typeof url === 'string' && url.length > 0) {
        images.push({url, afterChunkIndex: chunkIndex - 1})
      }
    }
  }
  return {chapters, images}
}
