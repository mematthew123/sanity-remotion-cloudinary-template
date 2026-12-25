import {NextRequest, NextResponse} from 'next/server'
import {generateVoiceoverForPost} from '@/lib/voiceoverGenerate'
import {authorizeStudioRequest} from '@/lib/validateStudioUser'

const RENDER_SECRET = process.env.VIDEO_RENDER_SECRET

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
}

// Long posts (30+ chunks) against ElevenLabs' rate-limited TTS can take ~3 minutes.
export const maxDuration = 800

export async function OPTIONS() {
  return new NextResponse(null, {status: 200, headers: corsHeaders})
}

function jsonResponse(body: unknown, init?: ResponseInit) {
  return NextResponse.json(body, {
    ...init,
    headers: {...corsHeaders, ...(init?.headers ?? {})},
  })
}

export async function POST(req: NextRequest) {
  if (!process.env.ELEVENLABS_API_KEY) {
    return jsonResponse({error: 'ELEVENLABS_API_KEY not configured'}, {status: 500})
  }

  const authHeader = req.headers.get('authorization')
  if (!(await authorizeStudioRequest(authHeader, RENDER_SECRET))) {
    return jsonResponse({error: 'Unauthorized'}, {status: 401})
  }

  const body = (await req.json().catch(() => ({}))) as {
    postId?: string
    voiceId?: string
    modelId?: string
    dryRun?: boolean
  }
  if (!body.postId) return jsonResponse({error: 'Missing postId'}, {status: 400})

  const voiceId = body.voiceId ?? process.env.ELEVENLABS_VOICE_ID
  if (!voiceId) {
    return jsonResponse(
      {error: 'No voice id. Pass voiceId in body or set ELEVENLABS_VOICE_ID on the web app.'},
      {status: 400},
    )
  }

  try {
    const result = await generateVoiceoverForPost({
      postId: body.postId,
      voiceId,
      modelId: body.modelId,
      dryRun: body.dryRun ?? false,
    })
    return jsonResponse({ok: true, ...result})
  } catch (err) {
    console.error('Voiceover generation failed:', err)
    return jsonResponse(
      {error: err instanceof Error ? err.message : 'Generation failed'},
      {status: 500},
    )
  }
}
