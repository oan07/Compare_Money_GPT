-- ========================================================
-- Initial Seed Data for Aun, Management (SQLite Version)
-- Clean State: Ready for fresh user data
-- ========================================================

-- Insert Default System Configurations
INSERT OR REPLACE INTO system_configs (config_key, config_value) VALUES
('theme', 'dark'),
('groupBy', 'bank'),
('selectedSummaryMonth', '2026-10'),
('selectedCashflowMonth', 'all'),
('savingsGoal', '0');
