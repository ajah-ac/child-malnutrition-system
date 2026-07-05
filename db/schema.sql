CREATE DATABASE IF NOT EXISTS nutricare;
USE nutricare;

-- Districts (for the district-level supervisor + admin scoping)
CREATE TABLE districts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE
);

-- Facilities belong to a district
CREATE TABLE facilities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  district_id INT NOT NULL,
  FOREIGN KEY (district_id) REFERENCES districts(id)
);

-- Users with role-based access
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('triage_clerk','health_worker','supervisor','admin') NOT NULL,
  district_id INT NULL,          -- set for supervisor, health_worker, triage_clerk
  facility_id INT NULL,          -- set for health_worker, triage_clerk
  status ENUM('pending','active','rejected','deactivated') NOT NULL DEFAULT 'pending',
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by INT NULL,          -- supervisor/admin who approved
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (district_id) REFERENCES districts(id),
  FOREIGN KEY (facility_id) REFERENCES facilities(id),
  FOREIGN KEY (approved_by) REFERENCES users(id)
);

-- Children (one row per child; case identity)
CREATE TABLE children (
  case_id VARCHAR(40) PRIMARY KEY,   -- e.g. 2026-NGR-0118
  age_months INT NOT NULL,
  sex ENUM('male','female') NOT NULL,
  facility_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (facility_id) REFERENCES facilities(id)
);

-- Risk predictions (from FastAPI model, Layer 3). Stored, governs queue order.
CREATE TABLE risk_predictions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  case_id VARCHAR(40) NOT NULL,
  risk_score DECIMAL(4,3) NOT NULL,         -- 0.000 to 1.000
  priority_level ENUM('high','medium','low') NOT NULL,
  model_version VARCHAR(40) NULL,
  predicted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (case_id) REFERENCES children(case_id)
);

-- Assessments (measurements + classification, Layer 2)
CREATE TABLE assessments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  case_id VARCHAR(40) NOT NULL,
  weight DECIMAL(4,1) NOT NULL,             -- kg
  height DECIMAL(4,1) NOT NULL,             -- cm
  muac INT NULL,                            -- mm
  oedema BOOLEAN NOT NULL DEFAULT FALSE,
  whz DECIMAL(4,2) NULL,
  haz DECIMAL(4,2) NULL,
  waz DECIMAL(4,2) NULL,
  classification ENUM('SAM','MAM','Mild','Normal','Overweight') NULL,
  assessed_by INT NOT NULL,
  assessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  follow_up_date DATE NULL,
  -- Open states: new, in_treatment. Exit outcomes (IMAM): recovered, referred,
  -- defaulted, non_recovered, died. See db/migration_case_outcomes.sql.
  case_status ENUM('new','in_treatment','recovered','referred','defaulted','non_recovered','died') NOT NULL DEFAULT 'new',
  FOREIGN KEY (case_id) REFERENCES children(case_id),
  FOREIGN KEY (assessed_by) REFERENCES users(id)
);

-- Recommendations (from Claude or fallback, Layer 4). Cached per assessment.
CREATE TABLE recommendations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  assessment_id INT NOT NULL UNIQUE,
  immediate_action TEXT,
  therapeutic_feeding TEXT,
  followup_guidance TEXT,
  referral TEXT,
  source ENUM('LLM','fallback') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (assessment_id) REFERENCES assessments(id)
);