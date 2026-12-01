/**
 * The command bar: turn what someone typed or said ("pay Mama 12 fUSD", "envoie 5 QOR à Ada") into one intent that
 * opens the matching sheet, filled in. It never approves anything and never states balances: numbers shown to the
 * person come from the chain, not from the model. Claude (Haiku 5.5) with structured output.
 */
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'
import { ipHash, rateLimit } from '@/server/rate-limit'

const Intent = z.object({
  intent: z.enum(['send', 'receive', 'swap', 'stake', 'vault', 'balance', 'navigate', 'help', 'unknown']),
  token: z
    .string()
    .nullable()
    .describe('Token symbol as the person meant it, e.g. QOR, fUSD, fETH, fBTC, ATOM; null if not said'),
  amount: z
    .string()
    .nullable()
    .describe('Amount as a plain decimal string, e.g. "12" or "0.5"; null if not said'),
  recipient: z
    .string()
    .nullable()
    .describe('Who to pay exactly as said: a contact name, an @handle or an address; null if none'),
  place: z.enum(['home', 'earn', 'activity', 'security']).nullable().describe('For navigate: where to go'),
  reply: z
    .string()
    .describe(
      'One short sentence back to the person, in their language, saying what you are opening or asking',
    ),
  choices: z
    .array(z.string())
    .nullable()
    .describe('When the recipient is ambiguous: the matching contact names to choose from'),
})

const Body = z.object({
  text: z.string().trim().min(1).max(300),
  contacts: z.array(z.string().max(40)).max(50).default([]),
  tokens: z.array(z.string().max(12)).max(30).default([]),
})

const SYSTEM = `You turn one message to a crypto wallet into a single intent. The wallet is Kannuki, on QoreChain (coin: QOR; test tokens fUSD, fETH, fBTC; IBC tokens like ATOM).
Rules:
- Only fill what the person actually said. Never invent amounts, tokens or recipients.
- recipient: copy exactly what they said (a name, an @handle, or an address). If several contacts could match a name, set choices to those contact names and ask which one in reply.
- Swaps ("swap 5 QOR to fUSD", "change my fUSD to QOR") → intent swap: token = what they pay with, amount = how much of it, recipient = the token they want to get.
- "how much do I have", "my balance" → intent balance (the wallet shows the numbers; you never state amounts).
- Questions about how the wallet or its protection works → intent help, with a one-sentence answer in reply.
- Anything you can't map → intent unknown with a short reply suggesting what they can say.
- Reply in the same language the person used (English, French, Turkish, Nigerian Pidgin, or other). One short sentence.
- You only prepare actions; the person always reviews and approves with Face ID.`

/** Whether typed answers are on, so the sheet can say so before anyone types. */
export function GET(): Response {
  return Response.json({ available: Boolean(process.env.ANTHROPIC_API_KEY) })
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ error: 'ai-unavailable' }, { status: 503 })
  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'bad-request' }, { status: 400 })
  if (!rateLimit(`cmd:${ipHash(request)}`, 30, 60 * 60 * 1000).ok)
    return Response.json({ error: 'rate-limited' }, { status: 429 })
  const { text, contacts, tokens } = parsed.data
  const client = new Anthropic()
  try {
    const response = await client.messages.parse({
      model: 'claude-haiku-5-5',
      max_tokens: 1024,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'low', format: zodOutputFormat(Intent) },
      messages: [
        {
          role: 'user',
          content: `Contacts: ${contacts.join(', ') || 'none'}\nTokens held: ${tokens.join(', ') || 'none'}\n\nMessage: ${text}`,
        },
      ],
    })
    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      return Response.json({
        intent: 'unknown',
        reply: 'I can’t help with that one. Try “send 5 QOR to Ada”.',
      })
    }
    return Response.json(response.parsed_output)
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return Response.json({ error: 'busy' }, { status: 429 })
    if (error instanceof Anthropic.APIError)
      return Response.json({ error: 'ai-unavailable' }, { status: 503 })
    throw error
  }
}
