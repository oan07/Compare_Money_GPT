-- Run once on an existing database. Fresh installs use security.sql.
ALTER TABLE investments ADD COLUMN entered_profit DECIMAL(18,2) NULL AFTER cost;
