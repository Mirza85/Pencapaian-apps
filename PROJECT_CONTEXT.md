# PROJECT CONTEXT — PENCAPAIAN ZYMUNO & MARKETING INTELLIGENCE

> Living reference for human owners and AI developers (**OpenAI Codex** & **Google Antigravity**) working on `Mirza85/Pencapaian-apps`.

## 1. Repository & Deployment
- **Repository:** `https://github.com/Mirza85/Pencapaian-apps` (`main` branch)
- **Production URL:** `https://pencapaian-zymuno.mirzaaliarsyad85.workers.dev/`
- **Deploy Model:** Git push to `main` triggers automatic Cloudflare Workers deployment (`wrangler.jsonc`).
- **Stack:**
  - Frontend: Vanilla JS (`frontend/`), HTML/CSS, Chart/Canvas helpers, PWA service worker (`frontend/sw.js`)
  - Backend Edge: Cloudflare Workers (`backend/worker.js`), Durable Objects (`backend/sync-clock.js` `ShopeeClock`, `backend/gemini.js` `GeminiDesk`)
  - Storage: Cloudflare Workers KV (`ZYMUNO_KV`) + Google Sheets & Google Drive via Google Apps Script (`backend/Code.gs`)
  - External Marketplace Integration: Shopee Open Platform API v2 (automated cron sync via `ShopeeClock` + chunked incremental manual sync)

## 2. Primary Spreadsheets (IDs MUST Be Preserved)
1. **Main Operational Database — `Data Zymuno Apps V2`**
   - ID: `1RgK7loAiR0biQZGFBlj0cMomj65Mkkr-GEE1DNBHFpA`
   - Never make public. Holds Data Entry sheets (`Real Time Marketplace`, `Real TIme Bersih All Kanal`, `Akuisisi`, `CRM`, `Tinjauan Produk`, `Database entitas`, `Evaluasi`, `Estimasi`, per-store ad/variant sheets) and API/app archive sheets (`Shopee API Pesanan`, `Shopee API Iklan`, `Shopee API Return`, `Manajemen Akun`).
2. **AI Knowledge Spreadsheet — `Zymuno AI Knowledge`**
   - ID: `14aOoOdW7Ut8jUmWyglC3Mt9wwm7NpWNz-kE6xsOsB_Y`
   - Linked to `Data Zymuno Apps V2` via `IMPORTRANGE` formulas and used as Knowledge in the team's Custom Gem. **Keep this exact file ID and existing tab names intact.**
   - Tabs: `KPI Bulanan`, `KPI Marketplace`, `Akuisisi dan CRM`, `Panduan`, `Pesanan API`, `Iklan API`, `Retur API`, `Aktivitas`, `Target`, `Trafik`.

## 3. Business Context & Mandatory KPI Definitions
### Products & Funnel Divisions
- **Product Variants:** `Zymuno Essential`, `Zymuno For Men`, `Zymuno For Femme`.
- **Top Funnel — Akuisisi:** Meta Ads awareness/traffic -> WhatsApp/CS (`Lead CS` -> `Closing`).
- **Middle/Bottom Funnel — Marketplace:** Shopee & Lazada (`Pengunjung Produk` -> `Keranjang` -> `Pesanan Dibuat` -> `Pesanan Siap Dikirim` -> `Omzet Dibayar` & `Retur`).
- **Bottom Funnel — CRM:** Repeat order & follow-up sales from existing customer pool.

### Non-Negotiable KPI Rules
1. **Official KPI Authority = Data Entry (`KPI Bulanan`, `KPI Marketplace`, `Akuisisi dan CRM`), NEVER Shopee Ads GMV or API raw revenue.**
2. **Marketplace:**
   - `Omzet dibayar MP` = Paid transactions from Data Entry (`Real Time Marketplace`).
   - `Omzet bersih MP = Omzet dibayar MP - Retur & refund MP (Data Entry)` **exact ONCE**.
   - **Never** subtract ads cost, platform fee, non-ad fee, operational cost, or `Retur API` from `Omzet bersih MP`. Net revenue (`omzet bersih`) != net profit.
3. **Advertising GMV (`Iklan API`):** Ad-attributed gross GMV (may include unpaid or cancelled orders). Use ONLY for ROAS (`GMV luas / biaya`), CTR, CPC, and campaign diagnostics. Never add to official company revenue.
4. **Akuisisi:** Use `Est. Omset Real` as estimated net revenue; `Estimasi retur = Omzet Akuisisi - Est. Omset Real` (note: most recent 7–10 days may show `0` return while COD orders are in transit). Confirm `Biaya Iklan (PPN 11%)` scope before calling it Meta Ads spend; shipping subsidies (`Biaya Non-Iklan / Subsidi Ongkir`) are tracked separately.
5. **CRM:** Use reported `Omzet CRM` without extra return deductions. **Never** sum `Omzet Acq + CRM` with individual Akuisisi or CRM revenue (causes double counting).
6. **Internal CAC Definition (%):** `CAC = Total marketing cost of division / Division reference revenue × 100%` (cost-to-revenue percentage, distinct from nominal cost per new customer).
7. **Traffic (`Tinjauan Produk` / `Trafik`):** Uploaded by ADV team per store/channel. `Pengunjung Produk` is daily summed visits (not cross-day unique users). Always check `Toko` & `Kanal` coverage — currently `Trafik` contains `Zymuno.id (shopee)` only, not all 5 stores.

## 4. AI Architecture Policy
- Primary AI workflow uses **private Gemini Custom Gem** + **`Zymuno AI Knowledge`** + **AI Center prompt/brief builder** (`frontend/pages/gemini.js`, `frontend/pages/ai-funnel.js`), avoiding ongoing Gemini API billing for chat.
- Do **not** re-enable the legacy direct Gemini API chat flow (`backend/gemini.js` `GeminiDesk` chat) as the primary pathway.
- Never include PII (customer names, addresses, phones), tokens, passwords, or API keys in AI prompts, knowledge sheets, or repo docs.
- Role isolation (`admin`, `member`, `reviewer`) and Asia/Jakarta (`WIB`, UTC+7) dates must always be preserved (`reviewer` only sees Sandbox Demo data).

## 5. Key Files Map
- **AI Center & Funnel Brief:** `frontend/pages/gemini.js`, `frontend/pages/ai-funnel.js`, `frontend/gemini.css`, `tests/ai-funnel.cjs`
- **Core Dashboard Data & Hybrid Storage:** `frontend/app-core.js`, `frontend/app-hybrid.js`, `frontend/app-shell.js`
- **Channel Pages:** `frontend/pages/akuisisi.js`, `frontend/pages/marketplace.js`, `frontend/pages/crm.js`, `frontend/pages/tinjauan-produk.js`
- **Shopee API & Scheduled Sync:** `frontend/pages/shopee-api.js`, `frontend/pages/shopee-api-views.js`, `frontend/pages/shopee-performance.js`, `backend/worker.js`, `backend/sync-clock.js`
- **Apps Script Backend:** `backend/Code.gs`
- **Marketing Intelligence, Analytics, Elasticity, Simulator, MMM & Activity Timeline:** `frontend/pages/intelligence.js`, `frontend/pages/analytics-stats.js`, `frontend/pages/elasticity-model.js`, `frontend/pages/budget-simulator.js`, `frontend/pages/mmm-model.js`, `frontend/pages/aktivitas.js` (KV `marketing:activities` + `marketing:activity_logs` <-> `Data Zymuno Apps V2` `'Aktivitas Marketing'` & `'Activity Log'` -> `Zymuno AI Knowledge` `'Aktivitas'`)
