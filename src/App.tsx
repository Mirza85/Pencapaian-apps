import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Store,
  BarChart3,
  Eye,
  Package,
  Megaphone,
  HeartHandshake,
  Sparkles,
  GitCompare,
  FileSpreadsheet,
  Menu,
  X,
  UserCheck,
  Calendar,
  RefreshCw,
  Moon,
  Sun,
} from 'lucide-react';
import rawDataset from './data/zymunoData.json';
import type {
  DataBasis,
  EvaluasiRecord,
  PageKey,
  TinjauanProdukRecord,
  TinjauanUploadLog,
  ZymunoDataset,
} from './types/zymuno';
import { ALL_MONTHS_2026, formatMonthLabel } from './utils/formatters';
import {
  DEFAULT_SPREADSHEET_ID,
  syncFromGoogleSpreadsheet,
} from './utils/xlsxImporter';
import { mergeTinjauanRecords } from './utils/tinjauanImporter';
import {
  fetchEvaluationsAppsScript,
  fetchTinjauanProdukAppsScript,
  saveEvaluationAppsScript,
  updateEvaluationStatusAppsScript,
} from './utils/appsScriptClient';
import { OverviewView } from './views/OverviewView';
import { MarketplaceView } from './views/MarketplaceView';
import { IklanView } from './views/IklanView';
import { TinjauanProdukView } from './views/TinjauanProdukView';
import { VarianView } from './views/VarianView';
import { AkuisisiView } from './views/AkuisisiView';
import { CrmView } from './views/CrmView';
import { EstimasiView } from './views/EstimasiView';
import { EvaluasiView } from './views/EvaluasiView';
import { SpreadsheetSyncModal } from './components/SpreadsheetSyncModal';

const BUILTIN_DATASET = rawDataset as unknown as ZymunoDataset;
const STORAGE_EVAL_KEY = 'zymuno_evaluasi_logs_v1';
const STORAGE_DATA_KEY = 'zymuno_custom_dataset_v2';
const STORAGE_USER_KEY = 'zymuno_active_user_v1';
const STORAGE_SHEET_ID_KEY = 'zymuno_sheet_id_v2';
const STORAGE_AUTOSYNC_KEY = 'zymuno_autosync_v2';
const STORAGE_APPS_SCRIPT_URL_KEY = 'zymuno_apps_script_url_v1';
const STORAGE_APPS_SCRIPT_KEY = 'zymuno_apps_script_key_v1';
const STORAGE_TINJAUAN_KEY = 'zymuno_tinjauan_produk_v1';
const STORAGE_TINJAUAN_LOGS_KEY = 'zymuno_tinjauan_logs_v1';
const STORAGE_DARK_MODE_KEY = 'zymuno_dark_mode_v1';

const NAV_ITEMS: { id: PageKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'marketplace', label: 'Marketplace', icon: Store },
  { id: 'iklan', label: 'Iklan', icon: BarChart3 },
  { id: 'tinjauan', label: 'Tinjauan Produk', icon: Eye },
  { id: 'varian', label: 'Data Varian', icon: Package },
  { id: 'akuisisi', label: 'Akuisisi', icon: Megaphone },
  { id: 'crm', label: 'CRM', icon: HeartHandshake },
  { id: 'estimasi', label: 'Estimasi', icon: Sparkles },
  { id: 'evaluasi', label: 'Evaluasi', icon: GitCompare },
];

