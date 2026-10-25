// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ITenantReputationNFT
/// @notice Interface for Soulbound Tenant Reputation NFT (owned by Shreyash)
interface ITenantReputationNFT {
    /**
     * @notice Mints a non-transferable Soulbound reputation credential for a tenant upon clean exit.
     * @param tenant The tenant's wallet address.
     * @param leaseId The unique identifier of the completed lease.
     * @param onTimePayments The total count of on-time monthly payments made.
     * @return tokenId The ID of the newly minted soulbound token.
     */
    function mintPrimeTenantBadge(
        address tenant,
        uint256 leaseId,
        uint256 onTimePayments
    ) external returns (uint256 tokenId);

    /**
     * @notice Checks if an address holds a Prime Tenant reputation badge.
     * @param tenant The address to query.
     */
    function hasPrimeBadge(address tenant) external view returns (bool);
}
