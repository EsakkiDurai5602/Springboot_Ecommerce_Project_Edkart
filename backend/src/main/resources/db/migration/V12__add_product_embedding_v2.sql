-- V12: Additive, zero-downtime versioned vector schema for Gemini Embedding API (768 dims).
-- Leaves all existing columns untouched so BLUE stays valid (`ddl-auto=validate`) during rollout.

ALTER TABLE product
    ADD COLUMN embedding_v2 TEXT NULL,
    ADD COLUMN embedding_v2_model VARCHAR(100) NULL,
    ADD COLUMN embedding_v2_dims INT NULL,
    ADD COLUMN embedding_v2_updated_at DATETIME(6) NULL;
