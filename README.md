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
  <b><a href="https://kannuki.xyz/app">Open the wallet</a> · <a href="https://kannuki.xyz/rob-me">Try to rob me</a> · <a href="https://youtu.be/j79M19SUClM">Watch the demo</a> · <a href="https://youtu.be/44dYXojn4Yk">Watch the $100 dare</a> · <a href="https://kannuki.xyz/docs/extension">Chrome extension</a> · <a href="https://kannuki.xyz/docs/android">Android app</a> · <a href="https://github.com/Blockchain-Oracle/kannuki/releases">Releases</a> · <a href="https://kannuki.xyz/connect">See an app use it</a> · <a href="https://kannuki.xyz/docs">Docs</a> · <a href="https://kannuki.xyz/docs/judges">Two minutes for judges</a> · <a href="#proof">On-chain proof</a></b>
</p>

**A QoreChain wallet whose post-quantum second key is locked behind your Face ID or fingerprint, never in your 12 words, so a phished seed phrase can't move a coin.** QoreChain asks every transaction for two signatures: a classical one and a post-quantum ML-DSA-87 one. Kannuki makes the second key from 32 random bytes on your device, seals it behind your passkey, and registers it on chain as the account's first transaction. From then on QoreChain itself refuses anything signed with the 12 words alone (`pqc` 21).

Around that sits a full wallet: send, receive, swap on QoreChain's pools, scan to pay, stake (with staking-tier locks), a savings vault whose withdrawals `pqcVerify` checks on chain, a daily allowance, phone approval, and Ask Kannuki by text or voice. It runs **in the browser on a phone or a laptop, as an Android app, and as a Chrome extension** (toolbar popup, side panel, full tab) that apps connect to like any wallet.

