# AI HANDOVER LOG — ZYMUNO MARKETING INTELLIGENCE

## 2026-12-23 · v3.1.0 · Aktivitas Marketing

Member CRUD is scoped to the original session uid. Admin handles legacy and unverified SPS rows. marketing-v2 is a separate Durable Object instance of ShopeeClock. Its serialized timeline is mirrored to KV. Never edit KV directly after initialization. AI Knowledge / Aktivitas A:N is reconciled by ID, O = ARSIP. Data Zymuno Apps V2 receives append-only Activity Log. Scheduled at minute 12 and after changes. Deploy backend/Code.gs in the existing Apps Script deployment and set ACTIVITY_SYNC_KEY from admin Aktivasi SPS. Until verified, the queue remains pending. Preserve custom Apps Script settings.

## 2026-12-23 · Zymuno Dashboard v3.0.0

Release notes live in `frontend/changelog.json`. For subsequent releases, follow the shared release checklist in `AGENTS.md`. The sidebar, dialog and account-specific KV read marker use this feed. Older dated groups summarize Git history and do not claim historical version numbers.

> Shared state tracker between **OpenAI Codex** and **Google Antigravity**. Always `git fetch` / `git pull` before editing, and update this file at the end of each completed milestone.

## 1. Current Repository Baseline
- **Last Codex Commit:** `176e33e414592f9de565ab14680df5a7f7654cb0` (*Separate paid Data Entry revenue and net after returns from Shopee advertising GMV*)
- **Current Milestone Completed:** **TAHAP 7 — Marketing Mix Modeling (Adstock, Saturation, Diminishing Returns, Cross-Channel, Optimization & Time-Series Validation)** (by Antigravity, 2026-12-21)

## 2. Roadmap Progress
- [x] **TAHAP 1 — Audit dan Penyempurnaan AI Knowledge & Custom Gem**
- [x] **TAHAP 2 — Marketing Activity Timeline**
- [x] **TAHAP 3 — Dashboard Marketing Intelligence (7 Submenus)**
- [x] **TAHAP 4 — Cross-Channel Analytics**
- [x] **TAHAP 5 — Marketing Elasticity Model**
- [x] **TAHAP 6 — Interactive Budget Simulator**
- [x] **TAHAP 7 — Marketing Mix Modeling (Adstock, Saturation, Optimization)**

## 3. TAHAP 1 Audit Findings & Changes Applied (2026-12-21)
### Live Spreadsheet `Zymuno AI Knowledge` (`14aOoOdW7Ut8jUmWyglC3Mt9wwm7NpWNz-kE6xsOsB_Y`)
1. **`KPI Marketplace` (`KPI Marketplace!A1:O2`):**
   - **Fixed year & block fragility:** Replaced hardcoded `7 + MAX(seqno) - seqno` and `DATE(2026; ...)` with dynamic Indonesian month-header parsing (`JANUARI`..`DESEMBER`, optional explicit year, and automatic year-boundary decrement when walking down from e.g. `JANUARI` 2027 -> `DESEMBER` 2026) and expanded `IMPORTRANGE` from `A1:AK1000` to `A1:AK2500`.
   - **Added missing cost columns (`M:O`):** `Biaya platform MP (Rp)`, `Biaya noniklan MP (Rp)` (populated for wide format blocks Oct 2026+), and `Total biaya MP (Rp)` (populated for all months Jul 2026+).
2. **`KPI Bulanan` (`KPI Bulanan!A1:N24`):**
   - Extended formulas from row `12` down to row `24` and expanded lookups to `$2:$2500`.
   - Added monthly `Total biaya MP (Rp)`, `Biaya iklan Akuisisi (Rp)`, `Lead CS Akuisisi`, and `Biaya pemasaran CRM (Rp)` (formatted as `#,##0` via `raw-batch` so integer counts like `Lead CS` do not render as dates).
3. **`Akuisisi dan CRM` (`Akuisisi dan CRM!A1:M2`):**
   - Expanded `IMPORTRANGE` ranges from `600` to `2500` rows (`'Akuisisi'!A1:BB2500`, `'CRM'!A1:U2500`).
   - Verified zero `"Cek tanggal"` alignment mismatches across all 142 rows (2026-08-01..2026-12-20).
   - Added columns `I:M`: `Subsidi ongkir Akuisisi (Rp)`, `Closing Akuisisi`, `Botol Akuisisi`, `Closing CRM`, `Botol CRM`.
