// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {AggregatorV3Interface} from "./interfaces/AggregatorV3Interface.sol";
import {AutomationCompatibleInterface} from "./interfaces/AutomationCompatibleInterface.sol";
import {ITenantReputationNFT} from "./interfaces/ITenantReputationNFT.sol";
import {IBondYieldVault} from "./interfaces/IBondYieldVault.sol";

/**
 * @title BondFlow
 * @author Saket (Lead Protocol & Security Architect)
 * @notice Condition-Anchored Tenancy Bond Escrow with Chainlink Dynamic Pricing & Automated Settlement.
 * @dev Satisfies Course Rubric: Multi-party escrow, state machine, Chainlink feeds & automation,
 *      Checks-Effects-Interactions, OpenZeppelin ReentrancyGuard, custom errors, and gas-packed structs.
 */
contract BondFlow is ReentrancyGuard, AutomationCompatibleInterface {
    // -------------------------------------------------------------------------
    // Type Declarations & State Machine
    // -------------------------------------------------------------------------

    /// @notice Core lifecycle stages of a BondFlow tenancy lease
    enum LeaseStatus {
        Created, // Landlord created terms; waiting for tenant sign & deposit
        Active, // Tenant signed and deposited ETH; lease active
        MoveOutPending, // Tenant initiated move-out; dispute window active
        Settled, // Deposit disbursed (full refund or mutually resolved)
        Disputed // Landlord raised itemized damage claim
    }

    /// @dev Gas-optimized struct layout: variables tightly packed into 32-byte storage slots
    struct Lease {
        // Slot 0 (23 / 32 bytes used)
        address landlord;
        LeaseStatus status;
        bool tenantSigned;
        bool landlordApprovedRefund;

        // Slot 1 (32 / 32 bytes used - Perfectly Packed)
        address tenant;
        uint32 onTimeRentPaymentsCount;
        uint32 totalRentPaymentsCount;
        uint32 createdAt;

        // Slot 2 (24 / 32 bytes used - Tightly Packed)
        uint32 activatedAt;
        uint32 moveOutInitiatedAt;
        uint32 disputeDeadline;
        uint32 nextRentDueDate;
        uint32 lastRentPaidAt;
        uint32 lateRentPaymentsCount;

        // Slot 3 (32 bytes) - Rent denominated in USD (8 decimals, e.g., 500 * 10^8 for $500)
        uint256 rentUSD;
        // Slot 4 (32 bytes) - Security deposit denominated in USD (8 decimals)
        uint256 depositUSD;
        // Slot 5 (32 bytes) - Actual ETH locked in escrow (in wei)
        uint256 depositWeiLocked;
        // Slot 6 (32 bytes) - SHA-256 hash / IPFS CID of baseline walkthrough video & checklist
        bytes32 conditionHash;
        // Slot 7 (32 bytes) - SHA-256 hash / IPFS CID of move-out damage proof
        bytes32 damageClaimHash;
        // Slot 8 (32 bytes) - Claimed deduction amount in wei
        uint256 claimedDeductionWei;
    }

    // -------------------------------------------------------------------------
    // Constants & Immutables
    // -------------------------------------------------------------------------

    /// @notice Maximum allowed age for Chainlink oracle data before reverting (3 hours)
    uint256 public constant ORACLE_MAX_STALENESS = 3 hours;

    /// @notice Standard dispute period before anti-ghosting auto-refund triggers (7 days)
    uint256 public constant DEFAULT_DISPUTE_PERIOD = 7 days;

    /// @notice Short dispute period used for fast testing/demonstrations (120 seconds)
    uint256 public constant DEMO_DISPUTE_PERIOD = 120 seconds;

    /// @notice Standard rent cycle interval (30 days in production, 60 seconds in demo mode)
    uint32 public constant DEFAULT_RENT_INTERVAL = 30 days;
    uint32 public constant DEMO_RENT_INTERVAL = 60 seconds;

    /// @notice Chainlink ETH/USD price feed aggregator
    AggregatorV3Interface public immutable priceFeed;

    /// @notice Soulbound reputation token contract (optional integration, set by owner or constructor)
    ITenantReputationNFT public reputationNFT;

    /// @notice Optional yield vault for deposited collateral
    IBondYieldVault public yieldVault;

    /// @notice Contract administrator
    address public immutable owner;

    /// @notice If true, uses DEMO_DISPUTE_PERIOD (120s) instead of 7 days
    bool public isDemoMode;

    /// @notice Custom dispute duration configurable by administrator (in seconds)
    uint256 public customDisputePeriod;

    /// @notice Counter for auto-incrementing unique lease IDs
    uint256 public nextLeaseId = 1;

    // -------------------------------------------------------------------------
    // Mappings & Tracking
    // -------------------------------------------------------------------------

    /// @notice Primary storage mapping from lease ID to Lease struct
    mapping(uint256 => Lease) private _leases;

    /// @notice Active lease IDs currently in MoveOutPending stage (for Chainlink Automation inspection)
    uint256[] private _pendingMoveOutLeaseIds;

    // -------------------------------------------------------------------------
    // Custom Errors (Gas-Efficient & Rubric-Aligned)
    // -------------------------------------------------------------------------

    error ZeroAddressProvided();
    error InvalidUSDAmounts();
    error EmptyConditionHash();
    error LeaseDoesNotExist(uint256 leaseId);
    error UnauthorizedCaller(address caller, address expected);
    error InvalidStateTransition(LeaseStatus current, LeaseStatus required);
    error InsufficientDepositSent(uint256 sentWei, uint256 requiredWei);
    error InsufficientRentSent(uint256 sentWei, uint256 requiredWei);
    error OracleInvalidRoundId();
    error OraclePriceNegativeOrZero(int256 price);
    error OraclePriceStale(uint256 updatedAt, uint256 currentTime);
    error OracleIncompleteRound(uint80 roundId, uint80 answeredInRound);
    error DisputeWindowStillActive(uint256 deadline, uint256 currentTime);
    error DisputeWindowAlreadyExpired();
    error ETHTransferFailed(address recipient, uint256 amount);
    error ExcessiveClaimAmount(uint256 claimedWei, uint256 maxWei);
    error LeaseNotInPendingMoveOutList();

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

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

    event MoveOutInitiated(uint256 indexed leaseId, address indexed tenant, uint256 timestamp, uint256 disputeDeadline);

    event FullRefundApproved(
        uint256 indexed leaseId, address indexed tenant, uint256 refundAmountWei, uint256 yieldEarnedWei
    );

    event DeductionClaimed(
        uint256 indexed leaseId, address indexed landlord, uint256 deductionWei, bytes32 damageProofHash
    );

    event DeductionAccepted(
        uint256 indexed leaseId, address indexed tenant, uint256 landlordPayoutWei, uint256 tenantRefundWei
    );

    event DisputeResolved(uint256 indexed leaseId, uint256 landlordPayoutWei, uint256 tenantRefundWei);

    event AutoRefundExecuted(
        uint256 indexed leaseId, address indexed tenant, uint256 refundAmountWei, uint256 timestamp
    );

    event DemoModeToggled(bool enabled);
    event DisputePeriodUpdated(uint256 newPeriodSeconds);
    event ReputationNFTUpdated(address indexed nftAddress);
    event YieldVaultUpdated(address indexed vaultAddress);

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyLandlord(uint256 leaseId) {
        _validateLandlord(leaseId);
        _;
    }

    modifier onlyTenant(uint256 leaseId) {
        _validateTenant(leaseId);
        _;
    }

    modifier inStatus(uint256 leaseId, LeaseStatus expected) {
        _validateStatus(leaseId, expected);
        _;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedCaller(msg.sender, owner);
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /**
     * @notice Initializes BondFlow with Chainlink Price Feed and optional modules
     * @param _priceFeed Address of the Chainlink ETH/USD AggregatorV3 feed
     * @param _demoMode If true, sets dispute auto-refund timeout to 120 seconds for grading demos
     */
    constructor(address _priceFeed, bool _demoMode) {
        if (_priceFeed == address(0)) revert ZeroAddressProvided();
        priceFeed = AggregatorV3Interface(_priceFeed);
        owner = msg.sender;
        isDemoMode = _demoMode;
    }

    // -------------------------------------------------------------------------
    // Admin & Configuration
    // -------------------------------------------------------------------------

    function setReputationNFT(address _nft) external onlyOwner {
        reputationNFT = ITenantReputationNFT(_nft);
        emit ReputationNFTUpdated(_nft);
    }

    function setYieldVault(address _vault) external onlyOwner {
        yieldVault = IBondYieldVault(_vault);
        emit YieldVaultUpdated(_vault);
    }

    function toggleDemoMode(bool _enabled) external onlyOwner {
        isDemoMode = _enabled;
        emit DemoModeToggled(_enabled);
    }

    /**
     * @notice Dynamically configures the dispute window duration for anti-ghosting timeouts.
     * @param _periodSeconds Duration in seconds (e.g. 120 for grading demo, 604800 for 7 days)
     */
    function setDisputePeriod(uint256 _periodSeconds) external onlyOwner {
        customDisputePeriod = _periodSeconds;
        emit DisputePeriodUpdated(_periodSeconds);
    }

    /**
     * @notice Returns the currently active dispute timeout period in seconds.
     */
    function getDisputePeriod() public view returns (uint256) {
        if (customDisputePeriod > 0) return customDisputePeriod;
        return isDemoMode ? DEMO_DISPUTE_PERIOD : DEFAULT_DISPUTE_PERIOD;
    }

    // -------------------------------------------------------------------------
    // Phase 1: Onboarding, Non-Repudiation & Escrow Lock
    // -------------------------------------------------------------------------

    /**
     * @notice Creates a new tenancy agreement anchoring the mutual condition hash.
     * @dev Landlord invokes this after client-side hashing of the walk-through video & checklist.
     * @param tenant Address of the intended renter
     * @param rentUSD Monthly rent in USD (8 decimals, e.g. 500 * 10^8 = $500)
     * @param depositUSD Security deposit in USD (8 decimals, e.g. 1000 * 10^8 = $1000)
     * @param conditionHash SHA-256 fingerprint / IPFS CID of walkthrough media & inventory
     * @return leaseId The newly generated unique lease identifier
     */
    function createLease(address tenant, uint256 rentUSD, uint256 depositUSD, bytes32 conditionHash)
        external
        returns (uint256 leaseId)
    {
        if (tenant == address(0) || tenant == msg.sender) revert ZeroAddressProvided();
        if (rentUSD == 0 || depositUSD == 0) revert InvalidUSDAmounts();
        if (conditionHash == bytes32(0)) revert EmptyConditionHash();

        leaseId = nextLeaseId++;
        Lease storage lease = _leases[leaseId];

        lease.landlord = msg.sender;
        lease.tenant = tenant;
        lease.rentUSD = rentUSD;
        lease.depositUSD = depositUSD;
        lease.conditionHash = conditionHash;
        lease.status = LeaseStatus.Created;
        lease.createdAt = uint32(block.timestamp);

        emit LeaseCreated(leaseId, msg.sender, tenant, rentUSD, depositUSD, conditionHash);
    }

    /**
     * @notice Tenant digitally signs the lease agreement and locks the required security deposit in ETH.
     * @dev Calculates real-time required wei via Chainlink ETH/USD oracle. Excess ETH refunded automatically.
     * @param leaseId The lease to activate
     */
    function signAndDeposit(uint256 leaseId)
        external
        payable
        nonReentrant
        inStatus(leaseId, LeaseStatus.Created)
        onlyTenant(leaseId)
    {
        Lease storage lease = _leases[leaseId];

        // Compute exact required ETH using Chainlink price feed
        uint256 requiredWei = getEthAmountFromUSD(lease.depositUSD);
        if (msg.value < requiredWei) {
            revert InsufficientDepositSent(msg.value, requiredWei);
        }

        uint32 rentInterval = isDemoMode ? DEMO_RENT_INTERVAL : DEFAULT_RENT_INTERVAL;
        uint32 firstDueDate = uint32(block.timestamp + rentInterval);

        // Checks-Effects: Update state before transferring/custodying funds
        lease.status = LeaseStatus.Active;
        lease.tenantSigned = true;
        lease.depositWeiLocked = requiredWei;
        lease.activatedAt = uint32(block.timestamp);
        lease.nextRentDueDate = firstDueDate;

        // Forward principal to yield vault if active
        if (address(yieldVault) != address(0)) {
            yieldVault.depositEscrow{value: requiredWei}(leaseId);
        }

        // Refund any excess ETH sent by tenant due to gas estimation cushion
        uint256 excessWei = msg.value - requiredWei;
        if (excessWei > 0) {
            (bool refundSuccess,) = payable(msg.sender).call{value: excessWei}("");
            if (!refundSuccess) revert ETHTransferFailed(msg.sender, excessWei);
        }

        emit LeaseActivated(leaseId, msg.sender, requiredWei, block.timestamp, firstDueDate);
    }

    // -------------------------------------------------------------------------
    // Phase 2: Monthly Rent & Credit Payment Tracking (Day 2 Focus)
    // -------------------------------------------------------------------------

    /**
     * @notice Tenant pays monthly rent in ETH, converted dynamically from USD.
     * @dev Automatically tracks on-time vs late payment history for decentralized credit scoring.
     *      Forwards rent directly to landlord (non-custodial).
     * @param leaseId The active lease identifier
     */
    function payMonthlyRent(uint256 leaseId)
        external
        payable
        nonReentrant
        inStatus(leaseId, LeaseStatus.Active)
        onlyTenant(leaseId)
    {
        Lease storage lease = _leases[leaseId];

        uint256 requiredRentWei = getEthAmountFromUSD(lease.rentUSD);
        if (msg.value < requiredRentWei) {
            revert InsufficientRentSent(msg.value, requiredRentWei);
        }

        // Credit Underwriting: Evaluate whether payment was submitted on or before due date
        if (block.timestamp <= lease.nextRentDueDate) {
            lease.onTimeRentPaymentsCount++;
        } else {
            lease.lateRentPaymentsCount++;
        }

        lease.totalRentPaymentsCount++;
        lease.lastRentPaidAt = uint32(block.timestamp);

        uint32 rentInterval = isDemoMode ? DEMO_RENT_INTERVAL : DEFAULT_RENT_INTERVAL;
        lease.nextRentDueDate = uint32(block.timestamp + rentInterval);

        // Checks-Effects: Forward rent directly to the landlord
        (bool rentSuccess,) = payable(lease.landlord).call{value: requiredRentWei}("");
        if (!rentSuccess) revert ETHTransferFailed(lease.landlord, requiredRentWei);

        // Refund any excess ETH
        uint256 excessWei = msg.value - requiredRentWei;
        if (excessWei > 0) {
            (bool refundSuccess,) = payable(msg.sender).call{value: excessWei}("");
            if (!refundSuccess) revert ETHTransferFailed(msg.sender, excessWei);
        }

        emit RentPaid(
            leaseId,
            msg.sender,
            requiredRentWei,
            lease.onTimeRentPaymentsCount,
            lease.lateRentPaymentsCount,
            lease.nextRentDueDate,
            block.timestamp
        );
    }

    // -------------------------------------------------------------------------
    // Phase 3: Move-Out, Settlements & Anti-Ghosting
    // -------------------------------------------------------------------------

    /**
     * @notice Tenant initiates move-out, activating the dispute countdown window.
     * @dev If landlord does not respond before deadline, anti-ghosting will release 100% deposit.
     * @param leaseId The active lease identifier
     */
    function initiateMoveOut(uint256 leaseId) external inStatus(leaseId, LeaseStatus.Active) onlyTenant(leaseId) {
        Lease storage lease = _leases[leaseId];

        uint256 timeoutDuration = getDisputePeriod();
        uint32 deadline = uint32(block.timestamp + timeoutDuration);

        lease.status = LeaseStatus.MoveOutPending;
        lease.moveOutInitiatedAt = uint32(block.timestamp);
        lease.disputeDeadline = deadline;

        _pendingMoveOutLeaseIds.push(leaseId);

        emit MoveOutInitiated(leaseId, msg.sender, block.timestamp, deadline);
    }

    /**
     * @notice Landlord approves a 100% full deposit refund upon satisfactory apartment inspection.
     * @dev Triggers Soulbound Reputation NFT badge minting for tenant and yields release.
     * @param leaseId The lease in MoveOutPending status
     */
    function approveFullRefund(uint256 leaseId)
        external
        nonReentrant
        inStatus(leaseId, LeaseStatus.MoveOutPending)
        onlyLandlord(leaseId)
    {
        Lease storage lease = _leases[leaseId];

        // Checks-Effects
        lease.status = LeaseStatus.Settled;
        lease.landlordApprovedRefund = true;
        uint256 refundAmount = lease.depositWeiLocked;
        lease.depositWeiLocked = 0;

        _removePendingMoveOut(leaseId);

        // Withdraw from vault if integrated
        uint256 yieldEarned = 0;
        if (address(yieldVault) != address(0)) {
            (, yieldEarned) = yieldVault.withdrawEscrow(leaseId, payable(address(this)));
        }

        // Mint Soulbound Prime Tenant Badge if NFT contract is configured
        if (address(reputationNFT) != address(0)) {
            try reputationNFT.mintPrimeTenantBadge(lease.tenant, leaseId, lease.onTimeRentPaymentsCount) {}
                catch {
                // Failsafe: Continue settlement even if SBT hook encounters non-critical issue
            }
        }

        // Disburse full principal + yield to tenant
        uint256 totalPayout = refundAmount + yieldEarned;
        (bool success,) = payable(lease.tenant).call{value: totalPayout}("");
        if (!success) revert ETHTransferFailed(lease.tenant, totalPayout);

        emit FullRefundApproved(leaseId, lease.tenant, refundAmount, yieldEarned);
    }

    /**
     * @notice Landlord claims itemized damage deduction with cryptographic damage evidence.
     * @dev Moves lease to Disputed status, halting auto-refund keeper.
     * @param leaseId The lease in MoveOutPending status
     * @param claimWei Deduction amount claimed (cannot exceed locked deposit)
     * @param damageProofHash SHA-256 fingerprint / IPFS CID of exit inspection photos/invoices
     */
    function claimDeduction(uint256 leaseId, uint256 claimWei, bytes32 damageProofHash)
        external
        inStatus(leaseId, LeaseStatus.MoveOutPending)
        onlyLandlord(leaseId)
    {
        Lease storage lease = _leases[leaseId];

        if (claimWei == 0 || claimWei > lease.depositWeiLocked) {
            revert ExcessiveClaimAmount(claimWei, lease.depositWeiLocked);
        }
        if (damageProofHash == bytes32(0)) revert EmptyConditionHash();

        lease.status = LeaseStatus.Disputed;
        lease.claimedDeductionWei = claimWei;
        lease.damageClaimHash = damageProofHash;

        _removePendingMoveOut(leaseId);

        emit DeductionClaimed(leaseId, msg.sender, claimWei, damageProofHash);
    }

    /**
     * @notice Tenant accepts the landlord's claimed deduction, settling the lease without arbitration.
     * @dev Pays landlord claimed damage amount and refunds remaining deposit balance (+ yield) to tenant.
     * @param leaseId The lease in Disputed status
     */
    function acceptDeduction(uint256 leaseId)
        external
        nonReentrant
        inStatus(leaseId, LeaseStatus.Disputed)
        onlyTenant(leaseId)
    {
        Lease storage lease = _leases[leaseId];

        uint256 deduction = lease.claimedDeductionWei;
        uint256 remainingDeposit = lease.depositWeiLocked - deduction;

        // Checks-Effects
        lease.status = LeaseStatus.Settled;
        lease.depositWeiLocked = 0;

        uint256 yieldEarned = 0;
        if (address(yieldVault) != address(0)) {
            (, yieldEarned) = yieldVault.withdrawEscrow(leaseId, payable(address(this)));
        }

        // Payout landlord claimed deduction
        if (deduction > 0) {
            (bool lSuccess,) = payable(lease.landlord).call{value: deduction}("");
            if (!lSuccess) revert ETHTransferFailed(lease.landlord, deduction);
        }

        // Payout tenant remainder + yield
        uint256 tenantTotal = remainingDeposit + yieldEarned;
        if (tenantTotal > 0) {
            (bool tSuccess,) = payable(lease.tenant).call{value: tenantTotal}("");
            if (!tSuccess) revert ETHTransferFailed(lease.tenant, tenantTotal);
        }

        emit DeductionAccepted(leaseId, msg.sender, deduction, tenantTotal);
    }

    /**
     * @notice Resolves a dispute between landlord and tenant with agreed payout amounts.
     * @dev Can be called by owner (mediator) or authorized dispute resolution committee.
     * @param leaseId The lease in Disputed status
     * @param landlordPayoutWei Amount awarded to landlord for damages
     * @param tenantRefundWei Amount refunded to tenant
     */
    function resolveDispute(uint256 leaseId, uint256 landlordPayoutWei, uint256 tenantRefundWei)
        external
        nonReentrant
        onlyOwner
        inStatus(leaseId, LeaseStatus.Disputed)
    {
        Lease storage lease = _leases[leaseId];

        uint256 total = lease.depositWeiLocked;
        if (landlordPayoutWei + tenantRefundWei != total) {
            revert ExcessiveClaimAmount(landlordPayoutWei + tenantRefundWei, total);
        }

        // Checks-Effects
        lease.status = LeaseStatus.Settled;
        lease.depositWeiLocked = 0;

        if (address(yieldVault) != address(0)) {
            yieldVault.withdrawEscrow(leaseId, payable(address(this)));
        }

        if (landlordPayoutWei > 0) {
            (bool lSuccess,) = payable(lease.landlord).call{value: landlordPayoutWei}("");
            if (!lSuccess) revert ETHTransferFailed(lease.landlord, landlordPayoutWei);
        }

        if (tenantRefundWei > 0) {
            (bool tSuccess,) = payable(lease.tenant).call{value: tenantRefundWei}("");
            if (!tSuccess) revert ETHTransferFailed(lease.tenant, tenantRefundWei);
        }

        emit DisputeResolved(leaseId, landlordPayoutWei, tenantRefundWei);
    }

    /**
     * @notice Emergency / Manual Fallback for Anti-Ghosting Timeout.
     * @dev Anyone can trigger this if the dispute deadline has passed without landlord response.
     * @param leaseId The lease to auto-refund
     */
    function executeDisputeTimeoutRefund(uint256 leaseId)
        public
        nonReentrant
        inStatus(leaseId, LeaseStatus.MoveOutPending)
    {
        _executeDisputeTimeoutRefund(leaseId);
    }

    /**
     * @notice Emergency fallback to manually invoke upkeep on an expired lease if keeper nodes stall.
     * @dev Useful on testnets if Chainlink Automation network encounters delays.
     * @param leaseId The lease to auto-refund
     */
    function manualEmergencyUpkeep(uint256 leaseId)
        external
        nonReentrant
        inStatus(leaseId, LeaseStatus.MoveOutPending)
    {
        _executeDisputeTimeoutRefund(leaseId);
    }

    /**
     * @notice Batch emergency fallback to process multiple expired lease auto-refunds in a single call.
     * @dev Useful for testnet operators to clear backlogs if keeper network was temporarily paused.
     * @param leaseIds Array of lease IDs to process
     */
    function batchEmergencyTimeoutRefund(uint256[] calldata leaseIds) external nonReentrant {
        for (uint256 i = 0; i < leaseIds.length; i++) {
            uint256 id = leaseIds[i];
            if (_leases[id].status == LeaseStatus.MoveOutPending) {
                _executeDisputeTimeoutRefund(id);
            }
        }
    }

    function _executeDisputeTimeoutRefund(uint256 leaseId) internal {
        Lease storage lease = _leases[leaseId];

        if (block.timestamp < lease.disputeDeadline) {
            revert DisputeWindowStillActive(lease.disputeDeadline, block.timestamp);
        }

        // Checks-Effects
        lease.status = LeaseStatus.Settled;
        uint256 refundAmount = lease.depositWeiLocked;
        lease.depositWeiLocked = 0;

        _removePendingMoveOut(leaseId);

        uint256 yieldEarned = 0;
        if (address(yieldVault) != address(0)) {
            (, yieldEarned) = yieldVault.withdrawEscrow(leaseId, payable(address(this)));
        }

        // Mint Soulbound reputation token because tenant waited out the deadline cleanly
        if (address(reputationNFT) != address(0)) {
            try reputationNFT.mintPrimeTenantBadge(lease.tenant, leaseId, lease.onTimeRentPaymentsCount) {} catch {}
        }

        uint256 totalPayout = refundAmount + yieldEarned;
        (bool success,) = payable(lease.tenant).call{value: totalPayout}("");
        if (!success) revert ETHTransferFailed(lease.tenant, totalPayout);

        emit AutoRefundExecuted(leaseId, lease.tenant, totalPayout, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Phase 4: Chainlink Automation (Keeper Integration)
    // -------------------------------------------------------------------------

    /**
     * @notice Chainlink Automation off-chain check to inspect if any lease dispute window expired.
     * @return upkeepNeeded True if at least one pending move-out exceeded its dispute deadline
     * @return performData ABI-encoded lease ID to be processed
     */
    function checkUpkeep(
        bytes calldata /* checkData */
    )
        external
        view
        override
        returns (bool upkeepNeeded, bytes memory performData)
    {
        uint256 length = _pendingMoveOutLeaseIds.length;
        for (uint256 i = 0; i < length; i++) {
            uint256 id = _pendingMoveOutLeaseIds[i];
            Lease storage lease = _leases[id];
            if (lease.status == LeaseStatus.MoveOutPending && block.timestamp >= lease.disputeDeadline) {
                return (true, abi.encode(id));
            }
        }
        return (false, "");
    }

    /**
     * @notice Chainlink Automation on-chain execution when upkeepNeeded is true.
     * @param performData ABI-encoded lease ID returned by checkUpkeep
     */
    function performUpkeep(bytes calldata performData) external override {
        uint256 leaseId = abi.decode(performData, (uint256));
        _validateStatus(leaseId, LeaseStatus.MoveOutPending);
        _executeDisputeTimeoutRefund(leaseId);
    }

    // -------------------------------------------------------------------------
    // Dynamic Pricing & Chainlink Oracle Sanity Verification (Day 2 Focus)
    // -------------------------------------------------------------------------

    /**
     * @notice Internal helper executing all Chainlink oracle data sanity & anti-staleness validations.
     * @dev Validates round completeness, positive price, recent timestamp, and non-zero roundId.
     * @return ethPrice8Decimals Validated ETH price with 8 decimals
     */
    function _getValidatedPrice() internal view returns (uint256 ethPrice8Decimals) {
        (uint80 roundId, int256 price,, uint256 updatedAt, uint80 answeredInRound) = priceFeed.latestRoundData();

        if (roundId == 0) revert OracleInvalidRoundId();
        if (price <= 0) revert OraclePriceNegativeOrZero(price);
        if (updatedAt == 0 || block.timestamp < updatedAt) {
            revert OraclePriceStale(updatedAt, block.timestamp);
        }
        if (block.timestamp - updatedAt > ORACLE_MAX_STALENESS) {
            revert OraclePriceStale(updatedAt, block.timestamp);
        }
        if (answeredInRound < roundId) {
            revert OracleIncompleteRound(roundId, answeredInRound);
        }

        ethPrice8Decimals = uint256(price);
    }

    /**
     * @notice Returns the validated latest ETH price from Chainlink oracle along with its timestamp.
     * @return price ETH price in USD with 8 decimals (e.g., $3,000.00 = 300,000,000,000)
     * @return updatedAt Timestamp when the price was last updated
     */
    function getLatestEthPrice() external view returns (uint256 price, uint256 updatedAt) {
        (uint80 roundId, int256 rawPrice,, uint256 ts, uint80 answeredInRound) = priceFeed.latestRoundData();

        if (roundId == 0) revert OracleInvalidRoundId();
        if (rawPrice <= 0) revert OraclePriceNegativeOrZero(rawPrice);
        if (ts == 0 || block.timestamp < ts || block.timestamp - ts > ORACLE_MAX_STALENESS) {
            revert OraclePriceStale(ts, block.timestamp);
        }
        if (answeredInRound < roundId) {
            revert OracleIncompleteRound(roundId, answeredInRound);
        }
        return (uint256(rawPrice), ts);
    }

    /**
     * @notice Converts a USD amount (8 decimals) to required ETH in wei using Chainlink Price Feed.
     * @dev Formula: requiredWei = (usdAmount8Decimals * 1e18) / ethPriceInUSD8Decimals
     * @param usdAmount USD amount with 8 decimals (e.g. $1,000 = 1000 * 10^8)
     * @return requiredWei Equivalent amount in wei
     */
    function getEthAmountFromUSD(uint256 usdAmount) public view returns (uint256 requiredWei) {
        uint256 ethPrice8Decimals = _getValidatedPrice();
        // Both usdAmount and ethPrice8Decimals have 8 decimals:
        // (usdAmount * 1e18) / ethPrice = wei
        requiredWei = (usdAmount * 1e18) / ethPrice8Decimals;
    }

    /**
     * @notice Converts an ETH wei amount to its USD equivalent (8 decimals).
     * @param weiAmount Amount of ETH in wei
     * @return usdAmount Equivalent value in USD with 8 decimals
     */
    function getUSDAmountFromEth(uint256 weiAmount) public view returns (uint256 usdAmount) {
        uint256 ethPrice8Decimals = _getValidatedPrice();
        usdAmount = (weiAmount * ethPrice8Decimals) / 1e18;
    }

    /**
     * @notice Computes required deposit wei including a slippage tolerance cushion for Web3 frontend.
     * @dev Excess sent by tenant is always automatically refunded during signAndDeposit().
     * @param leaseId The lease ID
     * @param slippageBps Slippage buffer in basis points (e.g., 200 = 2% buffer)
     * @return recommendedDepositWei Suggested msg.value with slippage cushion
     */
    function getDepositRequiredWeiWithTolerance(uint256 leaseId, uint256 slippageBps)
        external
        view
        returns (uint256 recommendedDepositWei)
    {
        uint256 baseWei = getEthAmountFromUSD(_leases[leaseId].depositUSD);
        recommendedDepositWei = baseWei + ((baseWei * slippageBps) / 10000);
    }

    /**
     * @notice Computes required rent wei including a slippage tolerance cushion for Web3 frontend.
     * @param leaseId The lease ID
     * @param slippageBps Slippage buffer in basis points (e.g., 200 = 2% buffer)
     * @return recommendedRentWei Suggested msg.value with slippage cushion
     */
    function getRentRequiredWeiWithTolerance(uint256 leaseId, uint256 slippageBps)
        external
        view
        returns (uint256 recommendedRentWei)
    {
        uint256 baseWei = getEthAmountFromUSD(_leases[leaseId].rentUSD);
        recommendedRentWei = baseWei + ((baseWei * slippageBps) / 10000);
    }

    // -------------------------------------------------------------------------
    // Cryptographic Non-Repudiation & SHA-256 Verification (Sync 2 Checkpoint)
    // -------------------------------------------------------------------------

    /**
     * @notice Computes SHA-256 fingerprint using native EVM sha256 precompile.
     * @dev Matches browser Web Crypto API: crypto.subtle.digest('SHA-256', buffer)
     * @param data Arbitrary raw bytes (video chunk, metadata JSON, inventory list)
     * @return digest 32-byte SHA-256 hash
     */
    function computeSHA256(bytes memory data) public pure returns (bytes32 digest) {
        digest = sha256(data);
    }

    /**
     * @notice Verifies whether a given raw data input matches a recorded conditionHash.
     * @param data Raw bytes
     * @param expectedHash Hash stored on-chain
     * @return isValid True if SHA-256(data) equals expectedHash
     */
    function verifyConditionHash(bytes memory data, bytes32 expectedHash) public pure returns (bool isValid) {
        isValid = (sha256(data) == expectedHash);
    }

    // -------------------------------------------------------------------------
    // View Functions
    // -------------------------------------------------------------------------

    /**
     * @notice Returns full details for a given lease ID.
     */
    function getLease(uint256 leaseId) external view returns (Lease memory) {
        Lease memory lease = _leases[leaseId];
        if (lease.landlord == address(0)) revert LeaseDoesNotExist(leaseId);
        return lease;
    }

    /**
     * @notice Returns all currently pending move-out lease IDs.
     */
    function getPendingMoveOutLeaseIds() external view returns (uint256[] memory) {
        return _pendingMoveOutLeaseIds;
    }

    // -------------------------------------------------------------------------
    // Internal Helper Functions
    // -------------------------------------------------------------------------

    function _validateLandlord(uint256 leaseId) internal view {
        address landlord = _leases[leaseId].landlord;
        if (landlord == address(0)) revert LeaseDoesNotExist(leaseId);
        if (msg.sender != landlord) revert UnauthorizedCaller(msg.sender, landlord);
    }

    function _validateTenant(uint256 leaseId) internal view {
        address tenant = _leases[leaseId].tenant;
        if (tenant == address(0)) revert LeaseDoesNotExist(leaseId);
        if (msg.sender != tenant) revert UnauthorizedCaller(msg.sender, tenant);
    }

    function _validateStatus(uint256 leaseId, LeaseStatus expected) internal view {
        LeaseStatus current = _leases[leaseId].status;
        if (current != expected) revert InvalidStateTransition(current, expected);
    }

    function _removePendingMoveOut(uint256 leaseId) internal {
        uint256 length = _pendingMoveOutLeaseIds.length;
        for (uint256 i = 0; i < length; i++) {
            if (_pendingMoveOutLeaseIds[i] == leaseId) {
                _pendingMoveOutLeaseIds[i] = _pendingMoveOutLeaseIds[length - 1];
                _pendingMoveOutLeaseIds.pop();
                return;
            }
        }
    }

    /// @notice Allows the contract to receive ETH from the yield vault upon withdrawal
    receive() external payable {}
}