Built for **[Build Before Q-Day: The QoreChain Developer Fest](https://build.qorechain.io)** · Post-Quantum dApp · Best AI-Native Build. [How Kannuki meets the hackathon ↓](#how-kannuki-meets-the-hackathon). *Kannuki (閂) is the wooden bar that locks a gate from inside.*

## At a glance

| | |
|---|---|
| **What it is** | A wallet for QoreChain that keeps the post-quantum key out of the seed phrase: a web app (phone and laptop), an Android app and a Chrome extension, all the same screens |
| **Who it's for** | Anyone holding QOR who could be phished: the person who types their 12 words into a fake "sync" page |
| **The claim to check** | A transaction signed with only the 12 words is refused by QoreChain. Check it in ten seconds: make a wallet, then **Security → Test your protection** signs three attacks with your own 12 words and shows QoreChain refusing each ([`attacks.ts`](apps/web/src/lib/robme/attacks.ts), [`self-test-sheet.tsx`](apps/web/src/features/security/self-test-sheet.tsx)). Or bring your own tools: the mainnet dare at [/rob-me](https://kannuki.xyz/rob-me) ([the video](https://youtu.be/44dYXojn4Yk)) publishes the 12 words of a wallet holding about $100 in real QOR for 72 hours from 2 Dec 2026, 19:50 UTC ([`qor17px9t9…rqcdqw`](https://explore.qore.network/address/qor17px9t920mjxl3nv6gyp2wln5wntlx87erqcdqw?network=mainnet); its second key was registered in [`C8928B46…C05634`](https://explore.qore.network/tx/C8928B46A9A949B3F0ADA1B19FD8BEFD3D82EB51877DCBDDCADA197756C05634?network=mainnet)), and the testnet wallet's words stay public at [/rob-me?net=testnet](https://kannuki.xyz/rob-me?net=testnet) ([`robme.tsx`](apps/web/src/features/robme/robme.tsx)) |
| **Key two** | ML-DSA-87 from 32 random bytes, sealed by passkey PRF → HKDF → AES-GCM in IndexedDB ([`seal.ts`](apps/web/src/lib/keys/seal.ts), [`passkey.ts`](apps/web/src/lib/keys/passkey.ts)); registered first with proof of possession ([`protect.ts`](apps/web/src/lib/chain/protect.ts)) |
| **Post-quantum on the EVM side** | `SavingsVault` checks every owner action with `pqcVerify` against `pqcKeyStatus` ([`QorePqc.sol`](contracts/src/QorePqc.sol), [`SavingsVault.sol`](contracts/src/SavingsVault.sol)); created through an EVM window scoped to the factory, one transaction ([`vault.ts`](apps/web/src/lib/chain/vault.ts)) |
| **Two devices** | Key two can live on your phone: the laptop builds the transaction, the phone signs `hybridSignBytes(B0, authInfo)` after decoding what it does ([`split-sign.ts`](apps/web/src/lib/chain/split-sign.ts), [`approve.tsx`](apps/web/src/features/approve/approve.tsx)). Pairing is a key exchange with a commitment and a six-digit number you pick on the laptop, so a photographed pairing code opens nothing ([`channel.ts`](apps/web/src/lib/pair/channel.ts)) |
| **Browser extension** | The same wallet in a toolbar popup, Chrome's side panel and a full tab (MV3). Apps find it in their own Connect list (EIP-6963) and can ask it to connect, sign in with both keys, pay, send, swap and stake in one approved transaction, and call contracts from EVM code, with no EVM window ([live example](https://kannuki.xyz/connect)); its ID is pinned and its passkeys live under kannuki.xyz ([`apps/extension`](apps/extension), [`nav.ts`](apps/web/src/lib/nav.ts)); [install it](https://kannuki.xyz/docs/extension) |
| **AI** | Ask Kannuki: OpenAI's GPT-6 Luna turns a typed request into one intent with a strict structured answer ([`command.ts`](apps/web/src/server/command.ts), [`api/command`](apps/web/src/app/api/command/route.ts)); an ElevenLabs voice agent fills the same screens with client tools ([`voice.ts`](apps/web/src/server/voice.ts)); neither can approve |
| **Proof** | 40 Foundry tests, two-stage QCAI audit (stage 1 and stage 2 on the fixed contract, both 85/100, every finding answered with a named test: [`docs/AUDIT.md`](docs/AUDIT.md)), testnet transactions [below](#proof) |
| **Try it** | [kannuki.xyz/app](https://kannuki.xyz/app) (testnet; starter QOR is sent automatically while Kannuki's starter account has some, and **Add funds** links QoreChain's faucet when it doesn't) |

**Reviewing with an AI?** Read this README and [kannuki.xyz/llms-full.txt](https://kannuki.xyz/llms-full.txt) (every docs page as text). The full reference is in [Everything Kannuki does](#everything-kannuki-does), [Under the hood](#under-the-hood) and the [code map](#code-map).

<p align="center">
  <a href="https://kannuki.xyz/app">
    <img src="apps/web/public/docs/shots/home-light.webp" alt="Kannuki on a laptop: sidebar, balance and actions, tokens, protection status and the QOR price." width="100%">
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
3. A scammer phishes her 12 words and tries to send everything, then to change her lock, then to open an EVM window. **All three are refused by QoreChain** (`pqc` 21 at CheckTx: no block, no fee). She can watch the same attacks in **Security → Test your protection**, or on the mainnet dare at [/rob-me](https://kannuki.xyz/rob-me), a funded wallet whose words are printed on the page.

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

<!-- tour:start -->
## A tour in pictures

Every screen of the live product on QoreChain testnet, photographed on 2 Dec 2026 with funded wallets, grouped by what it is for. Click a wide picture to open that screen; each group links to its page in the docs, where the same pictures sit beside the explanation (light and dark).

**Start here.** One prompt makes the wallet, starter test QOR lands, and the second key registers. Or look around the public wallet first. [Docs →](https://kannuki.xyz/docs/get-started)

<table>
  <tr>
    <td width="33%" valign="top"><a href="https://kannuki.xyz"><img src="apps/web/public/docs/shots/landing-light.webp" alt="The landing page: the promise, the live counter of refused robberies, and Open wallet." width="100%"></a><br/><sub><b>Landing.</b> The promise and a live count of refused robberies.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/start"><img src="apps/web/public/docs/shots/start-light.webp" alt="The start screen: create a wallet, set up step by step, restore, or look around." width="100%"></a><br/><sub><b>Start.</b> Create, restore, or look around without a wallet.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/start"><img src="apps/web/public/docs/shots/start-setup-light.webp" alt="Setup finished: Protected, with the registration transaction." width="100%"></a><br/><sub><b>Ten seconds to protected.</b> The second key registers as the account’s first transaction.</sub></td>
  </tr>
</table>

**The wallet.** Home is the money, its protection and every action. Earn, Activity and Security are one tap away. [Docs →](https://kannuki.xyz/docs/get-started)

<table>
  <tr>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/app"><img src="apps/web/public/docs/shots/home-light.webp" alt="Home on a laptop: balance, actions, tokens, protection, vault and activity." width="100%"></a><br/><sub><b>Home.</b> Balance, tokens, protection, vault, activity.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/docs/features/earn"><img src="apps/web/public/docs/shots/earn-light.webp" alt="Earn: staking with lock bonuses, and the savings vault." width="100%"></a><br/><sub><b>Earn.</b> Staking, lock bonuses, the savings vault.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/docs/security-model"><img src="apps/web/public/docs/shots/security-light.webp" alt="Security: the two keys, backup, phone approval, allowance, change lock." width="100%"></a><br/><sub><b>Security.</b> Every lock on the account and its state.</sub></td>
  </tr>
  <tr>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/app/activity"><img src="apps/web/public/docs/shots/activity-light.webp" alt="Activity: every transaction with its type and explorer link." width="100%"></a><br/><sub><b>Activity.</b> Everything the account did, on the explorer.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/rob-me"><img src="apps/web/public/docs/shots/rob-me-light.webp" alt="Try to rob me: the mainnet dare with its 72-hour clock, the dollars in the wallet, 0 got through, and the 12 words in plain text." width="100%"></a><br/><sub><b>Try to rob me.</b> A mainnet wallet with real QOR and its 12 words public for 72 hours. Take it if you can.</sub></td>
    <td width="33%" valign="top"><a href="https://kannuki.xyz/connect"><img src="apps/web/public/docs/shots/connect-site-light.webp" alt="The example app connected to Kannuki, with a verified sign-in." width="100%"></a><br/><sub><b>An app using it.</b> The example app, connected through the extension.</sub></td>
  </tr>
</table>

**Money in and out.** Add funds, receive, and a send you can read before you sign. [Docs →](https://kannuki.xyz/docs/features/send-and-receive)

<table>
  <tr>
    <td width="25%" valign="top"><img src=".github/assets/tour/add-funds.webp" alt="Add funds: starter QOR, the faucet, receive, bring from another wallet, IBC." width="100%"><br/><sub><b>Add funds.</b> Five ways in.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/receive.webp" alt="Receive: one QR, the qor1 and 0x forms of the same account." width="100%"><br/><sub><b>Receive.</b> Both address forms, one account.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/send-review.webp" alt="Review a send: amount, the whole address, the fee." width="100%"><br/><sub><b>Review.</b> What you sign is what you see.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/send-receipt.webp" alt="Receipt: sent, approved with both keys." width="100%"><br/><sub><b>Receipt.</b> Both keys, on the explorer.</sub></td>
  </tr>
</table>

**Swap, or just ask.** A live quote from QoreChain’s own pools, and a bar that fills the screen in from a sentence or your voice. [Docs →](https://kannuki.xyz/docs/features/swap-and-scan)

<table>
  <tr>
    <td width="25%" valign="top"><img src=".github/assets/tour/swap.webp" alt="Swap: pay, get, rate, price impact, least received, route, fee." width="100%"><br/><sub><b>Swap.</b> Live quote, least you get.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/swap-review.webp" alt="Review a swap of 0.5 QOR to fUSD." width="100%"><br/><sub><b>Review the swap.</b> Route and impact.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/swap-receipt.webp" alt="Swapped: 0.5 QOR to 0.373949 fUSD, both signatures verified." width="100%"><br/><sub><b>Swapped.</b> One approval.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/ask.webp" alt="Ask Kannuki: typed or spoken requests that open the right screen pre-filled." width="100%"><br/><sub><b>Ask Kannuki.</b> It fills in; you approve.</sub></td>
  </tr>
</table>

**Earn.** Stake and lock for a bonus; a savings vault whose big withdrawals wait a day. [Docs →](https://kannuki.xyz/docs/features/earn)

<table>
  <tr>
    <td width="20%" valign="top"><img src=".github/assets/tour/stake-review.webp" alt="Stake 10 QOR locked for three months." width="100%"><br/><sub><b>Stake and lock.</b> One transaction.</sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/stake-receipt.webp" alt="Staked: 10 QOR, locked 3 months." width="100%"><br/><sub><b>Staked.</b> On the explorer.</sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/vault.webp" alt="The savings vault after its first deposit." width="100%"><br/><sub><b>Savings vault.</b> Only your second key opens it.</sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/vault-withdraw.webp" alt="Take 0.3 QOR out of the vault, inside the daily limit." width="100%"><br/><sub><b>Withdraw.</b> Checked by <code>pqcVerify</code>.</sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/vault-pending-light.webp" alt="A withdrawal of 2.5 QOR waiting 22 hours, to this account, with Cancel." width="100%"><br/><sub><b>Bigger ones wait a day.</b> Cancel any time.</sub></td>
  </tr>
</table>

**Protection you can test.** Attack your own account, change the lock, and let small payments through without a prompt. [Docs →](https://kannuki.xyz/docs/security-model)

<table>
  <tr>
    <td width="25%" valign="top"><img src=".github/assets/tour/self-test-start.webp" alt="Test your protection: three attacks with only the 12 words." width="100%"><br/><sub><b>Test your protection.</b> Three real attacks.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/self-test.webp" alt="All three attacks refused by QoreChain." width="100%"><br/><sub><b>Refused, three times.</b> By the chain.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/lock-start.webp" alt="Change lock: a new second key and backup code for every account." width="100%"><br/><sub><b>Change lock.</b> If the code was seen.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/change-lock.webp" alt="Change lock finished: every account has its new second key." width="100%"><br/><sub><b>New second key.</b> On chain.</sub></td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src=".github/assets/tour/allowance.webp" alt="Daily allowance turned on." width="100%"><br/><sub><b>Daily allowance.</b> Small payments, no prompt.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/allowance-pay.webp" alt="A payment from the allowance, no prompt." width="100%"><br/><sub><b>Pay from it.</b> QoreChain holds the limit.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/send-new-lock.webp" alt="A send after the lock change, signed with the new second key." width="100%"><br/><sub><b>After the change.</b> The new key signs.</sub></td>
    <td width="25%" valign="top"><img src=".github/assets/tour/accounts.webp" alt="Accounts: each protected by the same backup code." width="100%"><br/><sub><b>Accounts.</b> One backup code for all.</sub></td>
  </tr>
</table>

**Phone approval.** Keep the second key on your phone. Pairing makes a key exchange and asks which number the phone shows, so a photographed code opens nothing. [Docs →](https://kannuki.xyz/docs/features/phone-approval)

<table>
  <tr>
    <td width="20%" valign="top"><img src=".github/assets/tour/pair-code.webp" alt="The laptop shows a code for the phone’s camera." width="100%"><br/><sub><b>1 · Scan.</b> The laptop shows a code.</sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/pair-phone-number.webp" alt="The phone shows one six-digit number." width="100%"><br/><sub><b>2 · The phone shows a number.</b></sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/pair-number.webp" alt="The laptop asks which of three numbers the phone shows." width="100%"><br/><sub><b>3 · Pick it on the laptop.</b></sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/pair-phone-offer.webp" alt="The phone locks the second key behind its own lock." width="100%"><br/><sub><b>4 · Lock it on the phone.</b></sub></td>
    <td width="20%" valign="top"><img src=".github/assets/tour/pair-phone-request.webp" alt="The phone shows a payment the laptop prepared, with its fee, to approve or decline." width="100%"><br/><sub><b>5 · Approve there.</b> It reads the bytes itself.</sub></td>
  </tr>
</table>

**On a phone, and the Android app.** The same wallet in one column with tabs; the Android app is the signed build of it. [Docs →](https://kannuki.xyz/docs/android)

<table>
  <tr>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/start-phone-light.webp" alt="Start on a phone." width="100%"><br/><sub><b>Start.</b></sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/home-phone-light.webp" alt="Home on a phone." width="100%"><br/><sub><b>Home.</b></sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/receive-phone-light.webp" alt="Receive on a phone." width="100%"><br/><sub><b>Receive.</b></sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/security-phone-light.webp" alt="Security on a phone." width="100%"><br/><sub><b>Security.</b></sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/rob-me-phone-light.webp" alt="Try to rob me on a phone." width="100%"><br/><sub><b>Try to rob me.</b></sub></td>
  </tr>
</table>

**Browser extension, and apps that ask it.** The same wallet in Chrome’s toolbar. An app connects to one account; each request opens its own window that says exactly what will be signed. [Docs →](https://kannuki.xyz/docs/extension)

<table>
  <tr>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/ext-popup-home-light.webp" alt="The extension’s popup." width="100%"><br/><sub><b>Popup.</b> The wallet in the toolbar.</sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/ext-approve-connect-light.webp" alt="Approval window: a site asks to connect to one account." width="100%"><br/><sub><b>Connect.</b> One account, one site.</sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/ext-approve-tx-light.webp" alt="Approval window: a payment an app asked for." width="100%"><br/><sub><b>A payment.</b> Whole address, fee.</sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/ext-approve-call-light.webp" alt="Approval window: a contract call, with the contract and its bytes." width="100%"><br/><sub><b>A contract call.</b> No EVM window.</sub></td>
    <td width="20%" valign="top"><img src="apps/web/public/docs/shots/ext-approve-sign-light.webp" alt="Approval window: a sign-in message, checked against the asking site." width="100%"><br/><sub><b>Sign in.</b> Refused for another site.</sub></td>
  </tr>
</table>

<!-- tour:end -->

## Demo video

<p align="center">
  <a href="https://youtu.be/j79M19SUClM"><img src=".github/assets/demo-video-cover.jpg" alt="The demo: my seed phrase is public, my money is still here. Kannuki, the QoreChain wallet a stolen seed phrase can't empty." width="85%"></a>
</p>

**[The demo](https://youtu.be/j79M19SUClM)** (2:42, the main video): the wallet robs itself with its own 12 words and QoreChain refuses all three tries, then how the lock works, a real send beside QoreChain's explorer, the Chrome extension signing in to an app with both keys, and the rest of the wallet.

<p align="center">
  <a href="https://youtu.be/44dYXojn4Yk"><img src=".github/assets/dare-cover.jpg" alt="The $100 dare: a mainnet wallet's 12 words held up on a sign. Break it, you keep it." width="85%"></a>
</p>

**[The $100 dare](https://youtu.be/44dYXojn4Yk)** (1:03, also [on X](https://x.com/Chain_Oracle/status/2128249279080985004)): a mainnet wallet holding $100 in QOR, its 12 words posted in public until Sat 5 Dec 2026, 19:50 UTC. Break it, you keep it. Every video plays at [kannuki.xyz/demo](https://kannuki.xyz/demo).

Follow the proof yourself in two minutes: [Two minutes for judges](https://kannuki.xyz/docs/judges).

1. [/app](https://kannuki.xyz/app): make a wallet with one Face ID; watch it become **Protected**.
2. Security → **Test your protection**: three attacks signed with only your 12 words (send everything, change the lock, open the EVM side), each refused by QoreChain while you watch.
3. [/rob-me](https://kannuki.xyz/rob-me): the dare ([watch it](https://youtu.be/44dYXojn4Yk)). A mainnet wallet with about $100 in QOR and its 12 words in plain text, for 72 hours from 2 Dec 2026, 19:50 UTC. Take them into any wallet you like; the page reads from the chain whether anything got through (the testnet wallet stays open at [/rob-me?net=testnet](https://kannuki.xyz/rob-me?net=testnet)).
4. Send something and open the receipt's transaction on the explorer.
5. Optional: [load the extension](https://kannuki.xyz/docs/extension), then let [/connect](https://kannuki.xyz/connect) ask it to sign in; the page checks both signatures.

## Where it runs

One wallet, four ways in, all built from the same screens.

<table>
  <tr>
    <td width="24%" align="center" valign="top">
      <b>On your phone</b><br/><sub>An Android app, or Safari and Chrome</sub><br/><br/>
      <a href="https://kannuki.xyz/app"><img src="apps/web/public/docs/shots/home-phone-light.webp" alt="Kannuki on a phone: balance, actions and tokens in one column with tabs." width="100%"></a>
    </td>
    <td width="24%" align="center" valign="top">
      <b>In Chrome's toolbar</b><br/><sub>A popup, the side panel or a full tab</sub><br/><br/>
      <a href="https://kannuki.xyz/docs/extension"><img src="apps/web/public/docs/shots/ext-popup-home-light.webp" alt="The Kannuki extension's popup showing the wallet's home." width="100%"></a>
    </td>
    <td width="52%" align="center" valign="top">
      <b>Asked by an app</b><br/><sub>Connect, sign in, pay, any transaction, contract calls: one window per request, naming the site</sub><br/><br/>
      <a href="https://kannuki.xyz/connect"><img src="apps/web/public/docs/shots/connect-approve-light.webp" alt="The extension's approval windows: connect, sign in, a two-step transaction request, a contract call." width="100%"></a>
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
| Scoped EVM window | One window to create the vault: factory only, one transaction, a fee budget and no money; the first deposit follows as a both-keys bank send | [`vault.ts`](apps/web/src/lib/chain/vault.ts) |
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
| Phone approval | Scan a code, pick the phone's six-digit number on the laptop (a key exchange sits behind it, so a photographed code opens nothing); key two moves to the phone; approve there, fee shown; move it back any time | [`phone-sheet.tsx`](apps/web/src/features/security/phone-sheet.tsx), [`approve.tsx`](apps/web/src/features/approve/approve.tsx) |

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
| Try to rob me | A funded wallet with its 12 words published: the mainnet dare (a clock, the money in dollars, and what got through, read from the chain) and the testnet wallet at `?net=testnet`. Nothing to press but Copy: bring any wallet | [`robme.tsx`](apps/web/src/features/robme/robme.tsx), [`server/robme.ts`](apps/web/src/server/robme.ts) |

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

[`split-sign.ts`](apps/web/src/lib/chain/split-sign.ts) builds `B0` and `authInfo` with the SDK's own encoder, the phone signs `hybridSignBytes(version, chainId, B0, authInfo)`, and this device attaches the `PQCHybridSignature` extension and signs the final body classically. The phone shows the sentence, the fee and every address the transaction pays or authorises, whole, from the bytes themselves ([`describe.ts`](apps/web/src/lib/chain/describe.ts)). Checked against the chain's simulate before shipping. The relay ([`api/pair`](apps/web/src/app/api/pair/[channel]/route.ts)) carries AES-GCM ciphertext only. Pairing ([`channel.ts`](apps/web/src/lib/pair/channel.ts)) never trusts the code on screen: the phone commits to a fresh P-256 key (a SHA-256 of it), the laptop answers with a fresh key for that hello, the phone reveals, and both derive the session key (ECDH, then HKDF-SHA-256 salted with the code's key) and a six-digit number from the code's key and both public keys. The laptop asks which of three numbers the phone shows ([`phone-sheet.tsx`](apps/web/src/features/security/phone-sheet.tsx), [`pair-code.tsx`](apps/web/src/components/wallet/pair-code.tsx)); a wrong pick throws the code away, and a code answers five hellos at most. The second key's backup code crosses under the session key, both devices keep that key, and moving the key back is checked against every account's stored public key before the phone forgets it.

</details>

<details>
<summary><b>The vault's post-quantum checks</b></summary>

[`QorePqc.provenKey`](contracts/src/QorePqc.sol) requires a registered, proven ML-DSA-87 key; [`QorePqc.requireSignature`](contracts/src/QorePqc.sol) checks the owner's signature over a message bound to chain id, contract, action, arguments, nonce and deadline. Both fail closed without the precompiles. Findings and regression tests: [`docs/AUDIT.md`](docs/AUDIT.md).

</details>

<details>
<summary><b>An allowance that can't overspend</b></summary>

[`allowance.ts`](apps/web/src/lib/chain/allowance.ts) links an ed25519 key with `send` permission only and a uqor rule (per payment and per UTC day, 29 days). [`api/relay`](apps/web/src/app/api/relay/route.ts) only broadcasts a capped QOR `MsgExecuteCosmos` naming itself, and only after it has checked the key is linked, the nonce is the next one and the key's ed25519 signature is right over the chain's own digest (`cosmosAuthSignBytes`), so a payload nobody signed never costs a fee; it reports `abstractaccount_execution_failed` as refused. Spent today is read from chain events.

</details>

## How Kannuki meets the hackathon

**Post-Quantum dApp:** *"Build an EVM dApp whose sensitive actions receive post-quantum protection."* Main requirements: *"Scoped EVM window, pqcVerify, two-stage QCAI audit, Foundry or Hardhat tests."*

| Requirement / criterion | How Kannuki meets it | Check it |
|---|---|---|
| Scoped EVM window | Vault creation opens a window scoped to the factory only: one transaction, a fee budget and no money (the deposit follows under both keys); transfers never use windows | [`vault.ts`](apps/web/src/lib/chain/vault.ts) · window `3458BD36…C75283`, create `0x6b3c68e7…4ce5b` |
| pqcVerify | Every vault owner action checked on chain (`QorePqc.requireSignature`), key via `pqcKeyStatus` | [`QorePqc.sol`](contracts/src/QorePqc.sol) · withdrawal `73686BE3…023350` |
| Two-stage QCAI audit | Stage 1 (1 Dec): 85/100 (`QCAIA-1796155274801-35B84098`), every finding answered with a regression test. Stage 2 (2 Dec) on the fixed contract (`KannukiVault_v2_flat.sol`): 85/100, the same five patterns re-raised, each answered in `docs/audit/stage2-2026-12-02.md` | [`docs/AUDIT.md`](docs/AUDIT.md), [`docs/audit/`](docs/audit) |
| Foundry tests | 40 tests: signature bindings, fail-closed precompiles, re-entrancy, 24-hour wait, audit regressions; CI on every push | [`contracts/test/`](contracts/test), [`ci.yml`](.github/workflows/ci.yml) |
| Works as described (25%) | Live on testnet; every flow ends in a real transaction or the chain's own refusal | [kannuki.xyz](https://kannuki.xyz), [Proof](#proof) |
| QoreChain tech, in repo and on chain (25%) | Hybrid signing, registration, rotation, windows, precompiles, cross-VM, AMM, staking tiers, abstract accounts, IBC, handles | [Built on QoreChain](#built-on-qorechain) |
| Post-quantum correctness and security (20%) | Key two independent of the seed; chain-side refusal; PQ checks in the contract; split signing across devices | [Under the hood](#under-the-hood) |
| Originality (15%) | Separates the post-quantum key from the seed so the chain itself defeats seed phishing, and lets anyone test it against a public wallet | [/rob-me](https://kannuki.xyz/rob-me) |
| Clarity, UX and documentation (15%) | A full everyday wallet on the web and as a Chrome extension, readable reviews, docs with `llms.txt` | [Docs](https://kannuki.xyz/docs) |

**Best AI-Native Build:** Ask Kannuki (OpenAI GPT-6 Luna, strict structured output) and a live ElevenLabs voice agent whose client tools fill the wallet's screens; AI was also used to build it. Both disclosed in [`AI_USAGE.md`](AI_USAGE.md).

## Proof

QoreChain testnet (`qorechain-diana`). Every transaction below was signed by Kannuki’s own code on 2 Dec 2026 and is on the explorer.

**Every journey, by script** ([`journeys.ts`](apps/web/scripts/journeys.ts)): a fresh account, `qor1r7mqq2rm9gn2ppz9etuhmwyzmfx2ghuwnj0usw`, funded by the deployer, then everything signed with both keys.

| What | Transaction |
|---|---|
| Funded with 22 QOR by the deployer | [`1C1DF863…D1D2AC`](https://explore.qore.network/tx/1C1DF8631F6E7591BA74B242CC4E9737CC026A033374A9DC84B41C7577D1D2AC?network=testnet) |
| Key two registered as the account's first transaction | [`C0207F22…92CE4A`](https://explore.qore.network/tx/C0207F2202F63F93BB8769EA296A3B9EFA9F88411975DF33478D3AC51092CE4A?network=testnet) |
| Send 0.5 QOR with both keys | [`02D0A19C…423B2C`](https://explore.qore.network/tx/02D0A19C8910F82C954E5A24D8B1CDF2BEAA1175988581CBC0C275B9FD423B2C?network=testnet) |
| Pay 0.01 QOR and stake 1 QOR in one transaction (what an app asks through kannuki_signAndBroadcast) | [`9015498A…3C6242`](https://explore.qore.network/tx/9015498A458BA15408E676488A8B6ED2D03EB5FF9AB432B95FDBFA5A243C6242?network=testnet) |
| Swap 2 QOR to fUSD on the AMM | [`616A9F64…20910C`](https://explore.qore.network/tx/616A9F6425D303A1DB56889F73C80B173A379CF20E20DD911B469C3DF520910C?network=testnet) |
| Stake 10 QOR and lock it for 3 months (staking tier) in one transaction | [`4AEB3078…79A161`](https://explore.qore.network/tx/4AEB30785A3379009589D3F4C1FF54FE89BFBDE8D9C30F363D10E3C1BB79A161?network=testnet) |
| EVM window scoped to the vault factory: one transaction, a fee budget and no money | [`3458BD36…C75283`](https://explore.qore.network/tx/3458BD36BD03B89AAB62D177A69FF2722705E481A53F3332197933B1AFC75283?network=testnet) |
| createVault inside that window (empty: no money rides in a window) | [`0x6b3c68e7…4ce5b`](https://explore.qore.network/tx/0x6b3c68e7fcf63c86ed4bdfeff698c106ce8ae2c268ae6fe6863179a396b4ce5b?network=testnet) |
| First deposit of 5 QOR, a bank send signed with both keys | [`FD43F4E9…6FFAD9`](https://explore.qore.network/tx/FD43F4E9673569879CB27CC3A7FA3FA06100F809C7DF7E2F9C2077B22C6FFAD9?network=testnet) |
| Vault deposit of 1 QOR (bank send to the vault) | [`979D6E95…1F19AB`](https://explore.qore.network/tx/979D6E95A5491FA7DD6D745D2BBC9DACBB8A4A6EEC3035967B988F4A591F19AB?network=testnet) |
| Vault withdrawal of 1 QOR, within the daily limit, checked by pqcVerify (MsgCrossVMCall, no window) | [`FA64E79D…BE01C7`](https://explore.qore.network/tx/FA64E79DF6AFBFF51B4EB1A97F6C91334C7E9834C07E490DA44BEBBAFEBE01C7?network=testnet) |
| Vault withdrawal of 3 QOR, above the limit: queued for 24 hours | [`8415E12B…A1A893`](https://explore.qore.network/tx/8415E12B22AB375EF81D68B18A11878EC8A4C5D4D719A5EE3F1F016211A1A893?network=testnet) |
| fUSD.approve(spender, 1 fUSD) from EVM code, sent as MsgCrossVMCall (both keys, no EVM window) | [`7E8C4A60…FE016D`](https://explore.qore.network/tx/7E8C4A60653941ED007245C5470860D0AA13EB898745B91D201D3CB45EFE016D?network=testnet) |
| Daily allowance linked: 1 QOR a payment, 3 QOR a day (abstract-account key with a spending rule) | [`89C3D89B…8219F3`](https://explore.qore.network/tx/89C3D89B9DAD9A5B7E436A59FD9A3B78C4C8DF745C009204EDCF94227C8219F3?network=testnet) |

Then the same account was attacked with its 12 words alone (send 1 QOR): **refused by QoreChain, `pqc` 21**. It never reached a block, so it has no explorer page. The call from EVM code was checked by reading the token back: `fUSD.allowance(account, spender)` is 1 fUSD, so the contract saw the account’s own `0x` address as the caller.

<details>
<summary><b>The wallet’s own screens, walked with money (a passkey wallet in Chrome)</b> (13)</summary>

| What | Transaction |
|---|---|
| funded with 12.6 QOR by the deployer | [`550C0BEB…222265`](https://explore.qore.network/tx/550C0BEB617674CD5A9DB67BF7B9FDEE60E1201B419C5B02C77D08DB90222265?network=testnet) |
| Second key registered during setup, as the account’s first transaction (starter funds arrived first) | [`532FB672…0AE018`](https://explore.qore.network/tx/532FB672B264F733BCE983E56ECCBCDB83576C08F79D7C8988D4C2BA240AE018?network=testnet) |
| Send 0.1 QOR on its real screen: included | [`873971C2…7D94DE`](https://explore.qore.network/tx/873971C282023628482F84F6BEFCDA2395C4C7920CAF1C01BA151F97467D94DE?network=testnet) |
| Swap 0.5 QOR to fUSD on its real screen: included | [`2EEBDFC0…481222`](https://explore.qore.network/tx/2EEBDFC08896D666C24FC5993A4840F708E09571EA290A8FCC5F06FD5A481222?network=testnet) |
| Stake 10 QOR locked for 3 months on its real screen: included | [`20AB1165…E2649B`](https://explore.qore.network/tx/20AB116551BD30B038666B9C7C639AAC922C7A2E353B521D7B986F1FF3E2649B?network=testnet) |
| Start saving, step 1: the EVM window scoped to the vault factory (a fee budget, no money) | [`58F95FE6…420E8D`](https://explore.qore.network/tx/58F95FE6A217DAFE30CC619AEC7F79031E8D8CC58C7971D42B2B657384420E8D?network=testnet) |
| Start saving, step 2: createVault inside that window, empty | [`4A148F2C…7CD8CB`](https://explore.qore.network/tx/4A148F2CA9446305C158658349B33C3345734BDC59BBE32642012083C67CD8CB?network=testnet) |
| Start saving, step 3: the first deposit of 1 QOR, a bank send with both keys (all three under one approval) | [`4DC7784C…E2BDCF`](https://explore.qore.network/tx/4DC7784CE50D2601DA5DDE1B5B6E01DD28D97ACC636278C41F1F9A68C7E2BDCF?network=testnet) |
| Vault withdrawal of 0.3 QOR inside the daily limit, checked by pqcVerify (the vault went from 1 to 0.7 QOR; hash read from the chain) | [`309F3287…D42B91`](https://explore.qore.network/tx/309F3287EA471F5D57F64BF2BDE7B4F63E60A6D2F342B73A170149133FD42B91?network=testnet) |
| Daily allowance turned on (spending rule on QoreChain) | [`21FF2FE1…77A1B8`](https://explore.qore.network/tx/21FF2FE138FC4DB857438F0D75B1AF043F661E8904757472F87EE89E4677A1B8?network=testnet) |
| Pay 0.2 QOR from the daily allowance, no prompt (allowance key + relayer): included | [`C01BD627…7D74D2`](https://explore.qore.network/tx/C01BD627F82A3B2AF672F31690D3FCA309FC58BE3C8771A0ABC81CD62D7D74D2?network=testnet) |
| Change lock: a new second key registered on QoreChain (testnet moved, mainnet had none), the old backup code retired | [`5B767725…6BA5CD`](https://explore.qore.network/tx/5B767725A369DCE31A78240C30046F5832CCCB25C0C652BE662C4ED3536BA5CD?network=testnet) |
| Send 0.05 QOR after the lock change, signed with the new key two: included | [`01608121…6F97EF`](https://explore.qore.network/tx/01608121229C7D81CD162EDDC5E969B78760ED6C3DA32190F77866E6C06F97EF?network=testnet) |

</details>

<details>
<summary><b>Phone approval: two devices pair on the live site while a third opens the same code</b> (17)</summary>

| What the run checked | Result or transaction |
|---|---|
| Laptop: wallet made behind a passkey | `qor1ulplfagu58yll323s7jcyqx9pd4q5e3ud5lh8n` |
| Laptop: second key registered on QoreChain | observed |
| Laptop: backup read back and saved | observed |
| The pairing code on screen carries the link | `read by decoding the QR picture` |
| A second device opening the same code gets a different number | `the number comes from each device’s own key` |
| …and your phone’s number is then not among the laptop’s choices | observed |
| “My phone shows a different number” throws the code away; nothing was sent | observed |
| The laptop offers the phone’s number among three choices | observed |
| Picking another number sends nothing and throws the code away | observed |
| Paired: the second key moved to the phone and locked there | observed |
| The relay held the exchange and the sealed messages | `hello hello-ack reveal sealed sealed` |
| With the code’s key, nothing after the exchange opens: the second key was never readable | `2 sealed message(s)` |
| The key both devices keep is the exchanged one, not the code’s | observed |
| The phone shows the amount, the fee and the WHOLE address it pays | observed |
| A payment prepared on the laptop, read and approved on the phone: included | [`FABABFCF…E45BF6`](https://explore.qore.network/tx/FABABFCF5B161458FD0016C7FEC0E6B010C0648AC051F8773464354E24E45BF6?network=testnet) |
| The second key moved back: the laptop checked it against the wallet before the phone forgot it | observed |
| After the move back, the laptop signs with both keys again: included | [`44BA050E…38EEF1`](https://explore.qore.network/tx/44BA050E9108B2E4C6847A75870BD3DCE0E56D3C7DF776DD8BDF005B4E38EEF1?network=testnet) |

</details>

<details>
<summary><b>An app asking the extension: a payment, a two-step transaction, a contract call, each approved in its window</b> (4)</summary>

| What | Transaction |
|---|---|
| funded with 1.3 QOR by the deployer | [`BC2622D9…2DCC0A`](https://explore.qore.network/tx/BC2622D9C4F1AD6973806A0AB152254B812791384FB0570DFEBC814EBB2DCC0A?network=testnet) |
| a site’s payment of 0.01 QOR: included | [`11E4733F…A9EA57`](https://explore.qore.network/tx/11E4733FA1C5C2442B3CEF9250855C1D1F40208ED4341FB93797FBB06CA9EA57?network=testnet) |
| a site’s two-step transaction (pay 0.01 QOR + stake 1 QOR): included | [`AA9B21B0…3E8019`](https://explore.qore.network/tx/AA9B21B07AB21C266E211142D8D96A3E65847B2A87299046E67B673CEE3E8019?network=testnet) |
| a site’s contract call (fUSD.approve through viem) sent as MsgCrossVMCall: landed, and the token recorded it | [`E7111806…E3519A`](https://explore.qore.network/tx/E7111806F1577E595123A8802B27F60B6CB5456DD5688C4DA119475216E3519A?network=testnet) |

</details>

<details>
<summary><b>The public “Try to rob me” wallet’s own life: a swap, a locked stake, a vault, a queued withdrawal</b> (8)</summary>

| What | Transaction |
|---|---|
| Funded with 20 QOR by the deployer | [`6E1A2453…C00333`](https://explore.qore.network/tx/6E1A24538A0E9DFD0DC3A1CFA2CDD04457893BD933E33CA00C5D97544FC00333?network=testnet) |
| Swap 1 QOR to fUSD | [`84C7E678…79FE27`](https://explore.qore.network/tx/84C7E678FC30EE47464E7C66FAD7AC2DE1B1A8463BD640D9FA82B15A5179FE27?network=testnet) |
| Stake 10 QOR, locked for 3 months | [`F673F08E…67FED6`](https://explore.qore.network/tx/F673F08E8976D98D51E68DF51DE7C40D1A08A7A62C11F78EDF4C1EABE367FED6?network=testnet) |
| EVM window scoped to the vault factory: one transaction, a fee budget and no money | [`59A4F783…9654A6`](https://explore.qore.network/tx/59A4F78351EDA009BE288A6C881B1194492C425BD5F12DA6B708EA70E09654A6?network=testnet) |
| createVault (empty), 2 QOR a day | [`0x7382206a…44a6e`](https://explore.qore.network/tx/0x7382206a36bfa65d9687200b845e830d63998688dbd7c37ea6399583d5144a6e?network=testnet) |
| First deposit of 4 QOR, a bank send signed with both keys | [`E990376D…31314F`](https://explore.qore.network/tx/E990376D2BE9DFF62F41EBF7DD8B4CBE064734D8EA46837D2631E0D4BD31314F?network=testnet) |
| Withdraw 1 QOR, inside the daily limit (pqcVerify) | [`FD2D4D61…D4727C`](https://explore.qore.network/tx/FD2D4D61AB2D31BA5CA758C380B62AE5D49004DB83C677F938EBB5A907D4727C?network=testnet) |
| Withdraw 2.5 QOR, above what is left today: queued for 24 hours | [`C8E2B74F…9A21AF`](https://explore.qore.network/tx/C8E2B74F9D0C06C70D4284B9064F627BA7161671BC21CF51F47755F6589A21AF?network=testnet) |

</details>

<details>
<summary><b>Earlier runs (1 Dec)</b> (8)</summary>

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

</details>

| Account or contract | Address |
|---|---|
| `VaultFactory` | `0x4aa36338cfd4467377bAF3ABC887d08F61c56a91` |
| The scripted run’s account (registration, send, swap, stake + lock, window, vault, cross-VM call, allowance) | `qor1r7mqq2rm9gn2ppz9etuhmwyzmfx2ghuwnj0usw` |
| Its `SavingsVault` | `0x3c19d8e94a132b354fcf28470478df77172e734c` |
| Mainnet dare wallet (**mainnet**; its 12 words are public on /rob-me for 72 hours from 2 Dec 2026, 19:50 UTC; second key registered in [`C8928B46…C05634`](https://explore.qore.network/tx/C8928B46A9A949B3F0ADA1B19FD8BEFD3D82EB51877DCBDDCADA197756C05634?network=mainnet)) | [`qor17px9t920mjxl3nv6gyp2wln5wntlx87erqcdqw`](https://explore.qore.network/address/qor17px9t920mjxl3nv6gyp2wln5wntlx87erqcdqw?network=mainnet) |
| Public rob-me wallet (testnet) | `qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926` |
| Its `SavingsVault` (a withdrawal queued on 2 Dec comes due on 3 Dec) | `0x923ed72c0487ab0367ad051cc208afee1d6ff4a9` |
| Deployer (starter funds) | `qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv` |
| Allowance relayer | `qor1elnjwmv5fpyhes9nga4ymp7w45ucftuvcmkuc4` |

Refused transactions never reach a block, so they have no explorer page; **Security → Test your protection** shows each refusal with the chain's answer as it happens, and [/rob-me](https://kannuki.xyz/rob-me) reads from the chain whether anything has ever left the public wallet. Contracts: `cd contracts && forge test` → 40 passed. CI ([`ci.yml`](.github/workflows/ci.yml)) runs Biome, the TypeScript check and the Foundry tests.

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
| `OPENAI_API_KEY` | Typed Ask Kannuki |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` | Talk to Kannuki (agent: `apps/web/scripts/voice-agent.ts create`) |

## Honest limits

- The second key guards everything on QoreChain's native side. It does not guard a token kept at your `0x` address whose contract accepts a key-one signature by itself (an ERC-20 `permit`), and a brand-new account is only protected once its first small deposit has registered the key: [what the second key does not cover](https://kannuki.xyz/docs/security-model#what-the-second-key-does-not-cover).
- Mainnet (send, receive, stake) has had no funded end-to-end run by us: it was reviewed by five independent model reviewers on 2 Dec and their findings fixed, but treat real money accordingly and start small.
- Swap, the savings vault, the daily allowance and IBC sends are testnet only: mainnet doesn't run those modules yet. Send, receive and stake work on mainnet.
- Phone approval needs the phone's approvals page open while you approve (no push notifications). Pairing makes a key exchange between the two devices and has you pick the phone's six-digit number on the laptop, so a photographed pairing code alone opens nothing ([how](https://kannuki.xyz/docs/features/phone-approval#why-the-number-and-what-the-code-alone-cant-do)); it still depends on you reading the number off your own phone.
- Base staking rewards on testnet are fees only (inflation is 0); the tier bonuses come from the chain's tier pool.
- For apps, the extension refuses contract calls that carry QOR and contract deploys (both need an EVM window), contract calls are testnet only (QoreChain has `MsgCrossVMCall` paused on mainnet), and a call it sent has no EVM-side receipt or logs: Kannuki answers the receipt itself, so an app must read it through the wallet's provider.
- The Android app isn't on Google Play (you install the APK), and it shows the live site through the phone's default browser: with a browser other than Chrome as the default, it uses that browser's storage, so a wallet made in Chrome isn't there until you restore it. There is no iPhone app in a store.
- The extension isn't on the Chrome Web Store: you load it unpacked ([five steps](https://kannuki.xyz/docs/extension)). It keeps its own wallet, separate from the site's (restore with the 12 words and backup code to use the same account). It was walked in Chrome with a virtual passkey; with real authenticators its popup and side panel are untested, and the full tab is always there. Scanning and talking move to the full tab (the camera and microphone can only ask there); "Bring funds from QoreX" works on the site only.

## Credits and licence

QoreChain kits: `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/pqc`, `@qorechain/handles`; contracts scaffolded with `create-qorechain-dapp` 0.14.0. AI use is described in [`AI_USAGE.md`](AI_USAGE.md). Built during the fest (first commit 1 Dec 2026). MIT licensed ([LICENSE](LICENSE)).