4. **`Retur API` (`Retur API!A1:H2`):**
   - Added `T2:V` (`qty`, `refund_amount`, `order_amount`) so `Botol` and `Nilai pesanan retur (Rp)` appear alongside `Refund cair (Rp)` (previously `PENGIRIMAN_GAGAL` showed `0` because `refund_amount` is 0).
5. **`Trafik` (`Trafik!A1:L2`):**
   - Confirmed 354 rows (`2026-01-01`..`2026-12-20`), zero duplicates, store coverage currently `Zymuno.id (shopee)` only.
   - Added `Produk masuk keranjang` (`Col13`) and `Conversion rate dibuat` (`Col19`, formatted `0.00%`).
6. **`Panduan` (`Panduan!A1:C28`):**
   - Preserved live API sync timestamp formulas (`B2`, `B14:B16`) and added explicit Data Dictionary for every tab + KPI rules (`Omzet Dibayar`, `Omzet Bersih`, `Ads GMV`, `Est. Omset Real` + COD lag, `CRM` anti-double-counting, `CAC internal %`, `Trafik` store coverage).
7. **`Pesanan API` & `Iklan API`:**
   - Preserved Codex's hybrid layout (pre-2026-12-21 KV static rows above; live `=QUERY(IMPORTRANGE(...))` from `2026-12-21` onward at `Pesanan API!A10` and `Iklan API!A185`).

### Repository Updates
- `frontend/pages/gemini.js`: Expanded Custom Gem `instructions` and prompt preamble with complete KPI definitions (`Omzet dibayar`, `Omzet bersih`, `Ads GMV`, `Akuisisi Est. Omset Real` + Meta scope & COD lag, `CRM` anti-double-counting, `CAC internal %`, `Trafik` coverage & indicators) and structured executive answer rules. Updated AI Knowledge quick links.
- `frontend/pages/ai-funnel.js`: Added `produkKeranjang` & `konversiDibuat` to `trafik` brief, `cacInternalPersen` to `dataEntry` channel summaries, and clearer audit notes without breaking existing `baris` array positions.
- `backend/worker.js`: Added `pesananSendiri`, `pesananFbs`, `omzetSendiri`, `omzetFbs` to `/api/shopee/gemini` `brief` response for `orders`.
- `tests/ai-funnel.cjs`: Extended assertions for `cacInternalPersen` and `produkMasukKeranjang`; verified with `node --test tests/ai-funnel.cjs`.

## 4. TAHAP 2 Summary — Marketing Activity Timeline (2026-12-21)
- **Backend (`backend/worker.js` & `backend/Code.gs`):**
  - Added `/api/marketing/activities` (`GET`, `POST`, `DELETE`) backed by `ZYMUNO_KV` key `marketing:activities` with role isolation (`admin` read/write/delete, `member` read-only, `reviewer` Sandbox Demo only).
  - Auto-mirrors activities to `Data Zymuno Apps V2` sheet **`Aktivitas Marketing`** via Apps Script (`syncMarketingActivities` / `getMarketingActivities` in `Code.gs`).
  - Added `aktivitasMarketing` (activities overlapping `[start - 7 days, end]` matching shop scope) and `updated.activities` to `/api/shopee/gemini`.
- **Frontend (`frontend/pages/aktivitas.js`, `frontend/app-hybrid.js`, `frontend/workspace.js`, `frontend/app-shell.js`, `frontend/index.html`, `frontend/sw.js`):**
  - Added **`Aktivitas Marketing`** menu inside **Perencanaan** section with all 13 required fields (`id`, `startDate`, `endDate`, `division`, `marketplace`, `store`, `variant`, `activityType` with 13 presets + `Lainnya`, `beforeState`, `afterState`, `goal`, `notes`, `createdBy`, `timestamp`), month/division/store/keyword filters, KPI summary tiles, timeline cards, Admin CRUD + manual Sheet sync button, and **`✦ Analisis di AI Center`** shortcut.
- **AI & Spreadsheet Wiring (`frontend/pages/ai-funnel.js`, `frontend/pages/gemini.js`, `Zymuno AI Knowledge`):**
  - `Z.funnelBrief` now includes overlapping marketing activities (`report.aktivitasMarketing`); `gemini.js` loads activities into AI Center and displays `Aktivitas` update timestamp.
  - Pre-created **`Aktivitas Marketing`** in `Data Zymuno Apps V2` and connected **`Aktivitas`** (`gid=829862043`) in `Zymuno AI Knowledge` via `IMPORTRANGE`, plus added `Tab Aktivitas` to `Panduan`.

