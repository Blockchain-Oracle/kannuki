// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice Stand-in for QoreChain's post-quantum precompiles on Foundry's local EVM, which has none (the real ones
/// run on testnet `qorechain-diana`). Etched at 0x…0a01 and 0x…0a02. A signature counts as valid here when it
/// equals keccak256("ok", pubkey, message); every account shares the key set with `setKey`.
contract MockPqc {
    bool public registered;
    bool public proven;
    uint8 public algorithmId;
    bytes public key;

    function setStatus(bool registered_, bool proven_, uint8 algorithmId_) external {
        registered = registered_;
        proven = proven_;
        algorithmId = algorithmId_;
    }

    function setKey(bytes calldata key_) external {
        key = key_;
    }

    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        pure
        returns (bool)
    {
        return keccak256(signature) == keccak256(abi.encodePacked(keccak256(abi.encodePacked("ok", pubkey, message))));
    }

    function pqcKeyStatus(address) external view returns (bool, uint8, bytes memory, bool) {
        return (registered, algorithmId, registered ? key : bytes(""), proven);
    }
}
