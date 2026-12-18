-- Outbox dispatch support: 'skipped' state (preference off / no valid recipient) and retry scheduling.
ALTER TYPE notification_status ADD VALUE IF NOT EXISTS 'skipped';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS notifications_due_idx ON notifications (next_attempt_at) WHERE status = 'queued';
