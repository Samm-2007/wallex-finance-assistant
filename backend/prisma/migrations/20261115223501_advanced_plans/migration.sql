-- CreateTable
CREATE TABLE "plans" (
    "id" BIGSERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "start_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMPTZ(6) NOT NULL,
    "capital_tmn" DECIMAL NOT NULL,
    "credit_tmn" DECIMAL NOT NULL DEFAULT 0,
    "liquid_reserve_pct" DECIMAL NOT NULL DEFAULT 20,
    "risk_coefficient" DECIMAL NOT NULL DEFAULT 1,
    "max_risk_per_trade_pct" DECIMAL NOT NULL DEFAULT 5,
    "stop_loss_pct" DECIMAL NOT NULL DEFAULT 8,
    "target_profit_pct" DECIMAL NOT NULL DEFAULT 10,
    "auto_execute" BOOLEAN NOT NULL DEFAULT false,
    "rebalance" TEXT NOT NULL DEFAULT 'weekly',
    "start_value_tmn" DECIMAL,
    "current_value_tmn" DECIMAL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_allocations" (
    "id" BIGSERIAL NOT NULL,
    "plan_id" BIGINT NOT NULL,
    "symbol" TEXT NOT NULL,
    "category" TEXT,
    "target_weight" DECIMAL NOT NULL,
    "min_weight" DECIMAL,
    "max_weight" DECIMAL,

    CONSTRAINT "plan_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_targets" (
    "id" BIGSERIAL NOT NULL,
    "plan_id" BIGINT,
    "symbol" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "trigger_type" TEXT NOT NULL DEFAULT 'limit',
    "trigger_price" DECIMAL NOT NULL,
    "amount_tmn" DECIMAL,
    "quantity" DECIMAL,
    "valid_from" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'watching',
    "triggered_at" TIMESTAMPTZ(6),
    "triggered_price" DECIMAL,
    "order_id" BIGINT,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trade_targets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_events" (
    "id" BIGSERIAL NOT NULL,
    "plan_id" BIGINT NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "news" (
    "id" BIGSERIAL NOT NULL,
    "url" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT,
    "published_at" TIMESTAMPTZ(6) NOT NULL,
    "sentiment" DECIMAL,
    "impact" TEXT,
    "assets" TEXT[],
    "fetched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "news_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_analyses" (
    "id" BIGSERIAL NOT NULL,
    "scope" TEXT NOT NULL,
    "symbol" TEXT,
    "plan_id" BIGINT,
    "summary" TEXT NOT NULL,
    "score" DECIMAL,
    "options" JSONB,
    "inputs" JSONB,
    "created_by" TEXT NOT NULL DEFAULT 'engine',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" BIGSERIAL NOT NULL,
    "symbol" TEXT NOT NULL,
    "condition" TEXT NOT NULL,
    "value" DECIMAL NOT NULL,
    "message" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "fired_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plan_allocations_plan_id_symbol_key" ON "plan_allocations"("plan_id", "symbol");

-- CreateIndex
CREATE INDEX "trade_targets_status_symbol_idx" ON "trade_targets"("status", "symbol");

-- CreateIndex
CREATE INDEX "plan_events_plan_id_created_at_idx" ON "plan_events"("plan_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "news_url_key" ON "news"("url");

-- CreateIndex
CREATE INDEX "news_published_at_idx" ON "news"("published_at" DESC);

-- CreateIndex
CREATE INDEX "ai_analyses_scope_created_at_idx" ON "ai_analyses"("scope", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "plan_allocations" ADD CONSTRAINT "plan_allocations_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_targets" ADD CONSTRAINT "trade_targets_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_events" ADD CONSTRAINT "plan_events_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
