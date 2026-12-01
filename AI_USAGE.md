# How AI is used in Kannuki

Kannuki uses AI in two places: inside the product, and to build it.

## In the product
- **Command bar (type or speak):** a request such as "pay Mama 12 fUSD" is turned into a structured intent by Claude (Anthropic API, structured output) and opens the matching sheet already filled in. It never approves anything: every payment still needs the owner's Face ID or fingerprint. (Built in stage S12; details land here then.)
- **Voice:** an ElevenLabs conversational agent whose tools fill the same sheets, with the browser's own speech recognition as a fallback.

## To build it
- **Claude Code (Claude Opus)** is the lead engineer: research, the build plan, every line of product code, the contracts and their tests, and the end-to-end walks of the deployed app.
- **Codex** captured the reference screens used for the UX study and reviews the plan and the code at checkpoints.
- **QoreChain's QCAI auditor** audits the vault contracts in two stages (`docs/audit/`, `docs/AUDIT.md`).

Every chain claim in this repo is backed by a testnet transaction hash, and every refusal shown in the app comes from the chain itself.
