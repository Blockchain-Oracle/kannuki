/**
 * The ElevenLabs agent behind "Talk to Kannuki".
 *   pnpm tsx --conditions=react-server scripts/voice-agent.ts create    make it; prints the agent id for ELEVENLABS_AGENT_ID
 *   ELEVENLABS_AGENT_ID=… pnpm tsx --conditions=react-server scripts/voice-agent.ts update   bring it up to src/server/voice.ts
 * Needs ELEVENLABS_API_KEY in the environment. Prints ids only.
 */
import { createVoiceAgent, updateVoiceAgent } from '../src/server/voice'

const cmd = process.argv[2]
if (cmd === 'create') console.log('agent id:', await createVoiceAgent())
else if (cmd === 'update') {
  await updateVoiceAgent()
  console.log('updated')
} else console.log('usage: voice-agent.ts create | update')
