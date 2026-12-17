-- V6: Rich product catalogue fields, selective cart support, seller discounts, and platform coupons

ALTER TABLE product
    ADD COLUMN brand VARCHAR(120) NULL,
    ADD COLUMN subcategory VARCHAR(120) NULL,
    ADD COLUMN specifications TEXT NULL;

CREATE INDEX idx_product_brand ON product (brand);
CREATE INDEX idx_product_subcategory ON product (subcategory);

ALTER TABLE cart_items
    ADD COLUMN selected BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS product_discounts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    seller_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    name VARCHAR(180) NOT NULL,
    discount_type VARCHAR(24) NOT NULL,
    discount_value DOUBLE NOT NULL,
    start_date DATETIME NOT NULL,
    end_date DATETIME NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_discount_product_active (product_id, active, start_date, end_date),
    KEY idx_discount_seller (seller_id),
    CONSTRAINT fk_discount_seller FOREIGN KEY (seller_id) REFERENCES seller_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_discount_product FOREIGN KEY (product_id) REFERENCES product (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS coupons (
    id BIGINT NOT NULL AUTO_INCREMENT,
    code VARCHAR(64) NOT NULL,
    description VARCHAR(255) NULL,
    discount_type VARCHAR(24) NOT NULL,
    discount_value DOUBLE NOT NULL,
    min_order_amount DOUBLE NOT NULL DEFAULT 0.0,
    max_discount_amount DOUBLE NULL,
    start_date DATETIME NOT NULL,
    end_date DATETIME NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    usage_limit INT NULL,
    usage_count INT NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_coupons_code (code),
    KEY idx_coupons_active_dates (active, start_date, end_date)
) ENGINE=InnoDB;

INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, start_date, end_date, active, usage_limit, usage_count, created_at, updated_at)
SELECT 'EDKART10', '10% Instant Discount on Tech & Lifestyle', 'PERCENTAGE', 10.0, 0.0, NULL, NOW() - INTERVAL 1 DAY, NOW() + INTERVAL 5 YEAR, TRUE, NULL, 0, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM coupons WHERE code = 'EDKART10');

INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, start_date, end_date, active, usage_limit, usage_count, created_at, updated_at)
SELECT 'SUPER20', '20% Mega Festive Discount', 'PERCENTAGE', 20.0, 0.0, NULL, NOW() - INTERVAL 1 DAY, NOW() + INTERVAL 5 YEAR, TRUE, NULL, 0, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM coupons WHERE code = 'SUPER20');
