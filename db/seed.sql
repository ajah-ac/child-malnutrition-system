-- Seed data: the reference org units the app needs before anyone can sign up.
-- Signup requires a facility, and a facility belongs to a district, so a fresh
-- database needs at least one of each. Replace these with your real facilities.
USE nutricare;

INSERT INTO districts (name) VALUES
  ('Ngororero'),
  ('Mahima');

INSERT INTO facilities (name, district_id) VALUES
  ('Ngororero Health Center', 1),
  ('James and Sons', 2);
