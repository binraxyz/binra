// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";

import {ILBFactory, LBFactory} from "src/LBFactory.sol";
import {IJoeFactory, ILBLegacyFactory, ILBLegacyRouter, IWNATIVE, LBRouter} from "src/LBRouter.sol";
import {IERC20, LBPair} from "src/LBPair.sol";
import {LBQuoter} from "src/LBQuoter.sol";
import {BinraLens} from "src/binra/BinraLens.sol";
import {BinraLimitOrders} from "src/binra/BinraLimitOrders.sol";

/**
 * BINRA deployment for Robinhood Chain (chain id 4663) or its testnet (46630).
 *
 * Env:
 *   DEPLOYER_PRIVATE_KEY   deployer key (pays gas)
 *   FEE_RECIPIENT          receives the protocol share of fees (default: deployer)
 *   OWNER                  final owner of the factory, ideally a multisig (default: deployer)
 *   PROTOCOL_SHARE         protocol share of swap fees in bps of the fee, max 2500 (default 1000 = 10%)
 *   WNATIVE                WETH address (default: Robinhood Chain mainnet WETH)
 *   USDG                   USDG address (default: Robinhood Chain mainnet USDG)
 *
 * Run:
 *   forge script script/DeployBinra.s.sol --rpc-url $RPC_URL --broadcast
 */
contract DeployBinra is Script {
    // Robinhood Chain mainnet, read on-chain (symbol() checked) on 2026-12-14
    address constant RH_WETH = 0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73;
    address constant RH_USDG = 0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168;

    uint256 constant FLASHLOAN_FEE = 5e12; // 0.0005%

    struct Preset {
        uint16 binStep;
        uint16 baseFactor;
        uint16 filterPeriod;
        uint16 decayPeriod;
        uint16 reductionFactor;
        uint24 variableFeeControl;
        uint24 maxVolatilityAccumulator;
    }

    function presets() internal pure returns (Preset[] memory p) {
        // base fee = binStep * baseFactor / 10_000 (in bps)
        p = new Preset[](12);
        p[0] = Preset(1, 20_000, 10, 120, 5_000, 2_000_000, 100_000); //  0.02%  stables
        p[1] = Preset(2, 15_000, 10, 120, 5_000, 500_000, 250_000); //    0.03%
        p[2] = Preset(5, 8_000, 30, 600, 5_000, 120_000, 300_000); //     0.04%
        p[3] = Preset(10, 10_000, 30, 600, 5_000, 40_000, 350_000); //    0.10%  ETH/USDG, large caps
        p[4] = Preset(15, 10_000, 30, 600, 5_000, 30_000, 350_000); //    0.15%
        p[5] = Preset(20, 10_000, 30, 600, 5_000, 20_000, 350_000); //    0.20%  stocks
        p[6] = Preset(25, 10_000, 30, 600, 5_000, 15_000, 350_000); //    0.25%
        p[7] = Preset(50, 8_000, 30, 600, 5_000, 8_000, 350_000); //      0.40%
        p[8] = Preset(80, 7_500, 30, 600, 5_000, 5_000, 350_000); //      0.60%
        p[9] = Preset(100, 7_000, 30, 600, 5_000, 4_000, 350_000); //     0.70%
        p[10] = Preset(125, 6_400, 30, 600, 5_000, 3_200, 350_000); //    0.80%
        p[11] = Preset(200, 5_000, 30, 600, 5_000, 2_000, 350_000); //    1.00%  volatile
    }

    function run() external {
        uint256 pk = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address feeRecipient = vm.envOr("FEE_RECIPIENT", deployer);
        address owner = vm.envOr("OWNER", deployer);
        uint16 protocolShare = uint16(vm.envOr("PROTOCOL_SHARE", uint256(1000)));
        address wnative = vm.envOr("WNATIVE", RH_WETH);
        address usdg = vm.envOr("USDG", RH_USDG);

        console.log("Chain id:", block.chainid);
        console.log("Deployer:", deployer);

        vm.startBroadcast(pk);

        LBFactory factory = new LBFactory(feeRecipient, deployer, FLASHLOAN_FEE);
        LBPair pairImpl = new LBPair(factory);
        factory.setLBPairImplementation(address(pairImpl));

        factory.addQuoteAsset(IERC20(wnative));
        factory.addQuoteAsset(IERC20(usdg));

        Preset[] memory p = presets();
        for (uint256 i; i < p.length; ++i) {
            factory.setPreset(
                p[i].binStep,
                p[i].baseFactor,
                p[i].filterPeriod,
                p[i].decayPeriod,
                p[i].reductionFactor,
                p[i].variableFeeControl,
                protocolShare,
                p[i].maxVolatilityAccumulator,
                true // open: anyone can create pools
            );
        }

        LBRouter router = new LBRouter(
            factory,
            IJoeFactory(address(0)),
            ILBLegacyFactory(address(0)),
            ILBLegacyRouter(address(0)),
            ILBFactory(address(0)),
            IWNATIVE(wnative)
        );

        LBQuoter quoter = new LBQuoter(
            address(0), address(0), address(0), address(factory), address(0), address(0), address(router)
        );

        BinraLens lens = new BinraLens(factory);
        BinraLimitOrders limitOrders = new BinraLimitOrders(factory);

        if (owner != deployer) {
            factory.transferOwnership(owner); // Ownable2Step: OWNER must call acceptOwnership()
        }

        vm.stopBroadcast();

        console.log("Factory:      ", address(factory));
        console.log("PairImpl:     ", address(pairImpl));
        console.log("Router:       ", address(router));
        console.log("Quoter:       ", address(quoter));
        console.log("Lens:         ", address(lens));
        console.log("LimitOrders:  ", address(limitOrders));

        string memory o = "deploy";
        vm.serializeUint(o, "chainId", block.chainid);
        vm.serializeAddress(o, "factory", address(factory));
        vm.serializeAddress(o, "pairImplementation", address(pairImpl));
        vm.serializeAddress(o, "router", address(router));
        vm.serializeAddress(o, "quoter", address(quoter));
        vm.serializeAddress(o, "lens", address(lens));
        vm.serializeAddress(o, "limitOrders", address(limitOrders));
        vm.serializeAddress(o, "weth", wnative);
        string memory json = vm.serializeAddress(o, "usdg", usdg);
        vm.writeJson(json, string.concat("deployments/", vm.toString(block.chainid), ".json"));
    }
}
