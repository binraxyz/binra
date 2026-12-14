// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ILBPair} from "../interfaces/ILBPair.sol";
import {ILBFactory} from "../interfaces/ILBFactory.sol";

interface IERC20Meta {
    function symbol() external view returns (string memory);
    function decimals() external view returns (uint8);
}

/**
 * @title BINRA Lens
 * @notice Read-only helper so the app and the bot can load pools, bins and positions in one call.
 */
contract BinraLens {
    struct PoolInfo {
        address pair;
        address tokenX;
        address tokenY;
        string symbolX;
        string symbolY;
        uint8 decimalsX;
        uint8 decimalsY;
        uint16 binStep;
        uint24 activeId;
        uint256 price128x128; // price of X in Y, 128.128 fixed point, raw units
        uint128 reserveX;
        uint128 reserveY;
        uint16 baseFactor;
        uint16 protocolShare;
        uint24 volatilityAccumulator;
    }

    struct BinInfo {
        uint24 id;
        uint128 reserveX;
        uint128 reserveY;
        uint256 totalSupply;
    }

    struct UserBin {
        uint24 id;
        uint256 shares;
        uint256 amountX;
        uint256 amountY;
    }

    ILBFactory public immutable factory;

    constructor(ILBFactory factory_) {
        factory = factory_;
    }

    function getPoolCount() external view returns (uint256) {
        return factory.getNumberOfLBPairs();
    }

    function getPools(uint256 start, uint256 count) external returns (PoolInfo[] memory pools) {
        uint256 n = factory.getNumberOfLBPairs();
        if (start >= n) return pools;
        if (start + count > n) count = n - start;
        pools = new PoolInfo[](count);
        for (uint256 i; i < count; ++i) {
            pools[i] = getPool(factory.getLBPairAtIndex(start + i));
        }
    }

    function getPool(ILBPair pair) public view returns (PoolInfo memory p) {
        p.pair = address(pair);
        p.tokenX = address(pair.getTokenX());
        p.tokenY = address(pair.getTokenY());
        p.symbolX = _symbol(p.tokenX);
        p.symbolY = _symbol(p.tokenY);
        p.decimalsX = _decimals(p.tokenX);
        p.decimalsY = _decimals(p.tokenY);
        p.binStep = pair.getBinStep();
        p.activeId = pair.getActiveId();
        p.price128x128 = pair.getPriceFromId(p.activeId);
        (p.reserveX, p.reserveY) = pair.getReserves();
        (p.baseFactor,,,,, p.protocolShare,) = pair.getStaticFeeParameters();
        (p.volatilityAccumulator,,,) = pair.getVariableFeeParameters();
    }

    /// @notice Bins from activeId - radius to activeId + radius.
    function getBins(ILBPair pair, uint24 radius) external view returns (BinInfo[] memory bins) {
        uint24 activeId = pair.getActiveId();
        uint24 from = activeId > radius ? activeId - radius : 0;
        uint256 len = uint256(radius) * 2 + 1;
        bins = new BinInfo[](len);
        for (uint256 i; i < len; ++i) {
            uint24 id = from + uint24(i);
            (uint128 x, uint128 y) = pair.getBin(id);
            bins[i] = BinInfo(id, x, y, _totalSupply(pair, id));
        }
    }

    /// @notice The user's share of each bin within radius of the active bin (empty bins skipped).
    function getUserBins(ILBPair pair, address user, uint24 radius) external view returns (UserBin[] memory out) {
        uint24 activeId = pair.getActiveId();
        uint24 from = activeId > radius ? activeId - radius : 0;
        uint256 len = uint256(radius) * 2 + 1;
        UserBin[] memory tmp = new UserBin[](len);
        uint256 k;
        for (uint256 i; i < len; ++i) {
            uint24 id = from + uint24(i);
            uint256 shares = _balanceOf(pair, user, id);
            if (shares == 0) continue;
            uint256 supply = _totalSupply(pair, id);
            (uint128 x, uint128 y) = pair.getBin(id);
            tmp[k++] = UserBin(id, shares, uint256(x) * shares / supply, uint256(y) * shares / supply);
        }
        out = new UserBin[](k);
        for (uint256 i; i < k; ++i) {
            out[i] = tmp[i];
        }
    }

    function _totalSupply(ILBPair pair, uint256 id) internal view returns (uint256) {
        return ITotalSupply(address(pair)).totalSupply(id);
    }

    function _balanceOf(ILBPair pair, address user, uint256 id) internal view returns (uint256) {
        return ITotalSupply(address(pair)).balanceOf(user, id);
    }

    function _symbol(address t) internal view returns (string memory s) {
        try IERC20Meta(t).symbol() returns (string memory r) {
            s = r;
        } catch {}
    }

    function _decimals(address t) internal view returns (uint8 d) {
        try IERC20Meta(t).decimals() returns (uint8 r) {
            d = r;
        } catch {}
    }
}

interface ITotalSupply {
    function totalSupply(uint256 id) external view returns (uint256);
    function balanceOf(address account, uint256 id) external view returns (uint256);
}
