// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice QoreChain's post-quantum precompiles (active on testnet `qorechain-diana`, EVM chain id 9800).
interface IQorePqc {
    /// @notice ML-DSA-87 (FIPS 204) verification: 2,592-byte public key, 4,627-byte signature.
    function pqcVerify(bytes calldata pubkey, bytes calldata signature, bytes calldata message)
        external
        view
        returns (bool valid);

    /// @notice The ML-DSA-87 key an account registered on chain, and whether it proved possession of it.
    function pqcKeyStatus(address account)
        external
        view
        returns (bool registered, uint8 algorithmId, bytes memory pubkey, bool possessionProven);
}

/// @title QorePqc
/// @notice Reads an account's registered post-quantum key from the chain's own registry and checks ML-DSA-87
/// signatures against it. Fails closed: a missing precompile (any chain without them, such as mainnet today), an
/// unregistered key, a key whose possession was never proven, or another algorithm all revert.
library QorePqc {
    address internal constant VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant KEYS = 0x0000000000000000000000000000000000000a02;
    /// @dev Algorithm id the chain reports for ML-DSA-87 (Dilithium-5).
    uint8 internal constant ML_DSA_87 = 1;

    error PqcUnavailable();
    error KeyNotRegistered(address account);
    error KeyNotProven(address account);
    error UnsupportedAlgorithm(uint8 algorithmId);
    error BadPqcSignature();

    /// @notice The account's registered ML-DSA-87 public key; reverts unless it is registered and proven.
    function provenKey(address account) internal view returns (bytes memory pubkey) {
        (bool ok, bytes memory ret) = KEYS.staticcall(abi.encodeCall(IQorePqc.pqcKeyStatus, (account)));
        if (!ok || ret.length < 128) revert PqcUnavailable();
        (bool registered, uint8 algorithmId, bytes memory key, bool proven) =
            abi.decode(ret, (bool, uint8, bytes, bool));
        if (!registered || key.length == 0) revert KeyNotRegistered(account);
        if (!proven) revert KeyNotProven(account);
        if (algorithmId != ML_DSA_87) revert UnsupportedAlgorithm(algorithmId);
        return key;
    }

    /// @notice Reverts unless `signature` is the account's registered ML-DSA-87 signature over `message`.
    function requireSignature(address account, bytes memory message, bytes calldata signature) internal view {
        bytes memory pubkey = provenKey(account);
        (bool ok, bytes memory ret) =
            VERIFY.staticcall(abi.encodeCall(IQorePqc.pqcVerify, (pubkey, signature, message)));
        if (!ok || ret.length < 32) revert PqcUnavailable();
        if (!abi.decode(ret, (bool))) revert BadPqcSignature();
    }
}
