-- Wallex assistant database schema
CREATE TABLE IF NOT EXISTS market_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL,
  last_price NUMERIC,
  bid NUMERIC,
  ask NUMERIC,
  change_24h NUMERIC,
  volume_24h NUMERIC,
  raw JSONB,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_snap_symbol_time ON market_snapshots(symbol, captured_at DESC);

CREATE TABLE IF NOT EXISTS balances (
  id BIGSERIAL PRIMARY KEY,
  asset TEXT NOT NULL,
  free NUMERIC NOT NULL DEFAULT 0,
  locked NUMERIC NOT NULL DEFAULT 0,
  value_tmn NUMERIC,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bal_time ON balances(captured_at DESC);

CREATE TABLE IF NOT EXISTS transactions (
  id BIGSERIAL PRIMARY KEY,
  external_id TEXT UNIQUE,
  type TEXT NOT NULL CHECK (type IN ('buy','sell','deposit','withdraw','fee','other')),
  symbol TEXT,
  asset TEXT,
  price NUMERIC,
  quantity NUMERIC,
  total NUMERIC,
  fee NUMERIC,
  status TEXT DEFAULT 'done',
  note TEXT,
  raw JSONB,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  client_id TEXT UNIQUE,
  exchange_order_id TEXT,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  type TEXT NOT NULL DEFAULT 'LIMIT',
  price NUMERIC,
  quantity NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed', -- proposed|approved|placed|filled|cancelled|rejected
  reason TEXT,
  decision_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- AI decisions / analyses log (memory of the assistant)
CREATE TABLE IF NOT EXISTS decisions (
  id BIGSERIAL PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'analysis', -- analysis|recommendation|action|prediction|review
  title TEXT NOT NULL,
  summary TEXT,
  rationale TEXT,
  symbols TEXT[],
  confidence NUMERIC CHECK (confidence BETWEEN 0 AND 1),
  status TEXT NOT NULL DEFAULT 'open', -- open|done|rejected|expired
  outcome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS predictions (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL,
  horizon TEXT NOT NULL, -- e.g. 24h, 7d
  direction TEXT CHECK (direction IN ('up','down','flat')),
  target_price NUMERIC,
  price_at_prediction NUMERIC,
  confidence NUMERIC,
  rationale TEXT,
  evaluated BOOLEAN DEFAULT false,
  actual_price NUMERIC,
  correct BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ
);

-- Action items / todo for the user and agent
CREATE TABLE IF NOT EXISTS action_items (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  detail TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','critical')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done','dismissed')),
  decision_id BIGINT REFERENCES decisions(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at TIMESTAMPTZ
);

-- Agent session log: what each AI session did
CREATE TABLE IF NOT EXISTS agent_log (
  id BIGSERIAL PRIMARY KEY,
  agent TEXT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Public IP monitoring (for Wallex API-key IP whitelist)
CREATE TABLE IF NOT EXISTS ip_history (
  id BIGSERIAL PRIMARY KEY,
  ip TEXT NOT NULL,
  source TEXT,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Portfolio total value over time (TMN)
CREATE TABLE IF NOT EXISTS portfolio_history (
  id BIGSERIAL PRIMARY KEY,
  total_tmn NUMERIC NOT NULL,
  breakdown JSONB,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
