import {createHash, randomUUID} from 'node:crypto'
import {del, list} from '@vercel/blob'

export function canonicalPostId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const id = value.replace(/^drafts\./, '')
  return id && !id.startsWith('drafts.') ? id : null
}

export function renderFilename(postId: string, compositionId: string): string {
  const digest = createHash('sha256').update(postId).digest('hex')
  return `${digest}-${compositionId}`
}

export function stagingPrefix(projectId: string, dataset: string): string {
  return `sanity-remotion/staging/${projectId}/${dataset}/`
}

export function stagedRenderPath(prefix: string): string {
  return `${prefix}${randomUUID()}.mp4`
}

type BlobStore = {
  list(options: {prefix: string; token: string; cursor?: string}): Promise<{
    blobs: {pathname: string; uploadedAt: Date}[]
    hasMore: boolean
    cursor?: string
  }>
  del(paths: string[], options: {token: string}): Promise<void>
}

export async function sweepStaleStagedRenders(
  token: string,
  prefix: string,
  cutoff: number,
  store: BlobStore = {list, del},
) {
  let cursor: string | undefined
  do {
    const page = await store.list({prefix, token, cursor})
    const stale = page.blobs
      .filter(
        ({pathname, uploadedAt}) =>
          uploadedAt.getTime() < cutoff &&
          pathname.startsWith(prefix) &&
          /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.mp4$/.test(pathname.slice(prefix.length)),
      )
      .map(({pathname}) => pathname)
    if (stale.length) await store.del(stale, {token})
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
}
