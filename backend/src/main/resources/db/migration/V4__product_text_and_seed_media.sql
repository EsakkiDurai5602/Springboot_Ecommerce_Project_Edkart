ALTER TABLE product
    MODIFY COLUMN description TEXT NOT NULL;

ALTER TABLE product_image
    MODIFY COLUMN url VARCHAR(1000) NULL,
    MODIFY COLUMN public_id VARCHAR(1000) NULL;

UPDATE product
SET cost_price = ROUND(price * 0.80, 2)
WHERE cost_price IS NULL AND price IS NOT NULL;
