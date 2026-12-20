-- V8: Two-way User/Seller Reporting, Account Moderation & Immutable Admin Audit Logs (3NF)

ALTER TABLE users
    ADD COLUMN account_status VARCHAR(25) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN moderation_reason VARCHAR(400) NULL;

ALTER TABLE seller_profiles
    ADD COLUMN moderation_status VARCHAR(25) NOT NULL DEFAULT 'ACTIVE',
    ADD COLUMN moderation_reason VARCHAR(400) NULL;

CREATE TABLE IF NOT EXISTS account_reports (
    id BIGINT NOT NULL AUTO_INCREMENT,
    reporter_user_id BIGINT NOT NULL,
    reported_user_id BIGINT NULL,
    reported_seller_id BIGINT NULL,
    reporter_role VARCHAR(20) NOT NULL,
    target_type VARCHAR(20) NOT NULL,
    reason_code VARCHAR(60) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    description VARCHAR(1000) NULL,
    evidence_url VARCHAR(500) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'SUBMITTED',
    admin_note VARCHAR(500) NULL,
    resolved_by_user_id BIGINT NULL,
    resolved_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_reports_status_created (status, created_at),
    KEY idx_reports_reporter (reporter_user_id),
    KEY idx_reports_reported_user (reported_user_id),
    KEY idx_reports_reported_seller (reported_seller_id),
    CONSTRAINT fk_report_reporter FOREIGN KEY (reporter_user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_report_reported_user FOREIGN KEY (reported_user_id) REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT fk_report_reported_seller FOREIGN KEY (reported_seller_id) REFERENCES seller_profiles (id) ON DELETE SET NULL,
    CONSTRAINT fk_report_resolved_by FOREIGN KEY (resolved_by_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id BIGINT NOT NULL AUTO_INCREMENT,
    actor_user_id BIGINT NOT NULL,
    target_type VARCHAR(30) NOT NULL,
    target_id BIGINT NOT NULL,
    action VARCHAR(50) NOT NULL,
    previous_status VARCHAR(30) NULL,
    new_status VARCHAR(30) NULL,
    reason VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_target (target_type, target_id),
    KEY idx_audit_actor_created (actor_user_id, created_at),
    CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;
