import type { WalletFeeMode } from "../generated/prisma/enums.js";

type FeeSetting = { mode: WalletFeeMode; value: bigint };

export const feeSettingId = 1;

export const calculateFee = (amountPaise: bigint, { mode, value }: FeeSetting) => {
    if (mode === "FIXED") return value;
    if (mode === "PERCENTAGE") {
        // Basis points. Round half up to the nearest whole paisa.
        return (amountPaise * value + 5_000n) / 10_000n;
    }
    return 0n;
};
