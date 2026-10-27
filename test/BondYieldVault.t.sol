// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {BondYieldVault} from "../src/BondYieldVault.sol";

contract BondYieldVaultTest is Test {
    BondYieldVault public vault;

    address public deployer = makeAddr("deployer");
    address public mockBondFlow = makeAddr("mockBondFlow");
    address public tenant = makeAddr("tenant");
    address public attacker = makeAddr("attacker");

    uint256 constant PRINCIPAL = 1 ether;

    function setUp() public {
        vm.deal(deployer, 100 ether);
        vm.startPrank(deployer);
        vault = new BondYieldVault(deployer);
        vault.setBondFlow(mockBondFlow);
        // Fund yield reserve with 10 ETH
        vault.fundYieldPool{value: 10 ether}();
        vm.stopPrank();

        vm.deal(mockBondFlow, 10 ether);
        vm.deal(attacker, 5 ether);
    }

    function test_initialization() public view {
        assertEq(vault.owner(), deployer);
        assertEq(vault.bondFlow(), mockBondFlow);
        assertEq(vault.annualYieldBps(), 500); // 5%
        assertEq(vault.demoMinimumYieldBps(), 500);
        assertTrue(vault.demoMode());
        assertEq(vault.getYieldReserve(), 10 ether);
    }

    function test_depositEscrow() public {
        vm.prank(mockBondFlow);
        vault.depositEscrow{value: PRINCIPAL}(1);

        assertEq(vault.totalPrincipalLocked(), PRINCIPAL);
        assertEq(vault.getVaultBalance(), 11 ether);

        (uint256 p, uint256 depositedAt, bool exists) = vault.escrowRecords(1);
        assertEq(p, PRINCIPAL);
        assertEq(depositedAt, block.timestamp);
        assertTrue(exists);
    }

    function test_revertUnauthorizedDeposit() public {
        vm.prank(attacker);
        vm.expectRevert(BondYieldVault.OnlyBondFlowOrOwner.selector);
        vault.depositEscrow{value: 1 ether}(1);
    }

    function test_revertZeroDeposit() public {
        vm.prank(mockBondFlow);
        vm.expectRevert(BondYieldVault.ZeroDepositAmount.selector);
        vault.depositEscrow{value: 0}(1);
    }

    function test_withdrawEscrowWithDemoYield() public {
        vm.prank(mockBondFlow);
        vault.depositEscrow{value: PRINCIPAL}(1);

        // Advance 10 seconds (short demo duration)
        vm.warp(block.timestamp + 10);

        uint256 tenantBalanceBefore = tenant.balance;

        vm.prank(mockBondFlow);
        (uint256 principal, uint256 yieldAccrued) = vault.withdrawEscrow(1, payable(tenant));

        assertEq(principal, PRINCIPAL);
        // In demo mode, 5% of 1 ether is 0.05 ether
        assertEq(yieldAccrued, 0.05 ether);
        assertEq(tenant.balance, tenantBalanceBefore + PRINCIPAL + 0.05 ether);
        assertEq(vault.totalPrincipalLocked(), 0);
        assertEq(vault.totalYieldPaid(), 0.05 ether);
    }

    function test_withdrawEscrowAnnualAccrual() public {
        // Disable demo mode to test pure annual time-weighted yield
        vm.prank(deployer);
        vault.setYieldParameters(500, 0, false);

        vm.prank(mockBondFlow);
        vault.depositEscrow{value: PRINCIPAL}(1);

        // Advance exactly 365 days
        vm.warp(block.timestamp + 365 days);

        vm.prank(mockBondFlow);
        (uint256 principal, uint256 yieldAccrued) = vault.withdrawEscrow(1, payable(tenant));

        assertEq(principal, PRINCIPAL);
        // 5% of 1 ether for 1 year = 0.05 ether
        assertEq(yieldAccrued, 0.05 ether);
    }

    function test_revertUnauthorizedWithdraw() public {
        vm.prank(mockBondFlow);
        vault.depositEscrow{value: PRINCIPAL}(1);

        vm.prank(attacker);
        vm.expectRevert(BondYieldVault.OnlyBondFlowOrOwner.selector);
        vault.withdrawEscrow(1, payable(attacker));
    }

    function test_revertNoPrincipalToWithdraw() public {
        vm.prank(mockBondFlow);
        vm.expectRevert(abi.encodeWithSelector(BondYieldVault.NoPrincipalToWithdraw.selector, 999));
        vault.withdrawEscrow(999, payable(tenant));
    }

    function test_yieldCappedToAvailableReserve() public {
        // Deploy a new vault without yield reserve
        vm.startPrank(deployer);
        BondYieldVault emptyVault = new BondYieldVault(deployer);
        emptyVault.setBondFlow(mockBondFlow);
        vm.stopPrank();

        vm.prank(mockBondFlow);
        emptyVault.depositEscrow{value: PRINCIPAL}(1);

        vm.warp(block.timestamp + 100);

        // Withdraw when reserve is 0 -> yield should be capped to 0, principal refunded in full
        vm.prank(mockBondFlow);
        (uint256 principal, uint256 yieldAccrued) = emptyVault.withdrawEscrow(1, payable(tenant));

        assertEq(principal, PRINCIPAL);
        assertEq(yieldAccrued, 0);
    }

    function test_multiLeaseEscrow() public {
        vm.startPrank(mockBondFlow);
        vault.depositEscrow{value: 1 ether}(1);
        vault.depositEscrow{value: 2 ether}(2);
        vm.stopPrank();

        assertEq(vault.totalPrincipalLocked(), 3 ether);

        vm.warp(block.timestamp + 60);

        vm.prank(mockBondFlow);
        (uint256 p1, uint256 y1) = vault.withdrawEscrow(1, payable(tenant));
        assertEq(p1, 1 ether);
        assertEq(y1, 0.05 ether);
        assertEq(vault.totalPrincipalLocked(), 2 ether);

        vm.prank(mockBondFlow);
        (uint256 p2, uint256 y2) = vault.withdrawEscrow(2, payable(tenant));
        assertEq(p2, 2 ether);
        assertEq(y2, 0.10 ether);
        assertEq(vault.totalPrincipalLocked(), 0);
    }
}
