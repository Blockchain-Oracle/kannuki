# Audit: Kannuki savings vault

Two-stage QCAI audit, as the Post-Quantum dApp category asks. Contracts: `contracts/src/QorePqc.sol`, `SavingsVault.sol`, `VaultFactory.sol`. Tests: `contracts/test/` (`forge test`; CI runs them on every push).

| Stage | Date | Input | Score | Report |
|---|---|---|---|---|
| 1 | 2026-12-01 | `docs/audit/KannukiVault_v1_flat.sol` (commit `3ea4bc7`) | 85 / 100, MEDIUM | [stage1-2026-12-01.pdf](audit/stage1-2026-12-01.pdf) and [stage1-2026-12-01.md](audit/stage1-2026-12-01.md), audit id `QCAIA-1796155274801-35B84098` (read on screen and transcribed the same day; the audit page shows no list of past audits, so QCAI's own PDF could not be exported afterwards: the PDF here is that transcription, and says so) |
| 2 | 2026-12-02 | `docs/audit/KannukiVault_v2_flat.sol` (after the fixes below) | 85 / 100, MEDIUM: the same five patterns re-raised, each answered below with its test | [qcai-stage2-2026-12-02.pdf](audit/qcai-stage2-2026-12-02.pdf) (QCAI export), [stage2-2026-12-02.md](audit/stage2-2026-12-02.md) (our answers) |

## Where the post-quantum checks happen
| Call site | What it checks | Tests |
|---|---|---|
| `QorePqc.provenKey` → `pqcKeyStatus` (0x…0a02) | the account's ML-DSA-87 key is registered, its possession was proven, its algorithm is ML-DSA-87; fails closed when the precompile is missing | `test_revertsWhenOwnerHasNoKey`, `test_revertsWhenKeyWasNotProven`, `test_revertsOnAnotherAlgorithm`, `test_failsClosedWithoutPrecompiles` (vault and factory), `test_createVaultNeedsAProvenKey` |
| `QorePqc.requireSignature` → `pqcVerify` (0x…0a01) | the owner's ML-DSA-87 signature over a message bound to chain id, contract, action, arguments, nonce and deadline | `test_revertsOnBadSignature`, `test_signatureIsBoundToRecipientAndAmount`, `test_signatureWorksOnce`, `test_signatureIsBoundToTheChain`, `test_signatureIsBoundToTheAction`, `test_revertsAfterDeadline`, `test_rotatedKeyIsPickedUpAtOnce`, `test_createVaultForRejectsAForgedRequest` |
| `VaultFactory.createVault` | the caller (the vault's owner) has a proven ML-DSA-87 key | `test_createVaultNeedsAProvenKey` |
| `SavingsVault.withdraw / cancel / setDailyLimit`, `VaultFactory.createVaultFor` | every owner action needs the owner's post-quantum signature | the signature tests above, `test_cancelNeedsTheOwnersSignature` |

## Stage 1 findings → what we did
| Id | Severity | Finding | Verdict | Change | Regression test |
|---|---|---|---|---|---|
| ETH-001 | HIGH | Re-entrancy through `_pay`'s external call | Already guarded: every state-changing entry point is `nonReentrant`, and state (nonce, spent today, pending, reserved) is written before the call. `transfer()` was not adopted: its 2,300-gas stipend breaks smart-wallet recipients. | none needed | `test_audit_ETH001_withdrawCannotBeReentered`, `test_releaseCannotBeReentered` |
| ETH-002 | MEDIUM | `release` callable by anyone | By design: a release only pays the recipient the owner signed for, once, after 24 h; the pending entry closes before paying. Anyone (the wallet, a keeper) can finish a matured withdrawal. | none needed | `test_audit_ETH002_releaseByAnyonePaysOnlyTheSignedRecipientOnce`, `test_bigWithdrawalWaits24Hours` |
| ETH-003 | MEDIUM | Timestamp arithmetic bounds | Fixed: the release time was narrowed to `uint64` when stored; it is now stored as `uint256`, so it can never wrap into an early release (the `+ 24 hours` sums are checked arithmetic in Solidity 0.8). | `Pending.releaseAt` is `uint256` | `test_audit_ETH003_releaseTimeCannotWrap` |
| ETH-004 | LOW | Unchecked return value of `call()` | False positive: `_pay` reverts with `TransferFailed` when the call fails, which rolls back the whole withdrawal. | none needed | `test_audit_ETH004_failedPaymentReverts` |
| ETH-005 | INFO | Timestamp dependence | Accepted: the waits are 24 hours; validator clock skew is seconds. | none | — |

## Reviewed after stage 1: the vault-creation race (corrected 2 Dec, after an independent review)
A seed thief can't open an EVM window (opening one needs both signatures), but while the owner's own scoped window is open (factory only, one transaction, 60 blocks) someone holding the 12 words can use it first, because an EVM transaction inside a window needs key one alone. The earlier text here said such a racer "can take nothing". That was wrong for the first version of the client, which sent the first deposit inside the window: a racer could have called `createVaultFor` for a vault of their own with that value attached, or spent the window's budget on fees.

What the wallet does now (`apps/web/src/lib/chain/vault.ts`, `startSaving`):
1. the window's budget covers the creation fee and nothing else (2,000,000 gas at up to 150 gwei, about 0.3 test QOR; creation was measured at 0.14);
2. `createVault` is sent with **no value**;
3. only when the chain shows the owner's own vault with the daily limit they chose does the first deposit go in, as a bank send signed with both keys.

A racer can still burn that fee budget, or create the owner's vault first with another limit (the wallet sees the mismatch and sends no deposit; lowering a limit is immediate, raising one waits 24 hours). Neither moves the owner's savings. `createVaultFor` stays payable in the deployed factory: making it non-payable needs a redeploy and a new audit, and is the right next change to the contract.

## Known limits of the vault (from the same review)
- Withdrawals and cancellations depend on QoreChain's `pqcVerify` and `pqcKeyStatus` precompiles (testnet only today). If they were removed or changed, money not yet queued could not be withdrawn; the vault has no second way out. The app keeps the vault off mainnet for this reason.
- `release` pays a queued withdrawal to the recipient that was signed for, without checking the key again. If a second key ever leaked and was then replaced, a withdrawal queued with the old key stays valid until it is cancelled: the app shows where each waiting withdrawal pays, and Cancel stops it.
- The message a withdrawal signs is built by the wallet itself from the chain id, the vault, the action and its arguments, the counter and the deadline (`vaultMessage`), and was checked byte for byte against the deployed contract's own `message()`; it is never taken from the network node.
- The contract tests use stand-ins for the two precompiles; the real ones are exercised by the testnet transactions in the README.

