-- CreateEnum
CREATE TYPE "WalletFeeMode" AS ENUM ('NONE', 'FIXED', 'PERCENTAGE');

-- CreateEnum
CREATE TYPE "WalletTransactionKind" AS ENUM ('DEPOSIT', 'TRANSFER');

-- CreateTable
CREATE TABLE "wallet_fee_settings" (
    "id" INTEGER NOT NULL,
    "mode" "WalletFeeMode" NOT NULL DEFAULT 'NONE',
    "value" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "wallet_fee_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_transactions" (
    "id" UUID NOT NULL,
    "kind" "WalletTransactionKind" NOT NULL,
    "actor_id" UUID NOT NULL,
    "from_account_id" UUID,
    "to_account_id" UUID NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "fee_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wallet_transactions_created_at_id_idx" ON "wallet_transactions"("created_at", "id");

-- CreateIndex
CREATE INDEX "wallet_transactions_from_account_id_idx" ON "wallet_transactions"("from_account_id");

-- CreateIndex
CREATE INDEX "wallet_transactions_to_account_id_idx" ON "wallet_transactions"("to_account_id");


ALTER TABLE "wallet_fee_settings" ADD CONSTRAINT "wallet_fee_setting_valid" CHECK (
    "id" = 1 AND (
        ("mode" = 'NONE' AND "value" = 0) OR
        ("mode" = 'FIXED' AND "value" >= 0) OR
        ("mode" = 'PERCENTAGE' AND "value" BETWEEN 0 AND 10000)
    )
);

INSERT INTO "wallet_fee_settings" ("id") VALUES (1);

ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transaction_valid" CHECK (
    "amount_paise" > 0 AND "fee_paise" >= 0 AND (
        ("kind" = 'DEPOSIT' AND "from_account_id" IS NULL AND "fee_paise" = 0) OR
        ("kind" = 'TRANSFER' AND "from_account_id" IS NOT NULL AND "from_account_id" <> "to_account_id")
    )
);
