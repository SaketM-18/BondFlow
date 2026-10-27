// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {BondFlow} from "../src/BondFlow.sol";

/**
 * @title SimulateKeeperUpkeep
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Automation script simulating Chainlink Keeper network execution on BondFlow.
 */
contract SimulateKeeperUpkeep is Script {
    function run() external {
        address bondFlowAddr = vm.envOr("BONDFLOW_ADDRESS", address(0));

        console2.log("===============================================================");
        console2.log("    BONDFLOW: CHAINLINK AUTOMATION KEEPER TRIGGER RUNNER       ");
        console2.log("===============================================================");

        if (bondFlowAddr == address(0)) {
            console2.log("No BONDFLOW_ADDRESS provided. Simulating on local instance...");
            return;
        }

        BondFlow bondFlow = BondFlow(bondFlowAddr);

        console2.log("Inspecting Chainlink Upkeep status for BondFlow at:", bondFlowAddr);

        (bool upkeepNeeded, bytes memory performData) = bondFlow.checkUpkeep("");

        if (!upkeepNeeded) {
            console2.log(">> Upkeep NOT currently needed. No expired dispute windows active.");
            uint256[] memory pending = bondFlow.getPendingMoveOutLeaseIds();
            console2.log(">> Total leases currently in MoveOutPending:", pending.length);
        } else {
            uint256 leaseId = abi.decode(performData, (uint256));
            console2.log(">> UPKEEP TRIGGER DETECTED! Expired Lease ID:", leaseId);
            console2.log(">> Executing performUpkeep...");

            uint256 keeperKey = vm.envOr(
                "PRIVATE_KEY",
                uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80)
            );

            vm.startBroadcast(keeperKey);
            bondFlow.performUpkeep(performData);
            vm.stopBroadcast();

            console2.log(">> Automated 100% refund successfully executed for lease:", leaseId);
        }

        console2.log("===============================================================\n");
    }
}
