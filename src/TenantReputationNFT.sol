// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {ITenantReputationNFT} from "./interfaces/ITenantReputationNFT.sol";

/**
 * @title TenantReputationNFT
 * @author Shreyash (Tokenomics, Testnet Ops & Deliverables Lead)
 * @notice Soulbound (non-transferable) ERC-721 reputation badge awarded to tenants upon clean lease completion.
 * @dev Inherits OpenZeppelin ERC-721 and Ownable. Overrides transfer hooks to enforce Soulbound constraints.
 *      Generates fully dynamic, on-chain SVG metadata reflecting tenant credit performance and badge tier.
 */
contract TenantReputationNFT is ERC721, Ownable, ITenantReputationNFT {
    using Strings for uint256;

    // -------------------------------------------------------------------------
    // Custom Errors (Gas-Optimized)
    // -------------------------------------------------------------------------

    error SoulboundTokenCannotBeTransferred();
    error OnlyBondFlowOrOwner();
    error ZeroAddressNotAllowed();
    error NonExistentToken();

    // -------------------------------------------------------------------------
    // Structs & Enums
    // -------------------------------------------------------------------------

    enum ReputationTier {
        Silver, // 1 clean checkout
        Gold, // 3+ on-time payments
        Platinum // 6+ on-time payments (flawless tenancy)
    }

    struct ReputationData {
        uint256 leaseId;
        uint256 onTimePayments;
        uint256 mintedAt;
        ReputationTier tier;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    /// @notice Authorized BondFlow escrow contract with minting rights
    address public bondFlow;

    /// @notice Running counter for unique token IDs
    uint256 private _nextTokenId = 1;

    /// @notice Total badges minted to date
    uint256 public totalMinted;

    /// @notice Quick lookup for prime badge holder status
    mapping(address => bool) private _primeBadges;

    /// @notice Per-token reputation metadata
    mapping(uint256 => ReputationData) public reputationRecords;

    /// @notice Reverse lookups for frontend integration compatibility
    mapping(uint256 => address) public badgeHolders;
    mapping(uint256 => uint256) public leaseIdOf;
    mapping(uint256 => uint256) public onTimePaymentsOf;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event BondFlowAddressUpdated(address indexed previousBondFlow, address indexed newBondFlow);
    event PrimeBadgeMinted(
        uint256 indexed tokenId,
        address indexed tenant,
        uint256 indexed leaseId,
        uint256 onTimePayments,
        ReputationTier tier
    );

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

    constructor(address _initialOwner) ERC721("BondFlow Prime Tenant", "BF-PRIME") Ownable(_initialOwner) {
        if (_initialOwner == address(0)) revert ZeroAddressNotAllowed();
    }

    // -------------------------------------------------------------------------
    // Admin Configuration
    // -------------------------------------------------------------------------

    /**
     * @notice Authorizes the BondFlow escrow protocol contract to mint badges.
     * @param _bondFlow Address of the deployed BondFlow contract.
     */
    function setBondFlow(address _bondFlow) external onlyOwner {
        if (_bondFlow == address(0)) revert ZeroAddressNotAllowed();
        address previous = bondFlow;
        bondFlow = _bondFlow;
        emit BondFlowAddressUpdated(previous, _bondFlow);
    }

    // -------------------------------------------------------------------------
    // ITenantReputationNFT Implementation
    // -------------------------------------------------------------------------

    /**
     * @notice Mints a non-transferable Soulbound reputation credential for a tenant upon clean exit.
     * @param tenant The tenant's wallet address.
     * @param leaseId The unique identifier of the completed lease.
     * @param onTimePayments The total count of on-time monthly payments made.
     * @return tokenId The ID of the newly minted soulbound token.
     */
    function mintPrimeTenantBadge(address tenant, uint256 leaseId, uint256 onTimePayments)
        external
        override
        onlyAuthorized
        returns (uint256 tokenId)
    {
        if (tenant == address(0)) revert ZeroAddressNotAllowed();

        tokenId = _nextTokenId++;
        totalMinted++;

        ReputationTier tier;
        if (onTimePayments >= 6) {
            tier = ReputationTier.Platinum;
        } else if (onTimePayments >= 3) {
            tier = ReputationTier.Gold;
        } else {
            tier = ReputationTier.Silver;
        }

        reputationRecords[tokenId] =
            ReputationData({leaseId: leaseId, onTimePayments: onTimePayments, mintedAt: block.timestamp, tier: tier});

        _primeBadges[tenant] = true;
        badgeHolders[tokenId] = tenant;
        leaseIdOf[tokenId] = leaseId;
        onTimePaymentsOf[tokenId] = onTimePayments;

        _mint(tenant, tokenId);

        emit PrimeBadgeMinted(tokenId, tenant, leaseId, onTimePayments, tier);
    }

    /**
     * @notice Checks if an address holds a Prime Tenant reputation badge.
     * @param tenant The address to query.
     */
    function hasPrimeBadge(address tenant) external view override returns (bool) {
        return _primeBadges[tenant];
    }

    /**
     * @notice Queries the detailed reputation tier of a given token.
     * @param tokenId The token ID to inspect.
     */
    function getTier(uint256 tokenId) external view returns (ReputationTier) {
        _requireOwned(tokenId);
        return reputationRecords[tokenId].tier;
    }

    // -------------------------------------------------------------------------
    // Soulbound Enforcement (Non-Transferability)
    // -------------------------------------------------------------------------

    /**
     * @dev Overrides OpenZeppelin v5 _update hook.
     *      Allows minting (from == 0) and burning (to == 0), but strictly reverts on standard transfers.
     */
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            revert SoulboundTokenCannotBeTransferred();
        }
        return super._update(to, tokenId, auth);
    }

    /**
     * @dev Explicitly revert approval attempts since Soulbound tokens cannot change custody.
     */
    function approve(address, uint256) public pure override {
        revert SoulboundTokenCannotBeTransferred();
    }

    /**
     * @dev Explicitly revert operator approval attempts.
     */
    function setApprovalForAll(address, bool) public pure override {
        revert SoulboundTokenCannotBeTransferred();
    }

    // -------------------------------------------------------------------------
    // On-Chain Dynamic SVG & Metadata URI
    // -------------------------------------------------------------------------

    /**
     * @notice Generates dynamic on-chain SVG and Base64-encoded JSON metadata.
     * @param tokenId The token ID to query.
     */
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);

        ReputationData memory record = reputationRecords[tokenId];
        string memory tierName;
        string memory primaryColor;
        string memory secondaryColor;

        if (record.tier == ReputationTier.Platinum) {
            tierName = "Platinum";
            primaryColor = "#00E5FF";
            secondaryColor = "#7C4DFF";
        } else if (record.tier == ReputationTier.Gold) {
            tierName = "Gold";
            primaryColor = "#FFD700";
            secondaryColor = "#FFA000";
        } else {
            tierName = "Silver";
            primaryColor = "#E0E0E0";
            secondaryColor = "#9E9E9E";
        }

        string memory svgBase64 = Base64.encode(bytes(_buildSvg(record, tierName, primaryColor, secondaryColor)));

        string memory json = Base64.encode(
            bytes(
                string.concat(
                    '{"name": "BondFlow Prime Tenant #',
                    tokenId.toString(),
                    '", "description": "Soulbound on-chain credit reputation token verifying verified clean lease checkout and prompt rental history.", "image": "data:image/svg+xml;base64,',
                    svgBase64,
                    '", "attributes": [{"trait_type": "Tier", "value": "',
                    tierName,
                    '"}, {"trait_type": "Lease ID", "value": ',
                    record.leaseId.toString(),
                    '}, {"trait_type": "On-Time Payments", "value": ',
                    record.onTimePayments.toString(),
                    '}, {"trait_type": "Soulbound", "value": "True"}]}'
                )
            )
        );

        return string(abi.encodePacked("data:application/json;base64,", json));
    }

    function _buildSvg(ReputationData memory r, string memory tier, string memory c1, string memory c2)
        internal
        pure
        returns (string memory)
    {
        return string.concat(
            "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 500' width='100%' height='100%'>",
            "<defs><linearGradient id='bg' x1='0%' y1='0%' x2='100%' y2='100%'>",
            "<stop offset='0%' stop-color='#0f172a'/><stop offset='100%' stop-color='#020617'/></linearGradient>",
            "<linearGradient id='badge' x1='0%' y1='0%' x2='100%' y2='100%'>",
            "<stop offset='0%' stop-color='",
            c1,
            "'/><stop offset='100%' stop-color='",
            c2,
            "'/></linearGradient></defs>",
            "<rect width='400' height='500' rx='24' fill='url(#bg)' stroke='",
            c1,
            "' stroke-width='2'/>",
            "<circle cx='200' cy='150' r='70' fill='url(#badge)' opacity='0.2'/>",
            "<circle cx='200' cy='150' r='55' fill='none' stroke='url(#badge)' stroke-width='4'/>",
            "<text x='200' y='160' font-family='sans-serif' font-size='36' font-weight='bold' fill='",
            c1,
            "' text-anchor='middle'>",
            tier,
            "</text>",
            "<text x='200' y='270' font-family='sans-serif' font-size='22' font-weight='bold' fill='#f8fafc' text-anchor='middle'>BondFlow Prime Tenant</text>",
            "<text x='200' y='305' font-family='sans-serif' font-size='14' fill='#94a3b8' text-anchor='middle'>Soulbound Credit Credential</text>",
            "<line x1='50' y1='335' x2='350' y2='335' stroke='#334155' stroke-width='1'/>",
            "<text x='70' y='370' font-family='sans-serif' font-size='14' fill='#94a3b8'>Lease ID:</text>",
            "<text x='330' y='370' font-family='sans-serif' font-size='14' font-weight='bold' fill='#f8fafc' text-anchor='end'>#",
            r.leaseId.toString(),
            "</text>",
            "<text x='70' y='405' font-family='sans-serif' font-size='14' fill='#94a3b8'>On-Time Rent:</text>",
            "<text x='330' y='405' font-family='sans-serif' font-size='14' font-weight='bold' fill='#10b981' text-anchor='end'>",
            r.onTimePayments.toString(),
            " Months</text>",
            "<text x='200' y='465' font-family='sans-serif' font-size='11' fill='#64748b' text-anchor='middle'>Non-Transferable ERC-721 SBT</text>",
            "</svg>"
        );
    }
}