## 5. TAHAP 3 + Activity Log & Floating AI Center (2026-12-21)
- **Activity Audit Log (`backend/worker.js`, `backend/Code.gs`, `frontend/pages/aktivitas.js`):**
  - Added immutable audit log store `KV_KEYS.MARKETING_ACTIVITY_LOGS` (`marketing:activity_logs`) tracking every `CREATE`, `UPDATE`, `DELETE`, and `SYNC_SHEET` action with `actor`, `timestamp`, `activityId`, and `detail`.
  - Pre-created sheet **`Activity Log`** (`A1:K1`) in `Data Zymuno Apps V2` and added `syncMarketingActivityLogs_` / `getMarketingActivityLogs_` in `Code.gs`; `syncMarketingActivities_` atomically mirrors both `Aktivitas Marketing` and `Activity Log`.
  - Added UI table panel **Activity Log — Riwayat Input & Perubahan** on `Aktivitas Marketing`.
- **Floating Chat AI Center (`frontend/index.html`, `frontend/gemini.css`, `frontend/pages/gemini.js`, `frontend/app-shell.js`):**
  - Added fixed bottom-right hover-expanding chat FAB (`#ai-fab`) opening `Z.openAI('chat')`, visible for `admin` & `member` and hidden on logout or `reviewer` role.
- **Marketing Intelligence Dashboard (`frontend/pages/intelligence.js`, `frontend/workspace.js`, `frontend/workspace.css`):**
  - Added **`Intelligence` → `Marketing Intelligence`** page matching existing Linear/Notion theme tokens (`Essential`, `For Men`, `For Femme`, light/dark) with 7 submenus: `Executive Summary`, `Marketing Funnel`, `Cross-Channel Analysis`, `Correlation & Lag`, `Budget Simulation` (safely locked pending Tahap 5 elasticity model), `Marketing Activity`, and `AI Center` (10 management question quick-launchers).

## 6. TAHAP 4 Summary — Cross-Channel Statistical Analytics (2026-12-21)
- **Statistics Engine (`frontend/pages/analytics-stats.js`, `Z.analytics`):**
  - Exact ISO calendar pairing across missing dates (`shiftIso`, zero row-shifting).
  - **Pearson & Spearman rank correlation** (average-rank tie handling) with **Fisher z-transform 95% uncertainty intervals** (`n >= 10` preview, `reliable: n >= 28` guard).
  - **Full Lag Profile `H+0 .. H+30`** (`lagProfile`) and **Rolling Correlation** (`rollingCorrelation`, configurable 14/21/30-day calendar windows and lags).
  - **Daily (DoD %) & Weekly (WoW %) changes** with `incompleteWeek` warnings.
  - **Same-Weekday Equivalent Comparison** (`equivalentWeekdayCompare`, 7-day vs H-7 & 35–56d weekday baseline).
  - **Before vs After Activity Comparison** (`beforeAfterActivity`), strictly excluding event `[startDate..endDate]` days and flagging overlapping competing activities.
- **Dashboard UI (`frontend/pages/intelligence.js`):**
  - Upgraded `Cross-Channel Analysis` tab with DoD/WoW table, Same-Weekday table with metric picker, Before vs After Activity comparator with window selector (`3/7/14` days), and Variant breakdown (`Essential`, `For Men`, `For Femme` across Akuisisi & CRM).
  - Upgraded `Correlation & Lag` tab with 5 cross-channel variable pair selectors, peak Pearson/Spearman cards, full `H+0..H+30` table with strength bars & 95% CI, and Rolling Correlation panel.
- **Regression Tests (`tests/analytics-stats.cjs`):** Unit tests covering Pearson/Spearman tie handling, Fisher 95% CI, missing-date calendar preservation, `H+0..H+30`, rolling correlation, DoD/WoW, weekday compare, and before/after exclusion.

### TAHAP 5 — Marketing Elasticity Model (`frontend/pages/elasticity-model.js`, `tests/elasticity-model.cjs`)
- Added `frontend/pages/elasticity-model.js` (`Z.elasticity`) implementing `fitLinearRegression` (OLS with automatic minimal Ridge regularization fallback, sandwich covariance, total-elasticity SE, t-stat, 95% CI, R², Adj R²), `estimateElasticityModel` (Log-Log + 3-bucket Distributed Lag `H+0`, `H+1..3`, `H+4..7`), `collectFullDailyMaps`, and `runAllModels` across the 8 main variables (`Biaya Akuisisi`, `Lead CS`, `Pengunjung marketplace`, `Klik pencarian`, `Closing marketplace`, `Omzet marketplace`, `Omzet CRM`, `Biaya iklan marketplace`).
- Controlled confounders dynamically when variance exists: `Tren waktu`, `Day of week`, `Payday` (tgl 25–3), `Tanggal kembar`, `Ramadan & Lebaran` (2026/2027), `Promo marketplace`, `Perubahan harga`, `Gangguan stok`, and `Iklan internal MP` (toggleable in UI; Oct 2026+ period).
- Enforced validation gate (`n >= 28 && df >= 12 && se != null && adjR2 > 0`) and separated Correlation, Elasticity, and Causal interpretation cards in `frontend/pages/intelligence.js` (`elasticity` submenu; SW cache bumped to `zymuno-apps-v27`).

