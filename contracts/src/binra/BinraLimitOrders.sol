// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

import {ILBPair} from "../interfaces/ILBPair.sol";
import {ILBFactory} from "../interfaces/ILBFactory.sol";
import {LiquidityConfigurations} from "../libraries/math/LiquidityConfigurations.sol";
import {PackedUint128Math} from "../libraries/math/PackedUint128Math.sol";
import {Constants} from "../libraries/Constants.sol";

/**
 * @title BINRA Limit Orders
 * @notice Limit orders on top of Liquidity Book bins.
 *
 * A limit order is single-sided liquidity in one bin away from the active price:
 *  - ASK (sell X for Y): tokenX deposited into a bin ABOVE the active bin.
 *    It is filled once the active bin moves above it (the bin is then fully tokenY).
 *  - BID (buy X with Y): tokenY deposited into a bin BELOW the active bin.
 *    It is filled once the active bin moves below it (the bin is then fully tokenX).
 *
 * Orders of the same (pair, type, bin) share a "batch". When the bin is crossed, anyone
 * (a keeper, the bot, the user) calls `execute`, which pulls the batch's liquidity out of the
 * pool so the fill can no longer be reversed by the price coming back. Each order owner then
 * claims its pro-rata share. Unfilled orders can be cancelled at any time.
 *
 * Orders also earn swap fees while the price passes through their bin.
 */
