// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IBondYieldVault
/// @notice Interface for mock yield accumulator vault for escrowed deposits (owned by Shreyash)
interface IBondYieldVault {
    /**
     * @notice Deposits ETH principal into the vault on behalf of a lease.
     * @param leaseId The lease identifier.
     */
    function depositEscrow(uint256 leaseId) external payable;

    /**
     * @notice Withdraws principal and accrued yield for a specific lease.
     * @param leaseId The lease identifier.
     * @param to The recipient of the funds.
     * @return principal The original principal deposited.
     * @return yieldAccrued The simulated yield accrued over the tenancy period.
     */
    function withdrawEscrow(
        uint256 leaseId,
        address payable to
    ) external returns (uint256 principal, uint256 yieldAccrued);
}
