// Deterministic public_ids let repeat renders hit Cloudinary cache instead of re-billing ElevenLabs.

import {createHash} from 'node:crypto'
import {v2 as cloudinary, type UploadApiResponse} from 'cloudinary'

export function configureCloudinaryFromEnv(): void {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  })
}

/** Same text + voice + model → same id → Cloudinary cache hit. */
export function computeChunkId(text: string, voiceId: string, modelId: string): string {
  return createHash('sha256')
    .update(JSON.stringify({text, voiceId, modelId}))
    .digest('hex')
    .slice(0, 16)
}

export function voiceoverPublicId(postId: string, chunkId: string): string {
  return `voiceover/${postId}/${chunkId}`
}

export type VoiceoverUpload = {
  url: string
  durationSeconds: number
}

/** Non-404 Cloudinary errors bubble up so we fail loud rather than silently re-bill ElevenLabs. */
export async function existingVoiceoverUrl(publicId: string): Promise<VoiceoverUpload | null> {
  try {
    // Without `media_metadata: true` Cloudinary omits `duration`, even for audio assets.
    const res = await cloudinary.api.resource(publicId, {
      resource_type: 'video',
      media_metadata: true,
    })
    return {
      url: res.secure_url as string,
      durationSeconds: typeof res.duration === 'number' ? res.duration : 0,
    }
  } catch (err) {
    // 404 shape varies by SDK version: `error.http_code` or top-level `http_code`.
    const e = err as {http_code?: number; error?: {http_code?: number}}
    const code = e?.http_code ?? e?.error?.http_code
    if (code === 404) return null
    throw err
  }
}

export function uploadVoiceoverMp3(publicId: string, mp3: Buffer): Promise<VoiceoverUpload> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: 'video',
        format: 'mp3',
        overwrite: true,
      },
      (err, result: UploadApiResponse | undefined) => {
        if (err) return reject(err)
        if (!result?.secure_url) return reject(new Error('Cloudinary returned no URL'))
        // `duration` isn't on UploadApiResponse's type, but Cloudinary populates it for video-type uploads.
        const duration = (result as unknown as {duration?: unknown}).duration
        resolve({
          url: result.secure_url,
          durationSeconds: typeof duration === 'number' ? duration : 0,
        })
      },
    )
    stream.end(mp3)
  })
}
