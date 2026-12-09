ALTER TABLE product
    ADD COLUMN cost_price DECIMAL(12, 2) NULL;

ALTER TABLE order_item
    ADD COLUMN cost_price DECIMAL(12, 2) NULL,
    ADD COLUMN line_total DECIMAL(12, 2) NULL,
    ADD COLUMN fulfillment_status VARCHAR(32) NOT NULL DEFAULT 'PROCESSING',
    ADD COLUMN delivered_at DATETIME NULL,
    ADD COLUMN payment_collected BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN cancelled_quantity INT NOT NULL DEFAULT 0,
    ADD COLUMN returned_quantity INT NOT NULL DEFAULT 0;

UPDATE order_item oi
JOIN orders o ON o.id = oi.order_id
SET oi.fulfillment_status = UPPER(o.status),
    oi.delivered_at = CASE WHEN UPPER(o.status) = 'DELIVERED' THEN o.created_at ELSE NULL END,
    oi.cancelled_quantity = CASE WHEN UPPER(o.status) = 'CANCELLED' THEN oi.quantity ELSE 0 END,
    oi.payment_collected = CASE
        WHEN UPPER(o.payment_status) = 'PAID' THEN TRUE
        WHEN UPPER(o.payment_method) LIKE '%COD%' AND UPPER(o.status) = 'DELIVERED' THEN TRUE
        ELSE FALSE
    END,
    oi.line_total = CASE
        WHEN o.total_item_amount > 0
            THEN ROUND(o.total_amount * oi.price * oi.quantity / o.total_item_amount, 2)
        ELSE 0
    END;

UPDATE order_item oi
JOIN product p ON p.id = oi.product_id
SET oi.cost_price = p.cost_price
WHERE p.cost_price IS NOT NULL;

UPDATE orders
SET payment_status = 'PAID'
WHERE UPPER(payment_method) LIKE '%COD%'
  AND UPPER(status) = 'DELIVERED'
  AND UPPER(payment_status) = 'PENDING';

CREATE TABLE after_sales_cases (
    id BIGINT NOT NULL AUTO_INCREMENT,
    order_id BIGINT NOT NULL,
    customer_user_id BIGINT NOT NULL,
    seller_id BIGINT NOT NULL,
    case_type VARCHAR(24) NOT NULL,
    status VARCHAR(32) NOT NULL,
    reason_code VARCHAR(64) NOT NULL,
    customer_note TEXT NULL,
    seller_note TEXT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_after_sales_customer_created (customer_user_id, created_at),
    KEY idx_after_sales_seller_status (seller_id, status),
    KEY idx_after_sales_order (order_id),
    CONSTRAINT fk_after_sales_order FOREIGN KEY (order_id) REFERENCES orders (id),
    CONSTRAINT fk_after_sales_customer FOREIGN KEY (customer_user_id) REFERENCES users (id),
    CONSTRAINT fk_after_sales_seller FOREIGN KEY (seller_id) REFERENCES seller_profiles (id)
) ENGINE=InnoDB;

CREATE TABLE after_sales_case_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    after_sales_case_id BIGINT NOT NULL,
    order_item_id BIGINT NOT NULL,
    quantity INT NOT NULL,
    restocked BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (id),
    KEY idx_after_sales_item_order_item (order_item_id),
    CONSTRAINT fk_after_sales_item_case FOREIGN KEY (after_sales_case_id) REFERENCES after_sales_cases (id),
    CONSTRAINT fk_after_sales_item_order_item FOREIGN KEY (order_item_id) REFERENCES order_item (id)
) ENGINE=InnoDB;

CREATE TABLE refunds (
    id BIGINT NOT NULL AUTO_INCREMENT,
    after_sales_case_id BIGINT NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    payment_method VARCHAR(32) NOT NULL,
    status VARCHAR(32) NOT NULL,
    provider_refund_id VARCHAR(128) NULL,
    external_reference VARCHAR(128) NULL,
    failure_reason VARCHAR(512) NULL,
    acknowledged_at DATETIME NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    completed_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_refunds_case (after_sales_case_id),
    UNIQUE KEY uk_refunds_provider_id (provider_refund_id),
    CONSTRAINT fk_refunds_case FOREIGN KEY (after_sales_case_id) REFERENCES after_sales_cases (id)
) ENGINE=InnoDB;

CREATE TABLE after_sales_events (
    id BIGINT NOT NULL AUTO_INCREMENT,
    after_sales_case_id BIGINT NOT NULL,
    actor_user_id BIGINT NULL,
    action VARCHAR(48) NOT NULL,
    previous_status VARCHAR(32) NULL,
    new_status VARCHAR(32) NULL,
    note VARCHAR(512) NULL,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_after_sales_events_case_created (after_sales_case_id, created_at),
    CONSTRAINT fk_after_sales_event_case FOREIGN KEY (after_sales_case_id) REFERENCES after_sales_cases (id),
    CONSTRAINT fk_after_sales_event_actor FOREIGN KEY (actor_user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE refund_webhook_events (
    id BIGINT NOT NULL AUTO_INCREMENT,
    provider_event_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    processed_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_refund_webhook_provider_event (provider_event_id)
) ENGINE=InnoDB;
