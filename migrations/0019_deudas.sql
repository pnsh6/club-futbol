-- Deudas de temporadas anteriores cargadas como un monto total por persona (p. ej. lo que quedó debiendo de 2026
-- cuando la base se vació para empezar 2027). No bloquean la inscripción: si pasa el plazo sin pagar, el jugador
-- queda "no habilitado" para los partidos.
CREATE TABLE old_debts (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  year INTEGER NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  -- Lista separada por comas: cuotas, inscripcion, indumentaria, otro.
  concepts TEXT NOT NULL DEFAULT 'cuotas',
  detail TEXT,
  due_on TEXT,
  waived_amount INTEGER NOT NULL DEFAULT 0,
  waived_reason TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT,
  UNIQUE (player_id, year)
);

CREATE TABLE old_debt_payments (
  id TEXT PRIMARY KEY,
  debt_id TEXT NOT NULL REFERENCES old_debts(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('transferencia','efectivo','otro')),
  note TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX old_debt_payments_debt ON old_debt_payments(debt_id);

-- Ajustes sueltos del club (p. ej. los datos para transferir que ve el jugador).
CREATE TABLE club_settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
