// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {MockV3Aggregator} from "../test/mocks/MockV3Aggregator.sol";

contract DeployBondFlow is Script {
    // Official Ethereum Sepolia Chainlink ETH/USD Price Feed
    address constant SEPOLIA_CHAINLINK_ETH_USD = 0x694AA1769357215DE4FAC081bf1f309aDC325306;

    function run() external returns (address bondFlowAddress, address oracleAddress) {
        uint256 deployerPrivateKey = vm.envOr(
            "PRIVATE_KEY",
            uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80) // Default Anvil key 0
        );

        vm.startBroadcast(deployerPrivateKey);

        if (block.chainid == 11155111) {
            // Sepolia Testnet
            oracleAddress = SEPOLIA_CHAINLINK_ETH_USD;
            console2.log("Deploying on Sepolia using Chainlink Feed:", oracleAddress);
            BondFlow bondFlow = new BondFlow(oracleAddress, false);
            bondFlowAddress = address(bondFlow);
        } else {
            // Local Anvil / Devnet (ChainID 31337)
            console2.log("Deploying on Local Anvil Node (ChainID %s)...", block.chainid);
            MockV3Aggregator mockOracle = new MockV3Aggregator(8, 3000 * 10 ** 8);
            oracleAddress = address(mockOracle);
            console2.log("Mock Chainlink ETH/USD deployed at:", oracleAddress);

            // Enable demo mode (120s timeout) for local testing
            BondFlow bondFlow = new BondFlow(oracleAddress, true);
            bondFlowAddress = address(bondFlow);
        }

        vm.stopBroadcast();

        console2.log("==================================================");
        console2.log("BondFlow Contract successfully deployed at:", bondFlowAddress);
        console2.log("Oracle Feed address:", oracleAddress);
        console2.log("Deployer:", vm.addr(deployerPrivateKey));
        console2.log("==================================================");
    }
}
