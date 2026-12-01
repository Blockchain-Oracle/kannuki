/**
 * Starts a voice call with the wallet: a one-conversation token for the ElevenLabs agent (the key stays here).
 * Without ElevenLabs set up, or when the token can't be minted, the app types instead (engine "none").
 */
import { ipHash, rateLimit } from '@/server/rate-limit'
import { conversationToken, isVoiceConfigured } from '@/server/voice'

export async function GET(request: Request): Promise<Response> {
  if (!isVoiceConfigured()) return Response.json({ engine: 'none' })
  if (!rateLimit(`voice:${ipHash(request)}`, 12, 60 * 60 * 1000).ok)
    return Response.json({ engine: 'none', error: 'rate-limited' }, { status: 429 })
  try {
    return Response.json({ engine: 'elevenlabs', token: await conversationToken() })
  } catch (error) {
    console.warn('[voice] token failed', error instanceof Error ? error.message : error)
    return Response.json({ engine: 'none' })
  }
}
