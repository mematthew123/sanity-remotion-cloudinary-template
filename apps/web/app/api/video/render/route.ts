import {after, NextRequest, NextResponse} from 'next/server'
import {
  addBundleToSandbox,
  createSandbox,
  renderMediaOnVercel,
  uploadToVercelBlob,
} from '@remotion/vercel'
import {del as deleteBlob, list as listBlobs} from '@vercel/blob'
import {createClient} from '@sanity/client'
import {v2 as cloudinary} from 'cloudinary'
// Import from /registry, not the barrel: the barrel re-exports Remotion
// components that evaluate hooks at module load, which breaks server routes
// ("Remotion requires React.createContext"). /registry is React-free metadata.
import {findComposition, eagerTransformsFor, snapshotVariants} from '@template/video-core/registry'
import {withCloudinaryAnalytics} from '@/lib/cloudinaryDelivery'
import {createLimiter} from '@/lib/rateLimit'
import {findDisallowedMediaUrl} from '@/lib/renderUrlAllowlist'
import {authorizeStudioRequest} from '@/lib/validateStudioUser'

import {createHash, randomUUID} from 'node:crypto'
import {rm, unlink} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeCancelSignal} from '@remotion/renderer'

import {bundleRemotionProject, renderLocally} from './helpers'
import {restoreSnapshot} from './restore-snapshot'

export const maxDuration = 800 // Vercel Pro ceiling. Narrated renders take ~5-7 min; promo/teaser <60s.

const SOFT_DEADLINE_MS = (maxDuration - 80) * 1000
const STALE_AFTER_MS = (maxDuration + 60) * 1000
const BLOB_STAGING_PREFIX = 'renders/'

const RENDER_SECRET = process.env.VIDEO_RENDER_SECRET

// Vercel Blob staging token — auto-injected when a Blob store is connected.
// Locally: `vercel link` + `vercel env pull`. See docs/vercel-sandbox.md.
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const limitRender = createLimiter({prefix: 'render', limit: 10, windowSeconds: 600})

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

type ExistingVideo = {
  _id: string
  _createdAt: string
  status: string
  renderStartedAt: string | null
}

function isStaleInFlight(doc: ExistingVideo): boolean {
  if (doc.status === 'ready') return false
  const startedAt = doc.renderStartedAt ? Date.parse(doc.renderStartedAt) : NaN
  const ageMs = Number.isNaN(startedAt) ? Infinity : Date.now() - startedAt
  return ageMs > STALE_AFTER_MS
}

async function sweepStaleStagedRenders(token: string) {
  const cutoff = Date.now() - STALE_AFTER_MS
  const {blobs} = await listBlobs({prefix: BLOB_STAGING_PREFIX, token})
  const stale = blobs.filter((blob) => blob.uploadedAt.getTime() < cutoff).map((blob) => blob.url)
  if (stale.length > 0) {
    await deleteBlob(stale, {token})
  }
}

