// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ITenantReputationNFT} from "../../src/interfaces/ITenantReputationNFT.sol";

/// @title MockTenantReputationNFT
/// @notice Mock Soulbound Reputation NFT implementation to test BondFlow integration.
contract MockTenantReputationNFT is ITenantReputationNFT {
    uint256 private _nextTokenId = 1;
    mapping(address => bool) private _primeBadges;
    mapping(uint256 => address) public badgeHolders;

    function mintPrimeTenantBadge(
        address tenant,
        uint256,
        /* leaseId */
        uint256 /* onTimePayments */
    )
        external
        override
        returns (uint256 tokenId)
    {
        tokenId = _nextTokenId++;
        _primeBadges[tenant] = true;
        badgeHolders[tokenId] = tenant;
    }

    function hasPrimeBadge(address tenant) external view override returns (bool) {
        return _primeBadges[tenant];
    }
}
