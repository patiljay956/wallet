CREATE TABLE "wallet_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "balance_paise" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "wallet_accounts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "wallet_accounts_balance_nonnegative" CHECK ("balance_paise" >= 0)
);

CREATE INDEX "wallet_accounts_user_id_idx" ON "wallet_accounts"("user_id");

ALTER TABLE "wallet_accounts" ADD CONSTRAINT "wallet_accounts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
