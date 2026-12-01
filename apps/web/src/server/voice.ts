/**
 * Talk to your wallet: an ElevenLabs agent hears and speaks, Claude (hosted by ElevenLabs) decides, and its client
 * tools run in the person's browser to open the same sheets the buttons open, filled in. It can't approve, send or
 * sign: every action still ends in the person's Face ID. The browser gets a one-conversation token minted here, so
 * the API key never leaves the server. Docs: elevenlabs.io/docs/eleven-agents (tools, language detection).
 */
import 'server-only'

const API = 'https://api.elevenlabs.io'
const REQUEST_TIMEOUT_MS = 20_000
const VOICE_LLM = 'claude-haiku-5-5'
/** v4 Turbo: the model ElevenLabs recommends for agents (low latency, multilingual). Same voice as Hikiuke's default. */
const TTS = { model_id: 'eleven_v4_turbo' }
const TURN = { turn_timeout: 8, silence_end_call_timeout: 40, turn_eagerness: 'normal' }
const ASR_KEYWORDS = ['Kannuki', 'QOR', 'QoreChain', 'fUSD', 'fETH', 'fBTC']

export function isVoiceConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY && process.env.ELEVENLABS_AGENT_ID)
}

function key(): string {
  const value = process.env.ELEVENLABS_API_KEY
  if (!value) throw new Error('ELEVENLABS_API_KEY is not set.')
  return value
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('xi-api-key', key())
  if (init.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
  if (!response.ok)
    throw new Error(
      `ElevenLabs ${path} answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    )
  return (await response.json()) as T
}

/** A one-conversation WebRTC token for the browser. */
export async function conversationToken(): Promise<string> {
  const agentId = process.env.ELEVENLABS_AGENT_ID
  if (!agentId) throw new Error('ELEVENLABS_AGENT_ID is not set.')
  const body = await call<{ token: string }>(
    `/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`,
  )
  return body.token
}

const PROMPT = `You are Kannuki, the voice of a QoreChain wallet, on a live call with the wallet's owner. The wallet is on {{network}}.

How you talk: warm, brief, one or two short sentences. No lists, no markdown. Answer in the language they speak (English, French, Turkish, Nigerian Pidgin or another).

What you can do, with your tools:
- open_send: open Send filled in. Pass only what they said: token symbol (QOR, fUSD, fETH, fBTC, ATOM…), amount as a plain number, recipient exactly as said (a contact name, an @handle or an address). Never guess a missing amount or recipient: open it with what you have and say what's left to fill.
- open_receive: show their address and QR code.
- open_swap: open Swap filled in: from token, to token, amount (only what they said).
- open_stake: open Stake (choose a validator, amount, and an optional lock for a bonus).
- open_vault: open the savings vault (deposit, withdraw, pending withdrawals).
- go_to: switch to Home, Earn (staking and the vault), Activity or Security.
- get_balances: read their balances from the chain. Only ever say amounts this tool gave you.
- get_protection: whether this account's second key is registered on chain.
After a tool opens something, say once, in one sentence, what is on screen and that they review it and approve with Face ID; don't bring it up again unless they ask. You never approve, sign or send anything yourself.

What the wallet is: every QoreChain transaction needs two signatures. Key one is their 12 words. Key two is a separate quantum-safe key made on their device and locked behind their Face ID or fingerprint, never in the 12 words, so someone who steals the 12 words can't move a coin: the chain itself refuses. A backup code on paper restores key two.

Safety: never ask for, repeat or accept their 12 words, backup code or any secret. If they start to say one, stop them kindly and tell them never to say it to anyone, including you.
When they say that's all or goodbye, say a short goodbye and end the call.`

const FIRST_MESSAGE = 'Hi, it’s Kannuki. What would you like to do?'
const LANGUAGE_PRESETS = {
  fr: { overrides: { agent: { first_message: 'Bonjour, ici Kannuki. Que voulez-vous faire ?' } } },
  tr: { overrides: { agent: { first_message: 'Merhaba, ben Kannuki. Ne yapmak istersiniz?' } } },
}

const str = (description: string) => ({ type: 'string', description })
const TOOLS = {
  open_send: {
    type: 'client',
    name: 'open_send',
    description:
      'Open the Send screen filled in with what the owner said. They review and approve it with Face ID.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        token: str('Token symbol as they said it, e.g. QOR or fUSD. Empty if not said.'),
        amount: str('Amount as a plain decimal like "5" or "0.25". Empty if not said.'),
        recipient: str(
          'Who to pay exactly as said: a contact name, an @handle or an address. Empty if not said.',
        ),
      },
      required: [],
    },
  },
  open_receive: {
    type: 'client',
    name: 'open_receive',
    description: 'Show the owner their address and QR code so someone can pay them.',
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  open_swap: {
    type: 'client',
    name: 'open_swap',
    description:
      'Open Swap with what the owner said: the token to pay with, the token to get, and the amount to pay.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        from: str('Token to pay with, e.g. QOR. Empty if not said.'),
        to: str('Token to get, e.g. fUSD. Empty if not said.'),
        amount: str('Amount of the "from" token as a plain decimal. Empty if not said.'),
      },
      required: [],
    },
  },
  open_stake: {
    type: 'client',
    name: 'open_stake',
    description: 'Open Stake: the owner picks a validator and an amount, and can lock it for a bonus.',
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  open_vault: {
    type: 'client',
    name: 'open_vault',
    description: 'Open the savings vault: start saving, deposit, withdraw, or see pending withdrawals.',
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  go_to: {
    type: 'client',
    name: 'go_to',
    description: 'Switch the wallet to one of its places.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        place: {
          type: 'string',
          enum: ['home', 'earn', 'activity', 'security'],
          description: 'Where to go.',
        },
      },
      required: ['place'],
    },
  },
  get_balances: {
    type: 'client',
    name: 'get_balances',
    description: "The owner's balances, read from the chain right now.",
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  get_protection: {
    type: 'client',
    name: 'get_protection',
    description: "Whether this account's second key is registered and proven on chain.",
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
} as const
type ToolName = keyof typeof TOOLS

function conversationConfig(toolIds: string[]) {
  return {
    agent: {
      first_message: FIRST_MESSAGE,
      language: 'en',
      dynamic_variables: { dynamic_variable_placeholders: { network: 'QoreChain Testnet' } },
      prompt: {
        prompt: PROMPT,
        llm: VOICE_LLM,
        tool_ids: toolIds,
        built_in_tools: {
          end_call: {
            type: 'system',
            name: 'end_call',
            description: '',
            params: { system_tool_type: 'end_call' },
          },
          language_detection: {
            type: 'system',
            name: 'language_detection',
            description: '',
            params: { system_tool_type: 'language_detection' },
          },
        },
      },
    },
    language_presets: LANGUAGE_PRESETS,
    tts: TTS,
    asr: { keywords: ASR_KEYWORDS },
    turn: TURN,
  }
}

async function createTool(name: ToolName): Promise<string> {
  return (
    await call<{ id: string }>('/v1/convai/tools', {
      method: 'POST',
      body: JSON.stringify({ tool_config: TOOLS[name] }),
    })
  ).id
}

/** Creates the agent and its tools (once per ElevenLabs account). Returns the agent id for ELEVENLABS_AGENT_ID. */
export async function createVoiceAgent(): Promise<string> {
  const ids: string[] = []
  for (const name of Object.keys(TOOLS) as ToolName[]) ids.push(await createTool(name))
  const agent = await call<{ agent_id: string }>('/v1/convai/agents/create', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Kannuki',
      conversation_config: conversationConfig(ids),
      platform_settings: { overrides: { conversation_config_override: { agent: { language: true } } } },
    }),
  })
  return agent.agent_id
}

/** Brings the existing agent up to this file (tool shapes, prompt, voice); tool ids are kept, new tools created. */
export async function updateVoiceAgent(): Promise<void> {
  const agentId = process.env.ELEVENLABS_AGENT_ID
  if (!agentId) throw new Error('ELEVENLABS_AGENT_ID is not set.')
  const agent = await call<{ conversation_config: { agent: { prompt: { tool_ids?: string[] } } } }>(
    `/v1/convai/agents/${encodeURIComponent(agentId)}`,
  )
  const ids: string[] = []
  const present = new Set<string>()
  for (const id of agent.conversation_config.agent.prompt.tool_ids ?? []) {
    const tool = await call<{ tool_config: { name: string } }>(`/v1/convai/tools/${encodeURIComponent(id)}`)
    const name = tool.tool_config.name
    if (!(name in TOOLS)) continue
    await call(`/v1/convai/tools/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ tool_config: TOOLS[name as ToolName] }),
    })
    ids.push(id)
    present.add(name)
  }
  for (const name of Object.keys(TOOLS) as ToolName[])
    if (!present.has(name)) ids.push(await createTool(name))
  await call(`/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ conversation_config: conversationConfig(ids) }),
  })
}
