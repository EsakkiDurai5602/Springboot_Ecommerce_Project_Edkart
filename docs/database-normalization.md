# EdKart Database Normalization & ER Diagram

All core commerce, reporting, moderation, and audit tables follow **1NF, 2NF, and 3NF** normalization using strict foreign-key relationships (no duplicated names, emails, or multi-value columns).

## ER Diagram

```mermaid
erDiagram
    users ||--o| seller_profiles : "owns"
    users ||--o{ orders : "places"
    users ||--o{ wishlist_items : "saves"
    users ||--o{ account_reports : "submits"
    users ||--o{ admin_audit_logs : "performs"
    seller_profiles ||--o{ product : "lists"
    seller_profiles ||--o{ account_reports : "reported_in"
    orders ||--o{ order_item : "contains"
    product ||--o{ order_item : "ordered_as"
    product ||--o{ product_image : "has"
    product ||--o{ product_discount : "discounted_by"
    orders ||--o{ after_sales_cases : "has"
    users {
        bigint id PK
        varchar email UK
        varchar full_name
        varchar role
        varchar account_status
        varchar moderation_reason
    }
    seller_profiles {
        bigint id PK
        bigint user_id FK
        varchar business_name
        varchar verification_status
        varchar moderation_status
        varchar moderation_reason
    }
    account_reports {
        bigint id PK
        bigint reporter_user_id FK
        bigint reported_user_id FK
        bigint reported_seller_id FK
        varchar reporter_role
        varchar target_type
        varchar reason_code
        varchar severity
        varchar status
        bigint resolved_by_user_id FK
    }
    admin_audit_logs {
        bigint id PK
        bigint actor_user_id FK
        varchar target_type
        bigint target_id
        varchar action
        varchar previous_status
        varchar new_status
        varchar reason
    }
```

## Normalization Summary
- **1NF**: All columns store atomic values; multi-image product URLs live in `product_image`, order items live in `order_item`, wishlist entries live in `wishlist_items`.
- **2NF**: Non-key attributes depend on the full primary key (`id` or composite unique constraint like `(user_id, product_id)` on `wishlist_items`).
- **3NF**: Transitive dependencies are eliminated — `account_reports` and `admin_audit_logs` reference `users(id)` and `seller_profiles(id)` via foreign keys instead of copying user/seller emails or names. Historical transaction pricing is intentionally snapshotted on `order_item`.