export async function POST(req: NextRequest) {
  const requestStartedAt = Date.now()
  // Local render fallback: when not deployed on Vercel and either LOCAL_RENDER
  // is set or there's no Blob token, render with headless Chromium on this
  // machine and upload straight to Cloudinary — no Vercel Sandbox / Blob store
  // needed. This is what lets the template run with only Sanity + Cloudinary
  // configured. The hosted/sandbox path still requires BLOB_READ_WRITE_TOKEN.
  const useLocalRender =
    !process.env.VERCEL && (process.env.LOCAL_RENDER === 'true' || !BLOB_TOKEN)

  const authHeader = req.headers.get('authorization')
  if (!(await authorizeStudioRequest(authHeader, RENDER_SECRET))) {
    return NextResponse.json({error: 'Unauthorized'}, {status: 401, headers: corsHeaders})
  }

  if (!useLocalRender && !BLOB_TOKEN) {
    return NextResponse.json(
      {
        error:
          'Vercel Sandbox not configured (set BLOB_READ_WRITE_TOKEN — connect a Vercel Blob store, see docs/vercel-sandbox.md — or set LOCAL_RENDER=true to render locally)',
      },
      {status: 500, headers: corsHeaders},
    )
  }

  // Lazy-init the Sanity client so an unconfigured dev server returns a clean
  // error instead of crashing at module load.
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID
  const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET
  const token = process.env.SANITY_API_WRITE_TOKEN
  if (!projectId || !dataset || !token) {
    return NextResponse.json(
      {
        error:
          'Sanity not configured (set NEXT_PUBLIC_SANITY_PROJECT_ID, NEXT_PUBLIC_SANITY_DATASET, SANITY_API_WRITE_TOKEN)',
      },
      {status: 500, headers: corsHeaders},
    )
  }
  const sanityClient = createClient({
    projectId,
    dataset,
    apiVersion: '2024-01-01',
    useCdn: false,
    token,
  })

  const rateLimit = await limitRender(
    createHash('sha256')
      .update((authHeader ?? '').replace(/^Bearer\s+/i, ''))
      .digest('hex'),
  )
  if (rateLimit.limited) {
    return NextResponse.json(
      {error: 'Too many render requests. Wait a few minutes and try again.'},
      {status: 429, headers: corsHeaders},
    )
  }
  const refunded = async (body: Record<string, unknown>, status: number) => {
    await rateLimit.refund()
    return NextResponse.json(body, {status, headers: corsHeaders})
  }

  let sanityDocId: string | null = null
  // Sandbox / Blob handles, tracked for cleanup on success and error paths.
  let sandbox: Awaited<ReturnType<typeof createSandbox>> | null = null
  let sandboxPromise: ReturnType<typeof createSandbox> | null = null
  let stagedBlobPath: string | null = null
  // Local-render temp file, tracked for cleanup on success and error paths.
  let localFilePath: string | null = null
  let localBundleDir: string | null = null
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined

  try {
    const body = await req.json()
    // Dimensions and timing come from the registry and the rendered file, never
    // the request body: the composition defines its size, and duration can be
    // data-driven (`calculateMetadata`), so only the output knows it.
    const {compositionId, inputProps} = body
    const postId: unknown = body.postId
    const replace = body.replace === true

    if (!compositionId) {
      return refunded({error: 'Missing compositionId'}, 400)
    }

    const meta = findComposition(compositionId)
    if (!meta) {
      return refunded({error: `Unknown compositionId: ${compositionId}`}, 400)
    }

    const propsResult = meta.schema.safeParse(inputProps)
    if (!propsResult.success) {
      return refunded({error: 'Invalid inputProps', details: propsResult.error.flatten()}, 400)
    }
    const validatedProps = propsResult.data as {title: string}

    const disallowedField = findDisallowedMediaUrl(validatedProps, {
      projectId,
      dataset,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    })
    if (disallowedField) {
      return refunded(
        {
          error: `inputProps.${disallowedField} is not an allowed media URL (must be https on this project's cdn.sanity.io or this Cloudinary cloud; see RENDER_ALLOWED_MEDIA_HOSTS in docs/configuration.md)`,
        },
        400,
      )
    }

    if (typeof postId !== 'string' || !postId) {
      return refunded({error: 'Missing postId'}, 400)
    }
    const postExists = await sanityClient.fetch<boolean>(
      `count(*[_type == "post" && _id in [$postId, "drafts." + $postId]]) > 0`,
      {postId},
    )
    if (!postExists) {
      return refunded({error: `No post found for postId: ${postId}`}, 400)
    }

    const staleIds = await sanityClient.fetch<string[]>(
      `*[_type == "video" && status in ["rendering", "uploading"] && (!defined(renderStartedAt) || renderStartedAt < $cutoff)]._id`,
      {cutoff: new Date(Date.now() - STALE_AFTER_MS).toISOString()},
    )
    for (const id of staleIds) {
      await sanityClient
        .patch(id)
        .set({
          status: 'failed',
          errorMessage:
            'Render did not finish and was reclaimed (the function was likely killed mid-render). Render again.',
        })
        .commit()
        .catch(() => undefined)
    }

    const existing = await sanityClient.fetch<ExistingVideo[]>(
      `*[_type == "video" && post._ref == $postId && template == $template && status in ["ready", "rendering", "uploading"]]{ _id, _createdAt, status, renderStartedAt }`,
      {postId, template: compositionId},
    )

    const blocking =
      existing.find((doc) => doc.status !== 'ready' && !isStaleInFlight(doc)) ??
      (replace ? undefined : existing.find((doc) => doc.status === 'ready'))
    if (blocking) {
      return refunded(
        {success: true, documentId: blocking._id, status: blocking.status, idempotent: true},
        200,
      )
    }

    // Create the video doc (status: 'rendering'). It back-references its post;
    // we never write a videos[] array onto the post.
    const sanityDoc = await sanityClient.create({
      _type: 'video',
      title: `${validatedProps.title} — ${meta.label}`,
      status: 'rendering',
      renderStartedAt: new Date().toISOString(),
      post: {_type: 'reference', _ref: postId, _weak: true},
      format: 'mp4',
      template: compositionId,
      width: meta.width,
      height: meta.height,
      inputProps: JSON.stringify(validatedProps),
    })

    sanityDocId = sanityDoc._id
    console.log('Video document created with status: rendering', sanityDocId)

    const inFlight = await sanityClient.fetch<ExistingVideo[]>(
      `*[_type == "video" && post._ref == $postId && template == $template && status in ["rendering", "uploading"]]{ _id, _createdAt, status, renderStartedAt }`,
      {postId, template: compositionId},
    )
    const winner = inFlight
      .filter((doc) => !isStaleInFlight(doc))
      .sort((a, b) => a._createdAt.localeCompare(b._createdAt) || a._id.localeCompare(b._id))[0]
    if (winner && winner._id !== sanityDocId) {
      await sanityClient.delete(sanityDocId).catch(() => undefined)
      sanityDocId = null
      return refunded(
        {success: true, documentId: winner._id, status: winner.status, idempotent: true},
        200,
      )
    }

    // One Cloudinary asset per post + composition: the public_id is the full
    // post id plus the composition id, so a re-render (even after a title
    // change) overwrites its own asset and two posts never collide.
    const filename = `${postId}-${compositionId}`.replace(/[^a-zA-Z0-9_-]/g, '-')

    // Narrated renders are CPU-bound, so give them 8 vCPU on the sandbox to
    // render frames in parallel; promo/teaser stay on the default.
    const isLongForm = compositionId === 'article-narrated'
    const sandboxVcpus = isLongForm ? 8 : undefined

    let lastStage = 'starting'
    let lastRenderedFrames = 0
    let lastEncodedFrames = 0
    const localCancel = makeCancelSignal()
    const deadline = new Promise<never>((_, reject) => {
      deadlineTimer = setTimeout(() => {
        localCancel.cancel()
        reject(
          new Error(
            `Render exceeded soft timeout of ${SOFT_DEADLINE_MS / 1000}s ` +
              `(lastStage=${lastStage}, renderedFrames=${lastRenderedFrames}, ` +
              `encodedFrames=${lastEncodedFrames})`,
          ),
        )
      }, SOFT_DEADLINE_MS - (Date.now() - requestStartedAt))
    })
    deadline.catch(() => undefined)
    const beforeDeadline = <T,>(stage: string, work: Promise<T>): Promise<T> => {
      lastStage = stage
      return Promise.race([work, deadline])
    }

    // Produce the canonical MP4, then expose it to Cloudinary as `uploadSource`:
    // a local file path (local render) or a public Blob URL (sandbox render).
    // cloudinary.uploader.upload() accepts either.
    let uploadSource: string

    if (useLocalRender) {
      // Local fallback: render with headless Chromium on this machine. No
      // Vercel Sandbox, no Blob staging.
      localBundleDir = join(tmpdir(), `remotion-bundle-${randomUUID()}`)
      localFilePath = join(tmpdir(), `${compositionId}-${randomUUID()}.mp4`)
      await beforeDeadline(
        'local-render',
        renderLocally({
          bundleDir: localBundleDir,
          compositionId,
          inputProps: validatedProps,
          outputLocation: localFilePath,
          cancelSignal: localCancel.cancelSignal,
          onProgress: ({renderedFrames, encodedFrames}) => {
            lastRenderedFrames = renderedFrames
            lastEncodedFrames = encodedFrames
          },
        }),
      )
      uploadSource = localFilePath
    } else {
      // Unreachable — the guard above returns when the sandbox path lacks a
      // Blob token — but it narrows BLOB_TOKEN to a string for the upload below.
      if (!BLOB_TOKEN) {
        throw new Error('BLOB_READ_WRITE_TOKEN required for the Vercel Sandbox render path')
      }

      // Spin up a Vercel Sandbox. On Vercel resume from the build-time snapshot
      // (fast, includes the bundle); locally create a fresh one and add the
      // bundle per request.
      sweepStaleStagedRenders(BLOB_TOKEN).catch((sweepError) =>
        console.warn('Failed to sweep stale render staging blobs:', sweepError),
      )

      sandboxPromise = process.env.VERCEL
        ? restoreSnapshot({vcpus: sandboxVcpus})
        : createSandbox()
      sandbox = await beforeDeadline('sandbox-setup', sandboxPromise)

      // Default sandbox timeout is 5 min; narrated renders take 5–7 min of
      // work, so extend it (bounded by the route's maxDuration).
      if (isLongForm) {
        await beforeDeadline('sandbox-setup', sandbox.extendTimeout(25 * 60 * 1000))
      }

      if (!process.env.VERCEL) {
        localBundleDir = join(tmpdir(), `remotion-bundle-${randomUUID()}`)
        await beforeDeadline('bundle', bundleRemotionProject(localBundleDir))
        await beforeDeadline(
          'bundle-upload',
          addBundleToSandbox({sandbox, bundleDir: localBundleDir}),
        )
      }

      // Render inside the sandbox (output written to a path in the VM).
      lastStage = 'render'
      const renderPromise = renderMediaOnVercel({
        sandbox,
        compositionId,
        inputProps: validatedProps,
        codec: 'h264',
        // Match concurrency to vCPU count; the default auto-detect often
        // resolves to 1 in the sandbox and serializes frames.
        ...(sandboxVcpus ? {concurrency: sandboxVcpus} : {}),
        onProgress: (progress) => {
          lastStage = progress.stage
          if (progress.stage === 'render-progress') {
            lastRenderedFrames = progress.progress.renderedFrames
            lastEncodedFrames = progress.progress.encodedFrames
          }
        },
      })

      const {sandboxFilePath, contentType} = await Promise.race([renderPromise, deadline])

      // Stage the MP4 on Vercel Blob with a public URL so Cloudinary can fetch
      // it directly.
      stagedBlobPath = `${BLOB_STAGING_PREFIX}${sanityDocId}-${randomUUID()}.mp4`
      const {url: stagedBlobUrl} = await beforeDeadline(
        'blob-staging',
        uploadToVercelBlob({
          sandbox,
          sandboxFilePath,
          blobPath: stagedBlobPath,
          contentType,
          blobToken: BLOB_TOKEN,
          access: 'public',
        }),
      )
      uploadSource = stagedBlobUrl
    }

    // Upload to Cloudinary directly from the file path / Blob URL — no buffering.
    await sanityClient.patch(sanityDocId).set({status: 'uploading'}).commit()

    // Long-form eagers (youtube-1080p-mp4, podcast-mp3) take minutes; running
    // them sync would blow past `maxDuration`. Async eagers return immediately
    // and the deterministic variant URLs resolve lazily on first request.
    const uploadResult = (await beforeDeadline(
      'cloudinary-upload',
      cloudinary.uploader.upload(uploadSource, {
        resource_type: 'video',
        folder: 'template/videos',
        public_id: filename,
        overwrite: true,
        invalidate: true,
        eager: eagerTransformsFor(meta),
        eager_async: isLongForm,
      }),
    )) as {public_id: string; secure_url: string; duration?: number}

    // Cloudinary probes the uploaded MP4, so this is the real length — including
    // narrated readings, whose duration `calculateMetadata` computes at render
    // time. The registry seed is only a fallback if the probe is missing.
    const durationSeconds =
      typeof uploadResult.duration === 'number' && uploadResult.duration > 0
        ? uploadResult.duration
        : meta.defaultDurationFrames / meta.fps

    // Canonical MP4 is in Cloudinary now; drop the staging copy (best-effort) —
    // the local temp file or the Blob staging object, whichever produced it.
    try {
      if (localFilePath) {
        await unlink(localFilePath)
        localFilePath = null
      } else if (stagedBlobPath) {
        await deleteBlob(stagedBlobPath, {token: BLOB_TOKEN})
        stagedBlobPath = null
      }
    } catch (cleanupError) {
      console.warn('Failed to delete render staging file:', cleanupError)
    }

    // Snapshot every variant URL onto the doc. cloudName is required for the
    // upload above, but guard anyway and skip variants if absent.
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME

    // Stamp the Cloudinary SDK analytics signature onto every delivery URL we
    // persist, so Cloudinary attributes delivery to this integration (a
    // Partner-Built requirement). Transforms still come from VARIANTS.
    const cloudinaryUrl = cloudName
      ? withCloudinaryAnalytics(cloudName, uploadResult.secure_url)
      : uploadResult.secure_url
    const variants = cloudName
      ? snapshotVariants(cloudName, uploadResult.public_id, meta).map(
          (v) => ({...v, url: withCloudinaryAnalytics(cloudName, v.url)}),
        )
      : undefined

    // Cloudinary videos are immediately available — no webhook.
    await sanityClient
      .patch(sanityDocId)
      .set({
        status: 'ready',
        cloudinaryPublicId: uploadResult.public_id,
        cloudinaryUrl,
        duration: Math.round(durationSeconds * 10) / 10,
        renderedAt: new Date().toISOString(),
        ...(variants ? {variants} : {}),
      })
      .commit()

    const previous = await sanityClient.fetch<string[]>(
      `*[_type == "video" && post._ref == $postId && template == $template && status == "ready" && _id != $id]._id`,
      {postId, template: compositionId, id: sanityDocId},
    )
    for (const id of previous) {
      await sanityClient
        .patch(id)
        .set({status: 'replaced'})
        .commit()
        .catch((err) => console.warn('Failed to retire replaced video', id, err))
    }

    console.log('Video uploaded to Cloudinary, status: ready', {
      sanityDocId,
      cloudinaryPublicId: uploadResult.public_id,
    })

    return NextResponse.json(
      {
        success: true,
        documentId: sanityDocId,
        status: 'ready',
        cloudinaryUrl,
      },
      {status: 200, headers: corsHeaders},
    )
  } catch (error) {
    console.error('Render error:', error)

    // Mark the doc failed if it was created.
    if (sanityDocId) {
      try {
        await sanityClient
          .patch(sanityDocId)
          .set({
            status: 'failed',
            errorMessage: error instanceof Error ? error.message : 'Render failed',
          })
          .commit()
      } catch {
        // ignore patch errors during error handling
      }
    }

    // Clean up an orphaned staging file if a step after render threw.
    if (localFilePath) {
      try {
        await unlink(localFilePath)
      } catch {
        // ignore
      }
    }

    return NextResponse.json(
      {error: error instanceof Error ? error.message : 'Render failed'},
      {status: 500, headers: corsHeaders},
    )
  } finally {
    clearTimeout(deadlineTimer)
    // Stop explicitly to release the slot now rather than at the idle timeout.
    if (sandbox) {
      await sandbox
        .stop(stagedBlobPath ? {blocking: true, signal: AbortSignal.timeout(20_000)} : undefined)
        .catch(() => undefined)
    } else if (sandboxPromise) {
      const lateStop = sandboxPromise.then((late) => late.stop()).catch(() => undefined)
      after(() => lateStop)
    }
    if (stagedBlobPath) {
      await deleteBlob(stagedBlobPath, {token: BLOB_TOKEN}).catch((cleanupError) =>
        console.warn('Failed to delete render staging blob:', cleanupError),
      )
    }
    if (localBundleDir) {
      await rm(localBundleDir, {recursive: true, force: true}).catch(() => undefined)
    }
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {status: 200, headers: corsHeaders})
}
