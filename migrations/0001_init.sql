CREATE TABLE players (
  id TEXT PRIMARY KEY,
  rut TEXT NOT NULL UNIQUE,
  first_names TEXT NOT NULL,
  last_names TEXT NOT NULL,
  birth_date TEXT NOT NULL,
  nationality TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  photo_key TEXT,
  league_registration_no TEXT,
  primary_position TEXT,
  secondary_positions TEXT NOT NULL DEFAULT '[]',
  dominant_foot TEXT CHECK (dominant_foot IN ('derecho','izquierdo','ambos')),
  height_cm INTEGER,
  weight_kg REAL,
  health_provider TEXT CHECK (health_provider IN ('fonasa','isapre','otra')),
  health_provider_name TEXT,
  blood_type TEXT,
  has_insurance INTEGER NOT NULL DEFAULT 0,
  insurance_company TEXT,
  insurance_policy TEXT,
  insurance_coverage TEXT,
  insurance_valid_until TEXT,
  allergies TEXT,
  emergency_name TEXT,
  emergency_phone TEXT,
  emergency_relation TEXT,
  status TEXT NOT NULL DEFAULT 'activo' CHECK (status IN ('activo','lesionado','prestamo','baja')),
  status_changed_at TEXT,
  status_note TEXT,
  consent_health INTEGER NOT NULL DEFAULT 0,
  consent_image INTEGER NOT NULL DEFAULT 0,
  consent_date TEXT,
  consent_signed_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE guardians (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  name TEXT NOT NULL,
  rut TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  relation TEXT NOT NULL,
  is_primary INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX guardians_player ON guardians(player_id);

CREATE TABLE club_periods (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  joined_on TEXT NOT NULL,
  left_on TEXT,
  leave_reason TEXT CHECK (leave_reason IN ('fin_contrato','traspaso','retiro','otro'))
);
CREATE INDEX club_periods_player ON club_periods(player_id);
CREATE UNIQUE INDEX club_periods_one_open ON club_periods(player_id) WHERE left_on IS NULL;

CREATE TABLE positions (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  sort INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('adulta','serie','escuela')),
  birth_year_from INTEGER,
  birth_year_to INTEGER,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE seasons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_current INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX seasons_one_current ON seasons(is_current) WHERE is_current = 1;

CREATE TABLE enrollments (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  season_id TEXT NOT NULL REFERENCES seasons(id),
  shirt_number INTEGER,
  role TEXT NOT NULL CHECK (role IN ('principal','adicional')),
  UNIQUE (player_id, category_id, season_id)
);
CREATE UNIQUE INDEX enrollments_one_principal ON enrollments(player_id, season_id) WHERE role = 'principal';
CREATE INDEX enrollments_cat_season ON enrollments(category_id, season_id);

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id),
  doc_type TEXT NOT NULL CHECK (doc_type IN ('cedula','certificado_medico','autorizacion_apoderado','consentimiento','otro')),
  file_key TEXT NOT NULL,
  file_name TEXT NOT NULL,
  expires_on TEXT,
  uploaded_at TEXT NOT NULL
);
CREATE INDEX documents_player ON documents(player_id);
