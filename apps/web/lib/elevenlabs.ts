import type {WordTiming} from '@template/video-core/registry'

export type GenerateSpeechArgs = {
  text: string
  voiceId: string
  modelId?: string
  voiceSettings?: {
    stability?: number
    similarity_boost?: number
    style?: number
    use_speaker_boost?: boolean
  }
}

const DEFAULT_MODEL = 'eleven_multilingual_v2'
const DEFAULT_VOICE_SETTINGS = {
  stability: 0.5,
  similarity_boost: 0.75,
  style: 0.3,
  use_speaker_boost: true,
}

export async function generateSpeechMp3(args: GenerateSpeechArgs): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY is not set. Add it to apps/web/.env.local.')
  }

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${args.voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: args.text,
      model_id: args.modelId ?? DEFAULT_MODEL,
      voice_settings: {...DEFAULT_VOICE_SETTINGS, ...args.voiceSettings},
    }),
  })

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(`ElevenLabs ${res.status} ${res.statusText}: ${errBody.slice(0, 500)}`)
  }

  return Buffer.from(await res.arrayBuffer())
}

// Pay-as-you-go rate (https://elevenlabs.io/pricing); pinned-tier subscribers should swap this.
const USD_PER_1000_CHARS = 0.3

export function estimateSpeechCostUsd(charCount: number): number {
  return (charCount / 1000) * USD_PER_1000_CHARS
}

type ForcedAlignmentResponse = {
  words?: Array<{text?: string; start?: number; end?: number}>
}

/** Word timings relative to the clip's own start; aligns existing audio, never regenerates it. */
export async function forceAlignWords(audio: Buffer, text: string): Promise<WordTiming[]> {
  const apiKey = process.env.ELEVENLABS_API_KEY
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY is not set. Add it to apps/web/.env.local.')
  }

  const form = new FormData()
  // Let fetch set the multipart boundary — do NOT set Content-Type manually.
  form.append('file', new Blob([new Uint8Array(audio)], {type: 'audio/mpeg'}), 'chunk.mp3')
  form.append('text', text)

  const res = await fetch('https://api.elevenlabs.io/v1/forced-alignment', {
    method: 'POST',
    headers: {'xi-api-key': apiKey},
    body: form,
  })

  if (!res.ok) {
    const errBody = await res.text().catch(() => '')
    throw new Error(
      `ElevenLabs forced-alignment ${res.status} ${res.statusText}: ${errBody.slice(0, 500)}`,
    )
  }

  const data = (await res.json()) as ForcedAlignmentResponse
  return (data.words ?? [])
    .filter(
      (w) => typeof w.text === 'string' && typeof w.start === 'number' && typeof w.end === 'number',
    )
    .map((w) => ({text: w.text as string, start: w.start as number, end: w.end as number}))
}
