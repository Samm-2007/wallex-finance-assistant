-- CreateTable
CREATE TABLE "backtests" (
    "id" BIGSERIAL NOT NULL,
    "asset" TEXT NOT NULL DEFAULT 'BTC',
    "strategy" TEXT NOT NULL,
    "period_start" TIMESTAMPTZ(6) NOT NULL,
    "period_end" TIMESTAMPTZ(6) NOT NULL,
    "capital" DECIMAL NOT NULL,
    "leverage" DECIMAL NOT NULL DEFAULT 1,
    "final_value" DECIMAL NOT NULL,
    "return_pct" DECIMAL NOT NULL,
    "hold_pct" DECIMAL NOT NULL,
    "edge_pct" DECIMAL NOT NULL,
    "trades" INTEGER NOT NULL,
    "max_dd_pct" DECIMAL NOT NULL,
    "trade_log" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backtests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learnings" (
    "id" BIGSERIAL NOT NULL,
    "asset" TEXT NOT NULL DEFAULT 'BTC',
    "title" TEXT NOT NULL,
    "lesson" TEXT NOT NULL,
    "evidence" TEXT,
    "confidence" DECIMAL NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learnings_pkey" PRIMARY KEY ("id")
);
