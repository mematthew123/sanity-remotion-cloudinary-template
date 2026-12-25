import {z} from 'zod'
import type {CalculateMetadataFunction} from 'remotion'
import {
  ArticleNarratedPropsSchema,
  ArticleVideoPropsSchema,
  type ArticleNarratedProps,
  type ArticleVideoProps,
} from './types'
import {
  NARRATED_TIMELINE,
  PROMO_TIMELINE,
  TEASER_TIMELINE,
  posterSecondsOf,
} from './timeline'

// React-free metadata only: the Studio schema and server render route import this, so never import React here.

export type VariantSurface = 'site' | 'youtube' | 'podcast'
export type VariantFormat = 'mp4' | 'gif' | 'jpg' | 'webm' | 'mp3'

export type VariantId =
  | 'site-mp4'
  | 'site-poster-jpg'
  | 'site-preview-gif'
  | 'og-image-jpg'
  | 'youtube-1080p-mp4'
  | 'podcast-mp3'

export type VariantDef = {
  id: VariantId
  label: string
  surface: VariantSurface
  format: VariantFormat
  /** Cloudinary transformation segment, e.g. 'w_1080,h_1080,c_fill,g_center'. */
  transformation: string
  /** Prefix with `so_<posterSeconds>` so the still lands when text is fully on screen (a fixed % can't). */
  seekToPoster?: boolean
  width?: number
  height?: number
  eager: boolean
}

export const VARIANTS: Record<VariantId, VariantDef> = {
  'site-mp4': {
    id: 'site-mp4',
    label: 'Site MP4',
    surface: 'site',
    format: 'mp4',
    // Not eager: f_auto/vc_auto pick codec per client, so there's no single output to pre-generate.
    transformation: 'f_auto,q_auto,vc_auto',
    eager: false,
  },
  'site-poster-jpg': {
    id: 'site-poster-jpg',
    label: 'Site Poster',
    surface: 'site',
    format: 'jpg',
    transformation: 'f_jpg,q_auto',
    seekToPoster: true,
    eager: true,
  },
  'site-preview-gif': {
    id: 'site-preview-gif',
    label: 'Site Preview GIF',
    surface: 'site',
    format: 'gif',
    transformation: 'w_540,du_3,fps_15,fl_lossy,q_70,e_loop,f_gif',
    width: 540,
    // Email hero (email clients can't play video); eager so a send never waits on generation.
    eager: true,
  },
  'og-image-jpg': {
    id: 'og-image-jpg',
    label: 'Social Card',
    surface: 'site',
    format: 'jpg',
    // Padded, never cropped, to 1.91:1; `b_auto` because `b_blurred` is video-only and 400s on a still.
    transformation: 'w_1200,h_630,c_pad,b_auto,f_jpg,q_auto',
    seekToPoster: true,
    width: 1200,
    height: 630,
    // Eager: link-preview crawlers time out before lazy generation finishes.
    eager: true,
  },

  'youtube-1080p-mp4': {
    id: 'youtube-1080p-mp4',
    label: 'YouTube 1080p',
    surface: 'youtube',
    format: 'mp4',
    // `c_scale` upscales the 720p narrated render to 1080p; a no-op for 1080p sources.
    transformation: 'w_1920,h_1080,c_scale,f_auto,q_auto',
    width: 1920,
    height: 1080,
    eager: true,
  },

  'podcast-mp3': {
    id: 'podcast-mp3',
    label: 'Podcast MP3',
    surface: 'podcast',
    format: 'mp3',
    // `f_mp3` on a video resource serves only the audio track, sliced on the fly.
    transformation: 'f_mp3',
    eager: true,
  },

}

const SITE_BASE: readonly VariantId[] = [
  'site-mp4',
  'site-poster-jpg',
  'site-preview-gif',
  'og-image-jpg',
]

const LONG_FORM_BASE: readonly VariantId[] = ['youtube-1080p-mp4', 'podcast-mp3']

export type CompositionId = 'article-promo' | 'article-teaser' | 'article-narrated'

