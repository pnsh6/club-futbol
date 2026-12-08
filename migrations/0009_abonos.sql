-- Abonos parciales: un mes puede recibir varios pagos. "full" marca el pago que completó el mes.
CREATE TABLE payment_months_new (
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  season_id TEXT NOT NULL,
  month INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  full INTEGER NOT NULL DEFAULT 0
);
INSERT INTO payment_months_new (payment_id, player_id, season_id, month, amount, full)
  SELECT payment_id, player_id, season_id, month, amount, 1 FROM payment_months;
DROP TABLE payment_months;
ALTER TABLE payment_months_new RENAME TO payment_months;
CREATE INDEX payment_months_player ON payment_months(player_id, season_id, month);
CREATE INDEX payment_months_season_month ON payment_months(season_id, month);
CREATE UNIQUE INDEX payment_months_one_full ON payment_months(player_id, season_id, month) WHERE full = 1;
