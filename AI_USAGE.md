# How AI is used in Kannuki

Kannuki uses AI in two places: inside the product, and to build it.

## In the product
- **Ask Kannuki, typed** ([`api/command/route.ts`](apps/web/src/app/api/command/route.ts), [`command-sheet.tsx`](apps/web/src/features/command/command-sheet.tsx)). A request like "pay Mama 12 fUSD" or "combien j'ai ?" goes to Claude Haiku 5.5, which returns structured output: one intent (send, receive, vault, stake, balance, navigate, help) with only the token, amount and recipient the person actually said. The wallet then opens that sheet, filled in. Names match the device's own contacts; when several match, it asks which one. Balance answers are read from the chain, not from the model. Rate limited per IP.
- **Talk to Kannuki, live voice** ([`server/voice.ts`](apps/web/src/server/voice.ts), [`features/voice/voice.tsx`](apps/web/src/features/voice/voice.tsx)). An ElevenLabs agent listens and speaks, with Claude Haiku 5.5 as its model. Its six client tools run in the person's browser: `open_send`, `open_receive`, `open_vault`, `go_to`, `get_balances`, `get_protection`. They open the same sheets the buttons do while the call stays up, and any amount it says comes from `get_balances`. It detects the language (English, French, Turkish, Pidgin). It refuses to hear a seed phrase. The browser gets a one-conversation token; the key stays on the server. Where voice can't start, the browser's own dictation fills the typed box.
- **Never approves.** Both the typed and the voice paths only prepare a screen. Every payment, vault move or key change still ends in the owner's Face ID or fingerprint, and the chain's own second-signature check.

## To build it
- **Claude Code (Anthropic's Claude)** is the lead engineer: research, the build plan, every line of product code, the contracts and their tests, the Chrome extension and the Android wrapper, and the end-to-end walks of the deployed app. Those walks are scripts it wrote and reruns after every deploy: a real Chrome with the built extension talking to a real page (32 checks), the rules a site's request must pass (26 cases), and every public page at phone and laptop widths (30 checks).
- **Codex** is the second reviewer, a different model reading the code without the builder's framing. It captured the reference screens for the UX study and reviews the plan and the code at checkpoints. Its security review of the site connector changed the design: the list of what a site may ask became an allowlist of exact message types, and every answer was bound to the page load that asked (eight findings, all taken). A second pass on connected accounts added a last-moment check before any signature and made a missing record fail closed (four of five taken; the fifth grants nothing).
- **A separate reviewer agent** grades each screen from its screenshots against a written rubric and the owner's reference frames; its findings are fixed before the next stage (the 2 Dec redesign went through it).
- **ElevenLabs text-to-speech** narrates the demo and the extension's install video; the pictures in both are recordings of the live product.
- **QoreChain's QCAI auditor** audits the vault contracts in two stages (`docs/audit/`, `docs/AUDIT.md`).

Every chain claim in this repo is backed by a testnet transaction hash, and every refusal shown in the app comes from the chain itself.
