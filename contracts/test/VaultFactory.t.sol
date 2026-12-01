// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PqcTest} from "./Base.t.sol";
import {QorePqc} from "../src/QorePqc.sol";
import {SavingsVault} from "../src/SavingsVault.sol";
import {VaultFactory} from "../src/VaultFactory.sol";

contract VaultFactoryTest is PqcTest {
    VaultFactory internal factory;
    address internal owner = makeAddr("owner");
    uint256 internal deadline;

    function setUp() public {
        _installPqc();
        vm.warp(1_800_000_000);
        deadline = block.timestamp + 1 hours;
        factory = new VaultFactory();
        vm.deal(owner, 10 ether);
    }

    function test_createVaultMakesTheCallerOwnerWithFirstDeposit() public {
        vm.prank(owner);
        address v = factory.createVault{value: 2 ether}(1 ether);
        assertEq(factory.vaultOf(owner), v);
        assertEq(SavingsVault(payable(v)).owner(), owner);
        assertEq(SavingsVault(payable(v)).dailyLimit(), 1 ether);
        assertEq(v.balance, 2 ether);
    }

    function test_createVaultNeedsAProvenKey() public {
        keys.setStatus(true, false, 1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(QorePqc.KeyNotProven.selector, owner));
        factory.createVault(1 ether);

        keys.setStatus(false, false, 1);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(QorePqc.KeyNotRegistered.selector, owner));
        factory.createVault(1 ether);
    }

    function test_oneVaultPerOwner() public {
        vm.startPrank(owner);
        address v = factory.createVault(1 ether);
        vm.expectRevert(abi.encodeWithSelector(VaultFactory.VaultExists.selector, v));
        factory.createVault(1 ether);
        vm.stopPrank();
    }

    function test_createVaultForOnTheOwnersSignature() public {
        bytes memory sig = _sign(factory.createMessage(owner, 1 ether, deadline));
        vm.deal(address(this), 1 ether);
        address v = factory.createVaultFor{value: 1 ether}(owner, 1 ether, deadline, sig);
        assertEq(SavingsVault(payable(v)).owner(), owner);
        assertEq(v.balance, 1 ether);
    }

    function test_createVaultForRejectsAForgedRequest() public {
        bytes memory sig = _sign(factory.createMessage(owner, 1 ether, deadline));
        // A different limit than the owner signed (e.g. a griefing limit of 0) is refused.
        vm.expectRevert(QorePqc.BadPqcSignature.selector);
        factory.createVaultFor(owner, 0, deadline, sig);
    }

    function test_createVaultForRejectsAnExpiredRequest() public {
        bytes memory sig = _sign(factory.createMessage(owner, 1 ether, deadline));
        vm.warp(deadline + 1);
        vm.expectRevert(VaultFactory.Expired.selector);
        factory.createVaultFor(owner, 1 ether, deadline, sig);
    }

    function test_failsClosedWithoutPrecompiles() public {
        vm.etch(PQC_KEYS, "");
        vm.prank(owner);
        vm.expectRevert(QorePqc.PqcUnavailable.selector);
        factory.createVault(1 ether);
    }
}
