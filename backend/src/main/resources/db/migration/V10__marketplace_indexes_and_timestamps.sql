-- V10: Marketplace timestamps, KYC notes, phone verification flag, and composite query indexes (3NF/BCNF additive)
-- Safe on live AWS RDS MySQL 8.4 and preserves all existing rows.

ALTER TABLE users
    ADD COLUMN phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE seller_profiles
    ADD COLUMN kyc_notes VARCHAR(500) NULL,
    ADD COLUMN updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP;

-- Composite indexes for server-side filtering, sorting, and pagination without full-table scans
CREATE INDEX idx_users_role_status_created ON users (role, account_status, created_at);
CREATE INDEX idx_seller_verif_mod_created ON seller_profiles (verification_status, moderation_status, created_at);
CREATE INDEX idx_orders_status_created ON orders (status, created_at);
CREATE INDEX idx_orders_payment_status_created ON orders (payment_status, created_at);
CREATE INDEX idx_product_status_cat_price ON product (status, category, price);
