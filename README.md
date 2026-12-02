<p align="center">
  <a href="https://kannuki.xyz">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png">
      <img src=".github/assets/banner-light.png" alt="Kannuki: the QoreChain wallet a stolen seed phrase can't empty. A post-quantum second key, locked behind your Face ID and never in your 12 words. QoreChain itself refuses the words alone." width="100%">
    </picture>
  </a>
</p>

<h1 align="center">Kannuki · 閂</h1>

<p align="center"><i>Your 12 words can leak. Your coins stay.</i><br/><b>The QoreChain wallet a stolen seed phrase can't empty.</b></p>

<p align="center">
  <b><a href="https://kannuki.xyz/app">Open the wallet</a> · <a href="https://kannuki.xyz/rob-me">Try to rob me</a> · <a href="https://kannuki.xyz/docs/extension">Chrome extension</a> · <a href="https://kannuki.xyz/docs/android">Android app</a> · <a href="https://kannuki.xyz/connect">See an app use it</a> · <a href="https://kannuki.xyz/docs">Docs</a> · <a href="https://kannuki.xyz/docs/judges">Two minutes for judges</a> · <a href="#proof">On-chain proof</a></b>
</p>

**A QoreChain wallet whose post-quantum second key is locked behind your Face ID or fingerprint, never in your 12 words, so a phished seed phrase can't move a coin.** QoreChain asks every transaction for two signatures: a classical one and a post-quantum ML-DSA-87 one. Kannuki makes the second key from 32 random bytes on your device, seals it behind your passkey, and registers it on chain as the account's first transaction. From then on QoreChain itself refuses anything signed with the 12 words alone (`pqc` 21).

Around that sits a full wallet: send, receive, swap on QoreChain's pools, scan to pay, stake (with staking-tier locks), a savings vault whose withdrawals `pqcVerify` checks on chain, a daily allowance, phone approval, and Ask Kannuki by text or voice. It runs **in the browser on a phone or a laptop, as an Android app, and as a Chrome extension** (toolbar popup, side panel, full tab) that apps connect to like any wallet.