export type SourceType = 'post'

export type CompositionMeta = {
  id: CompositionId
  label: string
  description: string
  sourceType: SourceType
  fps: number
  width: number
  height: number
  isVertical: boolean
  /** Seed duration. `calculateMetadata` overrides at render time when defined. */
  defaultDurationFrames: number
  /** Seconds in when title/byline are fully on screen; derived from `timeline.ts` so it follows retiming. */
  posterSeconds: number
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: z.ZodObject<any, any, any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  defaultProps: any
  variantIds: readonly VariantId[]
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  calculateMetadata?: CalculateMetadataFunction<any>
}

const articleDefaultProps: ArticleVideoProps = {
  title: 'The Quiet Power of Pre-Rendered Content',
  authorName: 'Jane Doe',
  publishedAt: '2026-01-01T00:00:00.000Z',
  excerpt:
    'Why rendering ahead of time keeps winning — speed, simplicity, and a smaller surface to break.',
}

export const COMPOSITIONS: ReadonlyArray<CompositionMeta> = [
  {
    id: 'article-promo',
    label: 'Article Promo',
    description: 'Square promo card for social feeds',
    sourceType: 'post',
    fps: 30,
    width: 1080,
    height: 1080,
    isVertical: false,
    defaultDurationFrames: PROMO_TIMELINE.duration,
    posterSeconds: posterSecondsOf(PROMO_TIMELINE),
    schema: ArticleVideoPropsSchema,
    defaultProps: articleDefaultProps,
    variantIds: [...SITE_BASE],
  },
  {
    id: 'article-teaser',
    label: 'Article Teaser',
    description: 'Vertical reel teaser for stories and shorts',
    sourceType: 'post',
    fps: 30,
    width: 1080,
    height: 1920,
    isVertical: true,
    defaultDurationFrames: TEASER_TIMELINE.duration,
    posterSeconds: posterSecondsOf(TEASER_TIMELINE),
    schema: ArticleVideoPropsSchema,
    defaultProps: articleDefaultProps,
    variantIds: [...SITE_BASE],
  },
  {
    id: 'article-narrated',
    label: 'Article Narrated',
    description: '720p long-form reading of the post body, with TTS narration (Cloudinary upscales to 1080p for YouTube)',
    sourceType: 'post',
    fps: 30,
    // 720p: Sandbox frames are CPU-bound and ~2.25x cheaper than 1080p, enough to finish inside `maxDuration`.
    width: 1280,
    height: 720,
    isVertical: false,
    defaultDurationFrames: 300,
    posterSeconds: posterSecondsOf(NARRATED_TIMELINE),
    schema: ArticleNarratedPropsSchema,
    defaultProps: {
      title: articleDefaultProps.title,
      authorName: articleDefaultProps.authorName,
      publishedAt: articleDefaultProps.publishedAt,
      brandName: 'The Template',
      kicker: 'Narrated Reading',
      mainImageUrl:
        'https://images.unsplash.com/photo-1518770660439-4636190af475?w=1280&q=80&auto=format&fit=crop',
      chapters: [
        {title: 'How it works', chunkIndex: 1},
        {title: 'Why it matters', chunkIndex: 3},
      ],
      images: [
        {
          url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1280&q=80&auto=format&fit=crop',
          afterChunkIndex: 1,
        },
        {
          url: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=1280&q=80&auto=format&fit=crop',
          afterChunkIndex: 3,
        },
      ],
      chunks: [
        {
          id: 'demo-1',
          text: 'A narrated reading of the article plays here — captions live in a real closed-caption track, so the frame stays cinematic.',
          audioUrl: '',
          durationSeconds: 6,
        },
        {
          id: 'demo-2',
          text: 'How it works',
          audioUrl: '',
          durationSeconds: 4,
        },
        {
          id: 'demo-3',
          text: 'Body images cross-dissolve as b-roll while the progress bar and brand lockup stay continuous across the whole reading.',
          audioUrl: '',
          durationSeconds: 7,
        },
        {
          id: 'demo-4',
          text: 'Why it matters',
          audioUrl: '',
          durationSeconds: 4,
        },
        {
          id: 'demo-5',
          text: 'An intro title card opens the video and a brand sign-off closes it.',
          audioUrl: '',
          durationSeconds: 6,
        },
      ],
    } satisfies ArticleNarratedProps,
    variantIds: [...SITE_BASE, ...LONG_FORM_BASE],
    calculateMetadata: (async ({props}) => {
      const total = (props.chunks ?? []).reduce(
        (sum: number, c: {durationSeconds?: number}) => sum + (c.durationSeconds ?? 0),
        0,
      )
      // Floor at 30 frames (1s @ 30fps) so empty-chunk renders don't divide-by-zero.
      const durationInFrames = Math.max(30, Math.ceil(total * 30))
      return {durationInFrames}
    }) as CalculateMetadataFunction<ArticleNarratedProps>,
  },
]

