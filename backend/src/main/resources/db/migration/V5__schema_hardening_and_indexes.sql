-- Align V3 DECIMAL columns to DOUBLE so Hibernate ddl-auto=validate matches Java Double mappings
ALTER TABLE product
    MODIFY COLUMN cost_price DOUBLE NULL;

ALTER TABLE order_item
    MODIFY COLUMN cost_price DOUBLE NULL,
    MODIFY COLUMN line_total DOUBLE NULL;

ALTER TABLE refunds
    MODIFY COLUMN amount DOUBLE NOT NULL;

-- Track review author for authorization checks on DELETE
ALTER TABLE product_review
    ADD COLUMN user_id BIGINT NULL,
    ADD COLUMN created_at DATETIME NULL,
    ADD KEY idx_product_review_user (user_id),
    ADD CONSTRAINT fk_product_review_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;

-- Track applied coupon code on orders
ALTER TABLE orders
    ADD COLUMN coupon_code VARCHAR(64) NULL;

-- Additional query performance indexes
CREATE INDEX idx_payment_attempts_order_no ON payment_attempts (order_no);
CREATE INDEX idx_product_name ON product (name);
