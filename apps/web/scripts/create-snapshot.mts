// Build-time snapshot creator. Runs as part of `pnpm vercel-build`:
//   1. Creates a fresh Vercel Sandbox.
//   2. Bundles the Remotion entry and uploads it into the sandbox.
//   3. Takes a snapshot of the sandbox state: non-expiring on production,
//      expiring after 7 days everywhere else.
//   4. Stores {snapshotId, env, createdAt} in Vercel Blob keyed by
//      VERCEL_DEPLOYMENT_ID.
//   5. On production, deletes production snapshots (and their Blob records)
//      older than the newest 3.
//
// At request time, restore-snapshot.ts reads the id and resumes — skipping the
// ~30s of sandbox + bundle setup that would otherwise eat the function budget.
import {del, list, put} from '@vercel/blob'
import {Snapshot} from '@vercel/sandbox'
import {addBundleToSandbox, createSandbox} from '@remotion/vercel'

import {bundleRemotionProject} from '../app/api/video/render/helpers.js'

const BLOB_PREFIX = 'snapshot-cache/'
const BLOB_KEY = `${BLOB_PREFIX}${process.env.VERCEL_DEPLOYMENT_ID ?? 'local'}.json`
const BUNDLE_DIR = '.remotion-bundle'
const ENV = process.env.VERCEL_ENV ?? 'local'
const IS_PRODUCTION = ENV === 'production'
const NON_PRODUCTION_EXPIRATION_MS = 7 * 24 * 60 * 60 * 1000
const PRODUCTION_SNAPSHOTS_TO_KEEP = 3

type SnapshotRecord = {snapshotId?: string; env?: string; createdAt?: string}

async function pruneProductionSnapshots() {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  const records: {url: string; pathname: string; snapshotId: string; createdAt: number}[] = []

  let cursor: string | undefined
  do {
    const page = await list({prefix: BLOB_PREFIX, cursor, token})
    for (const blob of page.blobs) {
      const response = await fetch(blob.url)
      if (!response.ok) continue
      const record = (await response.json().catch(() => ({}))) as SnapshotRecord
      if (record.env !== 'production' || !record.snapshotId) continue
      const createdAt = record.createdAt ? Date.parse(record.createdAt) : NaN
      records.push({
        url: blob.url,
        pathname: blob.pathname,
        snapshotId: record.snapshotId,
        createdAt: Number.isNaN(createdAt) ? blob.uploadedAt.getTime() : createdAt,
      })
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)

  const stale = records
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(PRODUCTION_SNAPSHOTS_TO_KEEP)
    .filter((record) => record.pathname !== BLOB_KEY)

  for (const record of stale) {
    try {
      const snapshot = await Snapshot.get({snapshotId: record.snapshotId})
      if (snapshot.status !== 'deleted') await snapshot.delete()
      await del(record.url, {token})
      console.log(`[snapshot] pruned: ${record.snapshotId} (${record.pathname})`)
    } catch (err) {
      console.warn(`[snapshot] could not prune ${record.snapshotId} (${record.pathname}):`, err)
    }
  }
}

async function main() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error(
      'BLOB_READ_WRITE_TOKEN is not set. Connect a Vercel Blob store to this project (Storage → Create → Blob).',
    )
  }

  const sandbox = await createSandbox({
    onProgress: async ({progress, message}: {progress: number; message: string}) => {
      console.log(`[snapshot] ${message} (${Math.round(progress * 100)}%)`)
    },
  })

  try {
    console.log('[snapshot] bundling Remotion project…')
    await bundleRemotionProject(BUNDLE_DIR)

    console.log('[snapshot] uploading bundle to sandbox…')
    await addBundleToSandbox({sandbox, bundleDir: BUNDLE_DIR})

    console.log('[snapshot] taking snapshot…')
    const {snapshotId} = await sandbox.snapshot({
      expiration: IS_PRODUCTION ? 0 : NON_PRODUCTION_EXPIRATION_MS,
    })

    await put(
      BLOB_KEY,
      JSON.stringify({snapshotId, env: ENV, createdAt: new Date().toISOString()}),
      {
        access: 'public',
        contentType: 'application/json',
        addRandomSuffix: false,
        token: process.env.BLOB_READ_WRITE_TOKEN,
        allowOverwrite: true,
      },
    )

    console.log(`[snapshot] saved: ${snapshotId} → ${BLOB_KEY}`)
  } finally {
    await sandbox.stop().catch(() => undefined)
  }

  if (IS_PRODUCTION) {
    try {
      await pruneProductionSnapshots()
    } catch (err) {
      console.warn('[snapshot] pruning old production snapshots failed:', err)
    }
  }
}

main().catch((err) => {
  if (ENV === 'preview') {
    console.warn(
      '[snapshot] failed on a preview deployment; continuing without a snapshot (renders on this deployment will fail):',
      err,
    )
    process.exit(0)
  }
  console.error('[snapshot] failed:', err)
  process.exit(1)
})