const COMPOSITIONS_BY_ID: Record<CompositionId, CompositionMeta> =
  Object.fromEntries(COMPOSITIONS.map((c) => [c.id, c])) as Record<
    CompositionId,
    CompositionMeta
  >

export function getComposition(id: CompositionId): CompositionMeta {
  const meta = COMPOSITIONS_BY_ID[id]
  if (!meta) throw new Error(`Unknown composition id: ${id}`)
  return meta
}

export function findComposition(id: string): CompositionMeta | undefined {
  return COMPOSITIONS_BY_ID[id as CompositionId]
}

export function compositionsForSource(sourceType: SourceType): CompositionMeta[] {
  return COMPOSITIONS.filter((c) => c.sourceType === sourceType)
}

export function variantTransformation(variant: VariantDef, composition: CompositionMeta): string {
  return variant.seekToPoster
    ? `so_${composition.posterSeconds},${variant.transformation}`
    : variant.transformation
}

export function variantUrl(
  cloudName: string,
  publicId: string,
  variantId: VariantId,
  composition: CompositionMeta,
): string {
  const variant = VARIANTS[variantId]
  if (!variant) throw new Error(`Unknown variant id: ${variantId}`)
  // Always `video/upload`: Cloudinary derives every still/audio format from the canonical MP4.
  const transformation = variantTransformation(variant, composition)
  const segment = transformation
    ? `${transformation}/${publicId}.${variant.format}`
    : `${publicId}.${variant.format}`
  return `https://res.cloudinary.com/${cloudName}/video/upload/${segment}`
}

/** Uses `raw_transformation`: under `transformation` the SDK treats strings as named transforms and Cloudinary 400s. */
export function eagerTransformsFor(
  composition: CompositionMeta,
): Array<{raw_transformation: string; format: VariantFormat}> {
  return composition.variantIds
    .map((id) => VARIANTS[id])
    .filter((v) => v.eager)
    .map((v) => ({raw_transformation: variantTransformation(v, composition), format: v.format}))
}

export function variantsForComposition(
  compositionId: CompositionId,
  surface?: VariantSurface,
): VariantDef[] {
  return getComposition(compositionId)
    .variantIds.map((id) => VARIANTS[id])
    .filter((v) => !surface || v.surface === surface)
}

export type VariantSnapshot = {
  _key: string
  variantId: VariantId
  surface: VariantSurface
  format: VariantFormat
  url: string
  width?: number
  height?: number
}

export function snapshotVariants(
  cloudName: string,
  publicId: string,
  composition: CompositionMeta,
): VariantSnapshot[] {
  return composition.variantIds.map((id) => {
    const variant = VARIANTS[id]
    return {
      _key: id,
      variantId: id,
      surface: variant.surface,
      format: variant.format,
      url: variantUrl(cloudName, publicId, id, composition),
      width: variant.width,
      height: variant.height,
    }
  })
}

export {chunkPortableTextForNarration, extractNarrationScenes} from './voiceover/chunk'
export type {NarrationChapter, NarrationImage, NarrationScenes} from './voiceover/chunk'
export type {Chunk, ResolvedChunk, WordTiming} from './voiceover/types'
