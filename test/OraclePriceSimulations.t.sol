// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {MockV3Aggregator} from "./mocks/MockV3Aggregator.sol";

contract OraclePriceSimulationsTest is Test {
    BondFlow public bondFlow;
    MockV3Aggregator public oracle;

    address public landlord = makeAddr("landlord");
    address public tenant = makeAddr("tenant");

    uint256 constant DEPOSIT_USD = 1500 * 10 ** 8; // $1,500
    uint256 constant RENT_USD = 500 * 10 ** 8; // $500
    bytes32 constant DUMMY_HASH = keccak256("walkthrough_hash");

    function setUp() public {
        oracle = new MockV3Aggregator(8, 3000 * 10 ** 8); // $3,000 baseline
        bondFlow = new BondFlow(address(oracle), true);

        vm.deal(tenant, 100 ether);
        vm.deal(landlord, 10 ether);
    }

    function test_priceDropTo2000IncreasesRequiredWei() public {
        // At $3,000/ETH, $1,500 is 0.5 ETH
        uint256 depositWeiAt3000 = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        assertEq(depositWeiAt3000, 0.5 ether);

        // Price drops to $2,000/ETH
        oracle.updateAnswer(2000 * 10 ** 8);

        // At $2,000/ETH, $1,500 is 0.75 ETH
        uint256 depositWeiAt2000 = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        assertEq(depositWeiAt2000, 0.75 ether);
        assertTrue(depositWeiAt2000 > depositWeiAt3000);
    }

    function test_priceRallyTo3500DecreasesRequiredWei() public {
        // Price rallies to $3,500/ETH
        oracle.updateAnswer(3500 * 10 ** 8);

        uint256 depositWeiAt3500 = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        // $1,500 / $3,500 = 0.428571428571428571 ETH
        uint256 expected = (uint256(1500 * 10 ** 8) * 1e18) / uint256(3500 * 10 ** 8);
        assertEq(depositWeiAt3500, expected);
        assertTrue(depositWeiAt3500 < 0.5 ether);
    }

    function test_rentCalculationUnderDynamicPrice() public {
        // At $3,000/ETH, $500 rent is ~0.1666 ETH
        uint256 rentAt3000 = bondFlow.getEthAmountFromUSD(RENT_USD);
        uint256 expectedRent = (uint256(500 * 10 ** 8) * 1e18) / uint256(3000 * 10 ** 8);
        assertEq(rentAt3000, expectedRent);

        // Price drops to $2,000/ETH -> rent becomes 0.25 ETH
        oracle.updateAnswer(2000 * 10 ** 8);
        uint256 rentAt2000 = bondFlow.getEthAmountFromUSD(RENT_USD);
        assertEq(rentAt2000, 0.25 ether);
    }

    function test_leaseActivationWithUpdatedOraclePrice() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, DUMMY_HASH);

        // Price moves before tenant signs
        oracle.updateAnswer(2500 * 10 ** 8); // $2,500 -> required deposit is 0.6 ETH
        uint256 requiredWei = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        assertEq(requiredWei, 0.6 ether);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.6 ether}(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.depositWeiLocked, 0.6 ether);
    }
}