Built for **[Build Before Q-Day: The QoreChain Developer Fest](https://build.qorechain.io)** · Post-Quantum dApp · Best AI-Native Build. [How Kannuki meets the hackathon ↓](#how-kannuki-meets-the-hackathon). *Kannuki (閂) is the wooden bar that locks a gate from inside.*

## At a glance

| | |
|---|---|
| **What it is** | A wallet for QoreChain that keeps the post-quantum key out of the seed phrase: a web app (phone and laptop), an Android app and a Chrome extension, all the same screens |
| **Who it's for** | Anyone holding QOR who could be phished: the person who types their 12 words into a fake "sync" page |
| **The claim to check** | A transaction signed with only the 12 words is refused by QoreChain: try it live at [/rob-me](https://kannuki.xyz/rob-me) against a wallet whose words are public ([`robme.tsx`](apps/web/src/features/robme/robme.tsx), [`attacks.ts`](apps/web/src/lib/robme/attacks.ts)) |
| **Key two** | ML-DSA-87 from 32 random bytes, sealed by passkey PRF → HKDF → AES-GCM in IndexedDB ([`seal.ts`](apps/web/src/lib/keys/seal.ts), [`passkey.ts`](apps/web/src/lib/keys/passkey.ts)); registered first with proof of possession ([`protect.ts`](apps/web/src/lib/chain/protect.ts)) |
| **Post-quantum on the EVM side** | `SavingsVault` checks every owner action with `pqcVerify` against `pqcKeyStatus` ([`QorePqc.sol`](contracts/src/QorePqc.sol), [`SavingsVault.sol`](contracts/src/SavingsVault.sol)); created through an EVM window scoped to the factory, one transaction ([`vault.ts`](apps/web/src/lib/chain/vault.ts)) |
| **Two devices** | Key two can live on your phone: the laptop builds the transaction, the phone signs `hybridSignBytes(B0, authInfo)` after decoding what it does ([`split-sign.ts`](apps/web/src/lib/chain/split-sign.ts), [`approve.tsx`](apps/web/src/features/approve/approve.tsx)) |
| **Browser extension** | The same wallet in a toolbar popup, Chrome's side panel and a full tab (MV3). Apps find it in their own Connect list (EIP-6963) and can ask it to connect, sign in with both keys, pay, send, swap and stake in one approved transaction, and call contracts from EVM code, with no EVM window ([live example](https://kannuki.xyz/connect)); its ID is pinned and its passkeys live under kannuki.xyz ([`apps/extension`](apps/extension), [`nav.ts`](apps/web/src/lib/nav.ts)); [install it](https://kannuki.xyz/docs/extension) |
| **AI** | Ask Kannuki: Claude Haiku 5.5 turns a typed request into one intent ([`api/command`](apps/web/src/app/api/command/route.ts)); an ElevenLabs voice agent fills the same screens with client tools ([`voice.ts`](apps/web/src/server/voice.ts)); neither can approve |
| **Proof** | 40 Foundry tests, two-stage QCAI audit (stage 1 and stage 2 on the fixed contract, both 85/100, every finding answered with a named test: [`docs/AUDIT.md`](docs/AUDIT.md)), testnet transactions [below](#proof) |
| **Try it** | [kannuki.xyz/app](https://kannuki.xyz/app) (testnet; starter QOR is sent automatically while Kannuki's starter account has some, and **Add funds** links QoreChain's faucet when it doesn't) |

**Reviewing with an AI?** Read this README and [kannuki.xyz/llms-full.txt](https://kannuki.xyz/llms-full.txt) (every docs page as text). The full reference is in [Everything Kannuki does](#everything-kannuki-does), [Under the hood](#under-the-hood) and the [code map](#code-map).

<p align="center">
  <a href="https://kannuki.xyz/app">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/docs/shots/home-dark.webp">
      <img src="apps/web/public/docs/shots/home-light.webp" alt="Kannuki on a laptop: sidebar, balance and actions, tokens, protection status and the QOR price." width="100%">
    </picture>
  </a>
</p>

## The problem

The most common way people lose a crypto wallet isn't a broken algorithm. It's a phished seed phrase. A message says the wallet needs "syncing" or "validating"; a support account offers help; a download asks for the recovery words. The person types the 12 words into the page. Within minutes the wallet is emptied, because those 12 words are the whole key.

QoreChain is built for a post-quantum world: every transaction carries a second, ML-DSA-87 signature, and the chain checks both. But the chain's own wallet derives that second key **from the same 12 words**. So the person who phished the words can produce both signatures, and the post-quantum key protects nothing against the attack people actually suffer. Hardware wallets help the few who own one; everyone else is one convincing page away from losing everything.

## The idea

Kannuki splits the two keys where it matters. **Key one is your 12 words. Key two is not.** It comes from 32 random bytes made on your device, it's sealed behind your passkey, and the only copy outside the device is a separate backup code on paper. Kannuki registers it on chain the moment your first funds land, before anyone else could. After that, the chain compares every transaction's post-quantum signature with that registered key: a thief with your 12 words can only produce the key every other wallet derives from them, and QoreChain refuses the transaction before it reaches a block.

**One journey that proves it:**

1. Ada opens [kannuki.xyz/app](https://kannuki.xyz/app) and presses **Create my wallet**. One Face ID makes the wallet; starter test QOR arrives and key two registers as the account's first transaction. The header says **Protected**.
2. She sends 5 QOR. The review says it's signed with both keys; the receipt links the transaction, where the explorer shows `pqc_hybrid_verify: verified`.
3. A scammer phishes her 12 words and tries to send everything, then to change her lock, then to open an EVM window. **All three are refused by QoreChain** (`pqc` 21 at CheckTx: no block, no fee). She can watch the same attacks in **Security → Test your protection**, or on the public wallet at [/rob-me](https://kannuki.xyz/rob-me), whose words are printed on the page.

<p align="center">
  <a href="https://kannuki.xyz/docs/how-it-works">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/refusal-dark.png">
      <img src=".github/assets/refusal-light.png" alt="Sequence: your transaction with both keys is included; a transaction signed with the 12 words alone is refused with pqc 21, and so is a rotation attempt." width="90%">
    </picture>
  </a>
</p>
<p align="center"><a href="https://kannuki.xyz/docs/security-model">Open the security model</a> · <a href=".github/diagrams/readme-refusal.mmd">Edit the Mermaid source</a></p>

| The attacker has | Result |
|---|---|
| Your 12 words | Refused on every transaction, and can't change your lock (rotation needs the old key two) |
| Your 12 words and your unlocked laptop, with phone approval on | Refused: key two is on your phone, behind its own Face ID |
| Your backup code alone | Nothing: key one is still needed |

## Demo video

<p align="center">
  <a href="https://kannuki.xyz/demo"><img src=".github/assets/demo-cover.png" alt="Kannuki demo: a wallet whose seed phrase can't empty it" width="85%"></a>
</p>

Follow the proof yourself in two minutes: [Two minutes for judges](https://kannuki.xyz/docs/judges).

1. [/rob-me](https://kannuki.xyz/rob-me): attack a wallet whose 12 words are public; every attempt is refused by the chain.
2. [/app](https://kannuki.xyz/app): make a wallet with one Face ID; watch it become **Protected**.
3. Security → **Test your protection**: the same attacks against your own account.
4. Send something and open the receipt's transaction on the explorer.
5. Optional: [load the extension](https://kannuki.xyz/docs/extension), then let [/connect](https://kannuki.xyz/connect) ask it to sign in; the page checks both signatures.

## Where it runs

One wallet, four ways in, all built from the same screens.

<table>
  <tr>
    <td width="24%" align="center" valign="top">
      <b>On your phone</b><br/><sub>An Android app, or Safari and Chrome</sub><br/><br/>
      <a href="https://kannuki.xyz/app"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/docs/shots/home-phone-dark.webp"><img src="apps/web/public/docs/shots/home-phone-light.webp" alt="Kannuki on a phone: balance, actions and tokens in one column with tabs." width="100%"></picture></a>
    </td>
    <td width="24%" align="center" valign="top">
      <b>In Chrome's toolbar</b><br/><sub>A popup, the side panel or a full tab</sub><br/><br/>
      <a href="https://kannuki.xyz/docs/extension"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/docs/shots/ext-popup-home-dark.webp"><img src="apps/web/public/docs/shots/ext-popup-home-light.webp" alt="The Kannuki extension's popup showing the wallet's home." width="100%"></picture></a>
    </td>
    <td width="52%" align="center" valign="top">
      <b>Asked by an app</b><br/><sub>Connect, sign in, pay, any transaction, contract calls: one window per request, naming the site</sub><br/><br/>
      <a href="https://kannuki.xyz/connect"><picture><source media="(prefers-color-scheme: dark)" srcset="apps/web/public/docs/shots/connect-approve-dark.webp"><img src="apps/web/public/docs/shots/connect-approve-light.webp" alt="The extension's approval windows: connect, sign in, a two-step transaction request, a contract call." width="100%"></picture></a>
    </td>
  </tr>
</table>

- **The web app** is the whole wallet at [kannuki.xyz/app](https://kannuki.xyz/app): a sidebar, dashboard and right-side panels on a laptop; one column with tabs on a phone.
- **The Android app** is a Trusted Web Activity: it opens kannuki.xyz full screen in the phone's own browser engine, so it is the same wallet with the same passkey as Chrome on that phone, and it holds no keys or wallet code of its own. [Download the APK](https://kannuki.xyz/docs/android); the site's [`assetlinks.json`](apps/web/public/.well-known/assetlinks.json) names the app's signing key. On an iPhone, Safari's Add to Home Screen gives the same full-screen app.
- **The Chrome extension** ([`apps/extension`](apps/extension), MV3) imports those screens instead of copying them. [Install it in five steps](https://kannuki.xyz/docs/extension) (a 40-second video shows them); its ID is pinned and its passkeys live under kannuki.xyz, so the second key is sealed the same way.
- **Apps connect to it like any wallet.** It announces itself the standard way (EIP-6963), so an app's own Connect list shows **Kannuki · Installed**. An app can ask it to connect, sign in with both keys, pay, **sign QoreChain transactions** (send, swap, stake, lock, IBC, contract calls, several steps at once), **call a contract from ordinary EVM code** and switch network ([reference](https://kannuki.xyz/docs/developers/connect), [live example](https://kannuki.xyz/connect)). The asking site's address comes from Chrome, never from the page; closing the window declines; connected sites are listed in the extension with a Disconnect button.

```js
// Sign in: both keys sign the same text; check pqcSignature against the key QoreChain has on record.
const signed = await window.kannuki.request({ method: 'kannuki_signMessage', params: { message: 'Sign in to Shop' } })

// A QoreChain transaction: send, swap, stake, several steps at once. The wallet decodes the bytes and says what each does.
const result = await window.kannuki.request({
  method: 'kannuki_signAndBroadcast',
  params: { messages: [{ typeUrl: '/cosmos.staking.v1beta1.MsgDelegate', value: bytes }] },
})

// An EVM app's own code, unchanged (viem here). `provider` came from EIP-6963.
const hash = await walletClient.writeContract({ address: fUSD, abi: erc20Abi, functionName: 'approve', args: [spender, 1_000000n] })
```

**How an EVM app's contract call is sent.** On QoreChain an EVM transaction carries only the classical signature, and a protected account can send one only while its EVM window is open, which is exactly what someone holding the 12 words could use. So Kannuki never opens a window for an app: it sends the same call as `MsgCrossVMCall` on the native lane, signed by **both keys**, and the contract sees the account's own `0x` address as `msg.sender` ([`requests.ts`](apps/web/src/lib/connect/requests.ts), [`approve.tsx`](apps/extension/src/approve.tsx), [`background.ts`](apps/extension/entrypoints/background.ts)). What a site may ask for is a short list of exact message types whose whole effect the window can show; everything else (keys, EVM delegation or windows, allowance keys, authz, where rewards go, proposals, a call with money attached) is refused before the person is even asked. An answer goes only to the page load that asked. The rules have their own check (26 cases, [`requests.ts`](apps/web/src/lib/connect/requests.ts)).

## How it works

<p align="center">
  <a href="https://kannuki.xyz/docs/developers/architecture">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/system-dark.png">
      <img src=".github/assets/system-light.png" alt="System: keys stay in the browser; Kannuki's server sends starter funds, relays allowance payments and passes encrypted phone messages; QoreChain checks both signatures on the native lane and the vault checks pqcVerify on the EVM lane." width="100%">
    </picture>
  </a>
</p>
<p align="center"><a href="https://kannuki.xyz/docs/developers/architecture">Open the detailed map</a> · <a href=".github/diagrams/readme-system.mmd">Edit the Mermaid source</a></p>

### Built on QoreChain

| Piece | What Kannuki does with it | Where |
|---|---|---|
| Hybrid transactions (classical + ML-DSA-87) | Every native transaction, signed by `EthNativeSigner` with a unified account from `unifiedAccountFromSeed(seed, { recoveryCode })` | [`tx.ts`](apps/web/src/lib/chain/tx.ts), [`account.ts`](apps/web/src/lib/chain/account.ts) |
| `MsgRegisterPQCKeyV2` + proof of possession | Key two registered as the account's first transaction, never over a key that isn't ours | [`protect.ts`](apps/web/src/lib/chain/protect.ts), [`msgs.ts`](apps/web/src/lib/chain/msgs.ts) |
| `MsgRotatePQCKey` | Change lock: every account moves to a new key two, dual-signed | [`rotate.ts`](apps/web/src/lib/keys/rotate.ts) |
| Scoped EVM window | One window, factory only, one transaction, to create the vault | [`vault.ts`](apps/web/src/lib/chain/vault.ts) |
| `pqcVerify` / `pqcKeyStatus` precompiles | The vault checks every owner action's ML-DSA-87 signature on chain | [`QorePqc.sol`](contracts/src/QorePqc.sol) |
| `MsgCrossVMCall` | Vault withdrawals from the native lane, no window | [`vault.ts`](apps/web/src/lib/chain/vault.ts) |
| Native AMM (`x/amm`) | Swap, two-hop routes in one transaction, exact-out auto-swap for scan-to-pay | [`swap.ts`](apps/web/src/lib/chain/swap.ts) |
| Staking + `x/stakingtier` | Delegate, unbond, redelegate, claim; lock for +1.5/3/5% | [`staking.ts`](apps/web/src/lib/chain/staking.ts) |
| Abstract accounts (`x/abstractaccount`) | Daily allowance: an ed25519 key with a chain-enforced spending rule, relayed `MsgExecuteCosmos` | [`allowance.ts`](apps/web/src/lib/chain/allowance.ts), [`api/relay`](apps/web/src/app/api/relay/route.ts) |
| `MsgConvertERC20`, IBC `MsgTransfer` | EVM-side tokens moved over in the same approval; sends to other chains | [`msgs.ts`](apps/web/src/lib/chain/msgs.ts), [`registry.ts`](apps/web/src/lib/chain/registry.ts) |
| `@qorechain/handles` | `@handle` recipients, pinned on the device | [`api/handle`](apps/web/src/app/api/handle/route.ts) |
| Kits | `@qorechain/sdk` 0.14.0, `@qorechain/evm` 0.14.0, `@qorechain/pqc` 0.2.3, `@qorechain/handles` 0.1.0; contracts scaffolded with `create-qorechain-dapp` 0.14.0 | [`apps/web/package.json`](apps/web/package.json), [`contracts/package.json`](contracts/package.json) |

## Everything Kannuki does

<details>
<summary><b>Wallet</b>: home, send, receive, swap, scan, activity</summary>

| Capability | What you can do | Code |
|---|---|---|
| Home | Total in your currency, tokens with real logos, savings card, backup and protection cards | [`home.tsx`](apps/web/src/features/home/home.tsx) |
| Send | Token → who and how much → readable review → approve; contacts, @handles, scan, IBC addresses; receipt with the chain's proof | [`send-sheet.tsx`](apps/web/src/features/send/send-sheet.tsx) |
| Receive | Both address forms with QR (QoreChain logo), request an amount as a link | [`receive-sheet.tsx`](apps/web/src/features/receive/receive-sheet.tsx) |
| Swap | Pools quoted by the chain, best route, slippage, impact guard | [`swap-sheet.tsx`](apps/web/src/features/swap/swap-sheet.tsx) |
| Scan to pay | Camera, paste or photo; pay a request in a token you don't hold with QOR | [`scan-sheet.tsx`](apps/web/src/features/scan/scan-sheet.tsx) |
| Activity, contacts, accounts, networks | History from chain events; several accounts on one backup code; testnet and mainnet | [`features/`](apps/web/src/features) |
| Notifications | Money received, vault withdrawals ready, allowance renewal, unsaved backup | [`notices.tsx`](apps/web/src/features/notifications/notices.tsx) |
| Languages and currency | English, French, Turkish, Pidgin; USD, NGN, EUR, GBP, TRY | [`i18n.ts`](apps/web/src/lib/i18n.ts), [`prefs.tsx`](apps/web/src/lib/prefs.tsx) |

</details>

<details>
<summary><b>Protection</b>: setup, test, change lock, allowance, phone approval</summary>

| Capability | What you can do | Code |
|---|---|---|
| New wallet / words first / restore | One Face ID to a funded, protected wallet; or the full ceremony; restore from words + backup code | [`start-flow.tsx`](apps/web/src/features/start/start-flow.tsx) |
| No passkey here | "Lock to this browser" or "Use your phone": never a dead end | [`session.ts`](apps/web/src/lib/keys/session.ts) |
| Test your protection | Your own words attack your own account, live | [`self-test-sheet.tsx`](apps/web/src/features/security/self-test-sheet.tsx) |
| Change lock | New key two and backup code for every account, resumable | [`lock-sheet.tsx`](apps/web/src/features/security/lock-sheet.tsx), [`rotate.ts`](apps/web/src/lib/keys/rotate.ts) |
| Reveal words / backup code | Behind Face ID; dropped from memory on close; clipboard cleared after a minute | [`reveal-sheet.tsx`](apps/web/src/features/security/reveal-sheet.tsx) |
| Daily allowance | Small QOR payments without Face ID; chain-enforced limits; freeze; renew | [`allowance-sheet.tsx`](apps/web/src/features/security/allowance-sheet.tsx) |
| Phone approval | Pair with a QR and four words; key two moves to the phone; approve there | [`phone-sheet.tsx`](apps/web/src/features/security/phone-sheet.tsx), [`approve.tsx`](apps/web/src/features/approve/approve.tsx) |

</details>

<details>
<summary><b>Earn</b>: staking, staking tiers, savings vault</summary>

| Capability | What you can do | Code |
|---|---|---|
| Staking | Choose a validator, stake, unstake (21 days), move, claim all | [`stake-sheet.tsx`](apps/web/src/features/earn/stake-sheet.tsx), [`earn.tsx`](apps/web/src/features/earn/earn.tsx) |
| Staking tiers | Lock 3, 6 or 12 months for +1.5%, +3%, +5% (chain's own APR) in the same approval | [`staking.ts`](apps/web/src/lib/chain/staking.ts) |
| Savings vault | One approval to start; instant within a daily limit, bigger withdrawals wait 24 h and can be cancelled | [`vault-sheet.tsx`](apps/web/src/features/earn/vault-sheet.tsx), [`SavingsVault.sol`](contracts/src/SavingsVault.sol) |

</details>

<details>
<summary><b>Ask Kannuki and Try to rob me</b></summary>

| Capability | What you can do | Code |
|---|---|---|
| Ask Kannuki (typed) | "pay Mama 2 fUSD", "swap 5 QOR to fUSD", "combien j'ai ?": the right screen opens filled in | [`command-sheet.tsx`](apps/web/src/features/command/command-sheet.tsx), [`resolve.ts`](apps/web/src/lib/command/resolve.ts) |
| Talk to Kannuki | Live voice in four languages; client tools open the same screens; balances from the chain only | [`voice.tsx`](apps/web/src/features/voice/voice.tsx) |
| Try to rob me | A public wallet with published words, an attack console, a refusal feed and comments | [`robme.tsx`](apps/web/src/features/robme/robme.tsx), [`server/robme.ts`](apps/web/src/server/robme.ts) |

</details>

<details>
<summary><b>Browser extension</b>: popup, side panel, full tab, apps that connect and sign</summary>

| Capability | What you can do | Code |
|---|---|---|
| Three ways to open it | A 400 × 600 popup from the toolbar, Chrome's side panel beside any page, or a full tab; a strip at the top moves the wallet between them | [`app.tsx`](apps/extension/src/app.tsx), [`routes.ts`](apps/extension/src/routes.ts) |
| Setup on install | Installing opens the setup tab (a new passkey needs a real tab); the popup sends you there if there's no wallet yet | [`background.ts`](apps/extension/entrypoints/background.ts) |
| The same screens | Home, Send, Receive, Swap, Earn, Security and the rest are the web app's own components, imported, not copied | [`wxt.config.ts`](apps/extension/wxt.config.ts), [`next-navigation.ts`](apps/extension/shims/next-navigation.ts) |
| Same keys model | Key two sealed by a passkey registered under kannuki.xyz (the extension's one host permission), stored in the extension's own IndexedDB under a pinned ID | [`nav.ts`](apps/web/src/lib/nav.ts), [`passkey.ts`](apps/web/src/lib/keys/passkey.ts) |
| Apps find it and connect | Announced through EIP-6963 (`xyz.kannuki`), so an app's own wallet list shows it; `window.kannuki` for direct use; it never takes `window.ethereum`. [Live example](https://kannuki.xyz/connect) | [`provider.content.ts`](apps/extension/entrypoints/provider.content.ts), [`background.ts`](apps/extension/entrypoints/background.ts) |
| Sign in with both keys | `kannuki_signMessage`: secp256k1 and ML-DSA-87 over the same text, bound to the site's address; the page can check the second against the chain's record | [`sign.ts`](apps/web/src/lib/connect/sign.ts) |
| QoreChain transactions | `kannuki_signAndBroadcast` (and `window.kannuki.native` in the shape QoreChain's own wallet uses): send, IBC, swap, stake, lock, convert and contract calls, decoded by the wallet, shown step by step with full addresses and the chain's read-back, signed with both keys; every other message type is refused | [`requests.ts`](apps/web/src/lib/connect/requests.ts), [`approve.tsx`](apps/extension/src/approve.tsx) |
| EVM apps | EIP-1193: connect, `wallet_switchEthereumChain`, `personal_sign`, `eth_sendTransaction` as a native-lane `MsgCrossVMCall` (both keys, no EVM window), read calls passed through, receipts answered for the calls it sent | [`background.ts`](apps/extension/entrypoints/background.ts), [`protocol.ts`](apps/web/src/lib/connect/protocol.ts) |
| Connected sites | A list in the extension with Disconnect; the site's pages get `accountsChanged`. A site is connected to one account: open another and it has none until that one is connected too | [`sites-sheet.tsx`](apps/web/src/features/connect/sites-sheet.tsx) |
| What it talks to | kannuki.xyz only (price, starter funds, relay, pairing) besides QoreChain's public endpoints | [`wxt.config.ts`](apps/extension/wxt.config.ts), [`site.ts`](apps/extension/src/site.ts) |

</details>

## Under the hood

<details>
<summary><b>The words alone are refused</b></summary>

Key two is never derived from the words: [`newWalletSecrets`](apps/web/src/lib/chain/account.ts) makes 12 words and an independent backup code; [`protectedAccount`](apps/web/src/lib/chain/account.ts) builds the account from both. [`ensureProtected`](apps/web/src/lib/chain/protect.ts) reads the chain's record before registering and never overwrites another key. Refusals map to plain words and their fix in [`errors.ts`](apps/web/src/lib/chain/errors.ts) and [`conditions.ts`](apps/web/src/lib/availability/conditions.ts).

</details>

<details>
<summary><b>Key two is sealed, not stored</b></summary>

Passkey PRF output → HKDF → AES-GCM, with the lock's metadata as associated data ([`seal.ts`](apps/web/src/lib/keys/seal.ts)). The secrets open for one action and are dropped ([`session.ts`](apps/web/src/lib/keys/session.ts)); one submission at a time per account (Web Locks, [`tx.ts`](apps/web/src/lib/chain/tx.ts)).

</details>

<details>
<summary><b>Signing across two devices</b></summary>

[`split-sign.ts`](apps/web/src/lib/chain/split-sign.ts) builds `B0` and `authInfo` with the SDK's own encoder, the phone signs `hybridSignBytes(version, chainId, B0, authInfo)`, and this device attaches the `PQCHybridSignature` extension and signs the final body classically. Checked against the chain's simulate before shipping. The relay ([`api/pair`](apps/web/src/app/api/pair/[channel]/route.ts)) carries AES-GCM ciphertext; the key is in the pairing link's `#fragment` ([`channel.ts`](apps/web/src/lib/pair/channel.ts)).

</details>

<details>
<summary><b>The vault's post-quantum checks</b></summary>

[`QorePqc.provenKey`](contracts/src/QorePqc.sol) requires a registered, proven ML-DSA-87 key; [`QorePqc.requireSignature`](contracts/src/QorePqc.sol) checks the owner's signature over a message bound to chain id, contract, action, arguments, nonce and deadline. Both fail closed without the precompiles. Findings and regression tests: [`docs/AUDIT.md`](docs/AUDIT.md).

</details>

<details>
<summary><b>An allowance that can't overspend</b></summary>

[`allowance.ts`](apps/web/src/lib/chain/allowance.ts) links an ed25519 key with `send` permission only and a uqor rule (per payment and per UTC day, 29 days). [`api/relay`](apps/web/src/app/api/relay/route.ts) only broadcasts a capped QOR `MsgExecuteCosmos` naming itself, and reports `abstractaccount_execution_failed` as refused. Spent today is read from chain events.

</details>

## How Kannuki meets the hackathon

**Post-Quantum dApp:** *"Build an EVM dApp whose sensitive actions receive post-quantum protection."* Main requirements: *"Scoped EVM window, pqcVerify, two-stage QCAI audit, Foundry or Hardhat tests."*

| Requirement / criterion | How Kannuki meets it | Check it |
|---|---|---|
| Scoped EVM window | Vault creation opens a window scoped to the factory only, one transaction; transfers never use windows | [`vault.ts`](apps/web/src/lib/chain/vault.ts) · window `5B40B2C2…79ACBE`, create `0x59f1c1b0…a7089` |
| pqcVerify | Every vault owner action checked on chain (`QorePqc.requireSignature`), key via `pqcKeyStatus` | [`QorePqc.sol`](contracts/src/QorePqc.sol) · withdrawal `73686BE3…023350` |
| Two-stage QCAI audit | Stage 1 (1 Dec): 85/100 (`QCAIA-1796155274801-35B84098`), every finding answered with a regression test. Stage 2 (2 Dec) on the fixed contract (`KannukiVault_v2_flat.sol`): 85/100, the same five patterns re-raised, each answered in `docs/audit/stage2-2026-12-02.md` | [`docs/AUDIT.md`](docs/AUDIT.md), [`docs/audit/`](docs/audit) |
| Foundry tests | 40 tests: signature bindings, fail-closed precompiles, re-entrancy, 24-hour wait, audit regressions; CI on every push | [`contracts/test/`](contracts/test), [`ci.yml`](.github/workflows/ci.yml) |
| Works as described (25%) | Live on testnet; every flow ends in a real transaction or the chain's own refusal | [kannuki.xyz](https://kannuki.xyz), [Proof](#proof) |
| QoreChain tech, in repo and on chain (25%) | Hybrid signing, registration, rotation, windows, precompiles, cross-VM, AMM, staking tiers, abstract accounts, IBC, handles | [Built on QoreChain](#built-on-qorechain) |
| Post-quantum correctness and security (20%) | Key two independent of the seed; chain-side refusal; PQ checks in the contract; split signing across devices | [Under the hood](#under-the-hood) |
| Originality (15%) | Separates the post-quantum key from the seed so the chain itself defeats seed phishing, and lets anyone test it against a public wallet | [/rob-me](https://kannuki.xyz/rob-me) |
| Clarity, UX and documentation (15%) | A full everyday wallet on the web and as a Chrome extension, readable reviews, docs with `llms.txt` | [Docs](https://kannuki.xyz/docs) |

**Best AI-Native Build:** Ask Kannuki (Claude Haiku 5.5 structured output) and a live ElevenLabs voice agent whose client tools fill the wallet's screens; AI was also used to build it. Both disclosed in [`AI_USAGE.md`](AI_USAGE.md).

## Proof

QoreChain testnet (`qorechain-diana`). Open any hash at `https://explore.qore.network/tx/<hash>?network=testnet`.

| What | Transaction |
|---|---|
| Key two registered as the account's first transaction (classical + proof of possession) | [`2D704E59…061417`](https://explore.qore.network/tx/2D704E59F6846C5B952AB6A82A247916D99EEE9D7A4CAA212E2CBD63A5061417?network=testnet) |
| Send with both keys (`pqc_hybrid_verify: verified`) | [`F6C56207…913FD6`](https://explore.qore.network/tx/F6C56207C1FDA262BBFD5213079BDCFB16F4CDA5097A095038AE7DF467913FD6?network=testnet) |
| Deployer's key two registered | [`07683262…E0F693`](https://explore.qore.network/tx/07683262DA9AB890CBB9C6ADCE75138747D71688D7915AC617A1E836A8E0F693?network=testnet) |
| EVM window scoped to the vault factory | [`5B40B2C2…79ACBE`](https://explore.qore.network/tx/5B40B2C200654621B66A10B8E91C2D980C553617E2222A80A7FD87914679ACBE?network=testnet) |
| `createVault` inside that window | [`0x59f1c1b0…a7089`](https://explore.qore.network/tx/0x59f1c1b024c10d62f119983966f34e599895e972231f3aa10b35f7cae2fa7089?network=testnet) |
| Vault deposit by bank send to the vault's `qor1` form | [`3907498D…E2F3E`](https://explore.qore.network/tx/3907498D78BB892D1AF09B19DBB7442546009A17DD90C3F7A594F0B1DE3E2F3E?network=testnet) |
| Vault withdrawal via `MsgCrossVMCall`, checked by `pqcVerify` | [`73686BE3…023350`](https://explore.qore.network/tx/73686BE3AA5BE5AB809453C5192A593EB4C4D8C12402CD93D2F658DF48023350?network=testnet) |
| `VaultFactory` deployed | [`0xae92f475…729e20`](https://explore.qore.network/tx/0xae92f475956f7529dbe439b0ac260b2c2ac9a13d5ce3c64dad8f8d1f18729e20?network=testnet) |

| Account or contract | Address |
|---|---|
| `VaultFactory` | `0x4aa36338cfd4467377bAF3ABC887d08F61c56a91` |
| Demo `SavingsVault` | `0xC4aEb5DE32F010ee590d3B7f7feB4123fD1066E4` |
| Deployer (starter funds) | `qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv` |
| Allowance relayer | `qor1elnjwmv5fpyhes9nga4ymp7w45ucftuvcmkuc4` |
| Public rob-me wallet | `qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926` |

Refused transactions never reach a block, so they have no explorer page; [/rob-me](https://kannuki.xyz/rob-me) shows each attempt with the chain's answer. Contracts: `cd contracts && forge test` → 40 passed. CI ([`ci.yml`](.github/workflows/ci.yml)) runs Biome, the TypeScript check and the Foundry tests.

## Code map

```text
apps/web/                 Next.js 16 app: the wallet, /rob-me, /approve (phone), /docs, API routes
  src/components/shell/   the two shells: sidebar + dashboard + right panel (laptop), tabs + full pages (phone)
  src/lib/nav.ts          the few URL helpers that differ between the site and the extension
  src/lib/chain/          QoreChain: accounts, signing (tx.ts, split-sign.ts), messages, reads, vault, swap, staking, allowance
  src/lib/keys/           passkey PRF seal, session, change lock (rotate.ts)
  src/lib/pair/           encrypted laptop ↔ phone channel
  src/features/           one folder per screen (home, send, receive, swap, scan, earn, security, approve, command, voice, robme…)
  src/server/             starter funds, relayer, rob-me feed, voice agent, rate limits
  src/app/api/            starter, relay, pair, command, voice, rob, handle, price, fx, health
  content/docs/           the docs site (Fumadocs, MDX)
apps/extension/           Chrome extension (WXT, MV3): popup, side panel and full tab around apps/web/src's screens
  src/app.tsx             its router and the strip that moves the wallet between popup, side panel and tab
  shims/                  Next's Link and router over the page's #fragment
  wxt.config.ts           manifest: pinned key, kannuki.xyz host permission, CSP
contracts/                Foundry: QorePqc.sol, SavingsVault.sol, VaultFactory.sol, tests, scripts
docs/                     AUDIT.md and the flattened sources sent to QCAI
.github/                  CI, README assets and diagram sources
```

Read first: [`account.ts`](apps/web/src/lib/chain/account.ts), [`protect.ts`](apps/web/src/lib/chain/protect.ts), [`tx.ts`](apps/web/src/lib/chain/tx.ts), [`QorePqc.sol`](contracts/src/QorePqc.sol).

## Run it locally

Needs Node 24 and pnpm 11 (and Foundry for the contracts). With no outside account:

```bash
pnpm install
pnpm --filter @kannuki/web dev        # http://localhost:3040 (wallet, rob-me, docs)
cd contracts && forge test            # 40 tests
pnpm --filter @kannuki/extension build   # then chrome://extensions → Load unpacked → apps/extension/.output/chrome-mv3
```

Making a wallet needs a passkey-capable browser (or "Lock to this browser"); funds come from the starter account only when it's configured.

| Setting (server env) | Turns on |
|---|---|
| `STARTER_PRIVATE_KEY`, `STARTER_RECOVERY_CODE` | Starter test QOR for new wallets |
| `RELAYER_PRIVATE_KEY`, `RELAYER_RECOVERY_CODE` | Allowance payments without Face ID |
| `ROBME_MNEMONIC`, `ROBME_QOR1`, `ROBME_EVM` | The public rob-me wallet |
| `DATABASE_URL`, `IP_HASH_SALT` | Rob-me attempts and comments (hashed IPs) |
| `ANTHROPIC_API_KEY` | Typed Ask Kannuki |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` | Talk to Kannuki (agent: `apps/web/scripts/voice-agent.ts create`) |

## Honest limits

- The second key guards everything on QoreChain's native side. It does not guard a token kept at your `0x` address whose contract accepts a key-one signature by itself (an ERC-20 `permit`), and a brand-new account is only protected once its first small deposit has registered the key: [what the second key does not cover](https://kannuki.xyz/docs/security-model#what-the-second-key-does-not-cover).
- Mainnet (send, receive, stake) has had no funded end-to-end run by us: it was reviewed by five independent model reviewers on 2 Dec and their findings fixed, but treat real money accordingly and start small.
- Swap, the savings vault, the daily allowance and IBC sends are testnet only: mainnet doesn't run those modules yet. Send, receive and stake work on mainnet.
- Phone approval needs the phone's approvals page open while you approve (no push notifications).
- Base staking rewards on testnet are fees only (inflation is 0); the tier bonuses come from the chain's tier pool.
- For apps, the extension refuses contract calls that carry QOR and contract deploys (both need an EVM window), contract calls are testnet only (QoreChain has `MsgCrossVMCall` paused on mainnet), and a call it sent has no EVM-side receipt or logs: Kannuki answers the receipt itself, so an app must read it through the wallet's provider.
- The Android app isn't on Google Play (you install the APK), and it shows the live site through the phone's default browser: with a browser other than Chrome as the default, it uses that browser's storage, so a wallet made in Chrome isn't there until you restore it. There is no iPhone app in a store.
- The extension isn't on the Chrome Web Store: you load it unpacked ([five steps](https://kannuki.xyz/docs/extension)). It keeps its own wallet, separate from the site's (restore with the 12 words and backup code to use the same account). It was walked in Chrome with a virtual passkey; with real authenticators its popup and side panel are untested, and the full tab is always there. Scanning and talking move to the full tab (the camera and microphone can only ask there); "Bring funds from QoreX" works on the site only.

## Credits and licence

QoreChain kits: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/pqc`, `@qorechain/handles`; contracts scaffolded with `create-qorechain-dapp` 0.14.0. AI use is described in [`AI_USAGE.md`](AI_USAGE.md). Built during the fest (first commit 1 Dec 2026). MIT licensed ([LICENSE](LICENSE)).
