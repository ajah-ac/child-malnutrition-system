-- Case outcome / recovery tracking.
-- Expands assessments.case_status from the unused {new, in_treatment, discharged}
-- set to the full IMAM programme exit outcomes, so a case can be closed with a
-- recorded result (recovered, referred, defaulted, died, non-recovered).
--
-- Open states (case still active):  new, in_treatment
-- Exit outcomes (case closed):      recovered, referred, defaulted, non_recovered, died
--
-- Note: no rows currently hold 'discharged' (nothing ever wrote it), so dropping
-- that value from the enum is safe.

USE nutricare;

ALTER TABLE assessments
  MODIFY COLUMN case_status
    ENUM('new','in_treatment','recovered','referred','defaulted','non_recovered','died')
    NOT NULL DEFAULT 'new';