contract BinraLimitOrders {
    using SafeERC20 for IERC20;
    using PackedUint128Math for bytes32;

    enum OrderType {
        BID,
        ASK
    }

    struct Batch {
        uint256 totalLiquidity; // LB shares of the bin held for this batch
        bool executed;
        uint128 amountX; // tokens received on execution
        uint128 amountY;
    }

    struct Order {
        address owner;
        ILBPair pair;
        OrderType orderType;
        uint24 binId;
        uint32 batchId;
        uint256 liquidity;
        bool closed; // claimed or cancelled
    }

    ILBFactory public immutable factory;

    uint256 public nextOrderId = 1;
    mapping(uint256 => Order) public orders;

    // pair => type => binId => current open batch id
    mapping(ILBPair => mapping(OrderType => mapping(uint24 => uint32))) public currentBatch;
    // pair => type => binId => batchId => batch
    mapping(ILBPair => mapping(OrderType => mapping(uint24 => mapping(uint32 => Batch)))) internal _batches;

    event OrderPlaced(
        uint256 indexed orderId,
        address indexed owner,
        ILBPair indexed pair,
        OrderType orderType,
        uint24 binId,
        uint256 amount,
        uint256 liquidity
    );
    event BatchExecuted(ILBPair indexed pair, OrderType orderType, uint24 binId, uint32 batchId, uint128 amountX, uint128 amountY);
    event OrderClaimed(uint256 indexed orderId, address indexed owner, uint256 amountX, uint256 amountY);
    event OrderCancelled(uint256 indexed orderId, address indexed owner, uint256 amountX, uint256 amountY);

    error BinraLO__InvalidPair();
    error BinraLO__WrongSide();
    error BinraLO__ZeroAmount();
    error BinraLO__NotOwner();
    error BinraLO__OrderClosed();
    error BinraLO__NotFilled();
    error BinraLO__AlreadyExecuted();
    error BinraLO__NotExecuted();
    error BinraLO__NothingToExecute();

    constructor(ILBFactory factory_) {
        factory = factory_;
    }

    // ---------------------------------------------------------------- views

    function getBatch(ILBPair pair, OrderType orderType, uint24 binId, uint32 batchId)
        external
        view
        returns (Batch memory)
    {
        return _batches[pair][orderType][binId][batchId];
    }

    /// @notice True if the order's bin has been fully crossed by the price (ready to execute or claim).
    function isFilled(ILBPair pair, OrderType orderType, uint24 binId) public view returns (bool) {
        uint24 activeId = pair.getActiveId();
        return orderType == OrderType.ASK ? activeId > binId : activeId < binId;
    }

    // ---------------------------------------------------------------- actions

    /**
     * @notice Place a limit order. The caller must have approved `amount` of the input token.
     * @param pair The BINRA (LB) pair
     * @param orderType BID (pay tokenY, receive tokenX) or ASK (pay tokenX, receive tokenY)
     * @param binId Bin that sets the price. ASK: above the active bin. BID: below the active bin.
     * @param amount Amount of the input token
     */
    function placeOrder(ILBPair pair, OrderType orderType, uint24 binId, uint128 amount)
        external
        returns (uint256 orderId)
    {
        if (amount == 0) revert BinraLO__ZeroAmount();
        _checkPair(pair);

        uint24 activeId = pair.getActiveId();
        if (orderType == OrderType.ASK ? binId <= activeId : binId >= activeId) revert BinraLO__WrongSide();

        IERC20 tokenIn = orderType == OrderType.ASK ? pair.getTokenX() : pair.getTokenY();
        tokenIn.safeTransferFrom(msg.sender, address(pair), amount);

        bytes32[] memory configs = new bytes32[](1);
        configs[0] = orderType == OrderType.ASK
            ? LiquidityConfigurations.encodeParams(uint64(Constants.PRECISION), 0, binId)
            : LiquidityConfigurations.encodeParams(0, uint64(Constants.PRECISION), binId);

        (,, uint256[] memory minted) = pair.mint(address(this), configs, msg.sender);
        uint256 liquidity = minted[0];

        uint32 batchId = currentBatch[pair][orderType][binId];
        _batches[pair][orderType][binId][batchId].totalLiquidity += liquidity;

        orderId = nextOrderId++;
        orders[orderId] = Order({
            owner: msg.sender,
            pair: pair,
            orderType: orderType,
            binId: binId,
            batchId: batchId,
            liquidity: liquidity,
            closed: false
        });

        emit OrderPlaced(orderId, msg.sender, pair, orderType, binId, amount, liquidity);
    }

    /**
     * @notice Lock in a filled batch: pull its liquidity out of the pool. Callable by anyone.
     */
    function execute(ILBPair pair, OrderType orderType, uint24 binId) public {
        if (!isFilled(pair, orderType, binId)) revert BinraLO__NotFilled();

        uint32 batchId = currentBatch[pair][orderType][binId];
        Batch storage batch = _batches[pair][orderType][binId][batchId];
        if (batch.totalLiquidity == 0) revert BinraLO__NothingToExecute();

        (uint128 x, uint128 y) = _burn(pair, binId, batch.totalLiquidity, address(this));

        batch.executed = true;
        batch.amountX = x;
        batch.amountY = y;
        currentBatch[pair][orderType][binId] = batchId + 1;

        emit BatchExecuted(pair, orderType, binId, batchId, x, y);
    }

    /**
     * @notice Claim a filled order. Executes its batch first if nobody did yet.
     */
    function claim(uint256 orderId) external returns (uint256 amountX, uint256 amountY) {
        Order storage order = orders[orderId];
        if (order.owner != msg.sender) revert BinraLO__NotOwner();
        if (order.closed) revert BinraLO__OrderClosed();

        Batch storage batch = _batches[order.pair][order.orderType][order.binId][order.batchId];
        if (!batch.executed) {
            execute(order.pair, order.orderType, order.binId);
        }

        amountX = uint256(batch.amountX) * order.liquidity / batch.totalLiquidity;
        amountY = uint256(batch.amountY) * order.liquidity / batch.totalLiquidity;
        order.closed = true;

        if (amountX > 0) order.pair.getTokenX().safeTransfer(msg.sender, amountX);
        if (amountY > 0) order.pair.getTokenY().safeTransfer(msg.sender, amountY);

        emit OrderClaimed(orderId, msg.sender, amountX, amountY);
    }

    /**
     * @notice Cancel an order that is not executed yet. Returns whatever the bin holds for it
     * (fully the input token if untouched, a mix if the price sits in that bin right now).
     */
    function cancel(uint256 orderId) external returns (uint256 amountX, uint256 amountY) {
        Order storage order = orders[orderId];
        if (order.owner != msg.sender) revert BinraLO__NotOwner();
        if (order.closed) revert BinraLO__OrderClosed();

        Batch storage batch = _batches[order.pair][order.orderType][order.binId][order.batchId];
        if (batch.executed) revert BinraLO__AlreadyExecuted();

        batch.totalLiquidity -= order.liquidity;
        order.closed = true;

        (amountX, amountY) = _burn(order.pair, order.binId, order.liquidity, msg.sender);

        emit OrderCancelled(orderId, msg.sender, amountX, amountY);
    }

    // ---------------------------------------------------------------- internal

    function _burn(ILBPair pair, uint24 binId, uint256 liquidity, address to)
        internal
        returns (uint128 x, uint128 y)
    {
        uint256[] memory ids = new uint256[](1);
        uint256[] memory amounts = new uint256[](1);
        ids[0] = binId;
        amounts[0] = liquidity;
        bytes32[] memory out = pair.burn(address(this), to, ids, amounts);
        (x, y) = out[0].decode();
    }

    function _checkPair(ILBPair pair) internal view {
        ILBFactory.LBPairInformation memory info =
            factory.getLBPairInformation(pair.getTokenX(), pair.getTokenY(), pair.getBinStep());
        if (address(info.LBPair) != address(pair)) revert BinraLO__InvalidPair();
    }
}
