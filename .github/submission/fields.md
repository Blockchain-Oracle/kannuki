# Project page fields (build.qorechain.io/projects/new)

| Field | Value |
|---|---|
| Name (60) | Kannuki |
| Tagline (120) | see `tagline.txt` |
| Category | Post-Quantum dApp |
| Description (5000) | see `description.md` |
| How it's made (5000) | see `how-its-made.md` |
| Cover image (16:9, ≥1200×675, ≤5 MB) | `.github/assets/cover-16x9.jpg` (2560×1440, the live landing hero) |
| Public GitHub repository | https://github.com/Blockchain-Oracle/kannuki |
| Video (≤3:00) | the judges' demo on YouTube (Abu's own video, 2:48; link once it is up), also the first tab of https://kannuki.xyz/demo. The $100 mainnet dare (1:03) is the second tab and at https://youtu.be/44dYXojn4Yk |
| Demo | https://kannuki.xyz (judges' path: https://kannuki.xyz/docs/judges) |
| Testnet addresses (≤5) | `qor1r7mqq2rm9gn2ppz9etuhmwyzmfx2ghuwnj0usw` (every journey by script, 2 Dec: key registration with proof of possession as the first transaction, hybrid sends, AMM swap, staking-tier lock, scoped EVM window + vault creation, `pqcVerify` withdrawals through cross-VM calls, a cross-VM contract call, a smart-account spending rule) · `qor19ujnp4hwtwecra4fnty3sdjp9902mmfpmzmxht` (the wallet's own screens behind a passkey: the same journeys, a payment from the allowance through the relayer, and a key rotation) · `qor1w57dgyvjgmf20frvfa4653wklfhyx6lq65g926` (the public rob-me wallet: published 12 words, protected, with a locked stake and a vault) · `qor1elnjwmv5fpyhes9nga4ymp7w45ucftuvcmkuc4` (the allowance relayer: `MsgExecuteCosmos`) · `qor1j6k7nlt5fh3eq6l667ttdxmh0wylk7x6gt84nv` (deployer: `VaultFactory`, starter funds) |
| Kits | QoreChain SDK (TS), SDK evm (TS), qorechain-pqc (TS), Handles (TS), create-qorechain-dapp (TS CLI) |
| Network features | Hybrid ML-DSA-87 transactions · PQC key registration with proof of possession · EVM window (incl. scoped) · Solidity PQC signature check · Solidity PQC key status · Smart accounts and spending rules · Staking tiers · AMM pools · Test tokens fUSD, fETH, fBTC |
| Special awards | AI-Native (AI_USAGE.md is in the repo) · Regional: Nigeria |
