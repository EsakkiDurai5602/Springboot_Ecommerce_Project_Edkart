-- V9: Timed suspension expiry and official warning counters (no reporter identity exposed)

ALTER TABLE users
    ADD COLUMN suspended_until DATETIME NULL,
    ADD COLUMN warning_count INT NOT NULL DEFAULT 0;

ALTER TABLE seller_profiles
    ADD COLUMN suspended_until DATETIME NULL,
    ADD COLUMN warning_count INT NOT NULL DEFAULT 0;
