-- Add child name fields to children table
-- These fields are for use in the care interface only.
-- They MUST NOT appear in: CSV/Excel/PDF exports, AI service calls, or surveillance dashboards.

USE nutricare;

ALTER TABLE children
  ADD COLUMN first_name VARCHAR(80) NULL AFTER case_id,
  ADD COLUMN last_name  VARCHAR(80) NULL AFTER first_name;

-- Optional: simple index for searching by first_name on the queue/case list
CREATE INDEX idx_children_first_name ON children(first_name);
