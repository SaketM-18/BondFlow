// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondFlow} from "../src/BondFlow.sol";
import {MockV3Aggregator} from "./mocks/MockV3Aggregator.sol";
import {MockTenantReputationNFT} from "./mocks/MockTenantReputationNFT.sol";
import {MockBondYieldVault} from "./mocks/MockBondYieldVault.sol";

contract BondFlowTest is Test {
    BondFlow public bondFlow;
    MockV3Aggregator public mockOracle;
    MockTenantReputationNFT public mockNFT;
    MockBondYieldVault public mockVault;

    address public landlord = makeAddr("landlord");
    address public tenant = makeAddr("tenant");
    address public mediator = makeAddr("mediator");
    address public stranger = makeAddr("stranger");

    // Default parameters:
    // ETH Price = $3,000 (with 8 decimals -> 300,000,000,000)
    int256 constant INITIAL_ETH_PRICE = 3000 * 10 ** 8;
    // Rent = $500 (8 decimals -> 50,000,000,000) -> 500 / 3000 = 0.166666666666666666 ETH
    uint256 constant RENT_USD = 500 * 10 ** 8;
    // Deposit = $1,500 (8 decimals -> 150,000,000,000) -> 1500 / 3000 = 0.5 ETH
    uint256 constant DEPOSIT_USD = 1500 * 10 ** 8;

    bytes32 constant WALKTHROUGH_HASH = keccak256("sha256:condition_report_v1_living_room_fan_geyser");
    bytes32 constant DAMAGE_HASH = keccak256("sha256:exit_damage_broken_glass_door");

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
        uint256 activatedAt
    );
    event AutoRefundExecuted(
        uint256 indexed leaseId,
        address indexed tenant,
        uint256 refundAmountWei,
        uint256 timestamp
    );

    function setUp() public {
        // Deploy Mock Chainlink Oracle ($3,000 ETH)
        mockOracle = new MockV3Aggregator(8, INITIAL_ETH_PRICE);

        // Deploy BondFlow with Demo Mode enabled (120s dispute timeout)
        bondFlow = new BondFlow(address(mockOracle), true);

        // Deploy and wire Mocks
        mockNFT = new MockTenantReputationNFT();
        mockVault = new MockBondYieldVault();
        vm.deal(address(mockVault), 100 ether); // seed vault with liquidity for simulated yield

        bondFlow.setReputationNFT(address(mockNFT));
        bondFlow.setYieldVault(address(mockVault));

        // Fund test accounts
        vm.deal(landlord, 100 ether);
        vm.deal(tenant, 100 ether);
        vm.deal(stranger, 10 ether);
    }

    // -------------------------------------------------------------------------
    // Phase 1 Tests: Lease Creation & Deposit Locking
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

        // At $3,000 ETH, $1,500 deposit = 0.5 ETH
        uint256 expectedDepositWei = 0.5 ether;

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: expectedDepositWei}(leaseId);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(uint8(lease.status), uint8(BondFlow.LeaseStatus.Active));
        assertTrue(lease.tenantSigned);
        assertEq(lease.depositWeiLocked, expectedDepositWei);
        assertEq(mockVault.principalDeposited(leaseId), expectedDepositWei);
    }

    function test_signAndDeposit_refundsExcessEth() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        uint256 requiredWei = 0.5 ether;
        uint256 sentWei = 1.0 ether; // Tenant sends 1.0 ETH instead of 0.5 ETH

        uint256 initialTenantBal = tenant.balance;

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: sentWei}(leaseId);

        // Tenant should only be charged 0.5 ETH net (0.5 ETH excess returned)
        assertEq(tenant.balance, initialTenantBal - requiredWei);
    }

    function test_signAndDeposit_revertInsufficientDeposit() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        vm.expectRevert(
            abi.encodeWithSelector(BondFlow.InsufficientDepositSent.selector, 0.4 ether, 0.5 ether)
        );
        bondFlow.signAndDeposit{value: 0.4 ether}(leaseId);
    }

    function test_signAndDeposit_revertStranger() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(stranger);
        vm.expectRevert(
            abi.encodeWithSelector(BondFlow.UnauthorizedCaller.selector, stranger, tenant)
        );
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);
    }

    // -------------------------------------------------------------------------
    // Phase 2 Tests: Monthly Rent & Credit Scoring
    // -------------------------------------------------------------------------

    function test_payMonthlyRent_success_and_tracksCredit() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        // $500 rent at $3,000/ETH = 0.166666666666666666 ETH
        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        uint256 landlordBalBefore = landlord.balance;

        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);

        // Landlord receives payment directly (non-custodial rent)
        assertEq(landlord.balance, landlordBalBefore + rentWei);

        BondFlow.Lease memory lease = bondFlow.getLease(leaseId);
        assertEq(lease.onTimeRentPaymentsCount, 1);
        assertEq(lease.totalRentPaymentsCount, 1);
    }

    // -------------------------------------------------------------------------
    // Phase 3 Tests: Move-Out, Clean Refund & SBT Minting
    // -------------------------------------------------------------------------

    function test_moveOut_and_approveFullRefund_mintsSBT() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        // Tenant pays 1 month rent
        uint256 rentWei = bondFlow.getEthAmountFromUSD(RENT_USD);
        vm.prank(tenant);
        bondFlow.payMonthlyRent{value: rentWei}(leaseId);

        // Tenant initiates move-out
        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        BondFlow.Lease memory leaseAfterMoveOut = bondFlow.getLease(leaseId);
        assertEq(uint8(leaseAfterMoveOut.status), uint8(BondFlow.LeaseStatus.MoveOutPending));

        // Landlord inspects apartment and approves full refund
        uint256 tenantBalBefore = tenant.balance;
        vm.prank(landlord);
        bondFlow.approveFullRefund(leaseId);

        BondFlow.Lease memory settledLease = bondFlow.getLease(leaseId);
        assertEq(uint8(settledLease.status), uint8(BondFlow.LeaseStatus.Settled));
        assertTrue(settledLease.landlordApprovedRefund);
        assertEq(settledLease.depositWeiLocked, 0);

        // Verify simulated yield + principal refunded
        // 0.5 ETH principal + 5% yield (0.025 ETH) = 0.525 ETH
        assertEq(tenant.balance, tenantBalBefore + 0.525 ether);

        // Verify Soulbound Reputation NFT was minted for clean tenant!
        assertTrue(mockNFT.hasPrimeBadge(tenant));
    }

    // -------------------------------------------------------------------------
    // Phase 4 Tests: Dispute Flow & Split Settlement
    // -------------------------------------------------------------------------

    function test_claimDeduction_and_resolveDispute() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Landlord claims 0.1 ETH deduction for broken items
        uint256 claimWei = 0.1 ether;
        vm.prank(landlord);
        bondFlow.claimDeduction(leaseId, claimWei, DAMAGE_HASH);

        BondFlow.Lease memory disputedLease = bondFlow.getLease(leaseId);
        assertEq(uint8(disputedLease.status), uint8(BondFlow.LeaseStatus.Disputed));
        assertEq(disputedLease.claimedDeductionWei, claimWei);

        // Mediator resolves: Landlord gets 0.1 ETH, Tenant gets 0.4 ETH
        uint256 landlordBalBefore = landlord.balance;
        uint256 tenantBalBefore = tenant.balance;

        // Owner/mediator resolves dispute
        bondFlow.resolveDispute(leaseId, 0.1 ether, 0.4 ether);

        assertEq(landlord.balance, landlordBalBefore + 0.1 ether);
        assertEq(tenant.balance, tenantBalBefore + 0.4 ether);

        BondFlow.Lease memory resolvedLease = bondFlow.getLease(leaseId);
        assertEq(uint8(resolvedLease.status), uint8(BondFlow.LeaseStatus.Settled));
    }

    // -------------------------------------------------------------------------
    // Phase 5 Tests: Chainlink Automation & Anti-Ghosting Timeout
    // -------------------------------------------------------------------------

    function test_antiGhosting_chainlinkAutomation_triggersAutoRefund() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Initially upkeep should NOT be needed (dispute window is 120s in demo mode)
        (bool upkeepNeeded, ) = bondFlow.checkUpkeep("");
        assertFalse(upkeepNeeded);

        // Warp time forward past the 120 second timeout (simulate landlord ghosting)
        vm.warp(block.timestamp + 121 seconds);

        // Now Chainlink Keeper checkUpkeep should return true!
        bytes memory performData;
        (upkeepNeeded, performData) = bondFlow.checkUpkeep("");
        assertTrue(upkeepNeeded);

        uint256 decodedLeaseId = abi.decode(performData, (uint256));
        assertEq(decodedLeaseId, leaseId);

        uint256 tenantBalBefore = tenant.balance;

        // Chainlink Keeper executes performUpkeep
        vm.expectEmit(true, true, true, false);
        emit AutoRefundExecuted(leaseId, tenant, 0.525 ether, block.timestamp);
        bondFlow.performUpkeep(performData);

        // Verify full refund received
        assertEq(tenant.balance, tenantBalBefore + 0.525 ether);

        // Verify SBT badge is also awarded for enduring landlord ghosting cleanly
        assertTrue(mockNFT.hasPrimeBadge(tenant));
    }

    function test_manualExecuteDisputeTimeoutRefund_revertIfTooEarly() public {
        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, RENT_USD, DEPOSIT_USD, WALKTHROUGH_HASH);

        vm.prank(tenant);
        bondFlow.signAndDeposit{value: 0.5 ether}(leaseId);

        vm.prank(tenant);
        bondFlow.initiateMoveOut(leaseId);

        // Calling auto-refund before deadline must revert
        vm.expectRevert();
        bondFlow.executeDisputeTimeoutRefund(leaseId);
    }

    // -------------------------------------------------------------------------
    // Oracle Edge Cases & Security
    // -------------------------------------------------------------------------

    function test_oracleStalePriceReverts() public {
        // Warp time past the 3-hour max staleness limit
        vm.warp(block.timestamp + 4 hours);

        vm.expectRevert();
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    function test_oracleNegativePriceReverts() public {
        mockOracle.updateAnswer(-100);

        vm.expectRevert();
        bondFlow.getEthAmountFromUSD(RENT_USD);
    }

    // -------------------------------------------------------------------------
    // Fuzz Testing (Property-based test for various rent/deposit USD amounts)
    // -------------------------------------------------------------------------

    function testFuzz_createLeaseAndConversion(uint128 rent, uint128 deposit) public {
        vm.assume(rent >= 100 * 10 ** 8 && rent <= 100000 * 10 ** 8); // $100 to $100,000
        vm.assume(deposit >= 100 * 10 ** 8 && deposit <= 200000 * 10 ** 8);

        vm.prank(landlord);
        uint256 leaseId = bondFlow.createLease(tenant, rent, deposit, WALKTHROUGH_HASH);

        uint256 requiredWei = bondFlow.getEthAmountFromUSD(deposit);
        uint256 convertedUSD = bondFlow.getUSDAmountFromEth(requiredWei);

        // Allow tiny integer division rounding difference of 1 USD unit
        assertApproxEqAbs(convertedUSD, deposit, 1000);
        assertEq(leaseId, 1);
    }
}
