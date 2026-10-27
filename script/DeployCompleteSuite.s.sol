// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {TenantReputationNFT} from "../src/TenantReputationNFT.sol";
import {BondYieldVault} from "../src/BondYieldVault.sol";
import {MockV3Aggregator} from "../test/mocks/MockV3Aggregator.sol";

/**
 * @title DeployCompleteSuite
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Complete deployment orchestrator for BondFlow, Soulbound TenantReputationNFT,
 *         BondYieldVault, and Chainlink Price Feed oracle.
 */
contract DeployCompleteSuite is Script {
    address constant SEPOLIA_CHAINLINK_ETH_USD = 0x694AA1769357215DE4FAC081bf1f309aDC325306;

    function run()
        external
        returns (
            address bondFlowAddr,
            address nftAddr,
            address vaultAddr,
            address oracleAddr
        )
    {
        uint256 deployerPrivateKey = vm.envOr(
            "PRIVATE_KEY",
            uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80) // Default Anvil key 0
        );

        address deployer = vm.addr(deployerPrivateKey);

        console2.log("===============================================================");
        console2.log("      BONDFLOW COMPLETE PROTOCOL SUITE DEPLOYMENT              ");
        console2.log("===============================================================");
        console2.log("Deployer Address :", deployer);
        console2.log("Chain ID         :", block.chainid);

        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy or resolve Price Feed Oracle
        bool isDemo;
        if (block.chainid == 11155111) {
            // Sepolia Live Testnet
            oracleAddr = SEPOLIA_CHAINLINK_ETH_USD;
            isDemo = false;
            console2.log("[1/5] Using Sepolia Live Chainlink Oracle:", oracleAddr);
        } else {
            // Local Anvil / Hardhat
            MockV3Aggregator mockOracle = new MockV3Aggregator(8, 3000 * 10 ** 8);
            oracleAddr = address(mockOracle);
            isDemo = true;
            console2.log("[1/5] Deployed Mock Chainlink Aggregator ($3,000 baseline):", oracleAddr);
        }

        // 2. Deploy Core Protocol Contract (BondFlow)
        BondFlow bondFlow = new BondFlow(oracleAddr, isDemo);
        bondFlowAddr = address(bondFlow);
        console2.log("[2/5] Deployed BondFlow Core Escrow Protocol:", bondFlowAddr);

        // 3. Deploy Soulbound Reputation NFT (TenantReputationNFT)
        TenantReputationNFT nft = new TenantReputationNFT(deployer);
        nftAddr = address(nft);
        console2.log("[3/5] Deployed Soulbound TenantReputationNFT:", nftAddr);

        // 4. Deploy Yield Accumulator Vault (BondYieldVault)
        BondYieldVault vault = new BondYieldVault(deployer);
        vaultAddr = address(vault);
        console2.log("[4/5] Deployed BondYieldVault:", vaultAddr);

        // 5. Cross-Contract Wiring & Authorization
        console2.log("[5/5] Wiring protocol contracts & setting access permissions...");

        // Authorize BondFlow to mint NFTs
        nft.setBondFlow(bondFlowAddr);

        // Authorize BondFlow to deposit/withdraw vault funds
        vault.setBondFlow(bondFlowAddr);

        // Wire NFT & Vault into BondFlow
        bondFlow.setReputationNFT(nftAddr);
        bondFlow.setYieldVault(vaultAddr);

        // Fund initial yield reserve on local chains
        if (block.chainid != 11155111 && deployer.balance >= 5 ether) {
            vault.fundYieldPool{value: 2 ether}();
            console2.log("      Funded BondYieldVault with 2.0 ETH yield reserve.");
        }

        vm.stopBroadcast();

        console2.log("\n===============================================================");
        console2.log("            PROTOCOL SUITE DEPLOYMENT SUMMARY                  ");
        console2.log("===============================================================");
        console2.log("BondFlow Escrow Protocol :", bondFlowAddr);
        console2.log("TenantReputationNFT (SBT):", nftAddr);
        console2.log("BondYieldVault           :", vaultAddr);
        console2.log("Chainlink Price Feed     :", oracleAddr);
        console2.log("Mode                     :", isDemo ? "Demo Mode (120s timeout)" : "Production Mode (7 days)");
        console2.log("===============================================================\n");
    }
}