export function App() {
  const [page, setPage] = useState<PageKey>('overview');
  const [month, setMonth] = useState<string>(BUILTIN_DATASET.metadata.currentMonth || '2026-12');
  const [basis, setBasis] = useState<DataBasis>('bersih');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncStatusText, setSyncStatusText] = useState<string>('Sheets V2');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_DARK_MODE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [appsScriptUrl, setAppsScriptUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_APPS_SCRIPT_URL_KEY) || '';
    } catch {
      return '';
    }
  });

  const [appsScriptApiKey, setAppsScriptApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_APPS_SCRIPT_KEY) || '';
    } catch {
      return '';
    }
  });

  const [tinjauanRecords, setTinjauanRecords] = useState<TinjauanProdukRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TINJAUAN_KEY);
      if (saved) return JSON.parse(saved) as TinjauanProdukRecord[];
    } catch {
      // ignore
    }
    return BUILTIN_DATASET.tinjauanProdukDaily || [];
  });

  const [tinjauanLogs, setTinjauanLogs] = useState<TinjauanUploadLog[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TINJAUAN_LOGS_KEY);
      if (saved) return JSON.parse(saved) as TinjauanUploadLog[];
    } catch {
      // ignore
    }
    return [];
  });

  const [spreadsheetId, setSpreadsheetId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SHEET_ID_KEY) || DEFAULT_SPREADSHEET_ID;
    } catch {
      return DEFAULT_SPREADSHEET_ID;
    }
  });

  const [autoSync, setAutoSync] = useState<boolean>(() => {
    try {
      const val = localStorage.getItem(STORAGE_AUTOSYNC_KEY);
      return val === null ? true : val === 'true';
    } catch {
      return true;
    }
  });

  const [dataset, setDataset] = useState<ZymunoDataset>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DATA_KEY);
      if (saved) return JSON.parse(saved) as ZymunoDataset;
    } catch {
      // ignore invalid storage
    }
    return BUILTIN_DATASET;
  });

  const [evaluasiList, setEvaluasiList] = useState<EvaluasiRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_EVAL_KEY);
      if (saved) return JSON.parse(saved) as EvaluasiRecord[];
    } catch {
      // ignore
    }
    return BUILTIN_DATASET.evaluasiInitial;
  });

  const [activeUser, setActiveUser] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_USER_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return BUILTIN_DATASET.users[0]?.name || 'Team Zymuno';
  });

  const handleUpdateDataset = useCallback((next: ZymunoDataset) => {
    setDataset(next);
    // Merge any new sheet evaluations that aren't already in local evaluasiList
    if (next.evaluasiInitial?.length) {
      setEvaluasiList((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const incoming = next.evaluasiInitial.filter((e) => !existingIds.has(e.id));
        return incoming.length ? [...prev, ...incoming] : prev;
      });
    }
    // Merge any Tinjauan Produk rows parsed from sheet
    if (next.tinjauanProdukDaily?.length) {
      setTinjauanRecords((prev) =>
        mergeTinjauanRecords(prev, next.tinjauanProdukDaily || [])
      );
    }
    try {
      localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(next));
    } catch {
      // keep in memory if storage quota exceeded
    }
  }, []);

  const syncAppsScriptRemote = useCallback(async () => {
    const url = appsScriptUrl.trim();
    if (!url) return;
    const [remoteEv, remoteTp] = await Promise.all([
      fetchEvaluationsAppsScript(url, appsScriptApiKey).catch(() => []),
      fetchTinjauanProdukAppsScript(url, appsScriptApiKey).catch(() => []),
    ]);
    if (remoteEv.length) {
      setEvaluasiList((prev) => {
        const map = new Map<string, EvaluasiRecord>();
        for (const p of prev) map.set(p.id, p);
        for (const r of remoteEv) map.set(r.id, r);
        return Array.from(map.values()).sort((a, b) =>
          String(b.updatedAt).localeCompare(String(a.updatedAt))
        );
      });
    }
    if (remoteTp.length) {
      setTinjauanRecords((prev) => mergeTinjauanRecords(prev, remoteTp));
    }
  }, [appsScriptUrl, appsScriptApiKey]);

  const triggerLiveSync = useCallback(
    async (silent = false) => {
      setSyncingLive(true);
      if (!silent) setSyncStatusText('Syncing...');
      try {
        const [fresh] = await Promise.all([
          syncFromGoogleSpreadsheet(spreadsheetId, dataset),
          syncAppsScriptRemote(),
        ]);
        handleUpdateDataset(fresh);
        const hhmm = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        });
        setSyncStatusText(`Live ${hhmm}`);
      } catch {
        setSyncStatusText(silent ? 'Sheets V2 (Offline)' : 'Sync Gagal');
      } finally {
        setSyncingLive(false);
      }
    },
    [spreadsheetId, dataset, handleUpdateDataset, syncAppsScriptRemote]
  );

  // Auto-sync live from Google Sheets V2 on initial load
  useEffect(() => {
    if (!autoSync) return;
    let cancelled = false;
    (async () => {
      setSyncingLive(true);
      try {
        const fresh = await syncFromGoogleSpreadsheet(spreadsheetId, BUILTIN_DATASET);
        if (!cancelled) {
          handleUpdateDataset(fresh);
          const hhmm = new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
          });
          setSyncStatusText(`Live ${hhmm}`);
        }
      } catch {
        if (!cancelled) setSyncStatusText('Sheets V2');
      } finally {
        if (!cancelled) setSyncingLive(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [autoSync, spreadsheetId, handleUpdateDataset]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_EVAL_KEY, JSON.stringify(evaluasiList));
    } catch {
      // ignore quota error
    }
  }, [evaluasiList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_USER_KEY, activeUser);
    } catch {
      // ignore
    }
  }, [activeUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SHEET_ID_KEY, spreadsheetId);
    } catch {
      // ignore
    }
  }, [spreadsheetId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AUTOSYNC_KEY, String(autoSync));
    } catch {
      // ignore
    }
  }, [autoSync]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_DARK_MODE_KEY, String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_APPS_SCRIPT_URL_KEY, appsScriptUrl);
      localStorage.setItem(STORAGE_APPS_SCRIPT_KEY, appsScriptApiKey);
    } catch {
      // ignore
    }
  }, [appsScriptUrl, appsScriptApiKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TINJAUAN_KEY, JSON.stringify(tinjauanRecords));
    } catch {
      // ignore
    }
  }, [tinjauanRecords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TINJAUAN_LOGS_KEY, JSON.stringify(tinjauanLogs));
    } catch {
      // ignore
    }
  }, [tinjauanLogs]);

  const handleSaveTinjauanRecords = (
    incoming: TinjauanProdukRecord[],
    logEntry: TinjauanUploadLog
  ) => {
    setTinjauanRecords((prev) => mergeTinjauanRecords(prev, incoming));
    setTinjauanLogs((prev) => [logEntry, ...prev]);
  };

  const handleResetDataset = () => {
    setDataset(BUILTIN_DATASET);
    setSyncStatusText('Snapshot V2');
    try {
      localStorage.removeItem(STORAGE_DATA_KEY);
    } catch {
      // ignore
    }
  };

  const handleAddEvaluasi = (rec: EvaluasiRecord) => {
    setEvaluasiList((prev) => [rec, ...prev]);
    if (appsScriptUrl.trim()) {
      saveEvaluationAppsScript(appsScriptUrl, rec, appsScriptApiKey).catch(() => {
        // fallback remains stored locally
      });
    }
  };

  const handleUpdateEvaluasiStatus = (id: string, status: string) => {
    setEvaluasiList((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status, updatedAt: new Date().toISOString() }
          : item
      )
    );
    if (appsScriptUrl.trim()) {
      updateEvaluationStatusAppsScript(
        appsScriptUrl,
        id,
        status,
        appsScriptApiKey
      ).catch(() => {
        // local status still preserved
      });
    }
  };

  const handleDeleteEvaluasi = (id: string) => {
    setEvaluasiList((prev) => prev.filter((item) => item.id !== id));
  };

  const activeUserMeta = dataset.users.find((u) => u.name === activeUser);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-black text-slate-950 shadow-md">
            Z
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">
              Pencapaian Zymuno
            </p>
            <p className="text-[11px] text-slate-400">MP • Akuisisi • CRM</p>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
          Menu Analitik
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setPage(item.id);
                setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-all ${
                active
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
              }`}
            >
              <Icon
                className={`h-4 w-4 ${active ? 'text-emerald-400' : 'text-slate-500'}`}
              />
              <span>{item.label}</span>
              {item.id === 'estimasi' ? (
                <span className="ml-auto rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                  Live
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4 space-y-3">
        <button
          onClick={() => setSyncModalOpen(true)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/40 hover:bg-slate-800"
        >
          <span className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            Database Sheet V2
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            {syncStatusText}
          </span>
        </button>

        <div className="rounded-xl bg-slate-900/90 p-3 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 font-semibold text-slate-200">
            <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span className="truncate">{activeUser}</span>
          </div>
          {activeUserMeta?.jobdesk ? (
            <p className="mt-0.5 truncate text-[10px] text-slate-500">
              {activeUserMeta.jobdesk}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block lg:sticky lg:top-0 lg:h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">{SidebarContent}</div>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Global Month Filter */}
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden text-xs font-semibold text-slate-500 sm:inline">
                  Bulan:
                </span>
                <select
                  aria-label="Pilih Bulan"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-900 outline-none cursor-pointer"
                >
                  {[...ALL_MONTHS_2026].reverse().map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLabel(m)}
                      {m === dataset.metadata.currentMonth ? ' (Real-Time)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Net vs Gross Basis Switch */}
              {page !== 'crm' &&
              page !== 'evaluasi' &&
              page !== 'iklan' &&
              page !== 'tinjauan' ? (
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    onClick={() => setBasis('bersih')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      basis === 'bersih'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bersih
                  </button>
                  <button
                    onClick={() => setBasis('kotor')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      basis === 'kotor'
                        ? 'bg-white text-sky-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Kotor
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 sm:flex">
                <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                <select
                  aria-label="Pilih User Aktif"
                  value={activeUser}
                  onChange={(e) => setActiveUser(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
                >
                  {dataset.users.map((u) => (
                    <option key={u.name} value={u.name}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => triggerLiveSync(false)}
                disabled={syncingLive}
                title="Ambil data terbaru dari Google Sheets Data Zymuno Apps V2"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">{syncStatusText}</span>
              </button>

              <button
                onClick={() => setDarkMode((d) => !d)}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
                aria-label="Toggle Dark Mode"
              >
                {darkMode ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>

              <button
                onClick={() => setSyncModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                title="Pengaturan Database Google Sheets"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden md:inline">Database</span>
              </button>
            </div>
          </div>
        </header>

        {/* Active View */}
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {page === 'overview' && (
            <OverviewView
              dataset={dataset}
              month={month}
              basis={basis}
              onNavigateEstimasi={() => setPage('estimasi')}
            />
          )}
          {page === 'marketplace' && (
            <MarketplaceView dataset={dataset} month={month} basis={basis} />
          )}
          {page === 'iklan' && <IklanView dataset={dataset} month={month} />}
          {page === 'tinjauan' && (
            <TinjauanProdukView
              dataset={dataset}
              month={month}
              onSelectMonth={setMonth}
              records={tinjauanRecords}
              uploadLogs={tinjauanLogs}
              appsScriptUrl={appsScriptUrl}
              appsScriptApiKey={appsScriptApiKey}
              onSaveRecords={handleSaveTinjauanRecords}
              onOpenDatabaseModal={() => setSyncModalOpen(true)}
            />
          )}
          {page === 'varian' && (
            <VarianView dataset={dataset} month={month} basis={basis} />
          )}
          {page === 'akuisisi' && (
            <AkuisisiView dataset={dataset} month={month} basis={basis} />
          )}
          {page === 'crm' && <CrmView dataset={dataset} month={month} />}
          {page === 'estimasi' && (
            <EstimasiView dataset={dataset} month={month} basis={basis} />
          )}
          {page === 'evaluasi' && (
            <EvaluasiView
              dataset={dataset}
              evaluasiList={evaluasiList}
              onAddEvaluasi={handleAddEvaluasi}
              onUpdateStatus={handleUpdateEvaluasiStatus}
              onDeleteEvaluasi={handleDeleteEvaluasi}
              activeUser={activeUser}
              appsScriptConnected={Boolean(appsScriptUrl.trim())}
            />
          )}
        </main>
      </div>

      <SpreadsheetSyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        dataset={dataset}
        spreadsheetId={spreadsheetId}
        onChangeSpreadsheetId={setSpreadsheetId}
        appsScriptUrl={appsScriptUrl}
        onChangeAppsScriptUrl={setAppsScriptUrl}
        appsScriptApiKey={appsScriptApiKey}
        onChangeAppsScriptApiKey={setAppsScriptApiKey}
        onSyncAppsScriptData={syncAppsScriptRemote}
        autoSync={autoSync}
        onToggleAutoSync={setAutoSync}
        onUpdateDataset={handleUpdateDataset}
        onResetDataset={handleResetDataset}
      />
    </div>
  );
}

export default App;
