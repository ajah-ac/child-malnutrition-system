-- USSD add-on: field intake over feature phones via a USSD gateway (e.g. Africa's Talking).
-- The gateway identifies the caller only by MSISDN, so we map that phone number to an
-- existing user (a triage_clerk or health_worker) to attribute the case to their facility.
USE nutricare;

-- Phone number in E.164 form, e.g. +250788123456. NULL for users who never use USSD.
ALTER TABLE users
  ADD COLUMN phone VARCHAR(20) NULL UNIQUE AFTER email;

-- Example: link an existing field user to their handset so USSD intake works.
-- UPDATE users SET phone = '+250788123456' WHERE email = 'clerk@example.com';
