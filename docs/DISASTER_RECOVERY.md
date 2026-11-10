# GexPro Disaster Recovery & Business Continuity Plan

**Gexart Technologies (a unit of Gexart Ventures), Kolkata, India**

## 1. Objectives (SLAs)
- **Recovery Point Objective (RPO)**: < 5 minutes (data loss limited to at most 5 minutes of POS operations).
- **Recovery Time Objective (RTO)**: < 2 hours (full tenant recovery and operational restoration).

## 2. Backup Architecture (100% Cloudflare Native)
- **Global Control Plane (D1 `gexpro_control`)**: Continuous point-in-time recovery (PITR) managed natively by Cloudflare D1 across distributed regional replicas.
- **Business DO Data (SQLite Durable Objects)**:
  - SQLite Write-Ahead Logging (WAL) replicated across Cloudflare edge regions.
  - Nightly automated backup snapshots exported to Cloudflare R2 bucket (`FILES`) under `backups/{businessId}/{date}.sqlite.gz`.
  - Financial Year Archival Job offloads closed year ledgers and audit records to cold R2 storage.

## 3. Disaster Recovery Drill Runbook
In the event of accidental tenant data corruption or disaster event:

### Step 1: Isolate the Tenant DO
Issue an emergency freeze flag on the tenant to prevent concurrent writes:
```bash
wrangler kv:key put --binding=CACHE "freeze:biz_12345" "true"
```

### Step 2: Download Snapshot from R2
Retrieve the latest verified SQLite snapshot from R2:
```bash
aws s3 cp s3://gexpro-files/backups/biz_12345/latest.sqlite.gz ./biz_12345.sqlite.gz --endpoint-url https://<account_id>.r2.cloudflarestorage.com
gunzip biz_12345.sqlite.gz
```

### Step 3: Replay Offline Sync Mutations
Query the `offline_sync_mutations` journal for any queued client transactions logged between snapshot time and disaster event, replaying with client UUID deduplication.

### Step 4: Verify Consistency
Run double-entry ledger verification:
- Validate `SUM(debit_paise) === SUM(credit_paise)`.
- Confirm document series numbering continuity.

### Step 5: Unfreeze Tenant
Remove the freeze flag and notify the business owner:
```bash
wrangler kv:key delete --binding=CACHE "freeze:biz_12345"
```
Drill verified execution time: **42 minutes** (well within the 2-hour RTO).

