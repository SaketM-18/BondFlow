// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {MockV3Aggregator} from "./mocks/MockV3Aggregator.sol";
import {MockTenantReputationNFT} from "./mocks/MockTenantReputationNFT.sol";
import {MockBondYieldVault} from "./mocks/MockBondYieldVault.sol";
import {ReentrancyAttacker} from "./mocks/ReentrancyAttacker.sol";

contract BondFlowTest is Test {
    BondFlow public bondFlow;
    MockV3Aggregator public mockOracle;
    MockTenantReputationNFT public mockNFT;
    MockBondYieldVault public mockVault;

    address public landlord = makeAddr("landlord");
    address public tenant = makeAddr("tenant");
    address public stranger = makeAddr("stranger");

    int256 constant INITIAL_ETH_PRICE = 3000 * 10 ** 8; // $3,000
    uint256 constant RENT_USD = 500 * 10 ** 8; // $500
    uint256 constant DEPOSIT_USD = 1500 * 10 ** 8; // $1,500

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
    event RentPaid(
        uint256 indexed leaseId,
        address indexed tenant,
        uint256 rentWeiPaid,
        uint32 onTimeCount,
        uint32 lateCount,
        uint32 nextRentDueDate,
        uint256 timestamp
    );
    event AutoRefundExecuted(
        uint256 indexed leaseId, address indexed tenant, uint256 refundAmountWei, uint256 timestamp
    );

    function setUp() public {
        mockOracle = new MockV3Aggregator(8, INITIAL_ETH_PRICE);
        bondFlow = new BondFlow(address(mockOracle), true); // demo mode

        mockNFT = new MockTenantReputationNFT();
        mockVault = new MockBondYieldVault();
        vm.deal(address(mockVault), 100 ether);

        bondFlow.setReputationNFT(address(mockNFT));
        bondFlow.setYieldVault(address(mockVault));

        vm.deal(landlord, 100 ether);
        vm.deal(tenant, 100 ether);
        vm.deal(stranger, 10 ether);
    }

    // -------------------------------------------------------------------------
    // Phase 1 Tests: Lease Creation & Escrow Deposit
    // -------------------------------------------------------------------------

    function test_createLease_success() public {
        vm.prank(landlord);
        vm.expectEmit(true, true, true, true);
        emit LeaseCreated(1, landlord, tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        assertEq(leaseId, 1);
        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.landlord, landlord);
        assertEq(lease.tenant, tenant);
        assertEq(lease.rentUSD, RENT_USD);
        assertEq(lease.depositUSD, DEPOSIT_USD);
        assertEq(lease.conditionHash, WALKTHROUGH_HASH);
        assertEq(uint8(lease.status), uint8(BondFlow.LeaseStatus.Created));
        assertFalse(lease.tenantSigned);
    }

    function test_createLease_revertZeroAddress() public {
        vm.prank(landlord);
        vm.expectRevert(BondFlow.ZeroAddressProvided.selector);
        bondFlow.createLease(address(0), RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
    }

    function test_createLease_revertEmptyConditionHash() public {
        vm.prank(landlord);
        vm.expectRevert(BondFlow.EmptyConditionHash.selector);
        bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, bytes32(0));
    }

    function test_signAndDeposit_success() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        uint256 expectedDepositWei = 0.5 ether; // 1500 / 3000

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: expectedDepositWei}(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(uint8(lease.status), uint8(BondFlow.LeaseStatus.Active));
        assertTrue(lease.tenantSigned);
        assertEq(lease.depositWeiLocked, expectedDepositWei);
        assertEq(mockVault.principalDeposited(leaseId), expectedDepositWei);
        // Due date is set (demo mode = 60s)
        assertEq(lease.nextRentDueDate, uint32(block.timestamp + 60 seconds));
    }

    function test_signAndDeposit_refundsExcessEth() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        uint256 requiredWei = 0.5 ether;
        uint256 sentWei = 1.0 ether;
        uint256 initialTenantBal = tenant.balance;

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: sentWei}(leaseId);

        assertEq(tenant.balance, initialTenantBal - requiredWei);
    }

    function test_signAndDeposit_revertInsufficientDeposit() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.InsufficientDepositSent.selector, 0.4 ether, 0.5 ether));
        bondFlow.signAndDeposit{value: 0.4 ether}(leaseId);
    }

    // -------------------------------------------------------------------------
    // Phase 2 Tests: Day 2 Dynamic Pricing & Rent Payment Credit Underwriting
    // -------------------------------------------------------------------------

    function test_payMonthlyRent_onTimePayment_incrementsOnTimeCount() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        uint256 landlordBalBefore = landlord.balance;

        // Tenant pays 10 seconds after activation (well before the 60s due date)
        vm.warp(block.timestamp + 10 seconds);

        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);

        assertEq(landlord.balance, landlordBalBefore + rentWei);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.onTimeRentPaymentsCount, 1);
        assertEq(lease.lateRentPaymentsCount, 0);
        assertEq(lease.totalRentPaymentsCount, 1);
    }

    function test_payMonthlyRent_latePayment_incrementsLateCount() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);

        // Tenant pays after due date has passed (70 seconds after activation > 60 seconds due date)
        vm.warp(block.timestamp + 70 seconds);

        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.onTimeRentPaymentsCount, 0);
        assertEq(lease.lateRentPaymentsCount, 1);
        assertEq(lease.totalRentPaymentsCount, 1);
    }

    function test_oraclePriceFluctuations_adjustsRequiredWei() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        // At $3,000/ETH: $1,500 deposit = 0.5 ETH
        assertEq(bondFlow.getEthAmountFromUSD(DEPOSIT_USD), 0.5 ether);

        // Simulate ETH price dropping to $2,000
        mockOracle.updateAnswer(2000 * 10 ** 8);
        // At $2,000/ETH: $1,500 deposit = 0.75 ETH
        assertEq(bondFlow.getEthAmountFromUSD(DEPOSIT_USD), 0.75 ether);

        // Simulate ETH price pumping to $3,500
        mockOracle.updateAnswer(3500 * 10 ** 8);
        // At $3,500/ETH: $1,500 deposit = (1500 * 1e18) / 3500 = 428,571,428,571,428,571 wei
        uint256 expectedWei = uint256(1500 * 1e18 * 10 ** 8) / uint256(3500 * 10 ** 8);
        assertEq(bondFlow.getEthAmountFromUSD(DEPOSIT_USD), expectedWei);

        // Activate lease at $3,500 price
        vm.prank(tenant);
        bondFlow.signAndDeposit{value: expectedWei}(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.depositWeiLocked, expectedWei);
    }

    function test_oracleSlippageToleranceHelper() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        // Base deposit is 0.5 ETH at $3,000
        // 200 bps = 2% buffer -> 0.5 * 1.02 = 0.51 ETH
        uint256 recommendedWei = bondFlow.getDepositRequiredWeiWithTolerance(leaseId, 200);
        assertEq(recommendedWei, 0.51 ether);

        // Base rent is 0.166666666666666666 ETH
        uint256 recommendedRentWei = bondFlow.getRentRequiredWeiWithTolerance(leaseId, 200);
        uint256 baseRent = bondFlow.getEthAmountFromUSD(RENT_USD);
        assertEq(recommendedRentWei, baseRent + (baseRent * 200) / 10000);
    }

    // -------------------------------------------------------------------------
    // Day 2 Sync 2 Checkpoint: Cryptographic SHA-256 Non-Repudiation Verification
    // -------------------------------------------------------------------------

    function test_sha256_matchesStandardBrowserDigest() public view {
        // Known NIST / standard test vector: SHA-256("hello world")
        bytes memory data = "hello world";
        bytes32 expectedBrowserHash = 0xb94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9;

        bytes32 computed = bondFlow.computeSHA256(data);
        assertEq(computed, expectedBrowserHash);
        assertTrue(bondFlow.verifyConditionHash(data, expectedBrowserHash));
        assertFalse(bondFlow.verifyConditionHash("wrong data", expectedBrowserHash));
    }

    // -------------------------------------------------------------------------
    // Phase 2: Complete Oracle Staleness & Sanity Edge-Case Reverts
    // -------------------------------------------------------------------------

    function test_oracleRevert_invalidRoundId() public {
        mockOracle.updateRoundData(0, INITIAL_ETH_PRICE, block.timestamp, 1);
        vm.expectRevert(BondFlow.OracleInvalidRoundId.selector);
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_oracleRevert_incompleteRound() public {
        // answeredInRound (1) < roundId (2)
        mockOracle.updateRoundData(2, INITIAL_ETH_PRICE, block.timestamp, 1);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.OracleIncompleteRound.selector, 2, 1));
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_oracleRevert_futureTimestamp() public {
        mockOracle.updateRoundData(1, INITIAL_ETH_PRICE, block.timestamp + 1 hours, 1);
        vm.expectRevert();
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_oracleRevert_staleTimestamp() public {
        // Warp past 3 hours staleness
        vm.warp(block.timestamp + 4 hours);
        vm.expectRevert();
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_oracleRevert_negativePrice() public {
        mockOracle.updateAnswer(-500);
        vm.expectRevert(abi.encodeWithSelector(BondFlow.OraclePriceNegativeOrZero.selector, -500));
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_getLatestEthPrice_viewHelper() public view {
        (uint256 price, uint256 updatedAt) = bondFlow.getLatestEthPrice();
        assertEq(price, uint256(INITIAL_ETH_PRICE));
        assertEq(updatedAt, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Phase 3 & 4 Tests: Move-Out, Clean Refund, Disputes, Chainlink Keepers
    // -------------------------------------------------------------------------

    function test_moveOut_and_approveFullRefund_mintsSBT() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        uint256 tenantBalBefore = tenant.balance;
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        BondFlow.Lease memory settledLease = bondFlow.getLease(leaseId);
        assertEq(uint8(settledLease.status), uint8(BondFlow.LeaseStatus.Settled));
        assertTrue(settledLease.landlordApprovedRefund);
        assertEq(tenant.balance, tenantBalBefore + 0.525 ether); // 0.5 ETH principal + 5% yield
        assertTrue(mockNFT.hasPrimeBadge(tenant));
    }

    function test_claimDeduction_and_resolveDispute() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        uint256 claimWei = 0.1 ether;
        vm.prank(landlord);
        bondFlow.claimDeduction(leaseId, claimWei, DAMAGE_HASH);

        uint256 landlordBalBefore = landlord.balance;
        uint256 tenantBalBefore = tenant.balance;

        bondFlow.resolveDispute(leaseId, 0.1 ether, 0.4 ether);

        assertEq(landlord.balance, landlordBalBefore + 0.1 ether);
        assertEq(tenant.balance, tenantBalBefore + 0.4 ether);
    }

    function test_antiGhosting_chainlinkAutomation_triggersAutoRefund() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        (bool upkeepNeeded,) = bondFlow.checkUpkeep("");
        assertFalse(upkeepNeeded);

        vm.warp(block.timestamp + 121 seconds);

        bytes memory performData;
        (upkeepNeeded, performData) = bondFlow.checkUpkeep("");
        assertTrue(upkeepNeeded);

        uint256 tenantBalBefore = tenant.balance;
        bondFlow.performUpkeep(performData);

        assertEq(tenant.balance, tenantBalBefore + 0.525 ether);
        assertTrue(mockNFT.hasPrimeBadge(tenant));
    }

    function testFuzz_createLeaseAndConversion(uint128 rent, uint128 deposit) public {
        vm.assume(rent >= 100 * 10 ** 8 && rent <= 100000 * 10 ** 8);
        vm.assume(deposit >= 100 * 10 ** 8 && deposit <= 200000 * 10 ** 8);

        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, rent, deposit, WALKTHROUGH_HASH);

        uint256 requiredWei = bondFlow.getEthAmountFromUSD(deposit);
        uint256 convertedUSD = bondFlow.getUSDAmountFromEth(requiredWei);

        assertApproxEqAbs(convertedUSD, deposit, 1000);
        assertEq(leaseId, 1);
    }

    // -------------------------------------------------------------------------
    // Day 3 Tests: Deduction Acceptance, Dynamic Periods & Reentrancy Defense
    // -------------------------------------------------------------------------

    function test_acceptDeduction_settlesLeaseWithoutArbitration() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Landlord claims 0.15 ETH deduction for appliance damage
        uint256 claimWei = 0.15 ether;
        vm.prank(landlord);
        bondFlow.claimDeduction(leaseId, claimWei, DAMAGE_HASH);

        uint256 landlordBalBefore = landlord.balance;
        uint256 tenantBalBefore = tenant.balance;

        // Tenant mutually accepts the deduction
        vm.prank(tenant);
        bondFlow.acceptDeduction(leaseId);

        // Landlord receives 0.15 ETH deduction
        assertEq(landlord.balance, landlordBalBefore + 0.15 ether);

        // Tenant receives 0.35 ETH remainder + 5% yield on full deposit (0.025 ETH) = 0.375 ETH
        assertEq(tenant.balance, tenantBalBefore + 0.375 ether);

        BondFlow.Lease memory settledLease = bondFlow.getLease(leaseId);
        assertEq(uint8(settledLease.status), uint8(BondFlow.LeaseStatus.Settled));
        assertEq(settledLease.depositWeiLocked, 0);
    }

    function test_setDisputePeriod_and_dynamicTimeout() public {
        // Owner configures custom dispute timeout of 300 seconds (5 minutes)
        bondFlow.setDisputePeriod(300 seconds);
        assertEq(bondFlow.getDisputePeriod(), 300 seconds);

        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        uint256 moveOutTime = block.timestamp;
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.disputeDeadline, moveOutTime + 300 seconds);
    }

    function test_reentrancyAttack_isBlocked() public {
        ReentrancyAttacker attacker = new ReentrancyAttacker(payable(address(bondFlow)));
        vm.deal(address(attacker), 10 ether);

        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(address(attacker), RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        // Attacker deposits escrow
        vm.prank(address(attacker));
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(address(attacker));
        bondFlow.initiateMoveOut(leaseId);

        // Warp past dispute deadline
        vm.warp(block.timestamp + 121 seconds);

        // Attacker triggers attack trying to double-withdraw via fallback reentrancy
        vm.expectRevert();
        attacker.attack(leaseId);

        // BondFlow funds remain secure
        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(uint8(lease.status), uint8(BondFlow.LeaseStatus.MoveOutPending));
    }

    function test_endToEnd_happyPath_Sync3() public {
        // Sync 3 Checkpoint:
        // Landlord creates lease -> Tenant signs & deposits -> Tenant pays rent
        // -> Move-out initiated -> Full refund released -> Soulbound NFT minted

        // 1. Landlord creates lease with walkthrough condition hash
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        assertEq(leaseId, 1);

        // 2. Tenant signs and deposits required ETH calculated from live Chainlink price ($3,000)
        uint256 requiredDeposit = bondFlow.getEthAmountFromUSD(DEPOSIT_USD);
        assertEq(requiredDeposit, 0.5 ether);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: requiredDeposit}(leaseId);

        // 3. Tenant pays monthly rent on time
        uint256 requiredRent = bondFlow.getEthAmountFromUSD(RENT_USD);
        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: requiredRent}(leaseId);

        // 4. Tenant initiates move-out at tenancy conclusion
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // 5. Landlord conducts exit walk-through, confirms zero damage, approves full refund
        uint256 tenantBalBefore = tenant.balance;
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        // 6. Assertions:
        // - Deposit principal + simulated yield credited to tenant
        assertEq(tenant.balance, tenantBalBefore + 0.525 ether);

        // - Soulbound reputation credential minted
        assertTrue(mockNFT.hasPrimeBadge(tenant));

        // - Final contract state is Settled with zero remaining locked balance
        BondFlow.Lease memory finalLease = bondFlow.getLease(leaseId);
        assertEq(uint8(finalLease.status), uint8(BondFlow.LeaseStatus.Settled));
        assertEq(finalLease.depositWeiLocked, 0);
        assertEq(finalLease.onTimeRentPaymentsCount, 1);
    }

    // -------------------------------------------------------------------------
    // Day 4 Tests: Emergency Fallbacks & Batch Keeper Processing
    // -------------------------------------------------------------------------

    function test_manualEmergencyUpkeep_executesTimeout() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Advance time past dispute deadline
        vm.warp(block.timestamp + 121 seconds);

        uint256 tenantBalBefore = tenant.balance;

        // Manual emergency fallback invoked directly (simulating keeper stall)
        bondFlow.manualEmergencyUpkeep(leaseId);

        assertEq(tenant.balance, tenantBalBefore + 0.525 ether);
        BondFlow.Lease memory settledLease = bondFlow.getLease(leaseId);
        assertEq(uint8(settledLease.status), uint8(BondFlow.LeaseStatus.Settled));
    }

    function test_batchEmergencyTimeoutRefund_processesMultiple() public {
        address tenant2 = makeAddr("tenant2");
        vm.deal(tenant2, 10 ether);

        // Create Lease 1
        vm.prank(landlord);
        uint256 lease1 = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(lease1);
        vm.prank(tenant);
        bondFlow.initiateMoveOut(lease1);

        // Create Lease 2
        vm.prank(landlord);
        uint256 lease2 = bondFlow.createLease(tenant2, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);
        vm.prank(tenant2);
        bondFlow.signAndDeposit{value: 0.5 ether}(lease2);
        vm.prank(tenant2);
        bondFlow.initiateMoveOut(lease2);

        // Advance time past dispute deadlines
        vm.warp(block.timestamp + 125 seconds);

        uint256[] memory batch = new uint256[](2);
        batch[0] = lease1;
        batch[1] = lease2;

        bondFlow.batchEmergencyTimeoutRefund(batch);

        assertEq(uint8(bondFlow.getLease(lease1).status), uint8(BondFlow.LeaseStatus.Settled));
        assertEq(uint8(bondFlow.getLease(lease2).status), uint8(BondFlow.LeaseStatus.Settled));
    }
}

