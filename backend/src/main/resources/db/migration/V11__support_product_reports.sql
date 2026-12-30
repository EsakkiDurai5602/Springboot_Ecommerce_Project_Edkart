-- V11: Support customer reporting of individual products (additive, preserves existing AWS RDS data)

ALTER TABLE account_reports
    ADD COLUMN reported_product_id BIGINT NULL,
    ADD KEY idx_reports_reported_product (reported_product_id),
    ADD CONSTRAINT fk_report_reported_product FOREIGN KEY (reported_product_id) REFERENCES product (id) ON DELETE SET NULL;
