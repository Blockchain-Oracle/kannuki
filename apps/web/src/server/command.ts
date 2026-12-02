import 'server-only'

/**
 * Ask Kannuki's reader: turn what someone typed or said ("pay Mama 12 fUSD", "envoie 5 QOR à Ada") into one intent
 * that opens the matching sheet, filled in. It never approves anything and never states balances: numbers shown to
 * the person come from the chain, not from the model. OpenAI (GPT-6 Luna, their small model for short focused
 * tasks) with a strict structured answer; the request is not stored on OpenAI's side.
 */
import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import { z } from 'zod'

export const COMMAND_MODEL = 'gpt-6-luna'

export const Intent = z.object({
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
export type CommandIntent = z.infer<typeof Intent>

const SYSTEM = `You turn one message to a crypto wallet into a single intent. The wallet is Kannuki, on QoreChain (coin: QOR; test tokens fUSD, fETH, fBTC; IBC tokens like ATOM).
Intents:
- send: pay or send someone a token ("send 5 QOR to Ada", "pay Mama 12 fUSD").
- receive: they want to be paid or to see their own address or QR ("show my address", "receive", "my QR", "how do I get paid").
- swap: change one token for another ("swap 5 QOR to fUSD", "change my fUSD to QOR"): token = what they pay with, amount = how much of it, recipient = the token they want to get.
- stake: stake, delegate, earn on or lock QOR ("stake 10 QOR", "lock 20 QOR for 3 months").
- vault: anything about savings or the vault ("start saving", "save 5 QOR", "put 2 QOR in my vault", "take 1 QOR out of savings").
- balance: "how much do I have", "my balance" (the wallet shows the numbers; you never state amounts).
- navigate: open a place, with place = home, earn, activity or security ("open security", "go to activity").
- help: a question about how the wallet or its protection works; answer it in one sentence in reply.
- unknown: anything else; reply with a short suggestion of what they can say.
Facts for help answers (say nothing beyond them): every QoreChain transaction needs two signatures. The first key comes from the 12 words. The second key is made at random on the person's device, sealed behind their Face ID or fingerprint, never inside the 12 words, and registered on QoreChain, so the chain itself refuses anything signed with the 12 words alone. A separate backup code on paper restores the second key. The savings vault makes big withdrawals wait 24 hours. Kannuki never asks for the 12 words.
Rules:
- Only fill what the person actually said. Never invent amounts, tokens or recipients.
- recipient: copy exactly what they said (a name, an @handle, or an address). If several contacts could match a name, set choices to those contact names and ask which one in reply.
- reply: one short sentence in the language of the message itself (English, French, Turkish, Nigerian Pidgin, or other). A person's name or a token name never decides the language.
- You only prepare screens. Never say something was sent, approved or done; for send, swap, stake and vault the person reviews and approves on the next screen.`

export const commandAvailable = () => Boolean(process.env.OPENAI_API_KEY)

export type CommandResult = { ok: true; intent: CommandIntent } | { ok: false; why: 'busy' | 'unavailable' }

/** One typed request → one intent. A refusal or an unreadable answer becomes "unknown", never a guess. */
export async function readCommand(
  text: string,
  contacts: string[],
  tokens: string[],
): Promise<CommandResult> {
  const client = new OpenAI()
  try {
    const response = await client.responses.parse({
      model: COMMAND_MODEL,
      instructions: SYSTEM,
      input: `Contacts: ${contacts.join(', ') || 'none'}\nTokens held: ${tokens.join(', ') || 'none'}\n\nMessage: ${text}`,
      text: { format: zodTextFormat(Intent, 'intent') },
      // A one-line classification: no deliberate reasoning needed, and nothing kept on the provider's side.
      reasoning: { effort: 'none' },
      max_output_tokens: 600,
      store: false,
    })
    const parsed = response.output_parsed
    if (!parsed)
      return {
        ok: true,
        intent: {
          intent: 'unknown',
          token: null,
          amount: null,
          recipient: null,
          place: null,
          reply: 'I can’t help with that one. Try “send 5 QOR to Ada”.',
          choices: null,
        },
      }
    return { ok: true, intent: parsed }
  } catch (error) {
    if (error instanceof OpenAI.RateLimitError) return { ok: false, why: 'busy' }
    if (error instanceof OpenAI.APIError) return { ok: false, why: 'unavailable' }
    throw error
  }
}
