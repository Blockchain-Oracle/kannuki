// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {QorePqc} from "./QorePqc.sol";
import {SavingsVault} from "./SavingsVault.sol";

/// @title VaultFactory
/// @notice Creates one SavingsVault per QoreChain account. The vault's owner is always an account with a registered,
/// proven ML-DSA-87 key. `createVault` makes the caller the owner (the wallet calls it inside a one-transaction EVM
/// window scoped to this factory, with the first deposit as its value: if anyone raced that window with the seed
/// phrase, the money would still land in the owner's own new vault). `createVaultFor` lets anyone submit the creation
/// for an owner who signed it with their post-quantum key.
contract VaultFactory {
    /// @notice Domain tag for the owner's signed creation request.
    bytes32 public constant DOMAIN = "Kannuki:vault-factory:v1";

    /// @notice The vault of each owner (zero if none).
    mapping(address owner => address vault) public vaultOf;

    event VaultCreated(address indexed owner, address indexed vault, uint256 dailyLimit, uint256 firstDeposit);

    error VaultExists(address vault);
    error Expired();

    /// @notice Create the caller's vault, with `msg.value` as the first deposit.
    function createVault(uint256 dailyLimit) external payable returns (address vault) {
        QorePqc.provenKey(msg.sender);
        return _create(msg.sender, dailyLimit);
    }

    /// @notice The exact bytes an owner signs to have their vault created by someone else.
    function createMessage(address owner, uint256 dailyLimit, uint256 deadline) public view returns (bytes memory) {
        return abi.encode(DOMAIN, block.chainid, address(this), owner, dailyLimit, deadline);
    }

    /// @notice Create `owner`'s vault on their signed request (anyone may submit it), with `msg.value` as a deposit.
    function createVaultFor(address owner, uint256 dailyLimit, uint256 deadline, bytes calldata signature)
        external
        payable
        returns (address vault)
    {
        if (block.timestamp > deadline) revert Expired();
        QorePqc.requireSignature(owner, createMessage(owner, dailyLimit, deadline), signature);
        return _create(owner, dailyLimit);
    }

    function _create(address owner, uint256 dailyLimit) internal returns (address vault) {
        address existing = vaultOf[owner];
        if (existing != address(0)) revert VaultExists(existing);
        vault = address(new SavingsVault{value: msg.value}(owner, dailyLimit));
        vaultOf[owner] = vault;
        emit VaultCreated(owner, vault, dailyLimit, msg.value);
    }
}
