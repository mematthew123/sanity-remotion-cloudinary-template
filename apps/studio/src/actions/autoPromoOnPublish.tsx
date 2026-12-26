import {
  type DocumentActionComponent,
  type DocumentActionDescription,
  type DocumentActionProps,
} from 'sanity'
import {useToast} from '@sanity/ui/toast'
import {cleanVideoCopy, type ArticleVideoProps} from '@template/video-core/types'
import {useStudioClient, useStudioUserToken} from '../lib/useStudioClient'

type DerivedFields = {
  authorName?: string
  mainImageUrl?: string
}

type PostSnapshot = {
  title?: string
  excerpt?: string
  publishedAt?: string
  autoGenerateVideoOnPublish?: boolean
  videoCopy?: unknown
}

const DERIVED_QUERY = `*[_id == $id][0]{
  "authorName": author->name,
  "mainImageUrl": mainImage.asset->url
}`

/** Throws on failure so the caller can surface a non-blocking toast — it must never undo the publish. */
async function firePromoRender(
  postId: string,
  inputProps: ArticleVideoProps,
  userToken: string | undefined,
): Promise<{idempotent?: boolean}> {
  const url =
    import.meta.env.SANITY_STUDIO_RENDER_API_URL || 'http://localhost:3000/api/video/render'
  if (!userToken) throw new Error('No Sanity session token available for auto-promo render')

  const res = await fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: `Bearer ${userToken}`},
    body: JSON.stringify({compositionId: 'article-promo', inputProps, postId}),
  })
  const data = (await res.json().catch(() => ({}))) as {error?: string; idempotent?: boolean}
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : res.statusText)
  return {idempotent: data.idempotent}
}

/** Re-publishing won't double-render: the render route is idempotent per post+template. */
export function withAutoPromoOnPublish(
  originalPublishAction: DocumentActionComponent,
): DocumentActionComponent {
  function PublishWithAutoPromo(props: DocumentActionProps): DocumentActionDescription | null {
    const original = originalPublishAction(props)
    const client = useStudioClient()
    const userToken = useStudioUserToken()
    const toast = useToast()

    if (!original) return original

    return {
      ...original,
      onHandle: () => {
        const snapshot = (props.draft ?? props.published) as PostSnapshot | null

        if (!snapshot?.autoGenerateVideoOnPublish) {
          original.onHandle?.()
          return
        }

        const postId = (props.id || '').replace(/^drafts\./, '')

        // Resolve derived fields BEFORE publishing — afterwards the draft is gone and the published doc may lag.
        const derivedPromise: Promise<DerivedFields | null> = client
          .fetch<DerivedFields | null>(DERIVED_QUERY, {id: `drafts.${postId}`})
          .then((d) => d ?? client.fetch<DerivedFields | null>(DERIVED_QUERY, {id: postId}))
          .catch(() => null)

        original.onHandle?.()

        toast.push({
          status: 'info',
          title: 'Published — generating promo video in the background…',
        })

        derivedPromise
          .then((derived) =>
            firePromoRender(
              postId,
              {
                title: snapshot.title ?? 'Untitled',
                authorName: derived?.authorName ?? 'Unknown',
                publishedAt: snapshot.publishedAt ?? new Date().toISOString(),
                excerpt: snapshot.excerpt ?? '',
                mainImageUrl: derived?.mainImageUrl || undefined,
                videoCopy: cleanVideoCopy(snapshot.videoCopy),
              },
              userToken,
            ),
          )
          .then((r) =>
            toast.push({
              status: 'success',
              title: r.idempotent
                ? 'Promo video already existed'
                : 'Promo video ready — see the Videos list',
            }),
          )
          .catch((err) =>
            toast.push({
              status: 'warning',
              title: 'Auto-promo render skipped',
              description: err instanceof Error ? err.message : 'Render request failed',
            }),
          )
      },
    }
  }

  PublishWithAutoPromo.displayName = 'PublishWithAutoPromo'
  return PublishWithAutoPromo
}
