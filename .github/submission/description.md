The most common way people lose a crypto wallet is a phished seed phrase: a fake "sync" page, a support DM, a poisoned download. The person types their 12 words, and the wallet is emptied.

QoreChain asks every transaction for two signatures, a classical one and a post-quantum ML-DSA-87 one. But the chain's own wallet derives that second key from the same 12 words, so a phished phrase still gets both.

Kannuki keeps the second key out of the words. It is made from 32 random bytes on your device, sealed behind your passkey (Face ID, Touch ID, Windows Hello or your phone), backed up by a separate code on paper, and registered on chain as the account's first transaction. From then on QoreChain itself refuses anything signed with the 12 words alone (pqc 21, at CheckTx: no block, no fee).

Try it: make a wallet at kannuki.xyz/app with one Face ID, then Security → Test your protection signs three real attacks with only your 12 words (send everything, change the lock, open an EVM window) and the chain refuses every one. Or take the published 12 words of the funded wallet at kannuki.xyz/rob-me into any wallet you like.

Around that sits a complete everyday wallet:
- Send (contacts, @handles, scan, IBC), receive with a QR or a request link, readable reviews and receipts with the chain's proof.
- Swap on QoreChain's AMM (best route, two hops in one transaction, slippage, impact guard) and scan to pay, including paying a request in a token you don't hold with QOR.
- Earn: staking with validators, staking-tier locks (+1.5/3/5%), and a savings vault whose every withdrawal is checked on chain by pqcVerify.
- Security: test your protection with your own words, change lock (new second key for every account, resumable), reveal words, a daily allowance (small payments without Face ID, limits enforced by the chain), and phone approval (the second key lives on your phone; the laptop prepares, the phone approves).
- Ask Kannuki: type or say "pay Mama 2 fUSD" in English, French, Turkish or Pidgin and the right screen opens filled in (OpenAI's GPT-6 Luna for typing, an ElevenLabs voice agent for talking). It never approves anything.

It runs in the browser on a phone or a laptop, as an Android app (kannuki.xyz/docs/android), and as a Chrome extension (toolbar popup, side panel, full tab) built from the same screens: kannuki.xyz/docs/extension. Apps connect to the extension like any wallet: it shows up as installed in an app's own Connect list (EIP-6963), and an app can ask it to connect, sign in with both keys, pay, send, swap and stake in one approved transaction, and call contracts from ordinary EVM code. Contract calls go out on QoreChain's native lane signed by both keys, so no EVM window is ever opened. Each request opens the extension's own window naming the site. Live example: kannuki.xyz/connect.

Live on QoreChain testnet (qorechain-diana) at kannuki.xyz, with send, receive and stake on mainnet. Docs: kannuki.xyz/docs (and kannuki.xyz/llms-full.txt for AI-assisted review).
