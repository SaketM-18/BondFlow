// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {MockV3Aggregator} from "./mocks/MockV3Aggregator.sol";
import {MockTenantReputationNFT} from "./mocks/MockTenantReputationNFT.sol";
import {MockBondYieldVault} from "./mocks/MockBondYieldVault.sol";

/**
 * @title BondFlowAuditTest
 * @author Saket (Lead Protocol & Security Architect)
 * @notice Day 5 — Final Audit Defense & Rubric Compliance Test Suite
 * @dev Covers access control, event emissions, boundary conditions, double-settlement
 *      prevention, admin guards, and multi-lease isolation to satisfy:
 *      - Solidity & Blockchain Concepts (25%)
 *      - Security, Access Control & Errors (15%)
 *      - Working Deployment + Oracles (25%)
 */
contract BondFlowAuditTest is Test {
    BondFlow public bondFlow;
    MockV3Aggregator public mockOracle;
    MockTenantReputationNFT public mockNFT;
    MockBondYieldVault public mockVault;

    address public landlord = makeAddr("landlord");
    address public tenant = makeAddr("tenant");
    address public stranger = makeAddr("stranger");
    address public deployer; // owner = address(this) in setUp

    int256 constant INITIAL_ETH_PRICE = 3000 * 10 ** 8;
    uint256 constant RENT_USD = 500 * 10 ** 8;
    uint256 constant DEPOSIT_USD = 1500 * 10 ** 8;
    bytes32 constant WALKTHROUGH_HASH = keccak256("sha256:condition_report_v1");
    bytes32 constant DAMAGE_HASH = keccak256("sha256:damage_report_exit");

    event LeaseCreated(
        uint256 indexed leaseId,
        address indexed landlord,
        address indexed tenant,
        uint256 rentUSD,
        uint256 depositUSD,
        bytes32 conditionHash
    );

    event LeaseActivated(
        uint256 indexed leaseId,
        address indexed tenant,
        uint256 depositWeiLocked,
        uint256 activatedAt,
        uint256 nextRentDueDate
    );

    event MoveOutInitiated(uint256 indexed leaseId, address indexed tenant, uint256 timestamp, uint256 disputeDeadline);

    event FullRefundApproved(
        uint256 indexed leaseId, address indexed tenant, uint256 refundAmountWei, uint256 yieldEarnedWei
    );

    event DeductionClaimed(
        uint256 indexed leaseId, address indexed landlord, uint256 deductionWei, bytes32 damageProofHash
    );

    event AutoRefundExecuted(
        uint256 indexed leaseId, address indexed tenant, uint256 refundAmountWei, uint256 timestamp
    );

    event DemoModeToggled(bool enabled);
    event DisputePeriodUpdated(uint256 newPeriodSeconds);
    event ReputationNFTUpdated(address indexed nftAddress);
    event YieldVaultUpdated(address indexed vaultAddress);

    function setUp() public {
        deployer = address(this);
        mockOracle = new MockV3Aggregator(8, INITIAL_ETH_PRICE);
        bondFlow = new BondFlow(address(mockOracle), true);

        mockNFT = new MockTenantReputationNFT();
        mockVault = new MockBondYieldVault();
        vm.deal(address(mockVault), 100 ether);

        bondFlow.setReputationNFT(address(mockNFT));
        bondFlow.setYieldVault(address(mockVault));

        vm.deal(landlord, 100 ether);
        vm.deal(tenant, 100 ether);
        vm.deal(stranger, 10 ether);
    }

    // =========================================================================
    // Section A: Access Control — Only Owner Guards
    // =========================================================================

    function test_audit_onlyOwner_setReputationNFT_revertsForStranger() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, deployer));
        bondFlow.setReputationNFT(address(mockNFT));
    }

    function test_audit_onlyOwner_setYieldVault_revertsForStranger() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, deployer));
        bondFlow.setYieldVault(address(mockVault));
    }

    function test_audit_onlyOwner_toggleDemoMode_revertsForStranger() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, deployer));
        bondFlow.toggleDemoMode(false);
    }

    function test_audit_onlyOwner_setDisputePeriod_revertsForStranger() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, deployer));
        bondFlow.setDisputePeriod(300);
    }

    function test_audit_onlyOwner_resolveDispute_revertsForLandlord() public {
        (uint256 leaseId,) = _createAndActivateLease();
        _moveOutAndDispute(leaseId);

        vm.prank(landlord);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, landlord, deployer));
        bondFlow.resolveDispute(leaseId, 0.1 ether, 0.4 ether);
    }

    // =========================================================================
    // Section B: Role-Specific Access Control — Landlord & Tenant Guards
    // =========================================================================

    function test_audit_onlyTenant_signAndDeposit_revertsForStranger() public {
        uint256 leaseId = _createLease();

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, tenant));
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);
    }

    function test_audit_onlyTenant_payMonthlyRent_revertsForLandlord() public {
        (uint256 leaseId,) = _createAndActivateLease();

        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        vm.prank(landlord);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, landlord, tenant));
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);
    }

    function test_audit_onlyTenant_initiateMoveOut_revertsForLandlord() public {
        (uint256 leaseId,) = _createAndActivateLease();

        vm.prank(landlord);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, landlord, tenant));
        bondFlow.initiateMoveOut(leaseId);
    }

    function test_audit_onlyLandlord_approveFullRefund_revertsForTenant() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, tenant, landlord));
        bondFlow.approveFullRefund(leaseId);
    }

    function test_audit_onlyLandlord_claimDeduction_revertsForTenant() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, tenant, landlord));
        bondFlow.claimDeduction(leaseId, 0.1 ether, DAMAGE_HASH);
    }

    // =========================================================================
    // Section C: State Transition Guards — Invalid Status Reverts
    // =========================================================================

    function test_audit_signAndDeposit_revertsOnActiveStatus() public {
        (uint256 leaseId,) = _createAndActivateLease();

        vm.prank(tenant);
        vm.expectRevert(
            abi.encodeWithSelector(
                BondFlow.InvalidStateTransition.selector, BondFlow.LeaseStatus.Active, BondFlow.LeaseStatus.Created
            )
        );
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);
    }

    function test_audit_approveFullRefund_revertsOnSettled() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        // Attempt second approval on already-settled lease
        vm.prank(landlord);
        vm.expectRevert(
            abi.encodeWithSelector(
                BondFlow.InvalidStateTransition.selector,
                BondFlow.LeaseStatus.Settled,
                BondFlow.LeaseStatus.MoveOutPending
            )
        );
        bondFlow.approveFullRefund(leaseId);
    }

    function test_audit_payMonthlyRent_revertsOnMoveOutPending() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        vm.prank(tenant);
        vm.expectRevert(
            abi.encodeWithSelector(
                BondFlow.InvalidStateTransition.selector,
                BondFlow.LeaseStatus.MoveOutPending,
                BondFlow.LeaseStatus.Active
            )
        );
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);
    }

    // =========================================================================
    // Section D: Double-Settlement Prevention (Critical Security)
    // =========================================================================

    function test_audit_doubleRefund_impossible() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        // Attempt second refund should revert with InvalidStateTransition
        vm.prank(landlord);
        vm.expectRevert();
        bondFlow.approveFullRefund(leaseId);
    }

    function test_audit_doubleAutoRefund_impossibleViaManualUpkeep() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.warp(block.timestamp + 121 seconds);

        // First auto-refund succeeds
        bondFlow.manualEmergencyUpkeep(leaseId);

        // Second attempt should revert because status is now Settled
        vm.expectRevert();
        bondFlow.manualEmergencyUpkeep(leaseId);
    }

    // =========================================================================
    // Section E: Dispute Window Enforcement
    // =========================================================================

    function test_audit_executeDisputeTimeoutRefund_revertsBeforeDeadline() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Only 50 seconds elapsed, demo deadline is 120 seconds
        vm.warp(block.timestamp + 50 seconds);

        vm.expectRevert();
        bondFlow.executeDisputeTimeoutRefund(leaseId);
    }

    function test_audit_executeDisputeTimeoutRefund_exactDeadline() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        vm.warp(lease.disputeDeadline);

        // At exact deadline timestamp, auto-refund should execute
        bondFlow.executeDisputeTimeoutRefund(leaseId);

        BondFlow.Lease memory settled = bondFlow.getLease(leaseId);
        assertEq(uint8(settled.status), uint8(BondFlow.LeaseStatus.Settled));
    }

    // =========================================================================
    // Section F: Boundary & Input Validation Edge Cases
    // =========================================================================

    function test_audit_createLease_selfTenantReverts() public {
        // Landlord cannot designate themselves as tenant
        vm.prank(landlord);
        vm.expectRevert(BondFlow.ZeroAddressProvided.selector);
        bondFlow.createLease(landlord, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
    }

    function test_audit_createLease_zeroRentReverts() public {
        vm.prank(landlord);
        vm.expectRevert(BondFlow.InvalidUSDAmounts.selector);
        bondFlow.createLease(tenant, 0, DEPOSIT_USD, WALKTHROUGH_HASH);
    }

    function test_audit_createLease_zeroDepositReverts() public {
        vm.prank(landlord);
        vm.expectRevert(BondFlow.InvalidUSDAmounts.selector);
        bondFlow.createLease(tenant, RENT_USD, 0, WALKTHROUGH_HASH);
    }

    function test_audit_claimDeduction_zeroClaimReverts() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.prank(landlord);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.ExcessiveClaimAmount.selector, 0, 0.5 ether));
        bondFlow.claimDeduction(leaseId, 0, DAMAGE_HASH);
    }

    function test_audit_claimDeduction_exceedsDepositReverts() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.prank(landlord);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.ExcessiveClaimAmount.selector, 1 ether, 0.5 ether));
        bondFlow.claimDeduction(leaseId, 1 ether, DAMAGE_HASH);
    }

    function test_audit_claimDeduction_emptyDamageHashReverts() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.prank(landlord);
        vm.expectRevert(BondFlow.EmptyConditionHash.selector);
        bondFlow.claimDeduction(leaseId, 0.1 ether, bytes32(0));
    }

    function test_audit_resolveDispute_payoutMismatchReverts() public {
        (uint256 leaseId,) = _createAndActivateLease();
        _moveOutAndDispute(leaseId);

        // 0.2 + 0.2 = 0.4 ≠ 0.5 (locked deposit)
        vm.expectRevert(abi.encodeWithSelector(BondFlow.ExcessiveClaimAmount.selector, 0.4 ether, 0.5 ether));
        bondFlow.resolveDispute(leaseId, 0.2 ether, 0.2 ether);
    }

    // =========================================================================
    // Section G: Event Emission Verification (Rubric: Event-Driven Architecture)
    // =========================================================================

    function test_audit_event_LeaseCreated_emitted() public {
        vm.prank(landlord);
        vm.expectEmit(true, true, true, true);
        emit LeaseCreated(1, landlord, tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
    }

    function test_audit_event_LeaseActivated_emitted() public {
        uint256 leaseId = _createLease();
        uint256 expectedDeposit = 0.5 ether;

        vm.prank(tenant);
        vm.expectEmit(true, true, false, true);
        emit LeaseActivated(leaseId, tenant, expectedDeposit, block.timestamp, uint32(block.timestamp + 60 seconds));
        bondFlow.signAndDeposit{value: expectedDeposit}(leaseId);
    }

    function test_audit_event_MoveOutInitiated_emitted() public {
        (uint256 leaseId,) = _createAndActivateLease();
        uint256 expectedDeadline = block.timestamp + 120 seconds;

        vm.prank(tenant);
        vm.expectEmit(true, true, false, true);
        emit MoveOutInitiated(leaseId, tenant, block.timestamp, expectedDeadline);
        bondFlow.initiateMoveOut(leaseId);
    }

    function test_audit_event_AutoRefundExecuted_emitted() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        vm.warp(block.timestamp + 121 seconds);

        vm.expectEmit(true, true, false, false);
        emit AutoRefundExecuted(leaseId, tenant, 0, 0);
        bondFlow.executeDisputeTimeoutRefund(leaseId);
    }

    function test_audit_event_DemoModeToggled_emitted() public {
        vm.expectEmit(false, false, false, true);
        emit DemoModeToggled(false);
        bondFlow.toggleDemoMode(false);
    }

    function test_audit_event_DisputePeriodUpdated_emitted() public {
        vm.expectEmit(false, false, false, true);
        emit DisputePeriodUpdated(600);
        bondFlow.setDisputePeriod(600);
    }

    function test_audit_event_ReputationNFTUpdated_emitted() public {
        address newNFT = makeAddr("newNFT");
        vm.expectEmit(true, false, false, false);
        emit ReputationNFTUpdated(newNFT);
        bondFlow.setReputationNFT(newNFT);
    }

    function test_audit_event_YieldVaultUpdated_emitted() public {
        address newVault = makeAddr("newVault");
        vm.expectEmit(true, false, false, false);
        emit YieldVaultUpdated(newVault);
        bondFlow.setYieldVault(newVault);
    }

    // =========================================================================
    // Section H: Multi-Lease Isolation (Ensures leaseId boundaries are strict)
    // =========================================================================

    function test_audit_multiLease_independentLifecycles() public {
        address tenant2 = makeAddr("tenant2");
        vm.deal(tenant2, 10 ether);

        // Lease 1: Full lifecycle ending in full refund
        vm.prank(landlord);
        uint256 lease1 = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(lease1);

        // Lease 2: Different tenant, independent lifecycle
        vm.prank(landlord);
        uint256 lease2 = bondFlow.createLease(tenant2, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        vm.prank(tenant2);
        bondFlow.signAndDeposit{value: 0.5 ether}(lease2);

        // Settle Lease 1 but leave Lease 2 active
        vm.prank(tenant);
        bondFlow.initiateMoveOut(lease1);
        vm.prank(landlord);
        bondFlow.approveFullRefund(lease1);

        // Lease 1 is Settled
        assertEq(uint8(bondFlow.getLease(lease1).status), uint8(BondFlow.LeaseStatus.Settled));

        // Lease 2 is still Active — confirms isolation
        assertEq(uint8(bondFlow.getLease(lease2).status), uint8(BondFlow.LeaseStatus.Active));
    }

    function test_audit_nonExistentLease_reverts() public {
        vm.expectRevert(abi.encodeWithSelector(BondFlow.LeaseDoesNotExist.selector, 999));
        bondFlow.getLease(999);
    }

    // =========================================================================
    // Section I: Admin Configuration Correctness
    // =========================================================================

    function test_audit_demoMode_defaultDisputePeriod() public view {
        // In demo mode, dispute period is 120 seconds
        assertEq(bondFlow.getDisputePeriod(), 120 seconds);
    }

    function test_audit_productionMode_defaultDisputePeriod() public {
        BondFlow prodBondFlow = new BondFlow(address(mockOracle), false);
        assertEq(prodBondFlow.getDisputePeriod(), 7 days);
    }

    function test_audit_customDisputePeriod_overridesDefault() public {
        bondFlow.setDisputePeriod(600);
        assertEq(bondFlow.getDisputePeriod(), 600);

        // Reset to 0 should fall back to demo default
        bondFlow.setDisputePeriod(0);
        assertEq(bondFlow.getDisputePeriod(), 120 seconds);
    }

    function test_audit_owner_isDeployer() public view {
        assertEq(bondFlow.owner(), deployer);
    }

    function test_audit_immutablePriceFeed() public view {
        assertEq(address(bondFlow.priceFeed()), address(mockOracle));
    }

    // =========================================================================
    // Section J: Constructor Validation
    // =========================================================================

    function test_audit_constructor_zeroPriceFeedReverts() public {
        vm.expectRevert(BondFlow.ZeroAddressProvided.selector);
        new BondFlow(address(0), true);
    }

    // =========================================================================
    // Section K: Pending MoveOut Tracking Integrity
    // =========================================================================

    function test_audit_pendingMoveOutList_tracksCorrectly() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        uint256[] memory pending = bondFlow.getPendingMoveOutLeaseIds();
        assertEq(pending.length, 1);
        assertEq(pending[0], leaseId);

        // Full refund removes from pending list
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        pending = bondFlow.getPendingMoveOutLeaseIds();
        assertEq(pending.length, 0);
    }

    function test_audit_pendingMoveOutList_disputeAlsoRemoves() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Claim deduction moves to Disputed, removing from pending list
        vm.prank(landlord);
        bondFlow.claimDeduction(leaseId, 0.1 ether, DAMAGE_HASH);

        uint256[] memory pending = bondFlow.getPendingMoveOutLeaseIds();
        assertEq(pending.length, 0);
    }

    // =========================================================================
    // Section L: Chainlink Keeper Integration Audit
    // =========================================================================

    function test_audit_checkUpkeep_noLeasesPending_returnsFalse() public view {
        (bool upkeepNeeded,) = bondFlow.checkUpkeep("");
        assertFalse(upkeepNeeded);
    }

    function test_audit_checkUpkeep_leaseNotExpired_returnsFalse() public {
        (uint256 leaseId,) = _createAndActivateLease();
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Before deadline
        (bool upkeepNeeded,) = bondFlow.checkUpkeep("");
        assertFalse(upkeepNeeded);
    }

    function test_audit_performUpkeep_invalidStatus_reverts() public {
        (uint256 leaseId,) = _createAndActivateLease();

        // Lease is Active (not MoveOutPending), so performUpkeep should revert
        bytes memory data = abi.encode(leaseId);
        vm.expectRevert(
            abi.encodeWithSelector(
                BondFlow.InvalidStateTransition.selector,
                BondFlow.LeaseStatus.Active,
                BondFlow.LeaseStatus.MoveOutPending
            )
        );
        bondFlow.performUpkeep(data);
    }

    // =========================================================================
    // Internal Test Helpers
    // =========================================================================

    function _createLease() internal returns (uint256 leaseId) {
        vm.prank(landlord);
        leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
    }

    function _createAndActivateLease() internal returns (uint256 leaseId, uint256 depositWei) {
        leaseId = _createLease();
        depositWei = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        vm.prank(tenant);
        bondFlow.signAndDeposit{value: depositWei}(leaseId);
    }

    function _moveOutAndDispute(uint256 leaseId) internal {
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);
        vm.prank(landlord);
        bondFlow.claimDeduction(leaseId, 0.1 ether, DAMAGE_HASH);
    }
}
