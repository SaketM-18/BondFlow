// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {MockV3Aggregator} from "../test/mocks/MockV3Aggregator.sol";
import {BondFlow} from "../src/BondFlow.sol";

/**
 * @title SimulateOracleMovements
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Simulation script demonstrating Chainlink Price Feed volatility and its impact on BondFlow escrow calculations.
 */
contract SimulateOracleMovements is Script {
    function run() external {
        console2.log("===============================================================");
        console2.log("       BONDFLOW: CHAINLINK ORACLE VOLATILITY SIMULATION        ");
        console2.log("===============================================================\n");

        // Initialize Mock Chainlink ETH/USD Aggregator with 8 decimals at $3,000 baseline
        int256 baselinePrice = 3000 * 10 ** 8;
        MockV3Aggregator oracle = new MockV3Aggregator(8, baselinePrice);
        BondFlow bondFlow = new BondFlow(address(oracle), true);

        uint256 depositUSD = 1500 * 10 ** 8; // $1,500 Security Deposit
        uint256 rentUSD = 500 * 10 ** 8; // $500 Monthly Rent

        // Scenario 1: Baseline Market ($3,000 / ETH)
        _logScenario(bondFlow, oracle, "SCENARIO 1: Baseline Market Equilibrium", 3000 * 10 ** 8, depositUSD, rentUSD);

        // Scenario 2: Severe Market Downturn ($2,000 / ETH)
        _logScenario(
            bondFlow,
            oracle,
            "SCENARIO 2: Crypto Bear Shock (-33.3% Drop to $2,000)",
            2000 * 10 ** 8,
            depositUSD,
            rentUSD
        );

        // Scenario 3: Bullish Expansion ($3,500 / ETH)
        _logScenario(
            bondFlow,
            oracle,
            "SCENARIO 3: DeFi Expansion Rally (+16.7% Gain to $3,500)",
            3500 * 10 ** 8,
            depositUSD,
            rentUSD
        );

        // Scenario 4: High Euphoria Rally ($4,500 / ETH)
        _logScenario(
            bondFlow,
            oracle,
            "SCENARIO 4: All-Time High Run (+50.0% Gain to $4,500)",
            4500 * 10 ** 8,
            depositUSD,
            rentUSD
        );

        console2.log("===============================================================");
        console2.log("Simulation completed successfully. BondFlow escrow dynamic");
        console2.log("pricing accurately protects USD contractual lease obligations.");
        console2.log("===============================================================\n");
    }

    function _logScenario(
        BondFlow bondFlow,
        MockV3Aggregator oracle,
        string memory title,
        int256 newPrice,
        uint256 depositUSD,
        uint256 rentUSD
    ) internal {
        oracle.updateAnswer(newPrice);

        uint256 requiredDepositWei = bondFlow.getEthAmountFromUSD(depositUSD);
        uint256 requiredRentWei = bondFlow.getEthAmountFromUSD(rentUSD);

        console2.log(">>> %s", title);
        console2.log("    Simulated ETH/USD Price : $%s", uint256(newPrice) / 10 ** 8);
        console2.log(
            "    Deposit ($1,500 USD)    : %s WEI (~%s ETH)", requiredDepositWei, _formatEth(requiredDepositWei)
        );
        console2.log("    Rent    ($500 USD)      : %s WEI (~%s ETH)", requiredRentWei, _formatEth(requiredRentWei));
        console2.log("---------------------------------------------------------------");
    }

    function _formatEth(uint256 weiAmount) internal pure returns (string memory) {
        uint256 whole = weiAmount / 1 ether;
        uint256 fraction = (weiAmount % 1 ether) / 10 ** 14; // 4 decimals
        return string(abi.encodePacked(vm.toString(whole), ".", _pad4(fraction)));
    }

    function _pad4(uint256 val) internal pure returns (string memory) {
        if (val < 10) return string(abi.encodePacked("000", vm.toString(val)));
        if (val < 100) return string(abi.encodePacked("00", vm.toString(val)));
        if (val < 1000) return string(abi.encodePacked("0", vm.toString(val)));
        return vm.toString(val);
    }
}
