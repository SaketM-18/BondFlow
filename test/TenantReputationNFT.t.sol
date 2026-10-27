// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {TenantReputationNFT} from "../src/TenantReputationNFT.sol";

contract TenantReputationNFTTest is Test {
    TenantReputationNFT public nft;

    address public deployer = makeAddr("deployer");
    address public mockBondFlow = makeAddr("mockBondFlow");
    address public tenant1 = makeAddr("tenant1");
    address public tenant2 = makeAddr("tenant2");
    address public attacker = makeAddr("attacker");

    event PrimeBadgeMinted(
        uint256 indexed tokenId,
        address indexed tenant,
        uint256 indexed leaseId,
        uint256 onTimePayments,
        TenantReputationNFT.ReputationTier tier
    );

    function setUp() public {
        vm.startPrank(deployer);
        nft = new TenantReputationNFT(deployer);
        nft.setBondFlow(mockBondFlow);
        vm.stopPrank();
    }

    function test_initialization() public view {
        assertEq(nft.name(), "BondFlow Prime Tenant");
        assertEq(nft.symbol(), "BF-PRIME");
        assertEq(nft.bondFlow(), mockBondFlow);
        assertEq(nft.owner(), deployer);
        assertEq(nft.totalMinted(), 0);
    }

    function test_mintByAuthorizedBondFlow() public {
        vm.prank(mockBondFlow);
        uint256 tokenId = nft.mintPrimeTenantBadge(tenant1, 42, 5);

        assertEq(tokenId, 1);
        assertEq(nft.totalMinted(), 1);
        assertEq(nft.ownerOf(1), tenant1);
        assertEq(nft.balanceOf(tenant1), 1);
        assertTrue(nft.hasPrimeBadge(tenant1));
        assertEq(nft.badgeHolders(1), tenant1);
        assertEq(nft.leaseIdOf(1), 42);
        assertEq(nft.onTimePaymentsOf(1), 5);
        assertEq(uint256(nft.getTier(1)), uint256(TenantReputationNFT.ReputationTier.Gold));
    }

    function test_mintByContractOwner() public {
        vm.prank(deployer);
        uint256 tokenId = nft.mintPrimeTenantBadge(tenant2, 101, 1);

        assertEq(tokenId, 1);
        assertEq(nft.ownerOf(1), tenant2);
        assertEq(uint256(nft.getTier(1)), uint256(TenantReputationNFT.ReputationTier.Silver));
    }

    function test_mintPlatinumTier() public {
        vm.prank(mockBondFlow);
        uint256 tokenId = nft.mintPrimeTenantBadge(tenant1, 999, 12);

        assertEq(uint256(nft.getTier(tokenId)), uint256(TenantReputationNFT.ReputationTier.Platinum));
    }

    function test_revertUnauthorizedMint() public {
        vm.prank(attacker);
        vm.expectRevert(TenantReputationNFT.OnlyBondFlowOrOwner.selector);
        nft.mintPrimeTenantBadge(attacker, 1, 0);
    }

    function test_revertZeroAddressTenant() public {
        vm.prank(mockBondFlow);
        vm.expectRevert(TenantReputationNFT.ZeroAddressNotAllowed.selector);
        nft.mintPrimeTenantBadge(address(0), 1, 0);
    }

    function test_soulboundTransferReverts() public {
        vm.prank(mockBondFlow);
        nft.mintPrimeTenantBadge(tenant1, 1, 2);

        // Attempt transferFrom by tenant
        vm.prank(tenant1);
        vm.expectRevert(TenantReputationNFT.SoulboundTokenCannotBeTransferred.selector);
        nft.transferFrom(tenant1, tenant2, 1);

        // Attempt safeTransferFrom
        vm.prank(tenant1);
        vm.expectRevert(TenantReputationNFT.SoulboundTokenCannotBeTransferred.selector);
        nft.safeTransferFrom(tenant1, tenant2, 1);
    }

    function test_soulboundApproveReverts() public {
        vm.prank(mockBondFlow);
        nft.mintPrimeTenantBadge(tenant1, 1, 2);

        vm.prank(tenant1);
        vm.expectRevert(TenantReputationNFT.SoulboundTokenCannotBeTransferred.selector);
        nft.approve(attacker, 1);

        vm.prank(tenant1);
        vm.expectRevert(TenantReputationNFT.SoulboundTokenCannotBeTransferred.selector);
        nft.setApprovalForAll(attacker, true);
    }

    function test_tokenURIGeneration() public {
        vm.prank(mockBondFlow);
        uint256 tokenId = nft.mintPrimeTenantBadge(tenant1, 7, 8);

        string memory uri = nft.tokenURI(tokenId);
        assertTrue(bytes(uri).length > 100);
        assertEq(slice(uri, 0, 29), "data:application/json;base64,");
    }

    function test_updateBondFlowOnlyOwner() public {
        address newBondFlow = makeAddr("newBondFlow");

        vm.prank(attacker);
        vm.expectRevert();
        nft.setBondFlow(newBondFlow);

        vm.prank(deployer);
        nft.setBondFlow(newBondFlow);
        assertEq(nft.bondFlow(), newBondFlow);
    }

    // Helper to slice strings
    function slice(string memory s, uint256 start, uint256 end) internal pure returns (string memory) {
        bytes memory b = bytes(s);
        bytes memory result = new bytes(end - start);
        for (uint256 i = start; i < end; i++) {
            result[i - start] = b[i];
        }
        return string(result);
    }
}
