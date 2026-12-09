CREATE TABLE payment_attempts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    razorpay_order_id VARCHAR(255) NOT NULL,
    razorpay_payment_id VARCHAR(255),
    order_no VARCHAR(64),
    status VARCHAR(32) NOT NULL,
    amount_paise BIGINT NOT NULL,
    items_json TEXT NOT NULL,
    failure_code VARCHAR(128),
    failure_description VARCHAR(500),
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_payment_attempt_razorpay_order UNIQUE (razorpay_order_id),
    INDEX idx_payment_attempt_user_created (user_id, created_at)
);
