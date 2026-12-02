# Audit: Kannuki savings vault

Two-stage QCAI audit, as the Post-Quantum dApp category asks. Contracts: `contracts/src/QorePqc.sol`, `SavingsVault.sol`, `VaultFactory.sol`. Tests: `contracts/test/` (`forge test`; CI runs them on every push).

| Stage | Date | Input | Score | Report |
|---|---|---|---|---|
| 1 | 2026-12-01 | `docs/audit/KannukiVault_v1_flat.sol` (commit `3ea4bc7`) | 85 / 100, MEDIUM | [stage1-2026-12-01.md](audit/stage1-2026-12-01.md), audit id `QCAIA-1796155274801-35B84098` (read on screen and transcribed; the audit page shows no list of past audits, so its PDF could not be exported afterwards) |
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

## Reviewed after stage 1: the vault-creation race
A seed thief can't open an EVM window (opening one needs both signatures), but while the owner's own scoped window is open (factory only, one transaction, 60 blocks) someone holding the 12 words could try to use it first and call `createVault` with a daily limit of their choosing. What that buys them: nothing they can take. The vault's owner is `msg.sender` (the owner's own address), every withdrawal needs the owner's ML-DSA-87 signature checked by `pqcVerify`, and `setDailyLimit` lowers the limit at once (raises wait 24 hours). The wallet checks the limit the factory really recorded after creation and, if it differs, tells the owner and offers the Limit tab to set it back (`apps/web/src/lib/chain/vault.ts` `startSaving`, `apps/web/src/features/earn/vault-sheet.tsx`). `createVaultFor` remains for a creation bound to the limit by the owner's post-quantum signature.
