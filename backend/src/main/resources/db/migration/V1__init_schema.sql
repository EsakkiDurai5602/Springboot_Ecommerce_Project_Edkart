CREATE TABLE IF NOT EXISTS users (
    id BIGINT NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL,
    email_verified BOOLEAN NULL DEFAULT TRUE,
    phone VARCHAR(64) NULL,
    street VARCHAR(500) NULL,
    city VARCHAR(120) NULL,
    state VARCHAR(120) NULL,
    pincode VARCHAR(32) NULL,
    created_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_users_email (email),
    KEY idx_users_role (role)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS seller_profiles (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    business_name VARCHAR(255) NOT NULL,
    business_description TEXT NULL,
    business_email VARCHAR(255) NULL,
    business_phone VARCHAR(64) NULL,
    business_address VARCHAR(500) NULL,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'VERIFIED',
    created_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_seller_user (user_id),
    KEY idx_seller_business_name (business_name),
    CONSTRAINT fk_seller_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(255) NOT NULL,
    price DOUBLE NOT NULL,
    seller VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(120) NULL,
    stock INT NOT NULL,
    seller_id BIGINT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at DATETIME NULL,
    updated_at DATETIME NULL,
    rating DOUBLE NULL DEFAULT 0.0,
    num_of_reviews INT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_product_category (category),
    KEY idx_product_status (status),
    KEY idx_product_price (price),
    KEY idx_product_seller_id (seller_id),
    CONSTRAINT fk_product_seller FOREIGN KEY (seller_id) REFERENCES seller_profiles (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_image (
    id BIGINT NOT NULL AUTO_INCREMENT,
    public_id VARCHAR(1000) NULL,
    url VARCHAR(1000) NULL,
    product_id BIGINT NULL,
    PRIMARY KEY (id),
    KEY idx_product_image_product (product_id),
    CONSTRAINT fk_product_image_product FOREIGN KEY (product_id) REFERENCES product (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_review (
    id BIGINT NOT NULL AUTO_INCREMENT,
    rating DOUBLE NULL,
    comment VARCHAR(1000) NULL,
    product_id BIGINT NULL,
    PRIMARY KEY (id),
    KEY idx_product_review_product (product_id),
    CONSTRAINT fk_product_review_product FOREIGN KEY (product_id) REFERENCES product (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS carts (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    created_at DATETIME NULL,
    updated_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_carts_user (user_id),
    CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cart_items (
    id BIGINT NOT NULL AUTO_INCREMENT,
    cart_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    unit_price DOUBLE NOT NULL,
    added_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_cart_items_cart (cart_id),
    KEY idx_cart_items_product (product_id),
    CONSTRAINT fk_cart_items_cart FOREIGN KEY (cart_id) REFERENCES carts (id) ON DELETE CASCADE,
    CONSTRAINT fk_cart_items_product FOREIGN KEY (product_id) REFERENCES product (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NULL,
    total_item_amount DOUBLE NULL DEFAULT 0.0,
    tax DOUBLE NULL DEFAULT 0.0,
    shipping_fee DOUBLE NULL DEFAULT 0.0,
    discount DOUBLE NULL DEFAULT 0.0,
    total_amount DOUBLE NULL DEFAULT 0.0,
    status VARCHAR(32) NULL DEFAULT 'PROCESSING',
    order_no VARCHAR(64) NULL,
    customer_name VARCHAR(255) NULL,
    customer_email VARCHAR(255) NULL,
    customer_phone VARCHAR(64) NULL,
    shipping_address TEXT NULL,
    payment_method VARCHAR(64) NULL DEFAULT 'Online Payment',
    payment_status VARCHAR(32) NULL DEFAULT 'PAID',
    razorpay_order_id VARCHAR(255) NULL,
    razorpay_payment_id VARCHAR(255) NULL,
    created_at DATETIME NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_orders_order_no (order_no),
    KEY idx_orders_user_created (user_id, created_at),
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_item (
    id BIGINT NOT NULL AUTO_INCREMENT,
    name VARCHAR(255) NULL,
    quantity INT NULL,
    image VARCHAR(1000) NULL,
    price DOUBLE NULL,
    product_id BIGINT NULL,
    order_id BIGINT NULL,
    PRIMARY KEY (id),
    KEY idx_order_item_order (order_id),
    KEY idx_order_item_product (product_id),
    CONSTRAINT fk_order_item_order FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    CONSTRAINT fk_order_item_product FOREIGN KEY (product_id) REFERENCES product (id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS delivery_addresses (
    id BIGINT NOT NULL AUTO_INCREMENT,
    user_id BIGINT NOT NULL,
    label VARCHAR(32) NOT NULL DEFAULT 'Home',
    full_name VARCHAR(255) NOT NULL,
    phone VARCHAR(32) NOT NULL,
    street VARCHAR(500) NOT NULL,
    landmark VARCHAR(255) NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    pincode VARCHAR(20) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NULL,
    updated_at DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_addr_user_id (user_id),
    CONSTRAINT fk_addr_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS email_otps (
    id BIGINT NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    purpose VARCHAR(32) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    used BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_email_purpose (email, purpose)
) ENGINE=InnoDB;
