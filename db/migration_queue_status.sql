-- Triage queue state on risk predictions.
-- A prediction starts 'waiting'; it becomes 'assessed' once the child is measured,
-- 'left' if they leave before assessment, or 'expired' past the TTL window. The
-- triage queue and the USSD flows read/write this column.
--
-- NOTE: existing databases already have this column; this file exists so a fresh
-- setup (schema.sql + migrations) matches. Running it on an existing DB will error
-- with "Duplicate column" — that's expected, just skip it there.
USE nutricare;

ALTER TABLE risk_predictions
  ADD COLUMN queue_status ENUM('waiting','assessed','left','expired')
  NOT NULL DEFAULT 'waiting' AFTER priority_level;
