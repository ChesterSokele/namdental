-- NAM Dental: initial schema. Portable Postgres (works on local PG and Supabase).
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Note: roles anon/authenticated exist on Supabase; locally create them once via scripts/setup-local-db.sh.

CREATE TYPE staff_role AS ENUM ('super_admin', 'clinic_admin', 'receptionist', 'dentist');
CREATE TYPE appointment_status AS ENUM ('pending', 'confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE contact_method AS ENUM ('phone', 'whatsapp', 'email');
CREATE TYPE notification_channel AS ENUM ('email', 'whatsapp');
CREATE TYPE notification_status AS ENUM ('queued', 'sent', 'failed');

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  role staff_role NOT NULL,
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  failed_attempts int NOT NULL DEFAULT 0,
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX staff_email_key ON staff (lower(email));

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  staff_id uuid NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_staff_idx ON sessions (staff_id);

CREATE TABLE dentists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid UNIQUE REFERENCES staff(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  title text NOT NULL DEFAULT 'Dentist',
  qualifications text,
  bio text,
  practice_areas text[] NOT NULL DEFAULT '{}',
  photo_path text,
  bookable boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  image_path text,
  duration_minutes int NOT NULL CHECK (duration_minutes BETWEEN 5 AND 480),
  active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0
);

CREATE TABLE dentist_services (
  dentist_id uuid NOT NULL REFERENCES dentists(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  PRIMARY KEY (dentist_id, service_id)
);

-- Clinic opening windows (several rows per weekday allowed, e.g. to model a lunch break). weekday: 0=Sunday..6=Saturday
CREATE TABLE business_hours (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  opens time NOT NULL,
  closes time NOT NULL,
  CHECK (closes > opens)
);

CREATE TABLE dentist_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dentist_id uuid NOT NULL REFERENCES dentists(id) ON DELETE CASCADE,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts time NOT NULL,
  ends time NOT NULL,
  CHECK (ends > starts)
);
CREATE INDEX dentist_availability_idx ON dentist_availability (dentist_id, weekday);

CREATE TABLE holidays (
  holiday_date date PRIMARY KEY,
  name text NOT NULL
);

CREATE TABLE time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dentist_id uuid REFERENCES dentists(id) ON DELETE CASCADE, -- NULL = whole clinic
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  reason text,
  CHECK (ends_at > starts_at)
);
CREATE INDEX time_off_range_idx ON time_off (starts_at, ends_at);

CREATE SEQUENCE patient_number_seq;
CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_number text NOT NULL UNIQUE DEFAULT ('P-' || lpad(nextval('patient_number_seq')::text, 6, '0')),
  full_name text NOT NULL,
  phone text NOT NULL,
  phone_normalized text NOT NULL,
  email text,
  preferred_contact contact_method NOT NULL DEFAULT 'phone',
  consent_at timestamptz,
  consent_version text,
  source text NOT NULL DEFAULT 'web' CHECK (source IN ('web', 'manual')),
  staff_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patients_phone_idx ON patients (phone_normalized);
CREATE INDEX patients_name_idx ON patients (lower(full_name));

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  dentist_id uuid NOT NULL REFERENCES dentists(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status appointment_status NOT NULL DEFAULT 'pending',
  patient_note text CHECK (char_length(patient_note) <= 500),
  token_hash text NOT NULL,
  cancel_requested_at timestamptz,
  cancel_reason text,
  reschedule_requested_at timestamptz,
  reschedule_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  -- The authority against double booking: no two active appointments for one dentist may overlap.
  CONSTRAINT appointments_no_overlap EXCLUDE USING gist (
    dentist_id WITH =, tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status IN ('pending', 'confirmed'))
);
CREATE INDEX appointments_starts_idx ON appointments (starts_at);
CREATE INDEX appointments_patient_idx ON appointments (patient_id);
CREATE INDEX appointments_dentist_idx ON appointments (dentist_id, starts_at);
CREATE INDEX appointments_status_idx ON appointments (status);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL,
  channel notification_channel NOT NULL,
  template text NOT NULL,
  recipient text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  status notification_status NOT NULL DEFAULT 'queued',
  attempts int NOT NULL DEFAULT 0,
  provider_message_id text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX notifications_status_idx ON notifications (status, created_at);

CREATE TABLE settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_staff_id uuid REFERENCES staff(id) ON DELETE SET NULL,
  actor_label text NOT NULL,           -- 'staff', 'patient-web', 'system'
  action text NOT NULL,
  entity text NOT NULL,
  entity_id text,
  metadata jsonb NOT NULL DEFAULT '{}', -- never put PII here
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity, entity_id);

CREATE FUNCTION audit_logs_immutable() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'audit_logs is append-only'; END $$;
CREATE TRIGGER audit_logs_no_change BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();

CREATE TABLE rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits int NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);

-- Row Level Security: enabled everywhere. anon/authenticated get NO access to any table;
-- all access goes through the server's privileged connection (never exposed to the browser).
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON %I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;
