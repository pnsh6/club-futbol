-- Módulo de cuotas y pagos.
CREATE TABLE fee_settings (
  season_id TEXT PRIMARY KEY REFERENCES seasons(id),
  start_month INTEGER NOT NULL DEFAULT 3,
  end_month INTEGER NOT NULL DEFAULT 12,
  due_day INTEGER NOT NULL DEFAULT 5
);

CREATE TABLE fee_rates (
  category_id TEXT NOT NULL REFERENCES categories(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  monthly_amount INTEGER NOT NULL,
  PRIMARY KEY (category_id, season_id)
);

CREATE TABLE player_fee_overrides (
  player_id TEXT NOT NULL REFERENCES players(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  monthly_amount INTEGER NOT NULL,
  reason TEXT,
  PRIMARY KEY (player_id, season_id)
);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  paid_on TEXT NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('transferencia','efectivo','otro')),
  note TEXT,
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','en_linea')),
  external_ref TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX payments_player ON payments(player_id);

CREATE TABLE payment_months (
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  season_id TEXT NOT NULL,
  month INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  UNIQUE (player_id, season_id, month)
);
CREATE INDEX payment_months_season_month ON payment_months(season_id, month);

CREATE TABLE fee_waivers (
  player_id TEXT NOT NULL REFERENCES players(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  month INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (player_id, season_id, month)
);
