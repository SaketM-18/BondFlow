// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";

contract BondFlowSepoliaForkTest is Test {
    // Official Ethereum Sepolia Chainlink ETH/USD Price Feed
    address constant SEPOLIA_CHAINLINK_FEED = 0x694AA1769357215DE4FAC081bf1f309aDC325306;

    BondFlow public bondFlow;

    function setUp() public {
        // Fork Sepolia if SEPOLIA_RPC_URL is set; otherwise run on mock or skip gracefully
        string memory sepoliaRpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(sepoliaRpc).length > 0) {
            vm.createSelectFork(sepoliaRpc);
            bondFlow = new BondFlow(SEPOLIA_CHAINLINK_FEED, false);
        }
    }

    function test_sepoliaLiveChainlinkFeed_readsValidPrice() public view {
        string memory sepoliaRpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(sepoliaRpc).length == 0) {
            console2.log("Skipping Sepolia live fork test (SEPOLIA_RPC_URL not configured).");
            return;
        }

        (uint256 price, uint256 updatedAt) = bondFlow.getLatestEthPrice();
        console2.log("Live Sepolia Chainlink ETH/USD Price (8 decimals):", price);
        console2.log("Price Feed last updated at timestamp:", updatedAt);

        // Price should be > $500 and < $50,000 in 8 decimals
        assertGt(price, 500 * 10 ** 8);
        assertLt(price, 50000 * 10 ** 8);

        // Deposit conversion check for $1,500
        uint256 requiredWei = bondFlow.getEthAmountFromUSD(1500 * 10 ** 8);
        console2.log("Live Sepolia calculated deposit for $1,500 (wei):", requiredWei);
        assertGt(requiredWei, 0);
    }
}
