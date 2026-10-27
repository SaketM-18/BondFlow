// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IBondYieldVault} from "./interfaces/IBondYieldVault.sol";

/**
 * @title BondYieldVault
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Yield accumulation vault for escrowed tenancy bonds.
 * @dev Escrows ETH security deposits and simulates Aave/Compound lending pool yield over the tenancy duration.
 *      Implements IBondYieldVault with ReentrancyGuard, custom errors, and flexible APY calculation.
 */
contract BondYieldVault is IBondYieldVault, ReentrancyGuard, Ownable {
    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------

    error OnlyBondFlowOrOwner();
    error ZeroAddressNotAllowed();
    error ZeroDepositAmount();
    error NoPrincipalToWithdraw(uint256 leaseId);
    error ETHTransferFailed(address recipient, uint256 amount);

    // -------------------------------------------------------------------------
    // Structs
    // -------------------------------------------------------------------------

    struct EscrowDeposit {
        uint256 principal;
        uint256 depositedAt;
        bool exists;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    /// @notice Authorized BondFlow escrow protocol contract
    address public bondFlow;

    /// @notice Annual Percentage Yield in basis points (500 bps = 5.0% APY)
    uint256 public annualYieldBps = 500;

    /// @notice Flat minimum yield basis points for fast demos (500 bps = 5%)
    uint256 public demoMinimumYieldBps = 500;

    /// @notice Flag to toggle instant demo yield calculation
    bool public demoMode = true;

    /// @notice Total principal currently held in the vault
    uint256 public totalPrincipalLocked;

    /// @notice Total simulated yield distributed to date
    uint256 public totalYieldPaid;

    /// @notice Per-lease escrow records
    mapping(uint256 => EscrowDeposit) public escrowRecords;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event BondFlowUpdated(address indexed previousBondFlow, address indexed newBondFlow);
    event YieldPoolFunded(address indexed funder, uint256 amount);
    event EscrowDeposited(uint256 indexed leaseId, uint256 principal, uint256 timestamp);
    event EscrowWithdrawn(
        uint256 indexed leaseId, address indexed recipient, uint256 principal, uint256 yieldAccrued
    );
    event YieldParametersUpdated(uint256 newAnnualBps, uint256 newDemoMinimumBps, bool demoMode);

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyAuthorized() {
        if (msg.sender != bondFlow && msg.sender != owner()) {
            revert OnlyBondFlowOrOwner();
        }
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(address _initialOwner) Ownable(_initialOwner) {
        if (_initialOwner == address(0)) revert ZeroAddressNotAllowed();
    }

    // -------------------------------------------------------------------------
    // Admin Controls
    // -------------------------------------------------------------------------

    /**
     * @notice Sets the authorized BondFlow escrow contract.
     * @param _bondFlow Address of the BondFlow contract.
     */
    function setBondFlow(address _bondFlow) external onlyOwner {
        if (_bondFlow == address(0)) revert ZeroAddressNotAllowed();
        address previous = bondFlow;
        bondFlow = _bondFlow;
        emit BondFlowUpdated(previous, _bondFlow);
    }

    /**
     * @notice Configures yield generation parameters.
     * @param _annualYieldBps Annual APY basis points (e.g. 500 for 5%)
     * @param _demoMinimumYieldBps Minimum guaranteed demo yield basis points
     * @param _demoMode Whether to enable demo minimum yield boost
     */
    function setYieldParameters(uint256 _annualYieldBps, uint256 _demoMinimumYieldBps, bool _demoMode)
        external
        onlyOwner
    {
        annualYieldBps = _annualYieldBps;
        demoMinimumYieldBps = _demoMinimumYieldBps;
        demoMode = _demoMode;
        emit YieldParametersUpdated(_annualYieldBps, _demoMinimumYieldBps, _demoMode);
    }

    /**
     * @notice Supplies liquidity to the yield buffer so accrued interest can be paid out.
     */
    function fundYieldPool() external payable {
        emit YieldPoolFunded(msg.sender, msg.value);
    }

    // -------------------------------------------------------------------------
    // IBondYieldVault Core Implementation
    // -------------------------------------------------------------------------

    /**
     * @notice Deposits ETH principal into the vault on behalf of a lease.
     * @param leaseId The lease identifier.
     */
    function depositEscrow(uint256 leaseId) external payable override onlyAuthorized {
        if (msg.value == 0) revert ZeroDepositAmount();

        EscrowDeposit storage record = escrowRecords[leaseId];
        record.principal += msg.value;
        record.depositedAt = block.timestamp;
        record.exists = true;

        totalPrincipalLocked += msg.value;

        emit EscrowDeposited(leaseId, msg.value, block.timestamp);
    }

    /**
     * @notice Withdraws principal and accrued yield for a specific lease.
     * @param leaseId The lease identifier.
     * @param to The recipient of the funds.
     * @return principal The original principal deposited.
     * @return yieldAccrued The simulated yield accrued over the tenancy period.
     */
    function withdrawEscrow(uint256 leaseId, address payable to)
        external
        override
        nonReentrant
        onlyAuthorized
        returns (uint256 principal, uint256 yieldAccrued)
    {
        if (to == address(0)) revert ZeroAddressNotAllowed();

        EscrowDeposit storage record = escrowRecords[leaseId];
        principal = record.principal;
        if (principal == 0) revert NoPrincipalToWithdraw(leaseId);

        uint256 depositTime = record.depositedAt;

        // Reset storage (Checks-Effects)
        delete escrowRecords[leaseId];
        totalPrincipalLocked -= principal;

        // Calculate accrued yield
        yieldAccrued = calculateAccruedYield(principal, depositTime);

        // Cap yield payout to available vault liquidity above locked principal
        uint256 availableYieldReserve = address(this).balance >= principal
            ? address(this).balance - principal
            : 0;

        if (yieldAccrued > availableYieldReserve) {
            yieldAccrued = availableYieldReserve;
        }

        totalYieldPaid += yieldAccrued;
        uint256 totalPayout = principal + yieldAccrued;

        // Transfer funds to recipient (Interaction)
        (bool success,) = to.call{value: totalPayout}("");
        if (!success) revert ETHTransferFailed(to, totalPayout);

        emit EscrowWithdrawn(leaseId, to, principal, yieldAccrued);
    }

    // -------------------------------------------------------------------------
    // View Calculations
    // -------------------------------------------------------------------------

    /**
     * @notice Calculates the yield accrued for a principal amount given deposit timestamp.
     * @param principal The deposited ETH amount.
     * @param depositedAt The timestamp when principal was escrowed.
     */
    function calculateAccruedYield(uint256 principal, uint256 depositedAt)
        public
        view
        returns (uint256 yieldAccrued)
    {
        if (principal == 0 || depositedAt >= block.timestamp) {
            return 0;
        }

        uint256 timeElapsed = block.timestamp - depositedAt;

        // Standard time-weighted interest: (P * APY * t) / (365 days * 10,000)
        yieldAccrued = (principal * annualYieldBps * timeElapsed) / (365 days * 10000);

        // In demo mode, guarantee minimum yield so short presentations show non-zero return
        if (demoMode) {
            uint256 minDemoYield = (principal * demoMinimumYieldBps) / 10000;
            if (yieldAccrued < minDemoYield) {
                yieldAccrued = minDemoYield;
            }
        }
    }

    /**
     * @notice Returns total vault balance including principal and yield reserve.
     */
    function getVaultBalance() external view returns (uint256) {
        return address(this).balance;
    }

    /**
     * @notice Returns available surplus yield buffer.
     */
    function getYieldReserve() external view returns (uint256) {
        if (address(this).balance <= totalPrincipalLocked) return 0;
        return address(this).balance - totalPrincipalLocked;
    }

    /**
     * @notice Fallback to accept direct funding of yield reserves.
     */
    receive() external payable {
        emit YieldPoolFunded(msg.sender, msg.value);
    }
}