### TAHAP 6 — Interactive Budget Simulator (`frontend/pages/budget-simulator.js`, `tests/budget-simulator.cjs`)
- Added `frontend/pages/budget-simulator.js` (`Z.simulator`) computing validated Log-Log scenario projections (`(1 + pct/100)^e` with exact min/max 95% CI bounds) for Lead CS, Pengunjung MP, Est. Omset Real Akuisisi, Omzet Bersih MP, Omzet CRM Dilaporkan, Total Omzet Brand, Internal MER (`%` & `x`), dan Penghematan Biaya.
- Enforced strict lock gate: any outcome whose Tahap 5 model fails validation (`n >= 28`, `df >= 12`, `Adj R² > 0`) or baseline is missing stays locked with its reason; Total Brand Revenue & MER require all 3 brand revenue models to be validated under `Semua Varian`, otherwise showing a locked notice + `partialRevenue` on validated components only.
- Upgraded `Budget Simulation` submenu in `frontend/pages/intelligence.js` with preset buttons (`-50%, -30%, -20%, -10%, 0%, +10%, +20%, +30%, +50%`), smooth slider, channel switch (`Akuisisi Full Funnel` vs `Biaya Iklan MP`), interactive Sensitivity Matrix, and `✦ Tanya Custom Gem tentang Skenario Ini` prompt builder (`sw.js` bumped to `zymuno-apps-v28`).

### TAHAP 7 — Marketing Mix Modeling (`frontend/pages/mmm-model.js`, `tests/mmm-model.cjs`)
- Added `frontend/pages/mmm-model.js` (`Z.mmm`) implementing normalized warm-start `geometricAdstock`, Hill diminishing-returns saturation (`hillResponse`, `hillMarginalDerivative`), non-negative channel Ridge OLS (`fitChannelMMM`), chronological train/holdout time-series validation (min `60` days & `14+` holdout days, rejecting models where `OOS R² <= 0` or channel signal is flat), cross-channel halo fits (`Total Brand`, `Marketplace`, `CRM`), and bounded marginal-ROAS `optimizeBudget` (`[0.5x .. 1.8x]`).
- Added **`Marketing Mix (MMM)`** submenu in `frontend/pages/intelligence.js` with 3-channel vs 2-channel toggle (`Iklan MP Okt 2026+`), OOS Time-Series Validation cards, Incrementality decomposition bar & table (θ, half-life, saturasi %, Avg ROAS, Marginal ROAS), Diminishing Returns table (`0.5x..1.8x`), Cross-Channel Effects table, interactive Budget Optimization panel (`-30%..+30%`), and Custom Gem handoff (`sw.js` bumped to `zymuno-apps-v29`).

## 7. Known Constraints & Caveats for Next Developer (Post-TAHAP 7 Maintenance)
- `Trafik` (`Tinjauan Produk`) currently only has uploads for `Zymuno.id (shopee)`. Any cross-channel model in TAHAP 4–6 must enforce store-scope checks and avoid extrapolating `Zymuno.id` traffic to all 5 stores.
- `Pesanan API` history starts `2026-12-13` for `Zymuno Official Store` and `2026-12-21` for `Zymuno Fit` / `Zymuno Nusantara`. Shop name `Zymuno Official Store` in Shopee raw rows contains invisible Unicode directional whitespace (`\u200f`/`\u200e`), so store matching should normalize/trim invisible characters when joining across sources.
- `Akuisisi` sheet starts July 2026, while `CRM` starts `2026-08-01`; `Akuisisi dan CRM` filters `>= 2026-08-01` for aligned comparison.
- Last 7–10 days of `Akuisisi` `Estimasi retur` can be `0` until COD deliveries settle.
- `Aktivitas` & `Target` tabs in `Zymuno AI Knowledge` are ready with headers but currently empty (`0` data rows) — **TAHAP 2** will populate and wire `Aktivitas` into dashboard CRUD + AI Knowledge sync.
