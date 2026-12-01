// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PqcTest} from "./Base.t.sol";
import {QorePqc} from "../src/QorePqc.sol";
import {SavingsVault} from "../src/SavingsVault.sol";

/// @dev A recipient that tries to re-enter the vault when paid.
contract Reenterer {
    SavingsVault internal vault;
    uint256 internal id;

    function arm(SavingsVault vault_, uint256 id_) external {
        vault = vault_;
        id = id_;
    }

    receive() external payable {
        if (address(vault) != address(0)) vault.release(id);
    }
}

/// @dev A recipient that tries to re-enter `withdraw` with a second signed request while being paid.
contract WithdrawReenterer {
    SavingsVault internal vault;
    uint256 internal amount;
    uint256 internal deadline;
    bytes internal sig;

    function arm(SavingsVault vault_, uint256 amount_, uint256 deadline_, bytes calldata sig_) external {
        vault = vault_;
        amount = amount_;
        deadline = deadline_;
        sig = sig_;
    }

    receive() external payable {
        if (address(vault) != address(0)) vault.withdraw(address(this), amount, deadline, sig);
    }
}

/// @dev A recipient that refuses QOR.
contract Refuser {
    receive() external payable {
        revert("no");
    }
}

contract SavingsVaultTest is PqcTest {
    SavingsVault internal vault;
    address internal owner = makeAddr("owner");
    address payable internal alice = payable(makeAddr("alice"));
    uint256 internal constant LIMIT = 1 ether;
    uint256 internal deadline;

    function setUp() public {
        _installPqc();
        vm.warp(1_800_000_000);
        deadline = block.timestamp + 1 hours;
        vault = new SavingsVault{value: 10 ether}(owner, LIMIT);
    }

    function _withdrawSig(address to, uint256 amount) internal view returns (bytes memory) {
        return _sign(vault.message(SavingsVault.Action.Withdraw, uint256(uint160(to)), amount, vault.nonce(), deadline));
    }

    function _cancelSig(uint256 id) internal view returns (bytes memory) {
        return _sign(vault.message(SavingsVault.Action.Cancel, id, 0, vault.nonce(), deadline));
    }

    function _limitSig(uint256 newLimit) internal view returns (bytes memory) {
        return _sign(vault.message(SavingsVault.Action.SetDailyLimit, newLimit, 0, vault.nonce(), deadline));
    }

    function _queueBig() internal returns (uint256 id) {
        (bool paidNow, uint256 pid) = vault.withdraw(alice, 3 ether, deadline, _withdrawSig(alice, 3 ether));
        assertFalse(paidNow);
        return pid;
    }

    // ------------------------------------------------------------ deposits

    function test_constructorRecordsOwnerLimitAndFirstDeposit() public view {
        assertEq(vault.owner(), owner);
        assertEq(vault.dailyLimit(), LIMIT);
        assertEq(address(vault).balance, 10 ether);
    }

    function test_acceptsDeposits() public {
        vm.deal(address(this), 2 ether);
        vm.expectEmit(true, false, false, true);
        emit SavingsVault.Deposited(address(this), 2 ether);
        (bool ok,) = address(vault).call{value: 2 ether}("");
        assertTrue(ok);
        assertEq(address(vault).balance, 12 ether);
    }

    function test_rejectsZeroOwner() public {
        vm.expectRevert(SavingsVault.BadRecipient.selector);
        new SavingsVault(address(0), LIMIT);
    }

    // ------------------------------------------------------------ instant withdrawals

    function test_smallWithdrawalPaysAtOnce() public {
        (bool paidNow,) = vault.withdraw(alice, 0.4 ether, deadline, _withdrawSig(alice, 0.4 ether));
        assertTrue(paidNow);
        assertEq(alice.balance, 0.4 ether);
        assertEq(vault.nonce(), 1);
        assertEq(vault.instantLeftToday(), 0.6 ether);
    }

    function test_anyoneMaySubmitAnOwnerSignedWithdrawal() public {
        bytes memory sig = _withdrawSig(alice, 0.5 ether);
        vm.prank(makeAddr("relayer"));
        vault.withdraw(alice, 0.5 ether, deadline, sig);
        assertEq(alice.balance, 0.5 ether);
    }

    function test_dailyLimitResetsNextDay() public {
        vault.withdraw(alice, 1 ether, deadline, _withdrawSig(alice, 1 ether));
        assertEq(vault.instantLeftToday(), 0);
        vm.warp(block.timestamp + 1 days);
        deadline = block.timestamp + 1 hours;
        (bool paidNow,) = vault.withdraw(alice, 1 ether, deadline, _withdrawSig(alice, 1 ether));
        assertTrue(paidNow);
        assertEq(alice.balance, 2 ether);
    }

    // ------------------------------------------------------------ signatures

    function test_revertsOnBadSignature() public {
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(alice, 0.1 ether, deadline, hex"deadbeef");
    }

    function test_signatureIsBoundToRecipientAndAmount() public {
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(alice, 0.2 ether, deadline, sig);
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(makeAddr("thief"), 0.1 ether, deadline, sig);
    }

    function test_signatureWorksOnce() public {
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vault.withdraw(alice, 0.1 ether, deadline, sig);
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_signatureIsBoundToTheChain() public {
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.chainId(9801);
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_signatureIsBoundToTheAction() public {
        // Cancel(0, 0) and SetDailyLimit(0, 0) carry the same numbers; one's signature must not pass as the other.
        bytes memory cancelSig = _cancelSig(0);
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.setDailyLimit(0, deadline, cancelSig);
    }

    function test_revertsAfterDeadline() public {
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.warp(deadline + 1);
        vm.expectRevert(SavingsVault.Expired.selector);
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_revertsWhenOwnerHasNoKey() public {
        keys.setStatus(false, false, 1);
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.expectRevert(abi.encodeWithSelector(QorePqc.KeyNotRegistered.selector, owner));
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_revertsWhenKeyWasNotProven() public {
        keys.setStatus(true, false, 1);
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.expectRevert(abi.encodeWithSelector(QorePqc.KeyNotProven.selector, owner));
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_revertsOnAnotherAlgorithm() public {
        keys.setStatus(true, true, 2);
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.expectRevert(abi.encodeWithSelector(QorePqc.UnsupportedAlgorithm.selector, uint8(2)));
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_failsClosedWithoutPrecompiles() public {
        bytes memory sig = _withdrawSig(alice, 0.1 ether);
        vm.etch(PQC_KEYS, "");
        vm.expectRevert(QorePqc.PqcUnavailable.selector);
        vault.withdraw(alice, 0.1 ether, deadline, sig);
    }

    function test_rotatedKeyIsPickedUpAtOnce() public {
        bytes memory oldSig = _withdrawSig(alice, 0.1 ether);
        keys.setKey(hex"beef01");
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.withdraw(alice, 0.1 ether, deadline, oldSig);
    }

    // ------------------------------------------------------------ amounts

    function test_revertsOnZeroOrDustAmounts() public {
        bytes memory zeroSig = _withdrawSig(alice, 0);
        bytes memory dustSig = _withdrawSig(alice, 1e12 + 1);
        vm.expectRevert(SavingsVault.BadAmount.selector);
        vault.withdraw(alice, 0, deadline, zeroSig);
        vm.expectRevert(SavingsVault.BadAmount.selector);
        vault.withdraw(alice, 1e12 + 1, deadline, dustSig);
    }

    function test_revertsOnBadRecipients() public {
        bytes memory zeroSig = _withdrawSig(address(0), 0.1 ether);
        bytes memory selfSig = _withdrawSig(address(vault), 0.1 ether);
        vm.expectRevert(SavingsVault.BadRecipient.selector);
        vault.withdraw(address(0), 0.1 ether, deadline, zeroSig);
        vm.expectRevert(SavingsVault.BadRecipient.selector);
        vault.withdraw(address(vault), 0.1 ether, deadline, selfSig);
    }

    function test_cannotWithdrawMoneyHeldForQueuedWithdrawals() public {
        _queueBig(); // 3 of 10 reserved
        bytes memory sig = _withdrawSig(alice, 8 ether);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.InsufficientBalance.selector, 7 ether, 8 ether));
        vault.withdraw(alice, 8 ether, deadline, sig);
    }

    // ------------------------------------------------------------ queued withdrawals

    function test_bigWithdrawalWaits24Hours() public {
        uint256 id = _queueBig();
        assertEq(vault.reserved(), 3 ether);
        assertEq(vault.available(), 7 ether);
        (address to, bool open, uint256 releaseAt, uint256 amount) = vault.pending(id);
        assertEq(to, alice);
        assertEq(releaseAt, block.timestamp + 24 hours);
        assertTrue(open);
        assertEq(amount, 3 ether);

        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotYet.selector, releaseAt));
        vault.release(id);

        vm.warp(releaseAt);
        vm.prank(makeAddr("anyone"));
        vault.release(id);
        assertEq(alice.balance, 3 ether);
        assertEq(vault.reserved(), 0);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotPending.selector, id));
        vault.release(id);
    }

    function test_withdrawalOverWhatIsLeftTodayQueues() public {
        vault.withdraw(alice, 0.7 ether, deadline, _withdrawSig(alice, 0.7 ether));
        (bool paidNow,) = vault.withdraw(alice, 0.5 ether, deadline, _withdrawSig(alice, 0.5 ether));
        assertFalse(paidNow);
        assertEq(alice.balance, 0.7 ether);
    }

    function test_ownerCancelsAQueuedWithdrawal() public {
        uint256 id = _queueBig();
        vault.cancel(id, deadline, _cancelSig(id));
        assertEq(vault.reserved(), 0);
        vm.warp(block.timestamp + 2 days);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotPending.selector, id));
        vault.release(id);
        assertEq(address(vault).balance, 10 ether);
    }

    function test_cancelNeedsTheOwnersSignature() public {
        uint256 id = _queueBig();
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        vault.cancel(id, deadline, hex"00");
    }

    function test_cannotCancelTwice() public {
        uint256 id = _queueBig();
        vault.cancel(id, deadline, _cancelSig(id));
        bytes memory sig = _cancelSig(id);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotPending.selector, id));
        vault.cancel(id, deadline, sig);
    }

    function test_releaseCannotBeReentered() public {
        Reenterer r = new Reenterer();
        (, uint256 id) = vault.withdraw(address(r), 3 ether, deadline, _withdrawSig(address(r), 3 ether));
        r.arm(vault, id);
        vm.warp(block.timestamp + 24 hours);
        vm.expectRevert(SavingsVault.TransferFailed.selector);
        vault.release(id);
        assertEq(vault.reserved(), 3 ether);
    }

    // ------------------------------------------------------------ daily limit changes

    function test_loweringTheLimitAppliesAtOnce() public {
        vault.setDailyLimit(0.2 ether, deadline, _limitSig(0.2 ether));
        assertEq(vault.dailyLimit(), 0.2 ether);
        (bool paidNow,) = vault.withdraw(alice, 0.5 ether, deadline, _withdrawSig(alice, 0.5 ether));
        assertFalse(paidNow);
    }

    function test_raisingTheLimitWaits24Hours() public {
        vault.setDailyLimit(5 ether, deadline, _limitSig(5 ether));
        assertEq(vault.dailyLimit(), LIMIT);
        assertEq(vault.currentDailyLimit(), LIMIT);
        (bool paidNow,) = vault.withdraw(alice, 2 ether, deadline, _withdrawSig(alice, 2 ether));
        assertFalse(paidNow);

        vm.warp(block.timestamp + 24 hours);
        deadline = block.timestamp + 1 hours;
        assertEq(vault.currentDailyLimit(), 5 ether);
        (paidNow,) = vault.withdraw(alice, 2 ether, deadline, _withdrawSig(alice, 2 ether));
        assertTrue(paidNow);
        assertEq(vault.dailyLimit(), 5 ether);
    }

    function test_loweringCancelsAQueuedRaise() public {
        vault.setDailyLimit(5 ether, deadline, _limitSig(5 ether));
        vault.setDailyLimit(0.5 ether, deadline, _limitSig(0.5 ether));
        vm.warp(block.timestamp + 2 days);
        assertEq(vault.currentDailyLimit(), 0.5 ether);
    }

    // ------------------------------------------------------------ regression tests for QCAI stage 1 (docs/AUDIT.md)

    /// ETH-001: a recipient re-entering `withdraw` during an instant payment is stopped, and nothing extra leaves.
    function test_audit_ETH001_withdrawCannotBeReentered() public {
        WithdrawReenterer r = new WithdrawReenterer();
        bytes memory first = _withdrawSig(address(r), 0.3 ether);
        // The second request is validly signed for nonce 1, the nonce the re-entry would use.
        bytes memory second =
            _sign(vault.message(SavingsVault.Action.Withdraw, uint256(uint160(address(r))), 0.3 ether, 1, deadline));
        r.arm(vault, 0.3 ether, deadline, second);
        vm.expectRevert(SavingsVault.TransferFailed.selector);
        vault.withdraw(address(r), 0.3 ether, deadline, first);
        assertEq(address(vault).balance, 10 ether);
        assertEq(vault.nonce(), 0);
        assertEq(vault.spentToday(), 0);
    }

    /// ETH-002: anyone may release, but only once, only after the wait, and only to the signed recipient.
    function test_audit_ETH002_releaseByAnyonePaysOnlyTheSignedRecipientOnce() public {
        uint256 id = _queueBig();
        address attacker = makeAddr("attacker");
        vm.warp(block.timestamp + 24 hours);
        vm.prank(attacker);
        vault.release(id);
        assertEq(alice.balance, 3 ether);
        assertEq(attacker.balance, 0);
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotPending.selector, id));
        vault.release(id);
        assertEq(address(vault).balance, 7 ether);
    }

    /// ETH-003: release times are stored at full width; a far-future timestamp cannot wrap into an early release.
    function test_audit_ETH003_releaseTimeCannotWrap() public {
        vm.warp(uint256(type(uint64).max) - 1 hours);
        deadline = block.timestamp + 1 hours;
        uint256 id = _queueBig();
        (,, uint256 releaseAt,) = vault.pending(id);
        assertEq(releaseAt, uint256(type(uint64).max) - 1 hours + 24 hours);
        vm.expectRevert(abi.encodeWithSelector(SavingsVault.NotYet.selector, releaseAt));
        vault.release(id);
    }

    /// ETH-004: a failed payment reverts the whole withdrawal; nothing is spent or marked paid.
    function test_audit_ETH004_failedPaymentReverts() public {
        Refuser r = new Refuser();
        bytes memory sig = _withdrawSig(address(r), 0.2 ether);
        vm.expectRevert(SavingsVault.TransferFailed.selector);
        vault.withdraw(address(r), 0.2 ether, deadline, sig);
        assertEq(address(vault).balance, 10 ether);
        assertEq(vault.nonce(), 0);
    }
}
