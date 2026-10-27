// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {TenantReputationNFT} from "../src/TenantReputationNFT.sol";
import {BondYieldVault} from "../src/BondYieldVault.sol";
import {MockV3Aggregator} from "./mocks/MockV3Aggregator.sol";

/**
 * @title GhostingScenariosTest
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Test fixtures simulating landlord abandonment/ghosting and automated Chainlink Keeper refund resolution.
 */
contract GhostingScenariosTest is Test {
    BondFlow public bondFlow;
    TenantReputationNFT public nft;
    BondYieldVault public vault;
    MockV3Aggregator public oracle;

    address public deployer = makeAddr("deployer");
    address public landlord1 = makeAddr("landlord1");
    address public landlord2 = makeAddr("landlord2");
    address public tenant1 = makeAddr("tenant1");
    address public tenant2 = makeAddr("tenant2");
    address public keeperNode = makeAddr("keeperNode");

    int256 constant INITIAL_ETH_PRICE = 3000 * 10 ** 8; // $3,000
    uint256 constant RENT_USD = 500 * 10 ** 8; // $500
    uint256 constant DEPOSIT_USD = 1500 * 10 ** 8; // $1,500 (0.5 ETH)
    bytes32 constant CONDITION_HASH = keccak256("baseline_video_sha256");

    function setUp() public {
        vm.deal(deployer, 100 ether);
        vm.deal(tenant1, 50 ether);
        vm.deal(tenant2, 50 ether);
        vm.deal(landlord1, 10 ether);
        vm.deal(landlord2, 10 ether);

        vm.startPrank(deployer);
        oracle = new MockV3Aggregator(8, INITIAL_ETH_PRICE);
        bondFlow = new BondFlow(address(oracle), true); // demo mode (120s timeout)

        nft = new TenantReputationNFT(deployer);
        nft.setBondFlow(address(bondFlow));

        vault = new BondYieldVault(deployer);
        vault.setBondFlow(address(bondFlow));
        vault.fundYieldPool{value: 10 ether}();

        bondFlow.setReputationNFT(address(nft));
        bondFlow.setYieldVault(address(vault));
        vm.stopPrank();
    }

    function test_singleLandlordGhosting_autoRefundAndSBT() public {
        // 1. Landlord creates lease
        vm.prank(landlord1);
        uint256 leaseId = bondFlow.createLease(tenant1, RENT_USD, DEPOSIT_USD, CONDITION_HASH);

        // 2. Tenant signs and deposits 0.5 ETH
        vm.prank(tenant1);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        // 3. Tenant pays rent for 3 months
        for (uint256 i = 0; i < 3; i++) {
            vm.warp(block.timestamp + 60);
            vm.prank(tenant1);
            bondFlow.payMonthlyRent{value: (uint256(500 * 10 ** 8) * 1e18) / uint256(3000 * 10 ** 8)}(leaseId);
        }

        // 4. Tenant initiates move-out (starts 120s countdown)
        vm.prank(tenant1);
        bondFlow.initiateMoveOut(leaseId);

        // Verify upkeep is NOT needed before deadline
        (bool upkeepNeededBefore,) = bondFlow.checkUpkeep("");
        assertFalse(upkeepNeededBefore);

        // 5. Landlord is completely silent (ghosts) for 120 seconds
        vm.warp(block.timestamp + 121);

        // Verify upkeep IS needed now
        (bool upkeepNeededAfter, bytes memory performData) = bondFlow.checkUpkeep("");
        assertTrue(upkeepNeededAfter);

        uint256 tenantBalanceBefore = tenant1.balance;

        // 6. Chainlink Keeper executes performUpkeep
        vm.prank(keeperNode);
        bondFlow.performUpkeep(performData);

        // 7. Verify 100% refund received (0.5 ETH principal + 0.025 ETH yield)
        assertEq(tenant1.balance, tenantBalanceBefore + 0.525 ether);

        // 8. Verify Soulbound Reputation NFT was minted for tenant
        assertTrue(nft.hasPrimeBadge(tenant1));
        assertEq(nft.balanceOf(tenant1), 1);
        assertEq(uint256(nft.getTier(1)), uint256(TenantReputationNFT.ReputationTier.Gold));

        // 9. Verify lease status is Settled
        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(uint256(lease.status), uint256(BondFlow.LeaseStatus.Settled));
        assertEq(lease.depositWeiLocked, 0);
    }

    function test_ghostingRevert_landlordCannotClaimAfterAutoRefund() public {
        vm.prank(landlord1);
        uint256 leaseId = bondFlow.createLease(tenant1, RENT_USD, DEPOSIT_USD, CONDITION_HASH);

        vm.prank(tenant1);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant1);
        bondFlow.initiateMoveOut(leaseId);

        // Fast-forward past deadline and trigger auto-refund
        vm.warp(block.timestamp + 125);
        bondFlow.manualEmergencyUpkeep(leaseId);

        // Ghosting landlord wakes up too late and tries to claim deduction
        vm.prank(landlord1);
        vm.expectRevert(); // reverts because lease status is already Settled
        bondFlow.claimDeduction(leaseId, 0.2 ether, keccak256("damage_proof"));
    }

    function test_manualEmergencyUpkeep_ghostingResolution() public {
        vm.prank(landlord1);
        uint256 leaseId = bondFlow.createLease(tenant1, RENT_USD, DEPOSIT_USD, CONDITION_HASH);

        vm.prank(tenant1);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant1);
        bondFlow.initiateMoveOut(leaseId);

        // Landlord ghosts. Tenant calls manualEmergencyUpkeep before deadline -> reverts
        vm.prank(tenant1);
        vm.expectRevert();
        bondFlow.manualEmergencyUpkeep(leaseId);

        // After deadline passes, tenant triggers manual upkeep directly
        vm.warp(block.timestamp + 121);
        uint256 tenantBalBefore = tenant1.balance;

        vm.prank(tenant1);
        bondFlow.manualEmergencyUpkeep(leaseId);

        assertTrue(tenant1.balance > tenantBalBefore);
        assertTrue(nft.hasPrimeBadge(tenant1));
    }

    function test_multiTenantBatchGhosting_batchEmergencyRefund() public {
        // Lease 1
        vm.prank(landlord1);
        uint256 l1 = bondFlow.createLease(tenant1, RENT_USD, DEPOSIT_USD, CONDITION_HASH);
        vm.prank(tenant1);
        bondFlow.signAndDeposit{value: 0.5 ether}(l1);
        vm.prank(tenant1);
        bondFlow.initiateMoveOut(l1);

        // Lease 2
        vm.prank(landlord2);
        uint256 l2 = bondFlow.createLease(tenant2, RENT_USD, DEPOSIT_USD, CONDITION_HASH);
        vm.prank(tenant2);
        bondFlow.signAndDeposit{value: 0.5 ether}(l2);
        vm.prank(tenant2);
        bondFlow.initiateMoveOut(l2);

        // Both landlords ghost. Advance time past dispute deadline
        vm.warp(block.timestamp + 130);

        uint256[] memory expiredIds = new uint256[](2);
        expiredIds[0] = l1;
        expiredIds[1] = l2;

        // Operator triggers batch emergency resolution
        bondFlow.batchEmergencyTimeoutRefund(expiredIds);

        // Both tenants are refunded and awarded Soulbound NFTs
        assertTrue(nft.hasPrimeBadge(tenant1));
        assertTrue(nft.hasPrimeBadge(tenant2));
    }
}
