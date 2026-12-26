import {defineQuery, type StegaBranded} from 'next-sanity'
import type {
  ALL_POSTS_QUERY_RESULT,
  SINGLE_POST_QUERY_RESULT,
  ALL_VIDEOS_QUERY_RESULT,
  PODCAST_FEED_QUERY_RESULT,
  SITEMAP_QUERY_RESULT,
  PLAYGROUND_VIDEOS_QUERY_RESULT,
  NEWSLETTER_BY_EITHER_ID_QUERY_RESULT,
  WELCOME_EMAIL_QUERY_RESULT,
} from '@/sanity.types'

const VIDEO_VARIANTS_PROJECTION = /* groq */ `
  variants[]{variantId, surface, format, url, width, height}
`

// `preview` prefers the square article-promo: 16:9 and 9:16 renders lose edge text under the 4:3 card's object-cover.
export const ALL_POSTS_QUERY = defineQuery(/* groq */ `
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc){
    _id,
    title,
    slug,
    publishedAt,
    excerpt,
    mainImage,
    "authorName": author->name,
    "preview": *[_type == "video" && post._ref == ^._id && status == "ready" && defined(cloudinaryUrl)] | order((template == "article-promo") desc, renderedAt desc)[0]{
      "previewVideoUrl": variants[variantId == "site-mp4"][0].url,
      "posterUrl": variants[variantId == "site-poster-jpg"][0].url
    }
  }
`)

export const SINGLE_POST_QUERY = defineQuery(/* groq */ `
  *[_type == "post" && slug.current == $slug][0]{
    _id,
    title,
    slug,
    publishedAt,
    excerpt,
    body,
    "authorName": author->name,
    "authorImageUrl": author->image.asset->url,
    mainImage,
    "videos": *[_type == "video" && post._ref == ^._id && status == "ready" && defined(cloudinaryUrl)] | order(renderedAt desc){
      _id,
      title,
      template,
      format,
      duration,
      width,
      height,
      cloudinaryUrl,
      cloudinaryPublicId,
      renderStartedAt,
      renderedAt,
      "podcastUrl": variants[variantId == "podcast-mp3"][0].url,
      "posterUrl": variants[variantId == "site-poster-jpg"][0].url,
      "ogImageUrl": variants[variantId == "og-image-jpg"][0].url,
      "youtubeUrl": variants[variantId == "youtube-1080p-mp4"][0].url,
      "siteMp4Url": variants[variantId == "site-mp4"][0].url,
      ${VIDEO_VARIANTS_PROJECTION}
    }
  }
`)

export const ALL_VIDEOS_QUERY = defineQuery(/* groq */ `
  *[_type == "video" && status == "ready" && defined(cloudinaryUrl)] | order(renderedAt desc){
    _id,
    title,
    template,
    format,
    duration,
    width,
    height,
    cloudinaryUrl,
    cloudinaryPublicId,
    renderedAt,
    "posterUrl": variants[variantId == "site-poster-jpg"][0].url,
    "siteMp4Url": variants[variantId == "site-mp4"][0].url,
    ${VIDEO_VARIANTS_PROJECTION},
    "post": post->{title, slug}
  }
`)

// View types derive from TypeGen output — change the query and re-run `pnpm typegen`; don't hand-edit.
export type PostListItem = ALL_POSTS_QUERY_RESULT[number]
export type SinglePost = NonNullable<SINGLE_POST_QUERY_RESULT>

export type PostVideo = StegaBranded<SinglePost['videos'][number]>

export type VideoListItem = ALL_VIDEOS_QUERY_RESULT[number]

export const PODCAST_FEED_QUERY = defineQuery(/* groq */ `
  *[_type == "video" && template == "article-narrated" && status == "ready" && count(variants[variantId == "podcast-mp3"]) > 0] | order(renderedAt desc){
    _id,
    title,
    duration,
    renderedAt,
    "audioUrl": variants[variantId == "podcast-mp3"][0].url,
    "post": post->{title, excerpt, "slug": slug.current}
  }
`)
export type PodcastFeedItem = PODCAST_FEED_QUERY_RESULT[number]

export const SITEMAP_QUERY = defineQuery(/* groq */ `
  *[_type == "post" && defined(slug.current)] | order(publishedAt desc){
    "slug": slug.current,
    title,
    excerpt,
    publishedAt,
    _updatedAt,
    "video": *[_type == "video" && post._ref == ^._id && status == "ready" && defined(cloudinaryUrl) && template != "article-promo"] | order((template == "article-narrated") desc, renderedAt desc)[0]{
      title,
      cloudinaryUrl,
      "posterUrl": variants[variantId == "site-poster-jpg"][0].url
    }
  }
`)
export type SitemapEntry = SITEMAP_QUERY_RESULT[number]

export const POST_CAPTIONS_QUERY = defineQuery(/* groq */ `
  *[_type == "post" && slug.current == $slug][0]{
    "chunks": voiceoverChunks[]{text, durationSeconds, words[]{text, start, end}}
  }
`)

export const PLAYGROUND_VIDEOS_QUERY = defineQuery(/* groq */ `
  *[_type == "video" && status == "ready" && defined(cloudinaryPublicId)] | order(renderedAt desc)[0...12]{
    _id,
    title,
    template,
    width,
    height,
    cloudinaryPublicId
  }
`)
export type PlaygroundVideo = PLAYGROUND_VIDEOS_QUERY_RESULT[number]

const EMAIL_HERO_VIDEO_PROJECTION = /* groq */ `video->{
    _id,
    title,
    cloudinaryPublicId,
    status,
    "gifUrl": variants[variantId == "site-preview-gif"][0].url,
    "posterUrl": variants[variantId == "site-poster-jpg"][0].url
  }`

// The send route reads `_rev` for its draft→sending concurrency guard.
const NEWSLETTER_PROJECTION = /* groq */ `{
  _id,
  _rev,
  _updatedAt,
  title,
  subject,
  previewText,
  intro,
  recipientSelection,
  status,
  lastTestSentAt,
  sentAt,
  recipientCount,
  resendBroadcastId,
  ${EMAIL_HERO_VIDEO_PROJECTION},
  post->{
    title,
    excerpt,
    "slug": slug.current,
    publishedAt,
    "authorName": author->name
  }
}`

export const NEWSLETTER_BY_ID_QUERY = defineQuery(/* groq */ `
  *[_type == "newsletter" && _id == $id][0]${NEWSLETTER_PROJECTION}
`)

// Run under `perspective: 'raw'` so the storage _id (drafts.X or X) lets the ifRevisionID patch hit the right doc.
export const NEWSLETTER_BY_EITHER_ID_QUERY = defineQuery(/* groq */ `
  *[_type == "newsletter" && _id in [$draftId, $baseId]] | order(_updatedAt desc)[0]${NEWSLETTER_PROJECTION}
`)

export type NewsletterForSend = NonNullable<NEWSLETTER_BY_EITHER_ID_QUERY_RESULT>

export const WELCOME_EMAIL_QUERY = defineQuery(/* groq */ `
  *[_id == "welcomeEmail"][0]{
    enabled,
    subject,
    previewText,
    intro,
    confirmationSubject,
    confirmationBody,
    ${EMAIL_HERO_VIDEO_PROJECTION},
    post->{
      title,
      excerpt,
      "slug": slug.current
    }
  }
`)

export type WelcomeEmail = NonNullable<WELCOME_EMAIL_QUERY_RESULT>
