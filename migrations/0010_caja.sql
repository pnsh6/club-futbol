-- Caja del club: gastos (una vez, mensuales, en cuotas), sus pagos, otros ingresos y saldo inicial.
CREATE TABLE expense_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
INSERT INTO expense_categories (id, name, sort) VALUES
  ('liga', 'Liga', 1),
  ('indumentaria', 'Indumentaria', 2),
  ('redes', 'Redes sociales', 3),
  ('otros', 'Otros', 99);

CREATE TABLE expenses (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES expense_categories(id),
  kind TEXT NOT NULL CHECK (kind IN ('una_vez','mensual','cuotas')),
  -- una_vez/cuotas: monto total; mensual: monto de cada mes.
  amount INTEGER NOT NULL CHECK (amount > 0),
  installments INTEGER NOT NULL DEFAULT 1 CHECK (installments BETWEEN 1 AND 60),
  first_due TEXT NOT NULL,
  -- Solo mensual: último mes que se cobra (fecha de vencimiento), null = sigue.
  ended_on TEXT,
  note TEXT,
  doc_key TEXT,
  doc_name TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX expenses_category ON expenses(category_id);

CREATE TABLE expense_payments (
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  paid_on TEXT NOT NULL,
  amount INTEGER NOT NULL,
  receipt_key TEXT,
  receipt_name TEXT,
  created_at TEXT NOT NULL,
  PRIMARY KEY (expense_id, seq)
);
CREATE INDEX expense_payments_paid_on ON expense_payments(paid_on);

CREATE TABLE other_incomes (
  id TEXT PRIMARY KEY,
  received_on TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0),
  kind TEXT NOT NULL CHECK (kind IN ('auspicio','rifa','aporte','otro')),
  description TEXT NOT NULL,
  receipt_key TEXT,
  receipt_name TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX other_incomes_received_on ON other_incomes(received_on);

CREATE TABLE cash_opening (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  amount INTEGER NOT NULL,
  as_of TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
