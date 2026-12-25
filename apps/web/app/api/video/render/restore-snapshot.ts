import {head} from '@vercel/blob'
import {Sandbox} from '@vercel/sandbox'

const SANDBOX_TIMEOUT_MS = 5 * 60 * 1000

const snapshotBlobKey = () =>
  `snapshot-cache/${process.env.VERCEL_DEPLOYMENT_ID ?? 'local'}.json`

// Each vCPU also gets 2048 MB; the default (~0.7 fps on narrated 1080p) can't finish inside maxDuration.
export async function restoreSnapshot({vcpus}: {vcpus?: number} = {}) {
  const blob = await head(snapshotBlobKey(), {
    token: process.env.BLOB_READ_WRITE_TOKEN,
  })
  if (!blob) {
    throw new Error(
      'No sandbox snapshot found in Vercel Blob. The Vercel build should run `scripts/create-snapshot.ts` (see apps/web/vercel.json `buildCommand`).',
    )
  }

  const response = await fetch(blob.url)
  const {snapshotId} = (await response.json()) as {snapshotId?: string}
  if (!snapshotId) {
    throw new Error('Snapshot record in Vercel Blob is missing `snapshotId`.')
  }

  return Sandbox.create({
    source: {type: 'snapshot', snapshotId},
    timeout: SANDBOX_TIMEOUT_MS,
    ...(vcpus ? {resources: {vcpus}} : {}),
  })
}
