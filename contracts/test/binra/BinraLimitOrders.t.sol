// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../helpers/TestHelper.sol";
import {BinraLimitOrders} from "src/binra/BinraLimitOrders.sol";
import {BinraLens} from "src/binra/BinraLens.sol";

contract BinraLimitOrdersTest is TestHelper {
    BinraLimitOrders lo;
    BinraLens lens;
    LBPair pair;

    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address trader = makeAddr("trader");

    function setUp() public override {
        super.setUp();
        pair = createLBPair(wnative, usdc);
        // background liquidity: 50 bins each side
        addLiquidity(DEV, DEV, pair, ID_ONE, 1_000e18, 1_000e18, 50, 50);
        lo = new BinraLimitOrders(factory);
        lens = new BinraLens(factory);
    }

    function _buyX(uint256 amountY) internal {
        deal(address(usdc), trader, amountY);
        vm.startPrank(trader);
        usdc.transfer(address(pair), amountY);
        pair.swap(false, trader);
        vm.stopPrank();
    }

    function _sellX(uint256 amountX) internal {
        deal(address(wnative), trader, amountX);
        vm.startPrank(trader);
        wnative.transfer(address(pair), amountX);
        pair.swap(true, trader);
        vm.stopPrank();
    }

    function _placeAsk(address who, uint24 bin, uint128 amt) internal returns (uint256 id) {
        deal(address(wnative), who, amt);
        vm.startPrank(who);
        wnative.approve(address(lo), amt);
        id = lo.placeOrder(pair, BinraLimitOrders.OrderType.ASK, bin, amt);
        vm.stopPrank();
    }

    function _placeBid(address who, uint24 bin, uint128 amt) internal returns (uint256 id) {
        deal(address(usdc), who, amt);
        vm.startPrank(who);
        usdc.approve(address(lo), amt);
        id = lo.placeOrder(pair, BinraLimitOrders.OrderType.BID, bin, amt);
        vm.stopPrank();
    }

    function test_AskFilledAndClaimed() public {
        uint24 bin = ID_ONE + 3;
        uint256 a = _placeAsk(alice, bin, 10e18);
        uint256 b = _placeAsk(bob, bin, 30e18);

        assertFalse(lo.isFilled(pair, BinraLimitOrders.OrderType.ASK, bin));
        _buyX(200e18); // pushes price up through several bins
        assertGt(pair.getActiveId(), bin);
        assertTrue(lo.isFilled(pair, BinraLimitOrders.OrderType.ASK, bin));

        lo.execute(pair, BinraLimitOrders.OrderType.ASK, bin);

        // price comes back: the executed fill must not reverse
        _sellX(400e18);
        assertLt(pair.getActiveId(), bin);

        vm.prank(alice);
        (uint256 ax, uint256 ay) = lo.claim(a);
        vm.prank(bob);
        (uint256 bx, uint256 by) = lo.claim(b);

        assertEq(ax, 0);
        assertEq(bx, 0);
        assertGt(ay, 0);
        // bob put 3x alice's amount
        assertApproxEqRel(by, ay * 3, 1e15);
        // bin step 10 => 0.1% per bin, bin+3 => price ~1.003 (raw units)
        assertApproxEqRel(ay, 10e18 * 1003 / 1000, 1e15);
        assertEq(usdc.balanceOf(alice), ay);
    }

    function test_BidFilledViaClaimAutoExecute() public {
        uint24 bin = ID_ONE - 4;
        uint256 a = _placeBid(alice, bin, 100e18);
        _sellX(300e18);
        assertLt(pair.getActiveId(), bin);

        vm.prank(alice);
        (uint256 x, uint256 y) = lo.claim(a);
        assertGt(x, 0);
        assertEq(y, 0);
        assertEq(wnative.balanceOf(alice), x);
    }

    function test_CancelUnfilled() public {
        uint24 bin = ID_ONE + 5;
        uint256 a = _placeAsk(alice, bin, 7e18);
        vm.prank(alice);
        (uint256 x, uint256 y) = lo.cancel(a);
        assertApproxEqAbs(x, 7e18, 2);
        assertEq(y, 0);
    }

    function test_RevertWrongSide() public {
        deal(address(wnative), alice, 1e18);
        vm.startPrank(alice);
        wnative.approve(address(lo), 1e18);
        vm.expectRevert(BinraLimitOrders.BinraLO__WrongSide.selector);
        lo.placeOrder(pair, BinraLimitOrders.OrderType.ASK, ID_ONE, 1e18);
        vm.stopPrank();
    }

    function test_RevertClaimNotFilled() public {
        uint256 a = _placeAsk(alice, ID_ONE + 2, 1e18);
        vm.prank(alice);
        vm.expectRevert(BinraLimitOrders.BinraLO__NotFilled.selector);
        lo.claim(a);
    }

    function test_RevertNotOwner() public {
        uint256 a = _placeAsk(alice, ID_ONE + 2, 1e18);
        vm.prank(bob);
        vm.expectRevert(BinraLimitOrders.BinraLO__NotOwner.selector);
        lo.cancel(a);
    }

    function test_NewBatchAfterExecution() public {
        uint24 bin = ID_ONE + 2;
        uint256 a = _placeAsk(alice, bin, 5e18);
        _buyX(150e18);
        lo.execute(pair, BinraLimitOrders.OrderType.ASK, bin);
        _sellX(300e18); // back below
        uint256 b = _placeAsk(bob, bin, 5e18); // goes to batch 1
        (,,,, uint32 batchB,,) = lo.orders(b);
        assertEq(batchB, 1);
        vm.prank(alice);
        lo.claim(a);
        vm.prank(bob);
        (uint256 x,) = lo.cancel(b);
        assertApproxEqAbs(x, 5e18, 2);
    }

    function test_Lens() public {
        BinraLens.PoolInfo memory p = lens.getPool(pair);
        assertEq(p.activeId, ID_ONE);
        assertEq(p.binStep, DEFAULT_BIN_STEP);
        BinraLens.BinInfo[] memory bins = lens.getBins(pair, 5);
        assertEq(bins.length, 11);
        BinraLens.UserBin[] memory ub = lens.getUserBins(pair, DEV, 3);
        assertEq(ub.length, 7);
        BinraLens.PoolInfo[] memory all = lens.getPools(0, 10);
        assertEq(all.length, 1);
    }
}
