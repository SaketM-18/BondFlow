// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {BondFlow} from "../../src/BondFlow.sol";

/// @title ReentrancyAttacker
/// @notice Malicious contract attempting to exploit reentrancy on deposit refund disbursements.
contract ReentrancyAttacker {
    BondFlow public immutable bondFlow;
    uint256 public attackLeaseId;
    uint256 public reentrancyAttempts;

    constructor(address payable _bondFlow) {
        bondFlow = BondFlow(_bondFlow);
    }

    function attack(uint256 leaseId) external {
        attackLeaseId = leaseId;
        bondFlow.executeDisputeTimeoutRefund(leaseId);
    }

    receive() external payable {
        if (reentrancyAttempts < 2) {
            reentrancyAttempts++;
            // Malicious reentrant call
            bondFlow.executeDisputeTimeoutRefund(attackLeaseId);
        }
    }
}
