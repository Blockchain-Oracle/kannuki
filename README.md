# Kannuki

A QoreChain wallet whose second key is locked behind your Face ID or fingerprint, never in your 12 words, so a phished seed phrase can't move a coin.

QoreChain asks for two signatures on every transaction: the classical one from your 12 words and a post-quantum ML-DSA-87 one. Kannuki makes the second key at random on your device, seals it behind your passkey and keeps a paper backup code apart from your words. Someone who phishes your 12 words gets only half of what the chain demands, and the chain itself refuses them.

Built for **Build Before Q-Day: The QoreChain Developer Fest** (Post-Quantum dApp). Work in progress; the full README, docs and live links arrive as each stage ships.

| Part | Where |
|---|---|
| Web app (Next.js) | `apps/web` |
| Savings vault contracts (Foundry, scaffolded with `create-qorechain-dapp` 0.14.0) | `contracts` |
| Audit files | `docs/audit` |

Built on QoreChain. MIT licensed.
