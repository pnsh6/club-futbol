-- Usuarios y accesos: ingreso con RUT + clave de 4 números (primer ingreso con código de 6).
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rut TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin','secretario','directorio','contador','dt','pf','jugador')),
  player_id TEXT UNIQUE REFERENCES players(id),
  active INTEGER NOT NULL DEFAULT 1,
  pin_hash TEXT,
  invite_hash TEXT,
  invite_expires_at TEXT,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_categories (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  PRIMARY KEY (user_id, category_id)
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,           -- SHA-256 del token de la cookie
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('full','setup')),  -- setup = entró con código y aún no crea su clave
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
