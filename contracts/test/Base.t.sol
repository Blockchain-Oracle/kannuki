// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MockPqc} from "./MockPqc.sol";

abstract contract PqcTest is Test {
    address internal constant PQC_VERIFY = 0x0000000000000000000000000000000000000a01;
    address internal constant PQC_KEYS = 0x0000000000000000000000000000000000000a02;
    bytes internal constant KEY = hex"c0ffee";

    MockPqc internal keys;

    function _installPqc() internal {
        MockPqc impl = new MockPqc();
        vm.etch(PQC_VERIFY, address(impl).code);
        vm.etch(PQC_KEYS, address(impl).code);
        keys = MockPqc(PQC_KEYS);
        keys.setStatus(true, true, 1);
        keys.setKey(KEY);
    }

    /// @dev What the mock accepts as the owner's ML-DSA-87 signature over `message`.
    function _sign(bytes memory message) internal pure returns (bytes memory) {
        return abi.encodePacked(keccak256(abi.encodePacked("ok", KEY, message)));
    }
}
