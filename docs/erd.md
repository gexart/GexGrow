# GexPro Entity-Relationship Diagram (ERD)

Architecture: **100% Cloudflare Serverless Architecture**
- **Control DB (Cloudflare D1)**: Global multi-tenant identity, business directory, subscriptions, and billing.
- **Business DB (Cloudflare Durable Object SQLite)**: Dedicated per-tenant database containing all operational data, double-entry accounting, stock ledgers, and POS/restaurant state.

---

## 1. D1 Control Database (`gexpro_control`)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ MEMBERSHIPS : holds
    USERS ||--o{ ADMIN_AUDIT_LOGS : performs
    BUSINESSES ||--o{ MEMBERSHIPS : has
    BUSINESSES ||--o{ SUBSCRIPTIONS : subscribes
    BUSINESSES ||--o{ SAAS_INVOICES : billed
    BUSINESSES ||--o{ SAAS_PAYMENTS : pays
    BUSINESSES ||--o{ BUSINESS_USAGES : records
    ROLES ||--o{ MEMBERSHIPS : assigned

    USERS {
        text id PK "cuid2"
        text phone UK "E.164 +91"
        text email UK "nullable"
        text name
        text password_hash "PBKDF2 WebCrypto"
        boolean is_super_admin
        text status "ACTIVE, SUSPENDED"
        text created_at
        text updated_at
    }

    SESSIONS {
        text id PK
        text user_id FK
        text refresh_token_hash UK
        text device_name
        text ip
        text last_used_at
        text expires_at
        text revoked_at
    }

    OTP_REQUESTS {
        text id PK
        text target "phone or email"
        text channel "SMS, EMAIL"
        text purpose "LOGIN, SIGNUP, VERIFY"
        text code_hash "SHA-256 + pepper"
        integer attempts
        text expires_at
        text consumed_at
    }

    BUSINESSES {
        text id PK "cuid2 / DO name"
        text legal_name
        text trade_name
        text gstin
        text pan
        text business_type "RETAIL, RESTAURANT..."
        text state_code "2-digit GST state code"
        text address
        text pincode
        text phone
        text status "TRIAL, ACTIVE, PAST_DUE"
        text trial_ends_at
    }

    MEMBERSHIPS {
        text id PK
        text user_id FK
        text business_id FK
        text role_id FK
        text role_key "owner, admin, cashier..."
        text permissions_snapshot "JSON"
        text branch_ids "JSON"
        text pos_pin_hash "Cashier switch PIN"
        text status "ACTIVE, INVITED"
    }

    MODULES {
        text id PK
        text code UK "core_billing, retail_pos, restaurant..."
        text name
        integer price_monthly_paise
        integer price_yearly_paise
        boolean is_core
    }

    SUBSCRIPTIONS {
        text id PK
        text business_id FK
        text plan_code
        text enabled_modules "JSON array"
        text status "TRIAL, ACTIVE"
        text current_period_start
        text current_period_end
    }

    SAAS_INVOICES {
        text id PK
        text business_id FK
        text invoice_no UK "GX/SAAS/26-27/0001"
        integer subtotal_paise
        integer cgst_paise
        integer sgst_paise
        integer igst_paise
        integer total_paise
        text status "PAID, PENDING"
    }
```

---

## 2. BusinessDO SQLite Database (One Isolated DB Per Business)

```mermaid
erDiagram
    BRANCHES ||--o{ WAREHOUSES : contains
    BRANCHES ||--o{ DOCUMENT_SERIES : configures
    BRANCHES ||--o{ INVOICES : issues
    BRANCHES ||--o{ JOURNAL_ENTRIES : records
    PARTIES ||--o{ INVOICES : billed_to
    PARTIES ||--o{ PAYMENTS : transacts
    ITEMS ||--o{ VARIANTS : has
    ITEMS ||--o{ INVOICE_LINES : sold_in
    ITEMS ||--o{ STOCK_LEDGERS : tracks
    INVOICES ||--o{ INVOICE_LINES : contains
    INVOICES ||--o{ PAYMENTS : settled_by
    JOURNAL_ENTRIES ||--o{ JOURNAL_LINES : debits_credits
    ACCOUNTS ||--o{ JOURNAL_LINES : posted_to
    RESTAURANT_FLOORS ||--o{ RESTAURANT_TABLES : organizes
    RESTAURANT_ORDERS ||--o{ KOTS : dispatches

    BRANCHES {
        text id PK
        text name
        text code UK "MAIN, BR-02"
        text gstin
        text state_code "Drives CGST/SGST vs IGST"
        boolean is_default
    }

    WAREHOUSES {
        text id PK
        text branch_id FK
        text name
        boolean is_default
    }

    DOCUMENT_SERIES {
        text id PK
        text branch_id FK
        text doc_type "INVOICE, POS, KOT..."
        text prefix "e.g. GX/26-27/"
        integer next_number "Gapless sequence"
        text financial_year "26-27"
    }

    PARTIES {
        text id PK
        text type "CUSTOMER, VENDOR, BOTH"
        text name
        text company
        text phone
        text gstin
        text state_code
        integer opening_balance_paise
        integer credit_limit_paise
    }

    ITEMS {
        text id PK
        text name
        text type "GOODS, SERVICE"
        text sku
        text barcode
        text hsn_sac
        text unit_id FK
        integer sale_price_paise
        integer purchase_price_paise
        text tax_rate_id FK
        boolean price_includes_tax
        integer opening_stock_thousandths
    }

    INVOICES {
        text id PK
        text invoice_no UK "GX/26-27/0001"
        text branch_id FK
        text warehouse_id FK
        text party_id FK
        text invoice_type "REGULAR, BILL_OF_SUPPLY, EXPORT"
        text date
        integer subtotal_paise
        integer discount_paise
        integer tax_total_paise
        integer round_off_paise
        integer total_paise
        integer paid_amount_paise
        integer balance_amount_paise
        text status "PAID, PARTIALLY_PAID, UNPAID"
    }

    INVOICE_LINES {
        text id PK
        text invoice_id FK
        text item_id FK
        integer quantity_thousandths
        integer unit_price_paise
        integer tax_rate_basis_points
        integer cgst_amount_paise
        integer sgst_amount_paise
        integer igst_amount_paise
        integer line_total_paise
    }

    ACCOUNTS {
        text id PK
        text code UK "1001 Cash, 1100 Debtors, 4001 Sales..."
        text name
        text type "ASSET, LIABILITY, EQUITY, INCOME, EXPENSE"
        text subtype
        integer balance_paise
        boolean is_system
    }

    JOURNAL_ENTRIES {
        text id PK
        text entry_no UK
        text date
        text doc_type
        text doc_id
        text narration
        text branch_id FK
    }

    JOURNAL_LINES {
        text id PK
        text entry_id FK
        text account_id FK
        text party_id FK
        integer debit_paise
        integer credit_paise
    }

    STOCK_LEDGERS {
        text id PK
        text date
        text warehouse_id FK
        text item_id FK
        text doc_type
        text doc_no
        integer qty_in_thousandths
        integer qty_out_thousandths
        integer balance_qty_thousandths
    }

    RESTAURANT_TABLES {
        text id PK
        text floor_id FK
        text table_no
        integer capacity
        text status "VACANT, OCCUPIED, BILLED"
        text current_order_id
    }

    KOTS {
        text id PK
        text kot_no UK
        text order_id FK
        text branch_id FK
        text status "PRINTED, PREPARING, READY, SERVED"
    }
```

