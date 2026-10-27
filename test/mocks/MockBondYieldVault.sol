// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IBondYieldVault} from "../../src/interfaces/IBondYieldVault.sol";

/// @title MockBondYieldVault
/// @notice Mock Yield Vault simulating interest generation on escrowed bonds.
contract MockBondYieldVault is IBondYieldVault {
    mapping(uint256 => uint256) public principalDeposited;
    uint256 public simulatedYieldBps = 500; // 5% simulated yield for demo

    function depositEscrow(uint256 leaseId) external payable override {
        principalDeposited[leaseId] += msg.value;
    }

    function withdrawEscrow(uint256 leaseId, address payable to)
        external
        override
        returns (uint256 principal, uint256 yieldAccrued)
    {
        principal = principalDeposited[leaseId];
        principalDeposited[leaseId] = 0;

        yieldAccrued = (principal * simulatedYieldBps) / 10000;
        uint256 total = principal + yieldAccrued;

        (bool success,) = to.call{value: total}("");
        require(success, "Vault transfer failed");
    }

    receive() external payable {}
}
