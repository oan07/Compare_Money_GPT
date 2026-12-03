/**
 * CardBreakdown - Application Logic
 * Tracking & Breakdown for Cards and Sub-Items with Grouping, Investment Portfolio & Installment Tracking
 */

// Empty Defaults (Ready for User's Fresh Data)
const DEFAULT_CARDS = [];
const DEFAULT_ITEMS = [];
const DEFAULT_TRANSACTIONS = [];
const DEFAULT_PROJECTS = [];
const DEFAULT_KEEP_NOTES = [];
const DEFAULT_TRELLO_BOARDS = [
  { id: 'trello-1', name: 'Trello Home / Workspace', url: 'https://trello.com' },
  { id: 'trello-2', name: 'บอร์ดจัดการงาน & โปรเจกต์', url: 'https://trello.com/templates' }
];
const DEFAULT_TRELLO_LIVE_LISTS = [
  { id: 'tlist-todo', name: '📋 To Do (สิ่งที่ต้องทำ)' },
  { id: 'tlist-doing', name: '⏳ Doing (กำลังทำ)' },
  { id: 'tlist-review', name: '🔍 In Review (ตรวจทาน)' },
  { id: 'tlist-done', name: '🎉 Done (เสร็จแล้ว)' }
];
const DEFAULT_TRELLO_LIVE_CARDS = [];

// App State
let cards = [];
let items = [];
let transactions = [];
let projects = [];
let keepNotes = [];
let currentKeepFilter = 'all';
let currentKeepSearch = '';
let currentKeepViewMode = 'grid';
let creatorColor = 'default';
let creatorPinned = false;
let creatorIsChecklist = false;
let creatorChecklistItems = [];
let trelloBoards = [];
let currentTrelloBoardUrl = 'https://trello.com';
let trelloApiKey = '';
let trelloApiToken = '';
let trelloConnectedUser = null;
let trelloLiveLists = [];
let trelloLiveCards = [];

function openTrelloNewTab(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const url = currentTrelloBoardUrl || 'https://trello.com';
  window.open(url, '_blank', 'noopener,noreferrer');
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.remove('mobile-open');
}
window.openTrelloNewTab = openTrelloNewTab;
let currentGroupBy = 'bank';
let currentCashflowMonth = 'all';
let chartCardsInstance = null;
let chartTypeInstance = null;
let chartInvestInstance = null;
let chartCashflowBalanceInstance = null;
let chartCashflowCategoriesInstance = null;
let chartOverviewMatrixInstance = null;
let chartOverviewAssetInstance = null;
let chartOverviewDebtCardInstance = null;
let chartOverviewIncExpInstance = null;

// Auto-Sync State (Every 5s check & OneDrive-style status indicator)
let autoSyncIntervalTimer = null;
let isAutoSyncing = false;
let lastSyncTimestamp = Date.now();
window.__lastFetchedMonthSummary = null;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  document.body.inert = true;
  try {
    loadData();
    setupEventListeners();
    await loadDataFromSqlite();
    renderApp();
    initAutoSyncEngine();
  } finally {
    document.body.inert = false;
  }
});

// Generate Complete App State JSON Bundle (All pages, data, monthly summaries, and configs)
function getFullAppStateJson() {
  const currentMonthKey = `${selectedSummaryYear}-${String(selectedSummaryMonth + 1).padStart(2, '0')}`;
  const isLight = document.body.classList.contains('theme-light');
  
  return {
    app: "Aun, Management",
    version: 3.0,
    exportDate: new Date().toISOString(),
    config: {
      theme: isLight ? 'light' : 'dark',
      groupBy: currentGroupBy || 'bank',
      selectedSummaryMonth: currentMonthKey,
      selectedCashflowMonth: currentCashflowMonth || 'all',
      activeTrelloUrl: currentTrelloBoardUrl || 'https://trello.com',
      collapsedGroups: getCollapsedGroups(),
      hiddenCards: getHiddenCardIds(),
      hideZeroDebt: isHideZeroDebt(),
      savingsGoal: localStorage.getItem('cb_savings_goal') || '10000',
      customDropdowns: customDropdowns || {}
    },
    bankLogos: customBankLogos || {},
    cards: cards || [],
    items: items || [],
    transactions: transactions || [],
    projects: projects || [],
    keepNotes: keepNotes || [],
    trelloBoards: trelloBoards || [],
    monthlySummaries: {
      ...(typeof MONTHLY_JSON_FALLBACK !== 'undefined' ? MONTHLY_JSON_FALLBACK : {}),
      [currentMonthKey]: generateCurrentMonthSummarySnapshot()
    }
  };
}

// Generate real-time summary calculation snapshot
function generateCurrentMonthSummarySnapshot() {
  const unpaidItems = (items || []).filter(it => it.status !== 'paid');
  const cardItems = unpaidItems.filter(it => !isCashSource(it.cardId));
  const totalDue = cardItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  const lentDue = cardItems.filter(it => it.category === 'lent').reduce((s, it) => s + Number(it.amount || 0), 0);
  const personalDue = cardItems.filter(it => it.category !== 'lent' && it.category !== 'investment').reduce((s, it) => s + Number(it.amount || 0), 0);
  const investDue = cardItems.filter(it => it.category === 'investment').reduce((s, it) => s + Number(it.amount || 0), 0);
  const fixedDue = cardItems.filter(it => it.category === 'fixed').reduce((s, it) => s + Number(it.amount || 0), 0);
  const installmentDue = cardItems.filter(it => it.category === 'installment').reduce((s, it) => s + Number(it.amount || 0), 0);

  const monthNamesThai = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  const mNum = selectedSummaryMonth + 1;
  const monthKey = `${selectedSummaryYear}-${String(mNum).padStart(2, '0')}`;

  return {
    month: monthKey,
    year: selectedSummaryYear,
    monthNumber: mNum,
    monthNameThai: monthNamesThai[mNum] || '',
    yearThai: selectedSummaryYear + 543,
    fullLabel: `${monthNamesThai[mNum]} ${selectedSummaryYear + 543}`,
    totalDue,
    lentDue,
    personalDue,
    investDue,
    installmentDue,
    fixedDue,
    notes: `สรุปยอดสิ้นเดือน ${monthNamesThai[mNum]} ${selectedSummaryYear + 543}`,
    summaryBreakdown: {
      fixedSubscriptions: cardItems.filter(it => it.category === 'fixed').map(it => ({ name: it.name, amount: Number(it.amount || 0) })),
      installments: cardItems.filter(it => it.category === 'installment' || it.monthlyPayment).map(it => ({
        name: it.name,
        borrower: it.borrower || '',
        monthlyPayment: Number(it.monthlyPayment || it.amount || 0),
        currentInstallment: parseInt(it.currentInstallment, 10) || 1,
        totalInstallments: parseInt(it.totalInstallments, 10) || null,
        remainingInstallments: it.remainingInstallments ? parseInt(it.remainingInstallments, 10) : null
      })),
      lentItems: cardItems.filter(it => it.category === 'lent').map(it => ({
        name: it.name,
        borrower: it.borrower || '',
        amount: Number(it.amount || 0)
      }))
    }
  };
}

// Load Data from LocalStorage with Live Validation
function loadData() {
  loadBankLogos();
  loadCustomDropdowns();
  populateAllDropdowns();

  const savedCards = localStorage.getItem('cb_cards');
  const savedItems = localStorage.getItem('cb_items');
  const savedTheme = localStorage.getItem('cb_theme');
  const savedGroup = localStorage.getItem('cb_groupBy');
  const savedMonth = localStorage.getItem('cb_summary_month');

  if (savedCards) {
    try {
      const parsed = JSON.parse(savedCards);
      cards = Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      cards = [];
    }
  } else {
    cards = [];
    localStorage.setItem('cb_cards', JSON.stringify(cards));
  }

  if (savedItems) {
    try {
      const parsed = JSON.parse(savedItems);
      const loadedList = Array.isArray(parsed) ? parsed : [];
      items = loadedList.map(it => {
        if (!it.monthlyPayment && it.installmentInfo) {
          const match = it.installmentInfo.match(/ผ่อนเดือนละ\s*([\d,.]+)/);
          if (match) {
            it.monthlyPayment = parseFloat(match[1].replace(/,/g, ''));
          }
        }
        if (it.totalInstallments && (it.remainingInstallments === undefined || it.remainingInstallments === null || it.remainingInstallments === '')) {
          const c = parseInt(it.currentInstallment, 10) || 1;
          const t = parseInt(it.totalInstallments, 10);
          it.remainingInstallments = Math.max(0, t - c + 1);
        }
        return it;
      });
    } catch (e) {
      items = [];
    }
  } else {
    items = [];
    localStorage.setItem('cb_items', JSON.stringify(items));
  }

  normalizeInvestmentItems();

  if (savedGroup) {
    currentGroupBy = savedGroup;
    const select = document.getElementById('group-by-select');
    if (select) select.value = currentGroupBy;
  }

  if (savedTheme === 'light') {
    document.body.classList.remove('theme-dark');
    document.body.classList.add('theme-light');
    updateThemeButtonUI(true);
  } else {
    document.body.classList.remove('theme-light');
    document.body.classList.add('theme-dark');
    updateThemeButtonUI(false);
  }

  if (savedMonth && /^\d{4}-\d{2}$/.test(savedMonth)) {
    const [y, m] = savedMonth.split('-').map(n => parseInt(n, 10));
    selectedSummaryYear = y;
    selectedSummaryMonth = m - 1;
  }

  // Load Cashflow Transactions
  const savedTxs = localStorage.getItem('cb_transactions');
  const savedCashflowMonth = localStorage.getItem('cb_cashflow_month');
  if (savedCashflowMonth) currentCashflowMonth = savedCashflowMonth;

  if (savedTxs) {
    try {
      const parsed = JSON.parse(savedTxs);
      transactions = Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      transactions = [];
    }
  } else {
    transactions = [];
  }
  localStorage.setItem('cb_transactions', JSON.stringify(transactions));

  // Load Projects & Financial Goals (ค่าเริ่มต้นว่างเปล่า)
  const savedProjects = localStorage.getItem('cb_projects');
  if (savedProjects) {
    try {
      const parsed = JSON.parse(savedProjects);
      projects = Array.isArray(parsed) ? parsed : [];
    } catch(e) {
      projects = [];
    }
  } else {
    projects = [];
  }
  localStorage.setItem('cb_projects', JSON.stringify(projects));

  // Load Keep Notes (ระบบโน๊ตบุ๊ค & บันทึกช่วยจำ & แนบไฟล์)
  const savedKeepNotes = localStorage.getItem('cb_keep_notes');
  if (savedKeepNotes) {
    try {
      const parsed = JSON.parse(savedKeepNotes);
      let loadedNotes = parsed;
      if (parsed && Array.isArray(parsed.value)) loadedNotes = parsed.value;
      keepNotes = Array.isArray(loadedNotes) ? loadedNotes : [];
    } catch(e) {
      keepNotes = [];
    }
  } else {
    keepNotes = [];
    localStorage.setItem('cb_keep_notes', JSON.stringify(keepNotes));
  }

  // Ensure all notes have attachments array
  keepNotes = keepNotes.map(n => {
    if (!Array.isArray(n.attachments)) n.attachments = [];
    return n;
  });

  // Load Trello Boards & Live Data
  const savedTrello = localStorage.getItem('cb_trello_boards');
  const savedTrelloUrl = localStorage.getItem('cb_trello_active_url');
  if (savedTrelloUrl) currentTrelloBoardUrl = savedTrelloUrl;

  trelloApiKey = localStorage.getItem('cb_trello_api_key') || '';
  trelloApiToken = localStorage.getItem('cb_trello_api_token') || '';
  const savedUser = localStorage.getItem('cb_trello_user');
  if (savedUser) {
    try { trelloConnectedUser = JSON.parse(savedUser); } catch(e) { trelloConnectedUser = null; }
  }

  const savedLiveLists = localStorage.getItem('cb_trello_live_lists');
  if (savedLiveLists) {
    try {
      trelloLiveLists = JSON.parse(savedLiveLists);
    } catch(e) {
      trelloLiveLists = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_LISTS));
    }
  } else {
    trelloLiveLists = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_LISTS));
  }

  const savedLiveCards = localStorage.getItem('cb_trello_live_cards');
  if (savedLiveCards) {
    try {
      trelloLiveCards = JSON.parse(savedLiveCards);
    } catch(e) {
      trelloLiveCards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_CARDS));
    }
  } else {
    trelloLiveCards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_CARDS));
  }

  if (savedTrello) {
    try {
      const parsed = JSON.parse(savedTrello);
      trelloBoards = Array.isArray(parsed) && parsed.length > 0 ? parsed : JSON.parse(JSON.stringify(DEFAULT_TRELLO_BOARDS));
    } catch(e) {
      trelloBoards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_BOARDS));
    }
  } else {
    trelloBoards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_BOARDS));
    localStorage.setItem('cb_trello_boards', JSON.stringify(trelloBoards));
  }

  // Restore Keep View Mode and Sort
  const savedKeepView = localStorage.getItem('cb_keep_view_mode');
  if (savedKeepView === 'list' || savedKeepView === 'grid') {
    currentKeepViewMode = savedKeepView;
  }
  const savedKeepSort = localStorage.getItem('cb_keep_sort');
  if (savedKeepSort) {
    currentKeepSort = savedKeepSort;
  }
}

// Save All Data & Configs into Unified JSON & Storage
function saveData() {
  localStorage.setItem('cb_cards', JSON.stringify(cards));
  localStorage.setItem('cb_items', JSON.stringify(items));
  localStorage.setItem('cb_transactions', JSON.stringify(transactions));
  localStorage.setItem('cb_projects', JSON.stringify(projects));
  localStorage.setItem('cb_keep_notes', JSON.stringify(keepNotes));
  localStorage.setItem('cb_trello_boards', JSON.stringify(trelloBoards));
  localStorage.setItem('cb_trello_active_url', currentTrelloBoardUrl || 'https://trello.com');
  localStorage.setItem('cb_trello_live_lists', JSON.stringify(trelloLiveLists));
  localStorage.setItem('cb_trello_live_cards', JSON.stringify(trelloLiveCards));
  if (trelloApiKey) localStorage.setItem('cb_trello_api_key', trelloApiKey);
  if (trelloApiToken) localStorage.setItem('cb_trello_api_token', trelloApiToken);
  if (trelloConnectedUser) localStorage.setItem('cb_trello_user', JSON.stringify(trelloConnectedUser));
  localStorage.setItem('cb_groupBy', currentGroupBy);
  localStorage.setItem('cb_theme', document.body.classList.contains('theme-light') ? 'light' : 'dark');
  localStorage.setItem('cb_summary_month', `${selectedSummaryYear}-${String(selectedSummaryMonth + 1).padStart(2, '0')}`);
  localStorage.setItem('cb_cashflow_month', currentCashflowMonth || 'all');
  
  // Save full state bundle
  const fullBundle = getFullAppStateJson();
  localStorage.setItem('cb_full_state_bundle', JSON.stringify(fullBundle));
  lastLocalSaveTimestamp += 1;
  localStorage.setItem('cb_sql_pending', '1');
  updateSyncBadgeState('local');

  // Trigger Background Sync to SQLite (Pure SQL - No JSON, No Reload)
  saveDataToSql(fullBundle);
}

// Track local save timestamp to protect against race conditions
let lastLocalSaveTimestamp = 0;

// =========================================================
// AUTOMATIC BROWSER & APP CACHE CLEAR (Manual Settings Only)
// =========================================================
async function clearBrowserCache(silent = false) {
  try {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
    }
    try { sessionStorage.clear(); } catch (e) {}
    window.__lastFetchedMonthSummary = null;
    window.__lastDailySummaryCache = null;
    if (!silent) {
      console.log('[CACHE] Browser & application caches cleared successfully');
    }
  } catch (err) {
    console.warn('[CACHE] Error clearing browser cache:', err);
  }
}
window.clearBrowserCache = clearBrowserCache;

// =========================================================
// REAL-TIME SQLITE PERSISTENCE ENGINE (Pure SQL - Zero JSON)
// =========================================================
let isSavingToSql = false;
let hasPendingSqlSave = false;
let pendingSqlPayload = null;
let lastDbSyncSuccessTime = null;
let currentDbEngine = 'sqlite';

async function saveDataToSql(dataBundle) {
  pendingSqlPayload = dataBundle || getFullAppStateJson();
  localStorage.setItem('cb_sql_pending', '1');
  if (isSavingToSql) return false;
  isSavingToSql = true;
  let success = false;
  try {
    while (pendingSqlPayload) {
      const payload = pendingSqlPayload;
      pendingSqlPayload = null;
      updateSyncBadgeState('syncing');
      if (window.location.protocol === 'file:') throw new Error('Open start_app.bat to use SQLite');
      const resp = await fetch('api/sync.php', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(15000)
      });
      const res = await resp.json();
      if (!resp.ok || !res.success) throw new Error(res.error || `HTTP ${resp.status}`);
      lastDbSyncSuccessTime = new Date();
      if (res.source) currentDbEngine = res.source;
    }
    localStorage.removeItem('cb_sql_pending');
    updateSyncBadgeState('synced_sqlite');
    success = true;
  } catch (err) {
    console.warn('Database save failed; browser copy retained:', err);
    updateSyncBadgeState('error');
  } finally {
    isSavingToSql = false;
  }
  return success;
}
window.saveDataToSql = saveDataToSql;
window.syncDataToJsonFiles = saveDataToSql; // alias for backwards compatibility

async function loadDataFromSqlite() {
  if (isSavingToSql || localStorage.getItem('cb_sql_pending')) {
    updateSyncBadgeState(isSavingToSql ? 'syncing' : 'error');
    return false;
  }
  const localVersion = lastLocalSaveTimestamp;
  try {
    if (window.location.protocol === 'file:') throw new Error('Open start_app.bat to use SQLite');
    const phpSyncUrl = (window.location.protocol === 'file:') 
      ? 'http://localhost/Compare_Money/api/sync.php?t=' + Date.now() 
      : 'api/sync.php?t=' + Date.now();

    const resp = await fetch(phpSyncUrl, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    if (resp.ok) {
      const dbData = await resp.json();
      if (!dbData || !dbData.success) throw new Error(dbData?.error || 'Invalid database response');
      if (localVersion !== lastLocalSaveTimestamp || isSavingToSql || localStorage.getItem('cb_sql_pending')) return false;
      if (dbData && dbData.success) {
        if (dbData.source) currentDbEngine = dbData.source;
        
        if (Array.isArray(dbData.cards)) {
          cards = dbData.cards;
          if (Array.isArray(dbData.items)) items = dbData.items;
          if (Array.isArray(dbData.transactions)) transactions = dbData.transactions;
          if (Array.isArray(dbData.projects)) projects = dbData.projects;

          let sNotes = dbData.keepNotes;
          if (sNotes && Array.isArray(sNotes.value)) sNotes = sNotes.value;
          keepNotes = Array.isArray(sNotes) ? sNotes : [];

          if (dbData.bankLogos && typeof dbData.bankLogos === 'object') {
            customBankLogos = Array.isArray(dbData.bankLogos) ? {} : dbData.bankLogos;
            localStorage.setItem('cb_bank_logos', JSON.stringify(customBankLogos));
          }

          if (dbData.monthlySummaries && typeof dbData.monthlySummaries === 'object') {
            Object.assign(MONTHLY_JSON_FALLBACK, dbData.monthlySummaries);
          }

          if (dbData.config && dbData.config.customDropdowns) {
            try {
              const parsedCd = typeof dbData.config.customDropdowns === 'string' 
                ? JSON.parse(dbData.config.customDropdowns) 
                : dbData.config.customDropdowns;
              if (parsedCd && typeof parsedCd === 'object') {
                customDropdowns = parsedCd;
                localStorage.setItem('cb_custom_dropdowns', JSON.stringify(customDropdowns));
                populateAllDropdowns();
              }
            } catch(e) {}
          }

          if (Array.isArray(dbData.trelloBoards)) {
            trelloBoards = dbData.trelloBoards;
            localStorage.setItem('cb_trello_boards', JSON.stringify(trelloBoards));
          }
          const configKeys = {theme:'cb_theme', groupBy:'cb_groupBy', selectedSummaryMonth:'cb_summary_month', selectedCashflowMonth:'cb_cashflow_month', activeTrelloUrl:'cb_trello_active_url', collapsedGroups:'cb_collapsed_groups', hiddenCards:'cb_hidden_cards', hideZeroDebt:'cb_hide_zero_debt', savingsGoal:'cb_savings_goal'};
          for (const [key, storageKey] of Object.entries(configKeys)) {
            if (dbData.config && dbData.config[key] !== undefined) {
              const value = dbData.config[key];
              localStorage.setItem(storageKey, typeof value === 'string' ? value : JSON.stringify(value));
            }
          }
          localStorage.setItem('cb_cards', JSON.stringify(cards));
          localStorage.setItem('cb_items', JSON.stringify(items));
          localStorage.setItem('cb_transactions', JSON.stringify(transactions));
          localStorage.setItem('cb_projects', JSON.stringify(projects));
          localStorage.setItem('cb_keep_notes', JSON.stringify(keepNotes));
          localStorage.setItem('cb_full_state_bundle', JSON.stringify(dbData));

          loadData();
          renderApp();
          updateSyncBadgeState('synced_sqlite');
          return true;
        }
      }
    }
  } catch (err) {
    console.warn('SQLite load notice (offline/local):', err);
    updateSyncBadgeState('error');
  }
  return false;
}
window.loadDataFromSqlite = loadDataFromSqlite;

// =========================================================
// STANDARD WEB APPLICATION ENGINE (Zero Polling, Zero Jitter)
// =========================================================
function initAutoSyncEngine() {
  // Initial database load is awaited before enabling the UI.

  // 2. Smoothly react if another browser tab updates localStorage
  window.addEventListener('storage', (e) => {
    if (
      e.key === 'cb_full_state_bundle' ||
      e.key === 'cb_sql_pending' ||
      e.key === 'cb_cards' || 
      e.key === 'cb_items' || 
      e.key === 'cb_bank_logos' || 
      e.key === 'cb_theme' || 
      e.key === 'cb_groupBy' ||
      e.key === 'cb_summary_month'
    ) {
      loadBankLogos();
      loadData();
      renderApp();
      updateSyncBadgeState(localStorage.getItem('cb_sql_pending') ? 'error' : 'local');
    }
  });
}

// User-triggered manual sync by clicking on the badge
async function triggerManualSync() {
  if (isSavingToSql) return;
  updateSyncBadgeState('syncing');
  const success = localStorage.getItem('cb_sql_pending')
    ? await saveDataToSql(getFullAppStateJson()) : await loadDataFromSqlite();
  showToast(success ? 'ซิงค์ข้อมูลกับ SQLite เรียบร้อย' : 'ยังซิงค์ไม่ได้ ข้อมูลในเบราว์เซอร์ยังอยู่ กรุณาลองอีกครั้ง', success ? 'success' : 'warning');
}
window.triggerManualSync = triggerManualSync;

function updateSyncBadgeState(status) {
  const badge = document.getElementById('sync-status-badge');
  const textEl = document.getElementById('sync-status-text');
  const timeEl = document.getElementById('sync-last-time');
  const cloudIcon = badge ? badge.querySelector('.sync-cloud-base') : null;
  if (!badge) return;

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  if (status === 'syncing') {
    badge.classList.add('syncing');
    if (textEl) textEl.textContent = 'กำลังบันทึก...';
    if (timeEl) timeEl.textContent = 'SQLite DB';
  } else if (status === 'synced_sqlite') {
    badge.classList.remove('syncing');
    if (cloudIcon) cloudIcon.className = 'fa-solid fa-database sync-cloud-base';
    if (textEl) textEl.textContent = 'SQLite (SQL)';
    if (timeEl) timeEl.textContent = `${timeStr} (บันทึกแล้ว)`;
    badge.title = `จัดเก็บข้อมูลลงฐานข้อมูล SQLite (db/database.sqlite) เรียบร้อย (ล่าสุด ${timeStr}) - คลิกเพื่อซิงค์`;
  } else {
    badge.classList.remove('syncing');
    if (textEl) textEl.textContent = status === 'error' ? 'ยังไม่ซิงค์ SQLite' : 'บันทึกในเบราว์เซอร์';
    if (timeEl) timeEl.textContent = status === 'error' ? 'คลิกเพื่อลองอีกครั้ง' : 'รอบันทึกฐานข้อมูล';
    badge.title = 'ข้อมูลในเบราว์เซอร์ยังไม่ได้รับการยืนยันจากฐานข้อมูล';
  }
}

// =========================================================
// DYNAMIC DROPDOWN OPTIONS MANAGER (ADD, EDIT, DELETE)
// =========================================================

const DEFAULT_DROPDOWNS = {
  item_categories: [
    { id: 'investment', name: '📈 ลงทุน (เช่น กองทุน/หุ้น/ทอง/คริปโต)', shortName: 'ลงทุน' },
    { id: 'savings', name: '💰 เงินเก็บ / เงินออม (ฝากประจำ/ออมทรัพย์)', shortName: 'เงินเก็บ' },
    { id: 'lent', name: '👥 คนอื่นยืม (ต้องคืนเรา)', shortName: 'คนอื่นยืม' },
    { id: 'installment', name: '📱 ผ่อนชำระ (เช่น 0% 10 เดือน)', shortName: 'ผ่อนชำระ' },
    { id: 'personal', name: '🛒 ใช้จ่ายส่วนตัวทั่วไป', shortName: 'ส่วนตัว' },
    { id: 'fixed', name: '⚡ ค่าบริการรายเดือน / บิลประจำ', shortName: 'บิลประจำ' }
  ],
  card_banks: [
    { id: 'ktc', name: 'KTC (บัตรเคทีซี / กรุงไทย)' },
    { id: 'cardx', name: 'Card X / SCB (ไทยพาณิชย์)' },
    { id: 'krungsri', name: 'Krungsri / First Choice (กรุงศรี / เฟิร์สช้อยส์)' },
    { id: 'kbank', name: 'KBANK (กสิกรไทย)' },
    { id: 'ttb', name: 'TTB (ทีเอ็มบีธนชาต)' },
    { id: 'uob', name: 'UOB / Citi (ยูโอบี)' },
    { id: 'aeon', name: 'AEON (อิออน)' },
    { id: 'bbl', name: 'BBL (กรุงเทพ)' },
    { id: 'gsb', name: 'GSB (ออมสิน)' },
    { id: 'other', name: 'สถาบันการเงินอื่นๆ (Other)' }
  ],
  card_types: [
    { id: 'credit', name: 'บัตรเครดิต (Credit Card)' },
    { id: 'cash', name: 'บัตรกดเงินสด (Cash Card)' },
    { id: 'line', name: 'สินเชื่อหมุนเวียน (Line of Credit)' }
  ],
  cashflow_expense_categories: [
    { id: 'savings', name: '💰 เงินเก็บประจำเดือน / เงินออม', icon: 'fa-piggy-bank', color: '#06b6d4' },
    { id: 'invest_expense', name: '📈 เงินออมเพื่อลงทุน', icon: 'fa-arrow-trend-up', color: '#3b82f6' },
    { id: 'emergency_fund', name: '🛡️ เงินสำรองฉุกเฉิน', icon: 'fa-shield-halved', color: '#8b5cf6' },
    { id: 'food', name: '🍜 อาหาร & เครื่องดื่ม', icon: 'fa-utensils', color: '#f59e0b' },
    { id: 'travel', name: '🚗 เดินทาง / น้ำมัน', icon: 'fa-car', color: '#0ea5e9' },
    { id: 'shopping', name: '🛍️ ช้อปปิ้ง / ของใช้', icon: 'fa-bag-shopping', color: '#ec4899' },
    { id: 'housing', name: '🏠 ที่พัก / ค่าเช่า', icon: 'fa-house', color: '#a855f7' },
    { id: 'utility', name: '⚡ ค่าน้ำ-ไฟ-เน็ต', icon: 'fa-bolt', color: '#eab308' },
    { id: 'health', name: '💊 สุขภาพ / ยา', icon: 'fa-heart-pulse', color: '#ef4444' },
    { id: 'debt_payment', name: '💳 ชำระหนี้ / บัตรเครดิต', icon: 'fa-credit-card', color: '#f43f5e' },
    { id: 'other_expense', name: '🏷️ รายจ่ายอื่นๆ', icon: 'fa-tags', color: '#64748b' }
  ],
  cashflow_income_categories: [
    { id: 'salary', name: '💵 เงินเดือนประจำ', icon: 'fa-money-bill-wave', color: '#10b981' },
    { id: 'bonus', name: '🎁 โบนัส / เงินพิเศษ', icon: 'fa-gift', color: '#06b6d4' },
    { id: 'business', name: '💼 ธุรกิจ / ฟรีแลนซ์', icon: 'fa-briefcase', color: '#8b5cf6' },
    { id: 'dividend', name: '📊 เงินปันผล / ดอกเบี้ย', icon: 'fa-chart-pie', color: '#3b82f6' },
    { id: 'reimburse', name: '🤝 เงินคืนจากคนยืม', icon: 'fa-hand-holding-dollar', color: '#10b981' },
    { id: 'other_income', name: '➕ รายได้อื่นๆ', icon: 'fa-circle-plus', color: '#64748b' }
  ],
  project_categories: [
    { id: 'car', name: '🚗 ซื้อรถยนต์ / มอเตอร์ไซค์' },
    { id: 'debt', name: '💳 ปิดหนี้บัตรเครดิต / หนี้สิน' },
    { id: 'emergency', name: '🛡️ เงินสำรองฉุกเฉิน' },
    { id: 'house', name: '🏠 ซื้อบ้าน / คอนโด / แต่งบ้าน' },
    { id: 'travel', name: '✈️ ท่องเที่ยว / พักผ่อน' },
    { id: 'invest', name: '📈 สะสมพอร์ตลงทุนก้อนใหญ่' },
    { id: 'other', name: '🎯 โปรเจกต์อื่นๆ' }
  ],
  keep_tags: [
    { id: 'general', name: '📝 ทั่วไป' },
    { id: 'finance', name: '💰 การเงิน & หนี้' },
    { id: 'work', name: '💼 งาน & ธุรกิจ' },
    { id: 'idea', name: '💡 ไอเดีย' },
    { id: 'shopping', name: '🛒 รายการซื้อของ' },
    { id: 'personal', name: '🏠 ส่วนตัว' }
  ]
};

let customDropdowns = {};
let currentManagerGroup = 'item_categories';

const DROPDOWN_GROUP_TITLES = {
  item_categories: 'ประเภทรายการในบัตร',
  card_banks: 'ธนาคาร / สถาบันการเงิน',
  card_types: 'ประเภทบัตร',
  cashflow_expense_categories: 'หมวดหมู่รายจ่าย',
  cashflow_income_categories: 'หมวดหมู่รายรับ',
  project_categories: 'หมวดหมู่เป้าหมายการเงิน',
  keep_tags: 'ป้ายกำกับโน้ต'
};

function isInvestmentLabel(value) {
  return ['ลงทุน', 'investment'].includes(String(value || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ''));
}

function normalizeInvestmentCategoryOptions() {
  const locked = DEFAULT_DROPDOWNS.item_categories.find(o => o.id === 'investment');
  const options = Array.isArray(customDropdowns.item_categories) ? customDropdowns.item_categories : DEFAULT_DROPDOWNS.item_categories;
  const aliases = new Set(Array.isArray(customDropdowns.investmentAliases) ? customDropdowns.investmentAliases : []);
  for (const option of options) {
    if (option.id !== 'investment' && (isInvestmentLabel(option.name) || isInvestmentLabel(option.shortName))) aliases.add(option.id);
  }
  customDropdowns.investmentAliases = [...aliases];
  customDropdowns.item_categories = [{...locked}, ...options.filter(o => o.id !== 'investment' && !aliases.has(o.id))];
}

function normalizeInvestmentItems() {
  const aliases = new Set(customDropdowns.investmentAliases || []);
  for (const item of items) if (aliases.has(item.category)) item.category = 'investment';
}

function loadCustomDropdowns() {
  const saved = localStorage.getItem('cb_custom_dropdowns');
  if (saved) {
    try {
      customDropdowns = JSON.parse(saved) || {};
    } catch(e) {
      customDropdowns = {};
    }
  } else {
    customDropdowns = {};
  }
}

function saveCustomDropdowns() {
  normalizeInvestmentCategoryOptions();
  normalizeInvestmentItems();
  localStorage.setItem('cb_custom_dropdowns', JSON.stringify(customDropdowns));
  saveDataToSql();
}

function getDropdownOptions(groupKey) {
  if (groupKey === 'item_categories') normalizeInvestmentCategoryOptions();
  if (customDropdowns[groupKey] && Array.isArray(customDropdowns[groupKey]) && customDropdowns[groupKey].length > 0) {
    return customDropdowns[groupKey];
  }
  return DEFAULT_DROPDOWNS[groupKey] || [];
}

function populateAllDropdowns() {
  // 1. Item Category Selects
  const itemCats = getDropdownOptions('item_categories');
  const selItemCat = document.getElementById('item-category');
  if (selItemCat) {
    const curVal = selItemCat.value;
    selItemCat.innerHTML = itemCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    if (curVal && itemCats.some(c => c.id === curVal)) selItemCat.value = curVal;
  }

  const selFilterCat = document.getElementById('filter-category');
  if (selFilterCat) {
    const curVal = selFilterCat.value;
    selFilterCat.innerHTML = `<option value="all">ทุกประเภท</option>` + 
      itemCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('');
    if (curVal) selFilterCat.value = curVal;
  }

  // 2. Card Bank Selects
  const banks = getDropdownOptions('card_banks');
  const selCardBank = document.getElementById('card-bank');
  if (selCardBank) {
    const curVal = selCardBank.value;
    selCardBank.innerHTML = banks.map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.name)}</option>`).join('');
    if (curVal && banks.some(b => b.id === curVal)) selCardBank.value = curVal;
  }

  // 3. Card Type Selects
  const cardTypes = getDropdownOptions('card_types');
  const selCardType = document.getElementById('card-type');
  if (selCardType) {
    const curVal = selCardType.value;
    selCardType.innerHTML = cardTypes.map(t => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('');
    if (curVal && cardTypes.some(t => t.id === curVal)) selCardType.value = curVal;
  }

  // 4. Project Category Selects
  const projCats = getDropdownOptions('project_categories');
  const selProjCat = document.getElementById('project-category');
  if (selProjCat) {
    const curVal = selProjCat.value;
    selProjCat.innerHTML = projCats.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
    if (curVal && projCats.some(p => p.id === curVal)) selProjCat.value = curVal;
  }

  // 5. Keep Tag Selects
  const keepTags = getDropdownOptions('keep_tags');
  const selKeepModalTag = document.getElementById('modal-keep-tag');
  if (selKeepModalTag) {
    const curVal = selKeepModalTag.value;
    selKeepModalTag.innerHTML = keepTags.map(k => `<option value="${escapeHtml(k.id)}">${escapeHtml(k.name)}</option>`).join('');
    if (curVal && keepTags.some(k => k.id === curVal)) selKeepModalTag.value = curVal;
  }

  const selKeepCreatorTag = document.getElementById('keep-creator-tag');
  if (selKeepCreatorTag) {
    const curVal = selKeepCreatorTag.value;
    selKeepCreatorTag.innerHTML = `<option value="general">🏷️ ป้ายกำกับ: ทั่วไป</option>` + 
      keepTags.filter(k => k.id !== 'general').map(k => `<option value="${escapeHtml(k.id)}">${escapeHtml(k.name)}</option>`).join('');
    if (curVal) selKeepCreatorTag.value = curVal;
  }

  // 6. Cashflow Filter Category Select
  const selCfFilter = document.getElementById('cashflow-filter-category');
  if (selCfFilter) {
    const curVal = selCfFilter.value;
    const expCats = getDropdownOptions('cashflow_expense_categories');
    const incCats = getDropdownOptions('cashflow_income_categories');
    selCfFilter.innerHTML = `<option value="all">ทุกหมวดหมู่</option>` +
      `<optgroup label="-- รายจ่าย --">` +
      expCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('') +
      `</optgroup>` +
      `<optgroup label="-- รายรับ --">` +
      incCats.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('') +
      `</optgroup>`;
    if (curVal) selCfFilter.value = curVal;
  }

  // 7. Update CASHFLOW_CATEGORIES object
  if (typeof CASHFLOW_CATEGORIES !== 'undefined') {
    CASHFLOW_CATEGORIES.expense = getDropdownOptions('cashflow_expense_categories');
    CASHFLOW_CATEGORIES.income = getDropdownOptions('cashflow_income_categories');
  }

  const selCfType = document.getElementById('cashflow-type');
  if (selCfType) {
    onCashflowTypeModalChange(selCfType.value || 'expense');
  }
}
window.populateAllDropdowns = populateAllDropdowns;

function openDropdownManager(groupKey = 'item_categories') {
  currentManagerGroup = groupKey;
  switchDropdownManagerTab(groupKey);
  openModal('modal-dropdown-manager');
}
window.openDropdownManager = openDropdownManager;

function switchDropdownManagerTab(groupKey) {
  currentManagerGroup = groupKey;
  const tabBtns = document.querySelectorAll('.dropdown-tab-btn');
  tabBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.group === groupKey);
  });

  const titleEl = document.getElementById('dropdown-manager-title');
  if (titleEl) {
    titleEl.textContent = `จัดการตัวเลือก: ${DROPDOWN_GROUP_TITLES[groupKey] || groupKey}`;
  }
  const groupLabelEl = document.getElementById('dropdown-current-group-label');
  if (groupLabelEl) {
    groupLabelEl.textContent = `ตัวเลือกในหมวด ${DROPDOWN_GROUP_TITLES[groupKey] || groupKey}`;
  }
  renderDropdownManager();
}
window.switchDropdownManagerTab = switchDropdownManagerTab;

function renderDropdownManager() {
  const container = document.getElementById('dropdown-options-list');
  if (!container) return;
  const options = getDropdownOptions(currentManagerGroup);

  if (!options || options.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.85rem;">
        <i class="fa-solid fa-inbox" style="font-size: 1.5rem; margin-bottom: 6px; display: block; opacity: 0.5;"></i>
        ยังไม่มีตัวเลือกในหมวดนี้ กรุณาเพิ่มตัวเลือกใหม่ด้านบน
      </div>
    `;
    return;
  }

  container.innerHTML = options.map(opt => `
    <div class="dropdown-option-row">
      <div class="dropdown-option-info">
        <span class="dropdown-option-title">${escapeHtml(opt.name)}</span>
        <span class="dropdown-option-key">Key: ${escapeHtml(opt.id)}</span>
      </div>
      <div class="dropdown-option-actions">
        ${currentManagerGroup === 'item_categories' && opt.id === 'investment' ? '<span title="หมวดระบบสำหรับคำนวณพอร์ตลงทุน">🔒 ล็อกค่าระบบ</span>' : `
        <button type="button" class="btn-opt-action" onclick="editDropdownOption('${currentManagerGroup}', '${escapeHtml(opt.id)}')" title="แก้ไขชื่อตัวเลือก">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button type="button" class="btn-opt-action delete" onclick="deleteDropdownOption('${currentManagerGroup}', '${escapeHtml(opt.id)}')" title="ลบตัวเลือกนี้">
          <i class="fa-solid fa-trash"></i>
        </button>`}
      </div>
    </div>
  `).join('');
}
window.renderDropdownManager = renderDropdownManager;

function onAddDropdownOption(e) {
  if (e) e.preventDefault();
  const nameInput = document.getElementById('new-dropdown-opt-name');
  const idInput = document.getElementById('new-dropdown-opt-id');
  if (!nameInput || !nameInput.value.trim()) return;

  const name = nameInput.value.trim();
  let optId = idInput && idInput.value.trim() 
    ? idInput.value.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_')
    : 'opt_' + Date.now();

  if (currentManagerGroup === 'item_categories' && (optId === 'investment' || isInvestmentLabel(name))) {
    showToast('กรุณาใช้หมวดลงทุนที่ล็อกไว้แล้ว ไม่ต้องสร้างแท็กซ้ำ', 'warning');
    return;
  }
  const options = [...getDropdownOptions(currentManagerGroup)];
  if (options.some(o => o.id === optId)) {
    optId = optId + '_' + Math.floor(Math.random() * 1000);
  }

  options.push({
    id: optId,
    name: name,
    shortName: name
  });

  customDropdowns[currentManagerGroup] = options;
  saveCustomDropdowns();
  populateAllDropdowns();
  renderDropdownManager();
  renderApp();

  nameInput.value = '';
  if (idInput) idInput.value = '';
  showToast(`เพิ่มตัวเลือก "${name}" เรียบร้อย`, 'success');
}
window.onAddDropdownOption = onAddDropdownOption;

function editDropdownOption(groupKey, optId) {
  if (groupKey === 'item_categories' && optId === 'investment') {
    showToast('หมวดลงทุนถูกล็อกไว้เพื่อให้คำนวณพอร์ตได้ถูกต้อง', 'warning');
    return;
  }
  const options = [...getDropdownOptions(groupKey)];
  const item = options.find(o => o.id === optId);
  if (!item) return;

  const newName = prompt(`แก้ไขชื่อตัวเลือกสำหรับ "${item.name}":`, item.name);
  if (newName === null || !newName.trim()) return;

  if (groupKey === 'item_categories' && isInvestmentLabel(newName)) {
    showToast('ชื่อหมวดลงทุนสงวนไว้สำหรับหมวดระบบ', 'warning');
    return;
  }
  item.name = newName.trim();
  item.shortName = newName.trim();
  customDropdowns[groupKey] = options;
  saveCustomDropdowns();
  populateAllDropdowns();
  renderDropdownManager();
  renderApp();
  showToast(`บันทึกการแก้ไข "${item.name}" เรียบร้อย`, 'success');
}
window.editDropdownOption = editDropdownOption;

function deleteDropdownOption(groupKey, optId) {
  if (groupKey === 'item_categories' && optId === 'investment') {
    showToast('หมวดลงทุนถูกล็อกไว้เพื่อให้คำนวณพอร์ตได้ถูกต้อง', 'warning');
    return;
  }
  const options = [...getDropdownOptions(groupKey)];
  const item = options.find(o => o.id === optId);
  if (!item) return;

  if (!confirm(`คุณแน่ใจหรือไม่ว่าต้องการลบตัวเลือก "${item.name}" ออกจากระบบ?`)) return;

  const filtered = options.filter(o => o.id !== optId);
  customDropdowns[groupKey] = filtered;
  saveCustomDropdowns();
  populateAllDropdowns();
  renderDropdownManager();
  renderApp();
  showToast(`ลบตัวเลือก "${item.name}" เรียบร้อย`, 'info');
}
window.deleteDropdownOption = deleteDropdownOption;

function resetDropdownGroupToDefault(groupKey = currentManagerGroup) {
  const defaultOpts = DEFAULT_DROPDOWNS[groupKey] || [];
  if (!confirm(`ต้องการคืนค่าตัวเลือกเริ่มต้นสำหรับ "${DROPDOWN_GROUP_TITLES[groupKey] || groupKey}" หรือไม่?`)) return;

  customDropdowns[groupKey] = JSON.parse(JSON.stringify(defaultOpts));
  saveCustomDropdowns();
  populateAllDropdowns();
  renderDropdownManager();
  renderApp();
  showToast(`คืนค่าเริ่มต้นสำหรับ ${DROPDOWN_GROUP_TITLES[groupKey] || groupKey} เรียบร้อย`, 'success');
}
window.resetDropdownGroupToDefault = resetDropdownGroupToDefault;

// Format Thai Currency
function formatMoney(amount) {
  return '฿' + Number(amount || 0).toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

// Helper to check if source is non-card cash
function isCashSource(sourceId) {
  return sourceId && (sourceId.startsWith('cash_') || sourceId === 'cash');
}

// Get Source Display Name & Tag
function getSourceInfo(sourceId) {
  if (sourceId === 'cash_bank' || sourceId === 'cash' || sourceId === 'cash_port') {
    return { name: 'เงินสด / บัญชีธนาคาร', tag: 'เงินสด', isCard: false };
  }
  const card = cards.find(c => c.id === sourceId);
  if (card) {
    return { name: card.name, tag: card.name, isCard: true, card };
  }
  return { name: 'ไม่ระบุแหล่งเงิน', tag: 'ไม่ระบุ', isCard: false };
}

// Calculate Credit Card Debt (Excluding pure cash investments)
function getCardTotal(cardId) {
  if (isCashSource(cardId)) return 0;
  return items
    .filter(it => it.cardId === cardId && it.status !== 'paid')
    .reduce((sum, it) => sum + Number(it.amount || 0), 0);
}

// Helper to calculate difference between total remaining installment payment vs principal amount
function getItemInstallmentDiff(item) {
  const remaining = item.remainingInstallments !== undefined && item.remainingInstallments !== null && item.remainingInstallments !== ''
    ? parseInt(item.remainingInstallments, 10)
    : (item.totalInstallments ? Math.max(0, parseInt(item.totalInstallments, 10) - (parseInt(item.currentInstallment, 10) || 1) + 1) : null);
  const monthly = parseFloat(item.monthlyPayment);
  const amount = Number(item.amount || 0);

  if (remaining && remaining > 0 && monthly && monthly > 0) {
    const totalActual = remaining * monthly;
    const diff = totalActual - amount;
    return {
      hasDiff: Math.abs(diff) >= 0.5,
      diff,
      totalActual,
      remaining,
      monthly
    };
  }
  return { hasDiff: false, diff: 0, totalActual: amount, remaining: 0, monthly: 0 };
}

// Helper to calculate total installment difference across a card's items
function getCardInstallmentDiff(cardId) {
  const cardItems = items.filter(it => it.cardId === cardId && it.status !== 'paid');
  let totalDiff = 0;
  let totalActual = 0;
  let hasAnyDiff = false;

  cardItems.forEach(it => {
    const info = getItemInstallmentDiff(it);
    if (info.hasDiff) {
      hasAnyDiff = true;
      totalDiff += info.diff;
      totalActual += info.totalActual;
    } else {
      totalActual += Number(it.amount || 0);
    }
  });

  return {
    hasDiff: hasAnyDiff && Math.abs(totalDiff) >= 0.5,
    totalDiff,
    totalActual
  };
}

// Helper to format remaining installment badge and info
function formatInstallmentBadge(item) {
  const current = parseInt(item.currentInstallment, 10);
  const total = parseInt(item.totalInstallments, 10);
  const monthly = parseFloat(item.monthlyPayment);
  const diffInfo = getItemInstallmentDiff(item);
  
  let remaining = null;
  if (item.remainingInstallments !== undefined && item.remainingInstallments !== null && item.remainingInstallments !== '') {
    remaining = parseInt(item.remainingInstallments, 10);
  } else if (total && total > 0) {
    const curr = current || 1;
    remaining = Math.max(0, total - curr + 1);
  }

  if (remaining !== null && !isNaN(remaining)) {
    return `
      <div>
        <span class="installment-pill" title="ผ่อนชำระ: เหลือ ${remaining} งวด">
          <i class="fa-solid fa-hourglass-half"></i> <strong class="remaining-highlight">เหลือ ${remaining} งวด</strong>
          ${total ? `<span style="opacity: 0.85; margin-left: 3px; font-weight: 500;">(งวด ${current || 1}/${total})</span>` : ''}
        </span>
        ${monthly ? `<div class="installment-monthly-text"><i class="fa-solid fa-coins" style="font-size: 0.7rem; color: var(--color-warning);"></i> ผ่อนเดือนละ ${formatMoney(monthly)}</div>` : ''}
        ${diffInfo.hasDiff ? `
          <div class="installment-diff-text">
            <span>ส่วนต่าง:</span>
            <strong style="color: ${diffInfo.diff > 0 ? 'var(--color-danger)' : 'var(--color-success)'};">
              ${diffInfo.diff > 0 ? '+' : ''}${formatMoney(diffInfo.diff)}
            </strong>
            <small style="opacity: 0.8;">(ผ่อนจริง ${formatMoney(diffInfo.totalActual)})</small>
          </div>
        ` : ''}
        ${item.installmentInfo ? `<div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">${escapeHtml(item.installmentInfo)}</div>` : ''}
      </div>
    `;
  }

  if (monthly) {
    return `
      <div>
        <span class="installment-pill" style="border-color: rgba(99, 102, 241, 0.3);">
          <i class="fa-solid fa-calendar-check"></i> <strong class="remaining-highlight">ผ่อนชำระ</strong>
        </span>
        <div class="installment-monthly-text"><i class="fa-solid fa-coins" style="font-size: 0.7rem; color: var(--color-warning);"></i> ผ่อนเดือนละ ${formatMoney(monthly)}</div>
        ${item.installmentInfo ? `<div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">${escapeHtml(item.installmentInfo)}</div>` : ''}
      </div>
    `;
  }

  if (item.installmentInfo) {
    return `<div style="font-size: 0.82rem; color: var(--text-primary);"><i class="fa-regular fa-clock" style="color: var(--color-info);"></i> ${escapeHtml(item.installmentInfo)}</div>`;
  }

  return `<span style="color: var(--text-muted);">-</span>`;
}

// Thai Month Definition & Month Selector State (Current Month + 3 Future Months)
const THAI_MONTH_NAMES = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

let selectedSummaryYear = new Date().getFullYear();
let selectedSummaryMonth = new Date().getMonth(); // 0-11

function getThaiYear(year) {
  return year + 543;
}

// Dynamic Monthly Summaries Cache (computed live from database/items)
const MONTHLY_JSON_FALLBACK = {};

function getMonthSummaryData(year, month) {
  const mNum = month + 1;
  const monthKey = `${year}-${String(mNum).padStart(2, '0')}`;
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const monthDiff = (year - curYear) * 12 + (month - curMonth);

  // If no items at all, everything is 0
  if (!items || items.length === 0) {
    return {
      exists: true,
      month: monthKey,
      totalDue: 0,
      lentDue: 0,
      personalDue: 0,
      installmentDue: 0,
      fixedDue: 0,
      notes: ''
    };
  }

  // Current month calculation
  if (monthDiff === 0) {
    const unpaidItems = items.filter(it => it.status !== 'paid');
    const cardItems = unpaidItems.filter(it => !isCashSource(it.cardId));
    const totalDue = cardItems.reduce((s, it) => s + Number(it.amount || 0), 0);
    const lentDue = cardItems.filter(it => it.category === 'lent').reduce((s, it) => s + Number(it.amount || 0), 0);
    const personalDue = cardItems.filter(it => it.category !== 'lent' && it.category !== 'investment').reduce((s, it) => s + Number(it.amount || 0), 0);
    const installmentDue = cardItems.filter(it => it.category === 'installment').reduce((s, it) => s + Number(it.amount || 0), 0);
    const fixedDue = cardItems.filter(it => it.category === 'fixed').reduce((s, it) => s + Number(it.amount || 0), 0);

    return {
      exists: true,
      month: monthKey,
      totalDue,
      lentDue,
      personalDue,
      installmentDue,
      fixedDue,
      notes: `สรุปยอดรอบบิลเดือน ${THAI_MONTH_NAMES[month]}`
    };
  }

  // Future month calculation (installments & fixed recurring)
  if (monthDiff > 0) {
    let installmentDue = 0;
    let lentDue = 0;
    let fixedDue = 0;

    items.forEach(it => {
      if (it.category === 'fixed') {
        fixedDue += Number(it.amount || 0);
      }
      if (it.category === 'installment' && it.monthlyPayment && it.remainingInstallments) {
        if (it.remainingInstallments > monthDiff) {
          installmentDue += Number(it.monthlyPayment || 0);
        }
      }
      if (it.category === 'lent' && it.monthlyPayment && it.remainingInstallments) {
        if (it.remainingInstallments > monthDiff) {
          lentDue += Number(it.monthlyPayment || 0);
        }
      }
    });

    const personalDue = installmentDue + fixedDue;
    const totalDue = lentDue + personalDue;

    return {
      exists: true,
      month: monthKey,
      totalDue,
      lentDue,
      personalDue,
      installmentDue,
      fixedDue,
      notes: `ประมาณการยอดเดือน ${THAI_MONTH_NAMES[month]}`
    };
  }

  // Past month (check if cached or return 0)
  if (MONTHLY_JSON_FALLBACK[monthKey]) {
    return {
      exists: true,
      ...MONTHLY_JSON_FALLBACK[monthKey]
    };
  }

  return {
    exists: true,
    month: monthKey,
    totalDue: 0,
    lentDue: 0,
    personalDue: 0,
    installmentDue: 0,
    fixedDue: 0,
    notes: ''
  };
}

async function fetchMonthSummaryJson(year, month) {
  return getMonthSummaryData(year, month);
}

function initMonthSelector() {
  const input = document.getElementById('summary-month-input');
  if (!input) return;

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();

  const currentValue = `${selectedSummaryYear}-${String(selectedSummaryMonth + 1).padStart(2, '0')}`;
  input.value = currentValue;

  // Update badge tag
  const elTag = document.getElementById('month-badge-current-tag');
  const monthDiff = (selectedSummaryYear - curYear) * 12 + (selectedSummaryMonth - curMonth);
  const mName = THAI_MONTH_NAMES[selectedSummaryMonth];
  const yThai = getThaiYear(selectedSummaryYear);

  if (elTag) {
    if (monthDiff === 0) {
      elTag.className = 'month-current-tag';
      elTag.textContent = `${mName} ${yThai} (เดือนปัจจุบัน)`;
    } else if (monthDiff > 0) {
      elTag.className = 'month-current-tag future';
      elTag.textContent = `${mName} ${yThai} (อีก ${monthDiff} เดือน)`;
    } else {
      elTag.className = 'month-current-tag future';
      elTag.textContent = `${mName} ${yThai} (ย้อนหลัง ${Math.abs(monthDiff)} เดือน)`;
    }
  }
}

function onSummaryMonthInputChange(val) {
  if (!val) return;
  const [y, m] = val.split('-').map(n => parseInt(n, 10));
  selectedSummaryYear = y;
  selectedSummaryMonth = m - 1;
  saveData();
  initMonthSelector();
  updateMonthSummary();
}

function changeSummaryMonth(delta) {
  const targetDate = new Date(selectedSummaryYear, selectedSummaryMonth + delta, 1);
  selectedSummaryYear = targetDate.getFullYear();
  selectedSummaryMonth = targetDate.getMonth();
  saveData();
  initMonthSelector();
  updateMonthSummary();
}

function resetToCurrentMonth() {
  const now = new Date();
  selectedSummaryYear = now.getFullYear();
  selectedSummaryMonth = now.getMonth();
  saveData();
  initMonthSelector();
  updateMonthSummary();
  showToast('กลับสู่ยอดสรุปเดือนปัจจุบันแล้ว', 'info');
}

async function updateMonthSummary() {
  const curYear = new Date().getFullYear();
  const curMonth = new Date().getMonth();
  const monthDiff = (selectedSummaryYear - curYear) * 12 + (selectedSummaryMonth - curMonth);
  const isCurrentMonth = monthDiff === 0;

  const mName = THAI_MONTH_NAMES[selectedSummaryMonth];
  const yThai = getThaiYear(selectedSummaryYear);

  const elTotal = document.getElementById('month-summary-total-due');
  const elLent = document.getElementById('month-summary-lent-due');
  const elPersonal = document.getElementById('month-summary-personal-due');
  const elTag = document.getElementById('month-badge-current-tag');
  const elDesc = document.getElementById('month-summary-due-desc');
  const elLentDesc = document.getElementById('month-summary-lent-desc');
  const elPersonalDesc = document.getElementById('month-summary-personal-desc');

  const summary = getMonthSummaryData(selectedSummaryYear, selectedSummaryMonth);

  if (elTotal) elTotal.textContent = formatMoney(summary.totalDue);
  if (elLent) elLent.textContent = formatMoney(summary.lentDue);
  if (elPersonal) elPersonal.textContent = formatMoney(summary.personalDue);

  if (elTag) {
    if (isCurrentMonth) {
      elTag.className = 'month-current-tag';
      elTag.textContent = 'เดือนปัจจุบัน';
    } else if (monthDiff > 0) {
      elTag.className = 'month-current-tag future';
      elTag.textContent = `อีก ${monthDiff} เดือนข้างหน้า`;
    } else {
      elTag.className = 'month-current-tag future';
      elTag.textContent = `ย้อนหลัง ${Math.abs(monthDiff)} เดือน`;
    }
  }

  if (elDesc) {
    elDesc.textContent = isCurrentMonth 
      ? `รอบบิลสิ้นเดือน ${mName}` 
      : `ประมาณการสิ้นเดือน ${mName} ${yThai}`;
  }
  if (elLentDesc) {
    elLentDesc.textContent = summary.lentDue > 0 ? `เก็บคืนในเดือน ${mName}` : 'ไม่มียอดเรียกเก็บ';
  }
  if (elPersonalDesc) {
    elPersonalDesc.textContent = (summary.installmentDue > 0 || summary.fixedDue > 0)
      ? `ผ่อน ${formatMoney(summary.installmentDue)} + ประจำ ${formatMoney(summary.fixedDue)}`
      : 'ภาระส่วนตัว';
  }
}

// Main Render Function
function renderApp() {
  initMonthSelector();
  initCashflowMonthSelector();
  updateMonthSummary();
  updateMetrics();
  renderOverviewDashboard();
  renderOverviewKeepNotesWidget();
  renderKeepNotes();
  renderProjects();
  renderDashboardCards();
  renderAccordionCards();
  renderAllItemsTable();
  renderInvestmentPortfolio();
  renderLentTracker();
  renderCashflow();
  updateCardSelectOptions();
  updateItemNameDatalist();
  renderCharts();
  document.querySelectorAll('#sidebar-card-count, #dashboard-card-count').forEach(el => {
    el.textContent = cards.length;
  });
}

// Dynamic Datalist for Item Names
function updateItemNameDatalist() {
  const datalist = document.getElementById('item-suggestions');
  if (!datalist) return;

  const defaultSuggestions = [
    'เติมน้ำมัน', '7-11', 'Big C', 'Lotus', 'IKEA', 'Shopee', 'Lazada', 
    'Google Gemini', 'Open AI', 'Netflix', 'ผ่อนมือถือ', 'กิ๊กยืม', 'กิ๊ก TV',
    'กองทุนรวม K-USXNDQ', 'กองทุนรวม SCBAM', 'หุ้น PTTEP', 'หุ้น DELTA', 'ทองคำ 96.5%', 'Bitcoin (BTC)'
  ];
  const existingNames = items.map(it => it.name.trim()).filter(Boolean);
  const combined = Array.from(new Set([...defaultSuggestions, ...existingNames]));

  datalist.innerHTML = combined.map(name => `<option value="${escapeHtml(name)}">`).join('');
}

// 1. Update Metrics Cards
function updateMetrics() {
  const unpaidItems = items.filter(it => it.status !== 'paid');
  const cardItems = unpaidItems.filter(it => !isCashSource(it.cardId));
  const totalDebt = cardItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  
  const investItems = unpaidItems.filter(it => it.category === 'investment');
  const totalInvest = investItems.reduce((s, it) => s + Number(it.amount || 0), 0);

  const lentItems = cardItems.filter(it => it.category === 'lent');
  const totalLent = lentItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  
  const personalItems = cardItems.filter(it => it.category !== 'lent' && it.category !== 'investment');
  const totalPersonal = personalItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  
  const totalLimit = cards.reduce((s, c) => s + Number(c.limit || 0), 0);
  const remainingLimit = Math.max(0, totalLimit - totalDebt);

  document.getElementById('stat-total-debt').textContent = formatMoney(totalDebt);
  document.getElementById('stat-card-usage-desc').textContent = `จาก ${cards.length} บัตรที่เปิดใช้งาน`;

  // Dashboard Investment Card
  const dashInvestEl = document.getElementById('stat-dashboard-invest-total');
  const dashInvestCountEl = document.getElementById('stat-dashboard-invest-count');
  if (dashInvestEl) dashInvestEl.textContent = formatMoney(totalInvest);
  if (dashInvestCountEl) dashInvestCountEl.textContent = `${investItems.length} รายการ (บัตร + เงินสด)`;

  document.getElementById('stat-lent-debt').textContent = formatMoney(totalLent);
  document.getElementById('stat-lent-count').textContent = `${lentItems.length} รายการ (มีคนยืม)`;

  document.getElementById('stat-personal-debt').textContent = formatMoney(totalPersonal);
  document.getElementById('stat-personal-count').textContent = `${personalItems.length} รายการ (ใช้จ่ายทั่วไป)`;

  document.getElementById('stat-total-limit').textContent = formatMoney(totalLimit);
  document.getElementById('stat-limit-remaining').textContent = `วงเงินคงเหลือรวม ${formatMoney(remainingLimit)}`;
  
  document.getElementById('lent-tracker-total').textContent = formatMoney(totalLent);
}

// Bank Logos State (Custom Uploads in LocalStorage)
let customBankLogos = {};

function loadBankLogos() {
  try {
    const saved = localStorage.getItem('cb_bank_logos');
    customBankLogos = saved ? JSON.parse(saved) : {};
  } catch(e) {
    customBankLogos = {};
  }
}

function saveBankLogos() {
  localStorage.setItem('cb_bank_logos', JSON.stringify(customBankLogos));
  saveData();
}

function getCustomBankLogo(bankKey) {
  if (!bankKey) return null;
  const key = bankKey.toLowerCase().trim();
  return customBankLogos[key] || null;
}

// Group Definition Helper - only returns custom uploaded user PNG, otherwise returns null
function getGroupLogoSvg(bankId) {
  if (!bankId) return null;
  const custom = getCustomBankLogo(bankId);
  if (custom) {
    return `<img src="${custom}" class="group-bank-custom-img" alt="${escapeHtml(bankId)}">`;
  }
  return null;
}

function getBankGroupInfo(bankKey, cardName = '') {
  const normalizedKey = (bankKey || '').toLowerCase();
  const name = (cardName || '').toLowerCase();

  if (normalizedKey === 'ktc' || name.includes('ktc')) {
    return { id: 'ktc', title: 'กลุ่มบัตร KTC (เคทีซี / กรุงไทย)', iconClass: 'icon-ktc', logoSvg: getGroupLogoSvg('ktc'), icon: 'fa-solid fa-credit-card' };
  }
  if (normalizedKey === 'cardx' || normalizedKey === 'scb' || name.includes('card x') || name.includes('scb')) {
    return { id: 'cardx', title: 'กลุ่มบัตร Card X / SCB (ไทยพาณิชย์)', iconClass: 'icon-cardx', logoSvg: getGroupLogoSvg('cardx'), icon: 'fa-solid fa-gem' };
  }
  if (normalizedKey === 'krungsri' || name.includes('krungsri') || name.includes('first choice') || name.includes('firstchoice') || name.includes('t1')) {
    return { id: 'krungsri', title: 'กลุ่มบัตรกรุงศรี (Krungsri / First Choice / T1)', iconClass: 'icon-krungsri', logoSvg: getGroupLogoSvg('krungsri'), icon: 'fa-solid fa-coins' };
  }
  if (normalizedKey === 'kbank' || name.includes('kbank') || name.includes('กสิกร')) {
    return { id: 'kbank', title: 'กลุ่มบัตร KBANK (กสิกรไทย)', iconClass: 'icon-kbank', logoSvg: getGroupLogoSvg('kbank'), icon: 'fa-solid fa-building-columns' };
  }
  if (normalizedKey === 'ttb' || name.includes('ttb')) {
    return { id: 'ttb', title: 'กลุ่มบัตร TTB (ทีเอ็มบีธนชาต)', iconClass: 'icon-ttb', logoSvg: getGroupLogoSvg('ttb'), icon: 'fa-solid fa-shield' };
  }
  if (normalizedKey === 'uob' || name.includes('uob')) {
    return { id: 'uob', title: 'กลุ่มบัตร UOB / Citi (ยูโอบี)', iconClass: 'icon-uob', logoSvg: getGroupLogoSvg('uob'), icon: 'fa-solid fa-globe' };
  }
  if (normalizedKey === 'aeon' || name.includes('aeon')) {
    return { id: 'aeon', title: 'กลุ่มบัตร AEON (อิออน)', iconClass: 'icon-aeon', logoSvg: getGroupLogoSvg('aeon'), icon: 'fa-solid fa-bolt' };
  }

  // Look up in custom card_banks list
  const banksList = typeof getDropdownOptions === 'function' ? getDropdownOptions('card_banks') : [];
  const customBank = banksList.find(b => b.id.toLowerCase() === normalizedKey);
  if (customBank) {
    return {
      id: customBank.id,
      title: customBank.name,
      iconClass: 'icon-' + customBank.id,
      logoSvg: getGroupLogoSvg(customBank.id),
      icon: 'fa-solid fa-building-columns'
    };
  }

  return { id: 'other', title: 'สถาบันการเงินอื่นๆ (Other)', iconClass: 'icon-default', logoSvg: null, icon: 'fa-solid fa-wallet' };
}

function getTypeGroupInfo(typeKey) {
  const typesList = typeof getDropdownOptions === 'function' ? getDropdownOptions('card_types') : [];
  const customType = typesList.find(t => t.id.toLowerCase() === (typeKey || '').toLowerCase());
  if (customType) {
    return {
      id: customType.id,
      title: customType.name,
      iconClass: 'icon-' + customType.id,
      logoSvg: null,
      icon: 'fa-solid fa-credit-card'
    };
  }

  switch (typeKey) {
    case 'credit': return { id: 'credit', title: 'บัตรเครดิต (Credit Cards)', iconClass: 'icon-ktc', logoSvg: null, icon: 'fa-solid fa-credit-card' };
    case 'cash': return { id: 'cash', title: 'บัตรกดเงินสด (Cash Cards)', iconClass: 'icon-cardx', logoSvg: null, icon: 'fa-solid fa-money-bill-wave' };
    case 'line': return { id: 'line', title: 'สินเชื่อหมุนเวียน / ผ่อนสินค้า (Line of Credit)', iconClass: 'icon-krungsri', logoSvg: null, icon: 'fa-solid fa-receipt' };
    default: return { id: 'other', title: 'ประเภทอื่นๆ', iconClass: 'icon-default', logoSvg: null, icon: 'fa-solid fa-tag' };
  }
}

// Bank Logo Helper for Individual Card Tiles - returns custom uploaded PNG or empty
function getBankLogoSvg(bankKey, cardName = '') {
  const custom = getCustomBankLogo(bankKey);
  if (custom) {
    return `<img src="${custom}" class="card-bank-custom-img" alt="logo">`;
  }
  return '';
}

function getNetworkLogoSvg(cardName = '', cardType = '') {
  const name = (cardName || '').toLowerCase();
  
  if (name.includes('visa')) {
    return `
      <svg class="network-svg" viewBox="0 0 64 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <text x="2" y="18" font-family="'Plus Jakarta Sans', sans-serif" font-style="italic" font-weight="900" font-size="20" fill="#FFFFFF" letter-spacing="1">VISA</text>
      </svg>
    `;
  }
  if (name.includes('master') || name.includes('mastercard')) {
    return `
      <svg class="network-svg" viewBox="0 0 48 30" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="15" cy="15" r="13" fill="#EB001B"/>
        <circle cx="33" cy="15" r="13" fill="#F79E1B" fill-opacity="0.88"/>
      </svg>
    `;
  }
  if (name.includes('jcb')) {
    return `
      <svg class="network-svg" viewBox="0 0 45 30" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="45" height="30" rx="4" fill="#FFFFFF"/>
        <rect x="3" y="3" width="12" height="24" rx="2" fill="#0079C1"/>
        <rect x="16" y="3" width="12" height="24" rx="2" fill="#E60012"/>
        <rect x="29" y="3" width="12" height="24" rx="2" fill="#00873F"/>
        <text x="6" y="20" font-family="sans-serif" font-weight="900" font-size="11" fill="#FFF">JCB</text>
      </svg>
    `;
  }
  if (cardType === 'cash' || name.includes('cash') || name.includes('proud') || name.includes('speedy')) {
    return `
      <span style="font-size: 0.72rem; font-weight: 800; background: rgba(255,255,255,0.2); padding: 3px 8px; border-radius: 4px; letter-spacing: 0.5px;">CASH CARD</span>
    `;
  }
  if (cardType === 'line' || name.includes('choice')) {
    return `
      <span style="font-size: 0.72rem; font-weight: 800; background: rgba(255,255,255,0.2); padding: 3px 8px; border-radius: 4px; letter-spacing: 0.5px;">CREDIT LINE</span>
    `;
  }
  return `
    <svg class="network-svg" viewBox="0 0 64 22" fill="none" xmlns="http://www.w3.org/2000/svg">
      <text x="2" y="18" font-family="'Plus Jakarta Sans', sans-serif" font-style="italic" font-weight="900" font-size="20" fill="#FFFFFF" letter-spacing="1">VISA</text>
    </svg>
  `;
}

// LocalStorage helpers for Collapsible Groups and Hidden Cards
function getCollapsedGroups() {
  try { return JSON.parse(localStorage.getItem('cb_collapsed_groups') || '{}'); } catch(e) { return {}; }
}
function setCollapsedGroups(data) {
  localStorage.setItem('cb_collapsed_groups', JSON.stringify(data));
}
function getHiddenCardIds() {
  try { return JSON.parse(localStorage.getItem('cb_hidden_cards') || '[]'); } catch(e) { return []; }
}
function setHiddenCardIds(data) {
  localStorage.setItem('cb_hidden_cards', JSON.stringify(data));
}
function isHideZeroDebt() {
  return localStorage.getItem('cb_hide_zero_debt') === 'true';
}

function toggleGroupCollapse(groupId) {
  const collapsed = getCollapsedGroups();
  collapsed[groupId] = !collapsed[groupId];
  setCollapsedGroups(collapsed);
  renderDashboardCards();
}

function toggleCollapseAllGroups() {
  const collapsed = getCollapsedGroups();
  const hasAnyCollapsed = Object.values(collapsed).some(v => v === true);
  const newObj = {};
  if (!hasAnyCollapsed) {
    // Collapse all
    cards.forEach(c => {
      const g = getBankGroupInfo(c.bank, c.name);
      newObj[g.id] = true;
      newObj[`due-${c.dueDay || 0}`] = true;
      newObj[c.type] = true;
    });
  }
  setCollapsedGroups(newObj);
  renderDashboardCards();
}

function toggleHideZeroDebtCards() {
  const current = isHideZeroDebt();
  localStorage.setItem('cb_hide_zero_debt', (!current).toString());
  renderDashboardCards();
}

function hideSingleCard(cardId, e) {
  if (e) e.stopPropagation();
  const hidden = getHiddenCardIds();
  if (!hidden.includes(cardId)) {
    hidden.push(cardId);
    setHiddenCardIds(hidden);
    renderDashboardCards();
  }
}

function unhideAllCards() {
  setHiddenCardIds([]);
  renderDashboardCards();
}

// 2. Render Grouped Dashboard Card Tiles
function renderDashboardCards() {
  const container = document.getElementById('dashboard-cards-grid');
  const searchTerm = (document.getElementById('dashboard-search')?.value || '').toLowerCase().trim();

  // Update Toolbar buttons state
  const btnHideZero = document.getElementById('btn-toggle-hide-zero');
  const btnCollapseAll = document.getElementById('btn-toggle-collapse-all');
  const collapseText = document.getElementById('toggle-collapse-text');
  const isZeroHidden = isHideZeroDebt();
  const collapsedGroups = getCollapsedGroups();
  const hiddenCardIds = getHiddenCardIds();
  const isAnyCollapsed = Object.values(collapsedGroups).some(v => v === true);

  if (btnHideZero) {
    if (isZeroHidden) {
      btnHideZero.classList.add('btn-filter-active');
      btnHideZero.innerHTML = '<i class="fa-solid fa-eye"></i> <span>แสดงบัตรยอด 0฿</span>';
    } else {
      btnHideZero.classList.remove('btn-filter-active');
      btnHideZero.innerHTML = '<i class="fa-solid fa-eye-slash"></i> <span>ซ่อนบัตรยอด 0฿</span>';
    }
  }

  if (btnCollapseAll && collapseText) {
    if (isAnyCollapsed) {
      btnCollapseAll.innerHTML = '<i class="fa-solid fa-folder-open"></i> <span id="toggle-collapse-text">ขยายทุกกลุ่ม</span>';
    } else {
      btnCollapseAll.innerHTML = '<i class="fa-solid fa-folder-minus"></i> <span id="toggle-collapse-text">ย่อทุกกลุ่ม</span>';
    }
  }

  container.innerHTML = '';

  if (cards.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 4rem 2rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 2px dashed var(--border-glass);">
        <i class="fa-solid fa-credit-card" style="font-size: 3rem; color: var(--accent-primary); margin-bottom: 1rem; opacity: 0.8;"></i>
        <h3 style="font-size: 1.3rem; margin-bottom: 0.5rem;">ยังไม่มีข้อมูลบัตร</h3>
        <p style="color: var(--text-secondary); max-width: 480px; margin: 0 auto 1.5rem;">
          เริ่มต้นด้วยการเพิ่มบัตรที่คุณถืออยู่ แล้วเพิ่มรายการแจกแจงยอดในบัตรได้เลย
        </p>
        <button class="btn btn-primary" onclick="openAddCardModal()" style="font-size: 1rem; padding: 0.8rem 1.6rem;">
          <i class="fa-solid fa-plus"></i> เพิ่มบัตรใบแรกของคุณ
        </button>
      </div>
    `;
    return;
  }

  // If there are manually hidden cards, show Unhide Banner
  if (hiddenCardIds.length > 0) {
    const banner = document.createElement('div');
    banner.className = 'unhide-banner';
    banner.innerHTML = `
      <div>
        <i class="fa-solid fa-eye-slash" style="color: var(--accent-primary); margin-right: 6px;"></i>
        กำลังซ่อนบัตรอยู่ <strong>${hiddenCardIds.length}</strong> ใบ
      </div>
      <button class="btn btn-outline btn-sm" onclick="unhideAllCards()">
        <i class="fa-solid fa-eye"></i> แสดงบัตรที่ซ่อนทั้งหมด
      </button>
    `;
    container.appendChild(banner);
  }

  // Filter Cards based on search, hidden list, and zero-debt filter
  const filteredCards = cards.filter(card => {
    if (hiddenCardIds.includes(card.id)) return false;
    
    const cardDebt = getCardTotal(card.id);
    if (isZeroHidden && cardDebt <= 0) return false;

    if (!searchTerm) return true;
    const matchCard = card.name.toLowerCase().includes(searchTerm);
    const cardItems = items.filter(it => it.cardId === card.id);
    const matchItem = cardItems.some(it => 
      it.name.toLowerCase().includes(searchTerm) || 
      (it.borrower && it.borrower.toLowerCase().includes(searchTerm)) ||
      (it.notes && it.notes.toLowerCase().includes(searchTerm))
    );
    return matchCard || matchItem;
  });

  if (filteredCards.length === 0) {
    const emptyNotice = document.createElement('div');
    emptyNotice.style.textAlign = 'center';
    emptyNotice.style.padding = '3rem';
    emptyNotice.style.color = 'var(--text-muted)';
    emptyNotice.innerHTML = `
      <i class="fa-solid fa-magnifying-glass" style="font-size: 2rem; margin-bottom: 10px;"></i>
      <p>ไม่พบบัตรที่ตรงกับเงื่อนไขการค้นหา/การซ่อน</p>
      ${(hiddenCardIds.length > 0 || isZeroHidden) ? `
        <button class="btn btn-outline btn-sm" style="margin-top: 8px;" onclick="unhideAllCards(); if(isHideZeroDebt()) toggleHideZeroDebtCards();">
          <i class="fa-solid fa-rotate-left"></i> แสดงบัตรทั้งหมด
        </button>
      ` : ''}
    `;
    container.appendChild(emptyNotice);
    return;
  }

  // Build Groups
  const groupsMap = {};

  filteredCards.forEach(card => {
    let groupKey = 'all';
    let groupInfo = { id: 'all', title: 'บัตรทั้งหมด', iconClass: 'icon-default', icon: 'fa-solid fa-credit-card' };

    if (currentGroupBy === 'bank') {
      groupInfo = getBankGroupInfo(card.bank, card.name);
      groupKey = groupInfo.id;
    } else if (currentGroupBy === 'type') {
      groupInfo = getTypeGroupInfo(card.type);
      groupKey = groupInfo.id;
    } else if (currentGroupBy === 'dueDate') {
      const day = card.dueDay ? `วันที่ ${card.dueDay}` : 'ไม่ระบุวัน';
      groupKey = `due-${card.dueDay || 0}`;
      groupInfo = { id: groupKey, title: `ครบกำหนดชำระ: ${day} ของเดือน`, iconClass: 'icon-ttb', icon: 'fa-regular fa-calendar-check' };
    }

    if (!groupsMap[groupKey]) {
      groupsMap[groupKey] = {
        info: groupInfo,
        cards: [],
        totalDebt: 0,
        totalLimit: 0
      };
    }

    const cardDebt = getCardTotal(card.id);
    groupsMap[groupKey].cards.push(card);
    groupsMap[groupKey].totalDebt += cardDebt;
    groupsMap[groupKey].totalLimit += Number(card.limit || 0);
  });

  // Render Each Group Block
  Object.values(groupsMap).forEach(group => {
    const isCollapsed = collapsedGroups[group.info.id] === true;
    const groupBlock = document.createElement('div');
    groupBlock.className = `card-group-block ${isCollapsed ? 'collapsed' : ''}`;

    if (currentGroupBy !== 'none') {
      groupBlock.innerHTML = `
        <div class="card-group-header" onclick="toggleGroupCollapse('${group.info.id}')" title="คลิกเพื่อย่อ/ขยายกลุ่มบัตรนี้">
          <div class="group-title-badge">
            <div class="group-badge-icon ${group.info.iconClass}">
              ${group.info.logoSvg || `<i class="${group.info.icon}"></i>`}
            </div>
            <div>
              <h3>
                ${group.info.title}
                <span class="group-card-count">${group.cards.length} ใบ</span>
              </h3>
            </div>
          </div>
          <div class="group-summary-stats">
            <div class="group-stat-item">
              <span class="lbl">ยอดหนี้รวมกลุ่มนี้</span>
              <span class="val debt">${formatMoney(group.totalDebt)}</span>
            </div>
            <div class="group-stat-item">
              <span class="lbl">วงเงินรวมกลุ่มนี้</span>
              <span class="val">${formatMoney(group.totalLimit)}</span>
            </div>
            <button class="btn-group-toggle" title="${isCollapsed ? 'ขยายกลุ่มนี้' : 'ย่อกลุ่มนี้'}">
              <i class="fa-solid fa-chevron-down"></i>
            </button>
          </div>
        </div>
      `;
    }

    const cardsRow = document.createElement('div');
    cardsRow.className = 'cards-grid';

    group.cards.forEach(card => {
      const cardItems = items.filter(it => it.cardId === card.id);
      const cardTotal = getCardTotal(card.id);
      const remaining = card.limit ? Math.max(0, card.limit - cardTotal) : null;
      const cardDiff = getCardInstallmentDiff(card.id);

      const tile = document.createElement('div');
      tile.className = 'card-tile';
      tile.innerHTML = `
        <button class="btn-card-hide" onclick="hideSingleCard('${card.id}', event)" title="ซ่อนบัตรใบนี้">
          <i class="fa-solid fa-eye-slash"></i>
        </button>

        <div class="card-visual ${card.color || 'gradient-dark'}">
          <div class="card-visual-top">
            <div class="card-top-left">
              <div class="card-chip-container">
                <span class="card-chip"></span>
                <i class="fa-solid fa-wifi contactless-wave"></i>
              </div>
            </div>
            ${getBankLogoSvg(card.bank, card.name) ? `
              <div class="bank-logo-badge">
                ${getBankLogoSvg(card.bank, card.name)}
              </div>
            ` : ''}
          </div>

          <div class="card-visual-name">
            <span>${escapeHtml(card.name)}</span>
          </div>

          <div class="card-visual-bottom">
            <div class="card-visual-meta">
              <span>สรุปยอด: วันที่ ${card.statementDay || '-'} | ครบกำหนด: วันที่ ${card.dueDay || '-'}</span>
              <span>วงเงิน: ${card.limit ? formatMoney(card.limit) : 'ไม่ระบุ'}</span>
            </div>
            <div class="card-network-logo">
              ${getNetworkLogoSvg(card.name, card.type)}
            </div>
          </div>
        </div>

        <div class="card-tile-body">
          <div class="card-total-box">
            <div>
              <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 2px;">
                <span class="lbl">ยอดรวมที่ต้องจ่าย</span>
                ${cardDiff.hasDiff ? `
                  <span class="diff-hanging-badge ${cardDiff.totalDiff > 0 ? 'positive' : 'negative'}" title="ส่วนต่างกำไร/รายได้ยอดผ่อนจริง">
                    ${cardDiff.totalDiff > 0 ? '+' : ''}${formatMoney(cardDiff.totalDiff)}
                  </span>
                ` : ''}
              </div>
              <div class="amt">
                ${formatMoney(cardTotal)}
                ${cardDiff.hasDiff ? `<span class="amt-actual-sub" title="ยอดรวมที่จะต้องผ่อนจ่ายจริง">(ผ่อนจริง ${formatMoney(cardDiff.totalActual)})</span>` : ''}
              </div>
            </div>
            ${remaining !== null ? `<div style="text-align: right; font-size: 0.75rem; color: var(--text-muted);">คงเหลือ: ${formatMoney(remaining)}</div>` : ''}
          </div>

          <div class="card-items-preview">
            ${cardItems.length === 0 ? `
              <div style="text-align: center; padding: 1.5rem 0; font-size: 0.85rem; color: var(--text-muted);">
                ยังไม่มีรายการหนี้ในบัตรนี้
              </div>
            ` : cardItems.map(it => {
              const itDiff = getItemInstallmentDiff(it);
              return `
                <div class="mini-item-row ${it.status === 'paid' ? 'style-paid' : ''}" style="${it.status === 'paid' ? 'opacity: 0.5; text-decoration: line-through;' : ''}">
                  <div class="mini-item-left">
                    <span class="mini-item-tag tag-${it.category}">
                      ${getCategoryLabel(it.category)}
                    </span>
                    <span class="mini-item-name" title="${escapeHtml(it.name)} ${it.borrower ? `(${it.borrower})` : ''}">
                      ${escapeHtml(it.name)}
                    </span>
                  </div>
                  <div class="mini-item-amt-wrap">
                    ${itDiff.hasDiff ? `
                      <span class="diff-mini-tag" title="ส่วนต่างยอดผ่อนจริง">
                        ${itDiff.diff > 0 ? '+' : ''}${formatMoney(itDiff.diff)}
                      </span>
                    ` : ''}
                    <span class="mini-item-amt">${formatMoney(it.amount)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="card-tile-actions">
            <button class="btn btn-outline btn-sm" onclick="openAddItemModal('${card.id}')">
              <i class="fa-solid fa-plus"></i> เพิ่มรายการ
            </button>
            <button class="btn btn-secondary btn-sm" onclick="switchTab('cards'); openAccordionCard('${card.id}')">
              <i class="fa-solid fa-list-ul"></i> ดูแจกแจง
            </button>
          </div>
        </div>
      `;
      cardsRow.appendChild(tile);
    });

    groupBlock.appendChild(cardsRow);
    container.appendChild(groupBlock);
  });
}

// 3. Render Cards Accordion Detail (Tab 2)
function renderAccordionCards() {
  const container = document.getElementById('cards-detail-list');
  container.innerHTML = '';

  if (cards.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 4rem 2rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 2px dashed var(--border-glass);">
        <i class="fa-solid fa-layer-group" style="font-size: 3rem; color: var(--accent-primary); margin-bottom: 1rem; opacity: 0.8;"></i>
        <h3 style="font-size: 1.3rem; margin-bottom: 0.5rem;">ยังไม่มีบัตรที่บันทึกไว้</h3>
        <p style="color: var(--text-secondary); max-width: 450px; margin: 0 auto 1.5rem;">
          กดปุ่มด้านล่างเพื่อเพิ่มบัตรที่คุณถืออยู่ และเริ่มแยกรายการหนี้/ยอดผ่อนได้ทันที
        </p>
        <button class="btn btn-primary" onclick="openAddCardModal()">
          <i class="fa-solid fa-plus"></i> เพิ่มบัตรใบแรก
        </button>
      </div>
    `;
    return;
  }

  cards.forEach(card => {
    const cardItems = items.filter(it => it.cardId === card.id);
    const cardTotal = getCardTotal(card.id);
    const cardDiff = getCardInstallmentDiff(card.id);

    const accordion = document.createElement('div');
    accordion.className = 'accordion-card';
    accordion.id = `accordion-${card.id}`;

    accordion.innerHTML = `
      <div class="accordion-header" onclick="toggleAccordion('${card.id}')">
        <div class="accordion-header-left">
          <div class="card-pill-badge ${card.color || 'gradient-dark'}"></div>
          <div class="card-title-meta">
            <div style="display: flex; align-items: center; gap: 10px;">
              <h3 style="margin: 0;">${escapeHtml(card.name)}</h3>
              ${getBankLogoSvg(card.bank, card.name) ? `
                <div class="bank-logo-badge" style="padding: 2px 8px; transform: scale(0.9); transform-origin: left;">
                  ${getBankLogoSvg(card.bank, card.name)}
                </div>
              ` : ''}
            </div>
            <div class="meta-pills">
              <span><i class="fa-regular fa-credit-card"></i> ${card.type === 'cash' ? 'กดเงินสด' : card.type === 'line' ? 'สินเชื่อ' : 'เครดิต'}</span>
              <span><i class="fa-solid fa-calendar-check"></i> สรุปยอดวันที่ ${card.statementDay || '-'} | จ่ายวันที่ ${card.dueDay || '-'}</span>
              <span><i class="fa-solid fa-layer-group"></i> ${cardItems.length} รายการ</span>
            </div>
          </div>
        </div>
        <div class="accordion-header-right">
          <div class="header-debt-sum">
            <div class="label">
              ยอดหนี้รวมในบัตร
              ${cardDiff.hasDiff ? `
                <span class="diff-hanging-badge ${cardDiff.totalDiff > 0 ? 'positive' : 'negative'}" style="margin-left: 4px;">
                  ${cardDiff.totalDiff > 0 ? '+' : ''}${formatMoney(cardDiff.totalDiff)}
                </span>
              ` : ''}
            </div>
            <div class="amount">
              ${formatMoney(cardTotal)}
              ${cardDiff.hasDiff ? `<small style="font-size: 0.72rem; color: var(--text-muted); font-weight: 500; display: block;">ผ่อนจริง ${formatMoney(cardDiff.totalActual)}</small>` : ''}
            </div>
          </div>
          <i class="fa-solid fa-chevron-down accordion-chevron"></i>
        </div>
      </div>

      <div class="accordion-body">
        <div class="card-meta-bar">
          <div class="meta-bar-item"><i class="fa-solid fa-calendar-days"></i> วันสรุปยอดรอบบิล: <strong>วันที่ ${card.statementDay || '-'}</strong></div>
          <div class="meta-bar-item"><i class="fa-regular fa-calendar-check"></i> วันครบกำหนดชำระ: <strong>วันที่ ${card.dueDay || '-'}</strong></div>
          <div class="meta-bar-item"><i class="fa-solid fa-shield-halved"></i> วงเงินบัตร: <strong>${card.limit ? formatMoney(card.limit) : 'ไม่ระบุ'}</strong></div>
          <div class="meta-bar-item"><i class="fa-solid fa-wallet"></i> วงเงินคงเหลือ: <strong>${card.limit ? formatMoney(Math.max(0, card.limit - cardTotal)) : '-'}</strong></div>
          ${card.notes ? `<div class="meta-bar-item"><i class="fa-regular fa-note-sticky"></i> บันทึก: ${escapeHtml(card.notes)}</div>` : ''}
        </div>

        ${cardItems.length === 0 ? `
          <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
            ยังไม่มีการบันทึกรายการแจกแจงในบัตรนี้
          </div>
        ` : `
          <div style="overflow-x: auto;">
            <table class="card-items-table">
              <thead>
                <tr>
                  <th>รายการ (Breakdown)</th>
                  <th>ประเภท</th>
                  <th>ผู้รับผิดชอบ</th>
                  <th>การผ่อนชำระ & งวดคงเหลือ</th>
                  <th class="text-right">จำนวนเงิน</th>
                  <th>สถานะ</th>
                  <th class="text-center">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                ${cardItems.map(it => {
                  const itDiff = getItemInstallmentDiff(it);
                  return `
                  <tr>
                    <td>
                      <strong style="color: var(--text-primary);">${escapeHtml(it.name)}</strong>
                      ${it.notes ? `<div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(it.notes)}</div>` : ''}
                    </td>
                    <td>
                      <span class="mini-item-tag tag-${it.category}">${getCategoryLabel(it.category)}</span>
                    </td>
                    <td>${escapeHtml(it.borrower || '-')}</td>
                    <td>
                      ${formatInstallmentBadge(it)}
                      ${it.dueDate ? `<div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 2px;">กำหนด: ${escapeHtml(it.dueDate)}</div>` : ''}
                    </td>
                    <td class="text-right">
                      <div style="display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 2px;">
                        ${itDiff.hasDiff ? `
                          <span class="diff-hanging-badge ${itDiff.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.65rem; padding: 1px 5px;" title="ส่วนต่างยอดผ่อนจริง">
                            ${itDiff.diff > 0 ? '+' : ''}${formatMoney(itDiff.diff)}
                          </span>
                        ` : ''}
                        <span style="font-family: var(--font-en); font-weight: 700; font-size: 1.05rem;">
                          ${formatMoney(it.amount)}
                        </span>
                        ${itDiff.hasDiff ? `
                          <small style="font-size: 0.72rem; color: var(--text-secondary); font-weight: 500;">(ผ่อนจริง ${formatMoney(itDiff.totalActual)})</small>
                        ` : ''}
                      </div>
                    </td>
                    <td>
                      <span class="badge badge-${it.status}">
                        ${getStatusLabel(it.status)}
                      </span>
                    </td>
                    <td class="text-center">
                      <button class="btn btn-outline btn-sm" onclick="editItem('${it.id}')" title="แก้ไข">
                        <i class="fa-solid fa-pen"></i>
                      </button>
                      <button class="btn btn-danger btn-sm" onclick="deleteItem('${it.id}')" title="ลบ">
                        <i class="fa-solid fa-trash"></i>
                      </button>
                    </td>
                  </tr>
                `;}).join('')}
              </tbody>
            </table>
          </div>
        `}

        <div class="accordion-footer-actions">
          <button class="btn btn-outline btn-sm" onclick="editCard('${card.id}')">
            <i class="fa-solid fa-gear"></i> ตั้งค่าข้อมูลบัตร
          </button>
          <button class="btn btn-primary btn-sm" onclick="openAddItemModal('${card.id}')">
            <i class="fa-solid fa-plus"></i> เพิ่มรายการในบัตรนี้
          </button>
        </div>
      </div>
    `;

    container.appendChild(accordion);
  });
}

// 4. Render All Items Table (Tab 3)
function renderAllItemsTable() {
  const tbody = document.getElementById('all-items-tbody');
  const cardFilter = document.getElementById('filter-card')?.value || 'all';
  const categoryFilter = document.getElementById('filter-category')?.value || 'all';
  const textFilter = (document.getElementById('filter-item-text')?.value || '').toLowerCase().trim();

  tbody.innerHTML = '';

  const filtered = items.filter(it => {
    if (cardFilter !== 'all' && it.cardId !== cardFilter) return false;
    if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
    if (textFilter) {
      const matchName = it.name.toLowerCase().includes(textFilter);
      const matchBorrower = it.borrower && it.borrower.toLowerCase().includes(textFilter);
      const matchNotes = it.notes && it.notes.toLowerCase().includes(textFilter);
      const source = getSourceInfo(it.cardId);
      const matchTag = source.tag.toLowerCase().includes(textFilter) || source.name.toLowerCase().includes(textFilter);
      if (!matchName && !matchBorrower && !matchNotes && !matchTag) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 2.5rem; color: var(--text-muted);">
          ไม่พบรายการย่อย
        </td>
      </tr>
    `;
    return;
  }

  filtered.forEach(it => {
    const source = getSourceInfo(it.cardId);
    const itDiff = getItemInstallmentDiff(it);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span class="card-tag-pill">
          <i class="${source.isCard ? 'fa-regular fa-credit-card' : 'fa-solid fa-money-bill-wave'}"></i> 
          ${escapeHtml(source.name)}
        </span>
      </td>
      <td>
        <div style="font-weight: 600;">${escapeHtml(it.name)}</div>
        ${it.notes ? `<small style="color: var(--text-muted);">${escapeHtml(it.notes)}</small>` : ''}
      </td>
      <td><span class="mini-item-tag tag-${it.category}">${getCategoryLabel(it.category)}</span></td>
      <td>${escapeHtml(it.borrower || '-')}</td>
      <td>
        ${formatInstallmentBadge(it)}
        ${it.dueDate ? `<small style="color: var(--text-muted); display: block; margin-top: 2px;">กำหนด: ${escapeHtml(it.dueDate)}</small>` : ''}
      </td>
      <td class="text-right">
        <div style="display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 2px;">
          ${itDiff.hasDiff ? `
            <span class="diff-hanging-badge ${itDiff.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.65rem; padding: 1px 5px;" title="ส่วนต่างยอดผ่อนจริง">
              ${itDiff.diff > 0 ? '+' : ''}${formatMoney(itDiff.diff)}
            </span>
          ` : ''}
          <span style="font-family: var(--font-en); font-weight: 700; font-size: 1rem;">
            ${formatMoney(it.amount)}
          </span>
          ${itDiff.hasDiff ? `
            <small style="font-size: 0.72rem; color: var(--text-secondary); font-weight: 500;">(ผ่อนจริง ${formatMoney(itDiff.totalActual)})</small>
          ` : ''}
        </div>
      </td>
      <td>
        <span class="badge badge-${it.status}">${getStatusLabel(it.status)}</span>
      </td>
      <td class="text-center">
        <button class="btn btn-outline btn-sm" onclick="editItem('${it.id}')" title="แก้ไข">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button class="btn btn-danger btn-sm" onclick="deleteItem('${it.id}')" title="ลบ">
          <i class="fa-solid fa-trash"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// 5. Render Investment Portfolio (Tab 4)
function renderInvestmentPortfolio() {
  const tbody = document.getElementById('invest-items-tbody');
  const summaryList = document.getElementById('invest-cards-summary-list');
  const filterSource = document.getElementById('filter-invest-source')?.value || 'all';
  if (!tbody || !summaryList) return;

  tbody.innerHTML = '';
  summaryList.innerHTML = '';

  const allInvestItems = items.filter(it => it.category === 'investment');
  const activeInvestItems = allInvestItems.filter(it => it.status !== 'paid');
  
  const cardInvestItems = allInvestItems.filter(it => !isCashSource(it.cardId));
  const cardInvestUnpaid = activeInvestItems.filter(it => !isCashSource(it.cardId));
  const cashInvestItems = allInvestItems.filter(it => isCashSource(it.cardId));

  // 1. เงินบัตรที่ลงทุนไป (Total Card Investment)
  const cardInvestTotal = cardInvestItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  const cardsUsedCount = new Set(cardInvestItems.map(it => it.cardId)).size;

  // 2. ลูกหนี้ค้างจ่ายอยู่เท่าไหร่ (Total Unpaid Debt from Debtors/Borrowers)
  const debtorUnpaidItems = items.filter(it => it.status !== 'paid' && (it.category === 'lent' || (it.borrower && it.borrower.trim() !== '' && it.borrower.trim() !== 'ตัวเอง' && it.borrower.trim() !== '-')));
  const debtorUnpaidTotal = debtorUnpaidItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  const debtorNamesCount = new Set(debtorUnpaidItems.map(it => (it.borrower || 'ไม่ระบุชื่อ').trim())).size;

  // 3. ส่วนต่างที่ได้ (Profit / Difference Earned)
  let totalInvestDiff = 0;
  let hasAnyDiff = false;
  allInvestItems.forEach(it => {
    const d = getItemInstallmentDiff(it);
    if (d.hasDiff) {
      hasAnyDiff = true;
      totalInvestDiff += d.diff;
    }
  });

  // Update UI Card 1: เงินบัตรที่ลงทุนไป
  const cardStatEl = document.getElementById('stat-invest-card-total');
  const cardsCountEl = document.getElementById('stat-invest-cards-count');
  if (cardStatEl) cardStatEl.textContent = formatMoney(cardInvestTotal);
  if (cardsCountEl) cardsCountEl.textContent = `${cardsUsedCount} ใบที่ใช้รูดลงทุน (${cardInvestItems.length} รายการ)`;

  // Update UI Card 2: ลูกหนี้ค้างจ่ายอยู่เท่าไหร่
  const unpaidStatEl = document.getElementById('stat-invest-unpaid-debt');
  const unpaidDescEl = document.getElementById('stat-invest-unpaid-desc');
  if (unpaidStatEl) unpaidStatEl.textContent = formatMoney(debtorUnpaidTotal);
  if (unpaidDescEl) {
    unpaidDescEl.textContent = debtorUnpaidItems.length > 0
      ? `ลูกหนี้ ${debtorNamesCount} คน (${debtorUnpaidItems.length} รายการค้างชำระ)`
      : 'ไม่มีลูกหนี้ค้างชำระ';
  }

  // Update UI Card 3: ส่วนต่างที่ได้ (กำไร/ผลตอบแทน)
  const diffStatEl = document.getElementById('stat-invest-diff-total');
  const diffDescEl = document.getElementById('stat-invest-diff-desc');
  if (diffStatEl) {
    if (totalInvestDiff > 0) {
      diffStatEl.textContent = `+${formatMoney(totalInvestDiff)}`;
      diffStatEl.style.color = '#00ff88';
      diffStatEl.style.textShadow = '0 0 10px rgba(0, 255, 136, 0.4)';
    } else if (totalInvestDiff < 0) {
      diffStatEl.textContent = formatMoney(totalInvestDiff);
      diffStatEl.style.color = 'var(--color-danger)';
      diffStatEl.style.textShadow = 'none';
    } else {
      diffStatEl.textContent = '฿0';
      diffStatEl.style.color = 'var(--text-primary)';
      diffStatEl.style.textShadow = 'none';
    }
  }
  if (diffDescEl) {
    diffDescEl.textContent = hasAnyDiff ? 'กำไรส่วนต่างจากการผ่อน/ลงทุน' : 'ยังไม่พบรายการส่วนต่าง';
  }

  // Optional Card 4 cleanup (if element exists)
  const totalStatEl = document.getElementById('stat-invest-total');
  const totalCountEl = document.getElementById('stat-invest-count');
  const totalInvested = allInvestItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  if (totalStatEl) totalStatEl.textContent = formatMoney(totalInvested);
  if (totalCountEl) totalCountEl.textContent = `${allInvestItems.length} รายการสินทรัพย์ในพอร์ต`;

  // Group by source (card or cash)
  const sourceInvestMap = {};
  allInvestItems.forEach(it => {
    const sInfo = getSourceInfo(it.cardId);
    if (!sourceInvestMap[sInfo.tag]) {
      sourceInvestMap[sInfo.tag] = {
        info: sInfo,
        amount: 0,
        itemsCount: 0
      };
    }
    sourceInvestMap[sInfo.tag].amount += Number(it.amount || 0);
    sourceInvestMap[sInfo.tag].itemsCount += 1;
  });

  // Filter for table
  const displayedInvestItems = allInvestItems.filter(it => {
    if (filterSource === 'cards' && isCashSource(it.cardId)) return false;
    if (filterSource === 'cash' && !isCashSource(it.cardId)) return false;
    return true;
  });

  if (displayedInvestItems.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 3rem; color: var(--text-muted);">
          <i class="fa-solid fa-arrow-trend-up" style="font-size: 2.5rem; color: #10b981; margin-bottom: 12px;"></i>
          <h3>ยังไม่มีรายการลงทุนในหมวดนี้</h3>
          <p>กดปุ่ม "เพิ่มรายการลงทุนใหม่" แล้วเลือกแหล่งเงินเป็น <strong>บัตรเครดิต</strong> หรือ <strong>เงินสด/บัญชี</strong> ได้เลย</p>
        </td>
      </tr>
    `;
  } else {
    displayedInvestItems.forEach(it => {
      const sInfo = getSourceInfo(it.cardId);
      const itDiff = getItemInstallmentDiff(it);
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <span class="card-tag-pill" style="${!sInfo.isCard ? 'border-color: #10b981; color: #10b981;' : ''}">
            <i class="${sInfo.isCard ? 'fa-solid fa-tag' : 'fa-solid fa-money-bill'}"></i> 
            ${escapeHtml(sInfo.tag)}
          </span>
        </td>
        <td>
          <strong style="color: var(--text-primary);">${escapeHtml(it.name)}</strong>
          ${it.borrower ? `<div style="font-size: 0.78rem; color: var(--text-secondary);">${escapeHtml(it.borrower)}</div>` : ''}
          ${it.notes ? `<div style="font-size: 0.75rem; color: var(--text-muted);">${escapeHtml(it.notes)}</div>` : ''}
        </td>
        <td>
          <span class="mini-item-tag ${sInfo.isCard ? 'tag-installment' : 'tag-investment'}">
            ${sInfo.isCard ? '💳 รูดผ่านบัตร' : '💵 เงินสด/บัญชี'}
          </span>
        </td>
        <td>
          ${sInfo.isCard && sInfo.card ? `
            <div>สรุปยอด: วันที่ ${sInfo.card.statementDay || '-'}</div>
            <small style="color: var(--color-warning);">กำหนดจ่าย: วันที่ ${sInfo.card.dueDay || '-'}</small>
            ${(it.remainingInstallments || it.totalInstallments || it.monthlyPayment) ? `<div style="margin-top: 4px;">${formatInstallmentBadge(it)}</div>` : ''}
          ` : `
            <span style="color: var(--color-success); font-size: 0.85rem;"><i class="fa-solid fa-circle-check"></i> ชำระจากเงินสดแล้ว</span>
          `}
        </td>
        <td class="text-right">
          <div style="display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: 2px;">
            ${itDiff.hasDiff ? `
              <span class="diff-hanging-badge ${itDiff.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.65rem; padding: 1px 5px;" title="ส่วนต่างยอดผ่อนจริงกับเงินต้น">
                ${itDiff.diff > 0 ? '+' : ''}${formatMoney(itDiff.diff)}
              </span>
            ` : ''}
            <span style="font-family: var(--font-en); font-weight: 800; font-size: 1.1rem; color: #10b981;">
              ${formatMoney(it.amount)}
            </span>
            ${itDiff.hasDiff ? `
              <small style="font-size: 0.72rem; color: var(--text-secondary); font-weight: 500;">(ผ่อนจริง ${formatMoney(itDiff.totalActual)})</small>
            ` : ''}
          </div>
        </td>
        <td>
          <span class="badge badge-${it.status}">${getStatusLabel(it.status)}</span>
        </td>
        <td class="text-center">
          <button class="btn btn-outline btn-sm" onclick="editItem('${it.id}')" title="แก้ไข">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button class="btn btn-danger btn-sm" onclick="deleteItem('${it.id}')" title="ลบ">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Render Summary Box by Source
  if (Object.keys(sourceInvestMap).length === 0) {
    summaryList.innerHTML = `
      <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
        ยังไม่มีข้อมูลสัดส่วนการลงทุน
      </div>
    `;
  } else {
    Object.values(sourceInvestMap).forEach(item => {
      const pct = totalInvested > 0 ? ((item.amount / totalInvested) * 100).toFixed(1) : 0;
      const row = document.createElement('div');
      row.className = 'invest-card-row';
      row.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
          <span class="card-tag-pill" style="${!item.info.isCard ? 'border-color: #10b981; color: #10b981;' : ''}">${item.info.tag}</span>
          <div>
            <strong style="font-size: 0.9rem;">${escapeHtml(item.info.name)}</strong>
            <div style="font-size: 0.75rem; color: var(--text-muted);">
              ${item.info.isCard && item.info.card ? `รอบบิล: สรุปวันที่ ${item.info.card.statementDay || '-'} / จ่ายวันที่ ${item.info.card.dueDay || '-'}` : 'เงินสด / บัญชีส่วนตัว (ไม่มีหนี้บัตร)'}
            </div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-family: var(--font-en); font-weight: 800; color: #10b981;">${formatMoney(item.amount)}</div>
          <small style="color: var(--text-muted); font-size: 0.75rem;">${pct}% ของพอร์ต (${item.itemsCount} รายการ)</small>
        </div>
      `;
      summaryList.appendChild(row);
    });
  }
}

// 6. Render Lent Tracker (Tab 5)
function renderLentTracker() {
  const container = document.getElementById('lent-people-grid');
  container.innerHTML = '';

  const lentItems = items.filter(it => it.category === 'lent' && it.status !== 'paid');

  // Group by borrower
  const borrowerMap = {};
  lentItems.forEach(it => {
    const name = it.borrower ? it.borrower.trim() : 'ไม่ระบุชื่อ';
    if (!borrowerMap[name]) {
      borrowerMap[name] = {
        name,
        total: 0,
        totalActual: 0,
        diff: 0,
        hasDiff: false,
        items: []
      };
    }
    const itDiff = getItemInstallmentDiff(it);
    borrowerMap[name].total += Number(it.amount || 0);
    if (itDiff.hasDiff) {
      borrowerMap[name].hasDiff = true;
      borrowerMap[name].diff += itDiff.diff;
      borrowerMap[name].totalActual += itDiff.totalActual;
    } else {
      borrowerMap[name].totalActual += Number(it.amount || 0);
    }
    borrowerMap[name].items.push(it);
  });

  const borrowers = Object.values(borrowerMap);

  if (borrowers.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 3rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px solid var(--border-glass); color: var(--text-muted);">
        <i class="fa-solid fa-circle-check" style="font-size: 2.5rem; color: var(--color-success); margin-bottom: 12px;"></i>
        <h3>ไม่มีหนี้ที่คนอื่นยืมค้างชำระอยู่</h3>
        <p>คุณไม่มีรายการยอดที่ต้องรอทวงคืนในขณะนี้</p>
      </div>
    `;
    return;
  }

  borrowers.forEach(person => {
    const card = document.createElement('div');
    card.className = 'lent-person-card';
    card.innerHTML = `
      <div class="lent-person-header">
        <div class="person-profile">
          <div class="person-avatar">${person.name.charAt(0).toUpperCase()}</div>
          <div class="person-name">
            <h3>${escapeHtml(person.name)}</h3>
            <span>ยืมรูด ${person.items.length} รายการ</span>
          </div>
        </div>
      </div>

      <div class="lent-debt-highlight" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
        <div>
          <span style="font-size: 0.8rem; color: var(--text-secondary);">ยอดค้างชำระทั้งหมด:</span>
          ${person.hasDiff ? `
            <div style="font-size: 0.72rem; color: var(--color-success); font-weight: 600; margin-top: 2px;">
              <i class="fa-solid fa-arrow-trend-up"></i> รับคืนจริงรวม ${formatMoney(person.totalActual)}
            </div>
          ` : ''}
        </div>
        <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px;">
          <div style="display: flex; align-items: center; gap: 6px;">
            ${person.hasDiff ? `
              <span class="diff-hanging-badge ${person.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.72rem; padding: 2px 7px; font-weight: 700;" title="กำไร/ส่วนต่างที่จะได้รับ">
                กำไร ${person.diff > 0 ? '+' : ''}${formatMoney(person.diff)}
              </span>
            ` : ''}
            <span class="val">${formatMoney(person.total)}</span>
          </div>
        </div>
      </div>

      <div class="lent-items-list">
        ${person.items.map(it => {
          const sInfo = getSourceInfo(it.cardId);
          const itDiff = getItemInstallmentDiff(it);
          return `
            <div class="lent-item-row">
              <div style="flex: 1; min-width: 0;">
                <strong style="color: var(--text-primary); font-size: 0.95rem;">${escapeHtml(it.name)}</strong>
                <div style="font-size: 0.75rem; color: var(--text-muted); margin-bottom: 4px;">${escapeHtml(sInfo.name)} ${it.dueDate ? `| ครบกำหนด ${it.dueDate}` : ''}</div>
                ${formatInstallmentBadge(it)}
              </div>
              <div style="text-align: right; margin-left: 12px; flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 2px;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  ${itDiff.hasDiff ? `
                    <span class="diff-hanging-badge ${itDiff.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.65rem; padding: 1px 5px; font-weight: 700;" title="ส่วนต่างกำไรจากยอดผ่อน">
                      กำไร ${itDiff.diff > 0 ? '+' : ''}${formatMoney(itDiff.diff)}
                    </span>
                  ` : ''}
                  <span style="font-family: var(--font-en); font-weight: 700; font-size: 1.05rem; color: var(--color-warning);">${formatMoney(it.amount)}</span>
                </div>
                ${itDiff.hasDiff ? `
                  <span style="font-size: 0.72rem; color: var(--text-secondary); font-weight: 500;">(ผ่อนจริง ${formatMoney(itDiff.totalActual)})</span>
                ` : ''}
                <div>
                  <button class="btn btn-secondary btn-sm" style="padding: 2px 8px; font-size: 0.72rem; margin-top: 6px;" onclick="markItemPaid('${it.id}')">
                    <i class="fa-solid fa-check"></i> คืนแล้ว
                  </button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    container.appendChild(card);
  });
}

// 7. Update Form Select Options (Cards + Cash options)
function updateCardSelectOptions() {
  const itemCardSelect = document.getElementById('item-card-id');
  const filterCardSelect = document.getElementById('filter-card');

  if (itemCardSelect) {
    const currentVal = itemCardSelect.value;
    itemCardSelect.innerHTML = `
      <optgroup label="💳 บัตรเครดิต / บัตรกดเงินสด">
        ${cards.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
      </optgroup>
      <optgroup label="💵 เงินสด / เงินส่วนตัว (ไม่ใช้บัตร)">
        <option value="cash_bank">💵 เงินสด / บัญชีธนาคาร (ไม่ใช้บัตร)</option>
      </optgroup>
    `;
    if (currentVal) itemCardSelect.value = currentVal;
  }

  if (filterCardSelect) {
    const currentVal = filterCardSelect.value;
    filterCardSelect.innerHTML = `
      <option value="all">ทุกแหล่งเงินทุน (${cards.length} บัตร + เงินสด)</option>
      <optgroup label="บัตรเครดิต">
        ${cards.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
      </optgroup>
      <optgroup label="เงินสด / บัญชี">
        <option value="cash_bank">💵 เงินสด / บัญชีธนาคาร</option>
      </optgroup>
    `;
    filterCardSelect.value = currentVal || 'all';
  }
}

// Helper for short card names in charts
function getShortCardName(fullName) {
  if (!fullName) return '';
  const trimmed = fullName.trim();
  if (/speedy\s*cash|card\s*x/i.test(trimmed)) return 'Card X';
  if (/first\s*choice/i.test(trimmed)) return 'First Choice';
  if (/bangchak/i.test(trimmed)) return 'KTC BangChak';
  if (/ktc\s*proud/i.test(trimmed)) return 'KTC Proud';
  if (/ktc\s*visa/i.test(trimmed)) return 'KTC Visa';
  if (/t1|central/i.test(trimmed)) return 'Krungsri T1';
  
  if (trimmed.length > 12) {
    let clean = trimmed.replace(/บัตรเครดิต|บัตรกดเงินสด|บัตร/g, '').trim();
    if (clean.length > 12) {
      return clean.substring(0, 11) + '…';
    }
    return clean || trimmed;
  }
  return trimmed;
}

// 8. Render Charts (Theme-Aware Modern Interactive Chart.js)
function renderCharts() {
  if (typeof Chart === 'undefined') return;
  const ctxCards = document.getElementById('chart-cards-breakdown')?.getContext('2d');
  const ctxType = document.getElementById('chart-type-breakdown')?.getContext('2d');
  const ctxInvest = document.getElementById('chart-invest-by-card')?.getContext('2d');
  if (!ctxCards || !ctxType) return;

  const isLight = document.body.classList.contains('theme-light');
  const textColor = isLight ? '#475569' : '#94a3b8';
  const gridColor = isLight ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.06)';

  const unpaidItems = items.filter(it => it.status !== 'paid');

  // Modern SaaS Color Palette matching reference
  const modernPalette = [
    '#2563eb', '#f97316', '#10b981', '#06b6d4', '#8b5cf6', 
    '#ec4899', '#f59e0b', '#14b8a6', '#6366f1', '#ef4444'
  ];

  // Chart 1: Debt per card (Interactive: Click bar -> Navigate to Card detail)
  const cardLabels = [];
  const fullCardNames = [];
  const cardData = [];
  const cardObjects = [];
  cards.forEach(c => {
    const total = getCardTotal(c.id);
    if (total > 0) {
      fullCardNames.push(c.name);
      cardLabels.push(getShortCardName(c.name));
      cardData.push(total);
      cardObjects.push(c);
    }
  });

  if (chartCardsInstance) chartCardsInstance.destroy();
  
  if (cardData.length === 0) {
    cardLabels.push('ยังไม่มียอดหนี้');
    fullCardNames.push('ยังไม่มียอดหนี้');
    cardData.push(0);
  }

  chartCardsInstance = new Chart(ctxCards, {
    type: 'bar',
    data: {
      labels: cardLabels,
      datasets: [{
        label: 'ยอดหนี้ (บาท)',
        data: cardData,
        backgroundColor: modernPalette,
        borderRadius: 8,
        borderSkipped: false,
        maxBarThickness: 32
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (evt, elements) => {
        if (elements && elements.length > 0) {
          const index = elements[0].index;
          const clickedCard = cardObjects[index];
          if (clickedCard) {
            switchTab('cards');
            openAccordionCard(clickedCard.id);
            showToast(`เปิดดูแจกแจงยอด: ${clickedCard.name}`, 'info');
          }
        }
      },
      onHover: (event, chartElement) => {
        if (event && event.native && event.native.target) {
          event.native.target.style.cursor = chartElement[0] ? 'pointer' : 'default';
        }
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
          titleColor: '#38bdf8',
          bodyColor: '#ffffff',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          borderWidth: 1,
          padding: 12,
          cornerRadius: 10,
          titleFont: { family: 'Prompt', size: 12.5, weight: '700' },
          bodyFont: { family: 'Plus Jakarta Sans, Prompt', size: 12.5, weight: '600' },
          callbacks: {
            title: function(tooltipItems) {
              const index = tooltipItems[0].dataIndex;
              return fullCardNames[index] || tooltipItems[0].label;
            },
            label: function(context) {
              return [
                ` 💳 ยอดหนี้: ${formatMoney(context.raw)}`,
                ' 👆 คลิกที่แท่งกราฟเพื่อเปิดดูรายการบัตรนี้'
              ];
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: gridColor, drawBorder: false },
          ticks: { 
            color: textColor, 
            font: { family: 'Plus Jakarta Sans', size: 11, weight: '500' },
            callback: function(value) {
              if (value >= 1000) return (value / 1000).toLocaleString() + 'k';
              return value;
            }
          }
        },
        x: {
          grid: { display: false, drawBorder: false },
          ticks: { 
            color: textColor, 
            font: { family: 'Prompt', size: 11, weight: '600' },
            maxRotation: 0,
            minRotation: 0
          }
        }
      }
    }
  });

  // Chart 2: Debt Type Breakdown (Doughnut - Interactive: Click category -> Jump to tab/filter)
  const categories = {
    investment: { label: '#ลงทุน', total: 0, color: '#10b981' },
    lent: { label: 'คนอื่นยืม', total: 0, color: '#f97316' },
    installment: { label: 'ผ่อนชำระ', total: 0, color: '#06b6d4' },
    personal: { label: 'ส่วนตัวทั่วไป', total: 0, color: '#2563eb' },
    fixed: { label: 'บิลประจำ', total: 0, color: '#8b5cf6' }
  };

  unpaidItems.forEach(it => {
    if (categories[it.category]) {
      categories[it.category].total += Number(it.amount || 0);
    }
  });

  if (chartTypeInstance) chartTypeInstance.destroy();

  const typeLabels = Object.values(categories).map(c => c.label);
  const typeValues = Object.values(categories).map(c => c.total);
  const typeColors = Object.values(categories).map(c => c.color);
  const categoryKeys = Object.keys(categories);

  chartTypeInstance = new Chart(ctxType, {
    type: 'doughnut',
    data: {
      labels: typeLabels,
      datasets: [{
        data: typeValues.some(v => v > 0) ? typeValues : [1],
        backgroundColor: typeValues.some(v => v > 0) ? typeColors : [isLight ? '#cbd5e1' : '#334155'],
        borderWidth: 2,
        borderColor: isLight ? '#ffffff' : '#111827',
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (evt, elements) => {
        if (elements && elements.length > 0) {
          const index = elements[0].index;
          const catKey = categoryKeys[index];
          if (catKey === 'investment') {
            switchTab('investment');
            showToast('ไปยัง: พอร์ตลงทุน (#ลงทุน)', 'info');
          } else if (catKey === 'lent') {
            switchTab('lent-tracker');
            showToast('ไปยัง: ติดตามคนยืมรูดบัตร', 'info');
          } else {
            switchTab('breakdown');
            const filterCat = document.getElementById('filter-category');
            if (filterCat) {
              filterCat.value = catKey;
              renderAllItemsTable();
            }
            showToast(`กรองรายการหมวด: ${categories[catKey].label}`, 'info');
          }
        }
      },
      onHover: (event, chartElement) => {
        if (event && event.native && event.native.target) {
          event.native.target.style.cursor = chartElement[0] ? 'pointer' : 'default';
        }
      },
      plugins: {
        legend: {
          position: 'right',
          labels: { 
            color: textColor, 
            font: { family: 'Prompt', size: 11, weight: '500' },
            boxWidth: 12,
            boxHeight: 12,
            borderRadius: 6,
            usePointStyle: true,
            padding: 12
          }
        },
        tooltip: {
          backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
          titleColor: '#38bdf8',
          bodyColor: '#ffffff',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          borderWidth: 1,
          padding: 12,
          cornerRadius: 10,
          titleFont: { family: 'Prompt', size: 12.5, weight: '700' },
          bodyFont: { family: 'Plus Jakarta Sans, Prompt', size: 12.5, weight: '600' },
          callbacks: {
            label: function(context) {
              return [
                ` ${context.label}: ${formatMoney(context.raw)}`,
                ' 👆 คลิกเพื่อเปิดดูหมวดหมู่นี้'
              ];
            }
          }
        }
      },
      cutout: '74%'
    }
  });

  // Chart 3: Investment Distribution by Source (#Card-Tag & #เงินสด) (Interactive)
  if (ctxInvest) {
    if (chartInvestInstance) chartInvestInstance.destroy();

    const investItems = items.filter(it => it.category === 'investment' && it.status !== 'paid');
    const investSourceMap = {};

    investItems.forEach(it => {
      const sInfo = getSourceInfo(it.cardId);
      if (!investSourceMap[sInfo.tag]) investSourceMap[sInfo.tag] = 0;
      investSourceMap[sInfo.tag] += Number(it.amount || 0);
    });

    const investLabels = Object.keys(investSourceMap);
    const investValues = Object.values(investSourceMap);

    chartInvestInstance = new Chart(ctxInvest, {
      type: 'doughnut',
      data: {
        labels: investLabels.length > 0 ? investLabels : ['ยังไม่มีรายการลงทุน'],
        datasets: [{
          data: investValues.length > 0 ? investValues : [1],
          backgroundColor: investValues.length > 0 ? ['#10b981', '#06b6d4', '#2563eb', '#f97316', '#8b5cf6', '#ec4899', '#14b8a6'] : [isLight ? '#cbd5e1' : '#334155'],
          borderWidth: 2,
          borderColor: isLight ? '#ffffff' : '#111827',
          borderRadius: 4
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elements) => {
          if (elements && elements.length > 0) {
            const index = elements[0].index;
            const tag = investLabels[index];
            const filterSelect = document.getElementById('filter-invest-source');
            if (filterSelect) {
              if (tag && tag.includes('เงินสด')) {
                filterSelect.value = 'cash';
              } else {
                filterSelect.value = 'cards';
              }
              renderInvestmentPortfolio();
            }
            const tableEl = document.getElementById('invest-items-table');
            if (tableEl) tableEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast(`กรองรายการลงทุน: ${tag}`, 'info');
          }
        },
        onHover: (event, chartElement) => {
          if (event && event.native && event.native.target) {
            event.native.target.style.cursor = chartElement[0] ? 'pointer' : 'default';
          }
        },
        plugins: {
          legend: {
            position: 'right',
            labels: { 
              color: textColor, 
              font: { family: 'Prompt', size: 11, weight: '500' },
              boxWidth: 12,
              boxHeight: 12,
              borderRadius: 6,
              usePointStyle: true,
              padding: 12
            }
          },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            titleColor: '#10b981',
            bodyColor: '#ffffff',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            borderWidth: 1,
            padding: 12,
            cornerRadius: 10,
            titleFont: { family: 'Prompt', size: 12.5, weight: '700' },
            bodyFont: { family: 'Plus Jakarta Sans, Prompt', size: 12.5, weight: '600' },
            callbacks: {
              label: function(context) {
                return [
                  ` ${context.label}: ${formatMoney(context.raw)}`,
                  ' 👆 คลิกเพื่อกรองตารางรายการลงทุน'
                ];
              }
            }
          }
        },
        cutout: '74%'
      }
    });
  }
}

// =========================================================
// EXECUTIVE OVERVIEW DASHBOARD ENGINE & CHARTS
// =========================================================
function renderOverviewDashboard() {
  const unpaidItems = items.filter(it => it.status !== 'paid');
  const cardUnpaidItems = unpaidItems.filter(it => !isCashSource(it.cardId));

  // 1. Calculations
  const totalDebt = cardUnpaidItems.reduce((s, it) => s + Number(it.amount || 0), 0);
  const totalInvest = unpaidItems.filter(it => it.category === 'investment').reduce((s, it) => s + Number(it.amount || 0), 0);
  const totalLent = unpaidItems.filter(it => it.category === 'lent' || (it.borrower && it.borrower.trim() !== '' && it.borrower.trim() !== 'ตัวเอง' && it.borrower.trim() !== '-')).reduce((s, it) => s + Number(it.amount || 0), 0);
  
  const totalIncome = transactions.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
  const netCash = totalIncome - totalExpense;
  const totalSavings = transactions.filter(t => t.type === 'expense' && (t.category === 'savings' || t.category === 'invest_expense' || t.category === 'emergency_fund')).reduce((s, t) => s + Number(t.amount || 0), 0);
  const savingsGoal = parseFloat(localStorage.getItem('cb_savings_goal')) || 10000;
  const savingsPercent = savingsGoal > 0 ? ((totalSavings / savingsGoal) * 100).toFixed(1) : 0;

  // 2. Render Hero KPIs
  const elNet = document.getElementById('overview-kpi-net-cash');
  const elSavings = document.getElementById('overview-kpi-savings');
  const elSavingsDesc = document.getElementById('overview-kpi-savings-desc');
  const elDebt = document.getElementById('overview-kpi-total-debt');
  const elInvest = document.getElementById('overview-kpi-total-invest');
  const elLent = document.getElementById('overview-kpi-total-lent');
  const elDate = document.getElementById('overview-today-date');

  if (elNet) elNet.textContent = (netCash >= 0 ? '+' : '') + formatMoney(netCash);
  if (elSavings) elSavings.textContent = formatMoney(totalSavings);
  if (elSavingsDesc) elSavingsDesc.textContent = `เป้าหมาย: ${formatMoney(savingsGoal)} (${savingsPercent}%)`;
  if (elDebt) elDebt.textContent = formatMoney(totalDebt);
  if (elInvest) elInvest.textContent = formatMoney(totalInvest);
  if (elLent) elLent.textContent = formatMoney(totalLent);

  if (elDate) {
    const now = new Date();
    const dayNames = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
    const dName = dayNames[now.getDay()];
    const dNum = now.getDate();
    const mName = THAI_MONTH_NAMES[now.getMonth()] || '';
    const yThai = getThaiYear(now.getFullYear());
    elDate.innerHTML = `<i class="fa-regular fa-calendar-check" style="color: var(--accent-primary); margin-right: 4px;"></i> ${dName}ที่ ${dNum} ${mName} ${yThai}`;
  }

  // 3. Render Card Due Dates Watchlist
  const dueListEl = document.getElementById('overview-due-dates-list');
  if (dueListEl) {
    const activeCards = cards.filter(c => getCardTotal(c.id) > 0);
    activeCards.sort((a, b) => (Number(a.dueDay) || 99) - (Number(b.dueDay) || 99));

    if (activeCards.length === 0) {
      dueListEl.innerHTML = `<div style="text-align: center; padding: 1.5rem; color: var(--text-muted); font-size: 0.85rem;"><i class="fa-solid fa-circle-check" style="color: var(--color-success); margin-right: 6px;"></i> ยอดเยี่ยม! ไม่มีบัตรที่มียอดค้างชำระ</div>`;
    } else {
      dueListEl.innerHTML = activeCards.map(c => {
        const debt = getCardTotal(c.id);
        const dueText = c.dueDay ? `ครบกำหนด: วันที่ ${c.dueDay} ของเดือน` : 'ไม่ระบุวันครบกำหนด';
        return `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.65rem 0.85rem; background: var(--bg-card); border: 1px solid var(--border-glass-subtle); border-radius: var(--radius-md); font-size: 0.85rem;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="card-tag-pill" style="font-size: 0.75rem;"><i class="fa-regular fa-credit-card"></i> ${escapeHtml(c.name)}</span>
              <span style="color: var(--text-secondary); font-size: 0.78rem;">${dueText}</span>
            </div>
            <strong style="color: var(--color-danger); font-family: var(--font-en); font-size: 0.95rem;">${formatMoney(debt)}</strong>
          </div>
        `;
      }).join('');
    }
  }

  // 4. Render Debtors Watchlist
  const debtorsListEl = document.getElementById('overview-debtors-list');
  if (debtorsListEl) {
    const debtorItems = items.filter(it => it.status !== 'paid' && (it.category === 'lent' || (it.borrower && it.borrower.trim() !== '' && it.borrower.trim() !== 'ตัวเอง' && it.borrower.trim() !== '-')));
    const debtorMap = {};
    debtorItems.forEach(it => {
      const name = (it.borrower || 'ไม่ระบุชื่อ').trim();
      if (!debtorMap[name]) debtorMap[name] = { amount: 0, count: 0, diff: 0, totalActual: 0, hasDiff: false };
      const itDiff = getItemInstallmentDiff(it);
      debtorMap[name].amount += Number(it.amount || 0);
      debtorMap[name].count += 1;
      if (itDiff.hasDiff) {
        debtorMap[name].hasDiff = true;
        debtorMap[name].diff += itDiff.diff;
        debtorMap[name].totalActual += itDiff.totalActual;
      } else {
        debtorMap[name].totalActual += Number(it.amount || 0);
      }
    });

    const debtorEntries = Object.entries(debtorMap);
    debtorEntries.sort((a, b) => b[1].amount - a[1].amount);

    if (debtorEntries.length === 0) {
      debtorsListEl.innerHTML = `<div style="text-align: center; padding: 1.5rem; color: var(--text-muted); font-size: 0.85rem;"><i class="fa-solid fa-circle-check" style="color: var(--color-success); margin-right: 6px;"></i> ไม่มีรายการที่คนอื่นค้างชำระ</div>`;
    } else {
      debtorsListEl.innerHTML = debtorEntries.map(([name, data]) => `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.75rem 0.95rem; background: var(--bg-card); border: 1px solid var(--border-glass-subtle); border-radius: var(--radius-md); font-size: 0.85rem;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <i class="fa-solid fa-user-tag" style="color: var(--color-warning);"></i>
            <div>
              <strong style="color: var(--text-primary); font-size: 0.9rem;">${escapeHtml(name)}</strong>
              <span style="color: var(--text-muted); font-size: 0.75rem; margin-left: 4px;">(${data.count} รายการ)</span>
            </div>
          </div>
          <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              ${data.hasDiff ? `
                <span class="diff-hanging-badge ${data.diff > 0 ? 'positive' : 'negative'}" style="font-size: 0.7rem; padding: 2px 6px; font-weight: 700;" title="กำไร/ส่วนต่างที่จะได้รับ">
                  กำไร ${data.diff > 0 ? '+' : ''}${formatMoney(data.diff)}
                </span>
              ` : ''}
              <strong style="color: var(--color-warning); font-family: var(--font-en); font-size: 1.05rem;">${formatMoney(data.amount)}</strong>
            </div>
            ${data.hasDiff ? `
              <span style="font-size: 0.74rem; color: var(--text-secondary); font-weight: 500;">(รับคืนจริงรวม ${formatMoney(data.totalActual)})</span>
            ` : ''}
          </div>
        </div>
      `).join('');
    }
  }

  // 5. Render Overview Active Projects Highlight Widget
  renderOverviewProjectsWidget();

  // 6. Render Overview Charts
  if (window.renderOverviewDetails) window.renderOverviewDetails();
}

function renderOverviewCharts(income, expense, net, invest, debt, lent) {
  if (typeof Chart === 'undefined') return;
  const isLight = document.body.classList.contains('theme-light');
  const textColor = isLight ? '#475569' : '#94a3b8';
  const gridColor = isLight ? 'rgba(0, 0, 0, 0.04)' : 'rgba(255, 255, 255, 0.06)';

  // Chart 1: Financial Health Matrix Multi-Bar
  const ctxMatrix = document.getElementById('chart-overview-financial-matrix')?.getContext('2d');
  if (ctxMatrix) {
    if (chartOverviewMatrixInstance) chartOverviewMatrixInstance.destroy();

    const savingsTotal = transactions.filter(t => t.type === 'expense' && (t.category === 'savings' || t.category === 'invest_expense' || t.category === 'emergency_fund')).reduce((s, t) => s + Number(t.amount || 0), 0);

    chartOverviewMatrixInstance = new Chart(ctxMatrix, {
      type: 'bar',
      data: {
        labels: ['รายรับ (+)', 'รายจ่าย (-)', 'เงินออมสะสม', 'พอร์ตลงทุน', 'หนี้บัตรคงค้าง'],
        datasets: [{
          label: 'จำนวนเงิน (บาท)',
          data: [income, expense, savingsTotal, invest, debt],
          backgroundColor: ['#10b981', '#ef4444', '#06b6d4', '#8b5cf6', '#f43f5e'],
          borderRadius: 8,
          maxBarThickness: 38
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatMoney(ctx.raw)}`
            }
          }
        },
        scales: {
          x: { ticks: { color: textColor, font: { family: 'Prompt', size: 11 } }, grid: { display: false } },
          y: {
            ticks: {
              color: textColor,
              font: { family: 'Plus Jakarta Sans', size: 10 },
              callback: (val) => '฿' + (val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val)
            },
            grid: { color: gridColor }
          }
        }
      }
    });
  }

  // Chart 2: Asset Allocation Doughnut (สัดส่วนความมั่งคั่งและสินทรัพย์แบบละเอียด)
  const ctxAsset = document.getElementById('chart-overview-asset-allocation')?.getContext('2d');
  const cashSavings = Math.max(0, net) + (transactions.filter(t => t.type === 'expense' && (t.category === 'savings' || t.category === 'invest_expense' || t.category === 'emergency_fund')).reduce((s, t) => s + Number(t.amount || 0), 0));
  const totalWealth = invest + cashSavings + lent;
  const investPct = totalWealth > 0 ? ((invest / totalWealth) * 100).toFixed(1) : 0;
  const savingsPct = totalWealth > 0 ? ((cashSavings / totalWealth) * 100).toFixed(1) : 0;
  const lentPct = totalWealth > 0 ? ((lent / totalWealth) * 100).toFixed(1) : 0;

  // Granular Calculations
  const allInvestItems = items.filter(it => it.category === 'investment' && it.status !== 'paid');
  const cardInvestTotal = allInvestItems.filter(it => !isCashSource(it.cardId)).reduce((s, it) => s + Number(it.amount || 0), 0);
  const cashInvestTotal = allInvestItems.filter(it => isCashSource(it.cardId)).reduce((s, it) => s + Number(it.amount || 0), 0);
  const investCount = allInvestItems.length;

  const emergencyGoalsTotal = projects.filter(p => p.category === 'emergency').reduce((s, p) => s + Number(p.currentAmount || 0), 0);
  const totalSavingsOnly = transactions.filter(t => t.type === 'expense' && (t.category === 'savings' || t.category === 'invest_expense' || t.category === 'emergency_fund')).reduce((s, t) => s + Number(t.amount || 0), 0);
  const netCashflowOnly = Math.max(0, net);

  const debtorItems = items.filter(it => it.status !== 'paid' && (it.category === 'lent' || (it.borrower && it.borrower.trim() !== '' && it.borrower.trim() !== 'ตัวเอง' && it.borrower.trim() !== '-')));
  const debtorMap = {};
  let totalLentProfitDiff = 0;
  debtorItems.forEach(it => {
    const name = (it.borrower || 'ไม่ระบุชื่อ').trim();
    if (!debtorMap[name]) debtorMap[name] = { amount: 0, count: 0 };
    debtorMap[name].amount += Number(it.amount || 0);
    debtorMap[name].count += 1;
    const itDiff = getItemInstallmentDiff(it);
    if (itDiff.hasDiff) totalLentProfitDiff += itDiff.diff;
  });
  const debtorEntries = Object.entries(debtorMap).sort((a, b) => b[1].amount - a[1].amount);
  const topDebtorStr = debtorEntries.length > 0 ? `${debtorEntries[0][0]}: ${formatMoney(debtorEntries[0][1].amount)}` : 'ไม่มีลูกหนี้ค้าง';
  const debtorCount = debtorEntries.length;
  const debtorItemCount = debtorItems.length;

  // Update Total Wealth Badges
  const totalWealthBadge = document.getElementById('overview-wealth-total-badge');
  const centerWealthVal = document.getElementById('wealth-chart-center-val');
  if (totalWealthBadge) totalWealthBadge.textContent = formatMoney(totalWealth);
  if (centerWealthVal) centerWealthVal.textContent = formatMoney(totalWealth);

  // Update Doughnut Chart
  if (ctxAsset) {
    if (chartOverviewAssetInstance) chartOverviewAssetInstance.destroy();

    const assetLabels = ['พอร์ตการลงทุน', 'เงินออม & สภาพคล่อง', 'ยอดรอเก็บจากคนยืม'];
    const assetData = [invest, cashSavings, lent];
    const assetColors = ['#8b5cf6', '#06b6d4', '#f59e0b'];
    const hasAnyAsset = assetData.some(v => v > 0);

    chartOverviewAssetInstance = new Chart(ctxAsset, {
      type: 'doughnut',
      data: {
        labels: hasAnyAsset ? assetLabels : ['ยังไม่มีข้อมูลสินทรัพย์'],
        datasets: [{
          data: hasAnyAsset ? assetData : [1],
          backgroundColor: hasAnyAsset ? assetColors : [isLight ? '#cbd5e1' : '#334155'],
          borderWidth: 2,
          borderColor: isLight ? '#ffffff' : '#111827',
          hoverOffset: 8
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.94)' : 'rgba(30, 41, 59, 0.96)',
            padding: 12,
            cornerRadius: 8,
            titleFont: { family: 'Prompt', size: 12, weight: '700' },
            bodyFont: { family: 'Plus Jakarta Sans, Prompt', size: 12, weight: '600' },
            callbacks: {
              label: (ctx) => {
                if (!hasAnyAsset) return ' ยังไม่มีข้อมูลสินทรัพย์';
                const total = totalWealth;
                const pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${formatMoney(ctx.raw)} (${pct}%)`;
              }
            }
          }
        },
        cutout: '72%'
      }
    });
  }

  // Update Pills Row below chart
  const pillsRow = document.getElementById('wealth-pills-row');
  if (pillsRow) {
    pillsRow.innerHTML = `
      <span class="wealth-pill-item" style="color: #8b5cf6;">
        <i class="fa-solid fa-circle" style="font-size: 0.5rem;"></i> ลงทุน ${investPct}%
      </span>
      <span class="wealth-pill-item" style="color: #06b6d4;">
        <i class="fa-solid fa-circle" style="font-size: 0.5rem;"></i> เงินออม ${savingsPct}%
      </span>
      <span class="wealth-pill-item" style="color: #f59e0b;">
        <i class="fa-solid fa-circle" style="font-size: 0.5rem;"></i> ลูกหนี้ ${lentPct}%
      </span>
    `;
  }

  // Render 3 Granular Dimension Panels
  const dimContainer = document.getElementById('wealth-dimensions-container');
  if (dimContainer) {
    dimContainer.innerHTML = `
      <!-- 1. เงินลงทุน -->
      <div class="wealth-dim-card dim-invest">
        <div class="wealth-dim-header">
          <div class="wealth-dim-title-wrap">
            <div class="wealth-dim-icon-badge" style="background: rgba(139, 92, 246, 0.18); color: #8b5cf6;">
              <i class="fa-solid fa-chart-line"></i>
            </div>
            <div>
              <strong style="color: var(--text-primary); font-size: 0.95rem;">1. เงินลงทุน (Investment Portfolio)</strong>
              <div style="font-size: 0.72rem; color: var(--text-muted);">หุ้น, กองทุนรวม, ทองคำ และสินทรัพย์สร้างผลตอบแทน</div>
            </div>
          </div>
          <div class="wealth-dim-value-wrap">
            <span class="wealth-dim-pct-badge" style="background: rgba(139, 92, 246, 0.18); color: #8b5cf6; border: 1px solid rgba(139, 92, 246, 0.35);">
              ${investPct}% ของความมั่งคั่ง
            </span>
            <strong class="wealth-dim-amount" style="color: #8b5cf6;">${formatMoney(invest)}</strong>
          </div>
        </div>
        <div class="wealth-dim-subgrid">
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">💳 รูดลงทุนผ่านบัตรเครดิต</span>
            <span class="wealth-dim-subitem-val" style="color: #a78bfa;">${formatMoney(cardInvestTotal)}</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">💵 ลงทุนด้วยเงินสด / บัญชีตรง</span>
            <span class="wealth-dim-subitem-val" style="color: #34d399;">${formatMoney(cashInvestTotal)}</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">📊 จำนวนรายการลงทุน</span>
            <span class="wealth-dim-subitem-val">${investCount} รายการ</span>
          </div>
        </div>
        <div class="wealth-dim-footer">
          <span style="color: var(--text-muted); font-size: 0.73rem;"><i class="fa-solid fa-shield-halved" style="color: #8b5cf6; margin-right: 4px;"></i> สินทรัพย์สร้างกระแสเงินสดและผลตอบแทน</span>
          <button type="button" class="btn btn-outline btn-xs" onclick="switchTab('investment')" style="border-color: rgba(139, 92, 246, 0.4); color: #8b5cf6;">
            <i class="fa-solid fa-arrow-right"></i> เปิดดูพอร์ตลงทุน
          </button>
        </div>
      </div>

      <!-- 2. เงินออม & สภาพคล่อง -->
      <div class="wealth-dim-card dim-savings">
        <div class="wealth-dim-header">
          <div class="wealth-dim-title-wrap">
            <div class="wealth-dim-icon-badge" style="background: rgba(6, 182, 212, 0.18); color: #06b6d4;">
              <i class="fa-solid fa-piggy-bank"></i>
            </div>
            <div>
              <strong style="color: var(--text-primary); font-size: 0.95rem;">2. เงินออม & สภาพคล่อง (Savings & Liquidity)</strong>
              <div style="font-size: 0.72rem; color: var(--text-muted);">กระแสเงินสดคงเหลือสุทธิ และเงินสำรองฉุกเฉิน</div>
            </div>
          </div>
          <div class="wealth-dim-value-wrap">
            <span class="wealth-dim-pct-badge" style="background: rgba(6, 182, 212, 0.18); color: #06b6d4; border: 1px solid rgba(6, 182, 212, 0.35);">
              ${savingsPct}% ของความมั่งคั่ง
            </span>
            <strong class="wealth-dim-amount" style="color: #06b6d4;">${formatMoney(cashSavings)}</strong>
          </div>
        </div>
        <div class="wealth-dim-subgrid">
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">🏦 เงินออมสะสม / บัญชี Kept</span>
            <span class="wealth-dim-subitem-val" style="color: #22d3ee;">${formatMoney(totalSavingsOnly)}</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">📈 กระแสเงินสดสุทธิคงเหลือ</span>
            <span class="wealth-dim-subitem-val" style="color: #10b981;">${formatMoney(netCashflowOnly)}</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">🎯 สำรองฉุกเฉินในเป้าหมาย</span>
            <span class="wealth-dim-subitem-val">${emergencyGoalsTotal > 0 ? formatMoney(emergencyGoalsTotal) : '฿0'}</span>
          </div>
        </div>
        <div class="wealth-dim-footer">
          <span style="color: var(--text-muted); font-size: 0.73rem;"><i class="fa-solid fa-check" style="color: #06b6d4; margin-right: 4px;"></i> มีสภาพคล่องพร้อมใช้จ่ายไม่สะดุด</span>
          <button type="button" class="btn btn-outline btn-xs" onclick="switchTab('cashflow')" style="border-color: rgba(6, 182, 212, 0.4); color: #06b6d4;">
            <i class="fa-solid fa-arrow-right"></i> เปิดดูกระแสเงินสด
          </button>
        </div>
      </div>

      <!-- 3. ยอดลูกหนี้ที่ต้องได้คืน -->
      <div class="wealth-dim-card dim-lent">
        <div class="wealth-dim-header">
          <div class="wealth-dim-title-wrap">
            <div class="wealth-dim-icon-badge" style="background: rgba(245, 158, 11, 0.18); color: #f59e0b;">
              <i class="fa-solid fa-hand-holding-dollar"></i>
            </div>
            <div>
              <strong style="color: var(--text-primary); font-size: 0.95rem;">3. ยอดลูกหนี้ที่ต้องได้คืน (Receivables)</strong>
              <div style="font-size: 0.72rem; color: var(--text-muted);">ยอดเงินที่คนอื่นยืมรูดบัตร หรือยืมเงิน รอเก็บเงินคืนเข้าบัญชี</div>
            </div>
          </div>
          <div class="wealth-dim-value-wrap">
            <span class="wealth-dim-pct-badge" style="background: rgba(245, 158, 11, 0.18); color: #f59e0b; border: 1px solid rgba(245, 158, 11, 0.35);">
              ${lentPct}% ของความมั่งคั่ง
            </span>
            <strong class="wealth-dim-amount" style="color: #f59e0b;">${formatMoney(lent)}</strong>
          </div>
        </div>
        <div class="wealth-dim-subgrid">
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">👥 จำนวนผู้ค้างชำระเรา</span>
            <span class="wealth-dim-subitem-val">${debtorCount} คน (${debtorItemCount} รายการ)</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">🏆 ลูกหนี้ยอดสูงสุด</span>
            <span class="wealth-dim-subitem-val" style="color: #fbbf24;">${escapeHtml(topDebtorStr)}</span>
          </div>
          <div class="wealth-dim-subitem">
            <span class="wealth-dim-subitem-label">💰 ส่วนต่าง/กำไรที่จะได้รับจริง</span>
            <span class="wealth-dim-subitem-val" style="color: ${totalLentProfitDiff >= 0 ? '#10b981' : '#ef4444'};">
              ${totalLentProfitDiff > 0 ? '+' : ''}${formatMoney(totalLentProfitDiff)}
            </span>
          </div>
        </div>
        <div class="wealth-dim-footer">
          <span style="color: var(--text-muted); font-size: 0.73rem;"><i class="fa-solid fa-clock-rotate-left" style="color: #f59e0b; margin-right: 4px;"></i> ตรวจสอบวันคืนเงินเพื่อชำระหนี้บัตรทันกำหนด</span>
          <button type="button" class="btn btn-outline btn-xs" onclick="switchTab('lent-tracker')" style="border-color: rgba(245, 158, 11, 0.4); color: #f59e0b;">
            <i class="fa-solid fa-arrow-right"></i> ติดตามคนยืม
          </button>
        </div>
      </div>
    `;
  }

  // Chart 3: Debt by Card Horizontal Bar
  const ctxDebtCard = document.getElementById('chart-overview-debt-by-card')?.getContext('2d');
  if (ctxDebtCard) {
    if (chartOverviewDebtCardInstance) chartOverviewDebtCardInstance.destroy();

    const activeCards = cards.filter(c => getCardTotal(c.id) > 0);
    activeCards.sort((a, b) => getCardTotal(b.id) - getCardTotal(a.id));

    const cardNames = activeCards.map(c => getShortCardName(c.name));
    const cardDebts = activeCards.map(c => getCardTotal(c.id));

    chartOverviewDebtCardInstance = new Chart(ctxDebtCard, {
      type: 'bar',
      data: {
        labels: cardNames.length > 0 ? cardNames : ['ไม่มียอดหนี้บัตร'],
        datasets: [{
          label: 'ยอดหนี้บัตร (บาท)',
          data: cardDebts.length > 0 ? cardDebts : [0],
          backgroundColor: ['#2563eb', '#f97316', '#10b981', '#06b6d4', '#8b5cf6', '#ec4899'],
          borderRadius: 6,
          maxBarThickness: 24
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            callbacks: { label: (ctx) => ` ยอดหนี้: ${formatMoney(ctx.raw)}` }
          }
        },
        scales: {
          x: {
            ticks: { color: textColor, font: { family: 'Plus Jakarta Sans', size: 10 }, callback: (val) => '฿' + (val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val) },
            grid: { color: gridColor }
          },
          y: { ticks: { color: textColor, font: { family: 'Prompt', size: 11 } }, grid: { display: false } }
        }
      }
    });
  }

  // Chart 4: Income vs Expense Doughnut (กราฟวงกลมรายรับ - รายจ่าย)
  const ctxIncExp = document.getElementById('chart-overview-income-expense')?.getContext('2d');
  if (ctxIncExp) {
    if (chartOverviewIncExpInstance) chartOverviewIncExpInstance.destroy();

    const hasData = (income > 0 || expense > 0);
    const incExpLabels = ['รายรับ (+)', 'รายจ่าย (-)'];
    const incExpData = hasData ? [income, expense] : [1, 1];
    const incExpColors = hasData ? ['#10b981', '#ef4444'] : [isLight ? '#cbd5e1' : '#334155', isLight ? '#e2e8f0' : '#1e293b'];

    chartOverviewIncExpInstance = new Chart(ctxIncExp, {
      type: 'doughnut',
      data: {
        labels: hasData ? incExpLabels : ['ยังไม่มีข้อมูล'],
        datasets: [{
          data: incExpData,
          backgroundColor: incExpColors,
          borderWidth: 2,
          borderColor: isLight ? '#ffffff' : '#111827',
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: textColor,
              font: { family: 'Prompt', size: 12, weight: '600' },
              usePointStyle: true,
              boxWidth: 10,
              padding: 16
            }
          },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            callbacks: {
              label: (ctx) => {
                if (!hasData) return ' ยังไม่มีข้อมูลกระแสเงินสด';
                const total = income + expense;
                const pct = total > 0 ? ((ctx.raw / total) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${formatMoney(ctx.raw)} (${pct}%)`;
              }
            }
          }
        },
        cutout: '68%'
      }
    });
  }
}

// =========================================================
// INVESTMENT SUB-VIEW SWITCHER (PORTFOLIO VS SIMULATOR)
// =========================================================
function switchInvestSubView(subView) {
  const portView = document.getElementById('invest-subview-portfolio');
  const simView = document.getElementById('invest-subview-simulator');
  const btnPort = document.getElementById('btn-subnav-portfolio') || document.getElementById('btn-subview-portfolio');
  const btnSim = document.getElementById('btn-subnav-simulator') || document.getElementById('btn-subview-simulator');

  if (subView === 'simulator') {
    if (portView) portView.style.display = 'none';
    if (simView) simView.style.display = 'block';
    if (btnPort) {
      btnPort.classList.remove('active', 'btn-primary');
      btnPort.classList.add('btn-outline');
    }
    if (btnSim) {
      btnSim.classList.add('active', 'btn-primary');
      btnSim.classList.remove('btn-outline');
    }
  } else {
    if (portView) portView.style.display = 'block';
    if (simView) simView.style.display = 'none';
    if (btnPort) {
      btnPort.classList.add('active', 'btn-primary');
      btnPort.classList.remove('btn-outline');
    }
    if (btnSim) {
      btnSim.classList.remove('active', 'btn-primary');
      btnSim.classList.add('btn-outline');
    }
    renderInvestmentPortfolio();
  }
}

// =========================================================
// CASHFLOW TRACKER ENGINE (รายรับ - รายจ่าย)
// =========================================================
const CASHFLOW_CATEGORIES = {
  income: [
    { id: 'salary', name: 'เงินเดือนประจำ', icon: 'fa-money-bill-wave', color: '#10b981' },
    { id: 'bonus', name: 'โบนัส / เงินพิเศษ', icon: 'fa-gift', color: '#06b6d4' },
    { id: 'business', name: 'ธุรกิจ / ฟรีแลนซ์', icon: 'fa-briefcase', color: '#8b5cf6' },
    { id: 'dividend', name: 'เงินปันผล / ดอกเบี้ย', icon: 'fa-chart-pie', color: '#3b82f6' },
    { id: 'reimburse', name: 'เงินคืนจากคนยืม', icon: 'fa-hand-holding-dollar', color: '#10b981' },
    { id: 'other_income', name: 'รายได้อื่นๆ', icon: 'fa-circle-plus', color: '#64748b' }
  ],
  expense: [
    { id: 'savings', name: 'เงินเก็บประจำเดือน / เงินออม', icon: 'fa-piggy-bank', color: '#06b6d4' },
    { id: 'invest_expense', name: 'เงินออมเพื่อลงทุน', icon: 'fa-arrow-trend-up', color: '#3b82f6' },
    { id: 'emergency_fund', name: 'เงินสำรองฉุกเฉิน', icon: 'fa-shield-halved', color: '#8b5cf6' },
    { id: 'food', name: 'อาหาร & เครื่องดื่ม', icon: 'fa-utensils', color: '#f59e0b' },
    { id: 'travel', name: 'เดินทาง / น้ำมัน', icon: 'fa-car', color: '#0ea5e9' },
    { id: 'shopping', name: 'ช้อปปิ้ง / ของใช้', icon: 'fa-bag-shopping', color: '#ec4899' },
    { id: 'housing', name: 'ที่พัก / ค่าเช่า', icon: 'fa-house', color: '#a855f7' },
    { id: 'utility', name: 'ค่าน้ำ-ไฟ-เน็ต', icon: 'fa-bolt', color: '#eab308' },
    { id: 'health', name: 'สุขภาพ / ยา', icon: 'fa-heart-pulse', color: '#ef4444' },
    { id: 'debt_payment', name: 'ชำระหนี้ / บัตรเครดิต', icon: 'fa-credit-card', color: '#f43f5e' },
    { id: 'other_expense', name: 'รายจ่ายอื่นๆ', icon: 'fa-tags', color: '#64748b' }
  ]
};

function getCashflowCategoryMeta(catId, type = null) {
  const inc = typeof getDropdownOptions === 'function' ? getDropdownOptions('cashflow_income_categories') : (CASHFLOW_CATEGORIES.income || []);
  const exp = typeof getDropdownOptions === 'function' ? getDropdownOptions('cashflow_expense_categories') : (CASHFLOW_CATEGORIES.expense || []);
  const all = [...inc, ...exp];
  const found = all.find(c => c.id === catId);
  if (found) return found;
  return { id: catId, name: catId || 'อื่นๆ', icon: 'fa-circle-dot', color: '#94a3b8' };
}

function initCashflowMonthSelector() {
  const input = document.getElementById('cashflow-month-input');
  const viewAllBtn = document.getElementById('btn-cashflow-view-all');
  const badge = document.getElementById('cashflow-selected-month-badge');
  if (!input) return;

  const now = new Date();
  const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  if (!currentCashflowMonth) {
    currentCashflowMonth = curKey;
  }

  if (currentCashflowMonth === 'all') {
    input.value = curKey;
    if (viewAllBtn) {
      viewAllBtn.classList.add('active');
      viewAllBtn.style.background = 'var(--accent-primary)';
      viewAllBtn.style.color = '#ffffff';
      viewAllBtn.style.borderColor = 'var(--accent-primary)';
    }
    if (badge) {
      badge.textContent = 'ดูทุกเดือน (ทั้งหมด)';
      badge.className = 'month-current-tag future';
    }
  } else {
    input.value = currentCashflowMonth;
    if (viewAllBtn) {
      viewAllBtn.classList.remove('active');
      viewAllBtn.style.background = '';
      viewAllBtn.style.color = '';
      viewAllBtn.style.borderColor = '';
    }
    if (badge) {
      const [y, m] = currentCashflowMonth.split('-').map(Number);
      const mName = THAI_MONTH_NAMES[m - 1] || '';
      const yThai = getThaiYear(y);
      const isCur = currentCashflowMonth === curKey;
      badge.textContent = `${mName} ${yThai} ${isCur ? '(เดือนปัจจุบัน)' : ''}`;
      badge.className = isCur ? 'month-current-tag' : 'month-current-tag future';
    }
  }

  // Populate category filter dropdown if empty
  const catFilter = document.getElementById('cashflow-filter-category');
  if (catFilter && catFilter.options.length <= 1) {
    let catHtml = '<option value="all">ทุกหมวดหมู่</option>';
    catHtml += '<optgroup label="-- หมวดหมู่รายรับ --">';
    CASHFLOW_CATEGORIES.income.forEach(c => {
      catHtml += `<option value="${c.id}">🟢 ${c.name}</option>`;
    });
    catHtml += '</optgroup><optgroup label="-- หมวดหมู่รายจ่าย --">';
    CASHFLOW_CATEGORIES.expense.forEach(c => {
      catHtml += `<option value="${c.id}">🔴 ${c.name}</option>`;
    });
    catHtml += '</optgroup>';
    catFilter.innerHTML = catHtml;
  }
}

function onCashflowMonthInputChange(val) {
  if (!val) return;
  currentCashflowMonth = val;
  saveData();
  initCashflowMonthSelector();
  renderCashflow();
}

function stepCashflowMonth(delta) {
  const input = document.getElementById('cashflow-month-input');
  let base = (currentCashflowMonth && currentCashflowMonth !== 'all') ? currentCashflowMonth : (input?.value || '2026-10');
  const [y, m] = base.split('-').map(Number);
  
  const d = new Date(y, m - 1 + delta, 1);
  const newKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  
  currentCashflowMonth = newKey;
  saveData();
  initCashflowMonthSelector();
  renderCashflow();
}

function toggleCashflowViewAll() {
  const input = document.getElementById('cashflow-month-input');
  if (currentCashflowMonth === 'all') {
    currentCashflowMonth = input?.value || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  } else {
    currentCashflowMonth = 'all';
  }
  saveData();
  initCashflowMonthSelector();
  renderCashflow();
}

function resetCashflowToCurrentMonth() {
  const now = new Date();
  currentCashflowMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  saveData();
  initCashflowMonthSelector();
  renderCashflow();
  showToast('กลับสู่รายการเดือนปัจจุบันแล้ว', 'info');
}

function renderCashflow() {
  // 1. Filter by selected month
  let list = [...transactions];
  if (currentCashflowMonth && currentCashflowMonth !== 'all') {
    list = list.filter(t => t.date && t.date.startsWith(currentCashflowMonth));
  }

  // 2. Calculations
  const incomeList = list.filter(t => t.type === 'income');
  const expenseList = list.filter(t => t.type === 'expense');

  const totalIncome = incomeList.reduce((s, t) => s + Number(t.amount || 0), 0);
  const totalExpense = expenseList.reduce((s, t) => s + Number(t.amount || 0), 0);
  const netBalance = totalIncome - totalExpense;

  // Separate Savings & Goals
  const savingsList = expenseList.filter(t => t.category === 'savings' || t.category === 'invest_expense' || t.category === 'emergency_fund');
  const totalSavings = savingsList.reduce((s, t) => s + Number(t.amount || 0), 0);
  const savingsGoal = parseFloat(localStorage.getItem('cb_savings_goal')) || 10000;
  const savingsPercent = savingsGoal > 0 ? ((totalSavings / savingsGoal) * 100).toFixed(1) : 0;

  // Update Stat Cards
  const elInc = document.getElementById('cashflow-stat-income');
  const elIncCount = document.getElementById('cashflow-income-count');
  const elExp = document.getElementById('cashflow-stat-expense');
  const elExpCount = document.getElementById('cashflow-expense-count');
  const elNet = document.getElementById('cashflow-stat-net');
  const elNetDesc = document.getElementById('cashflow-net-desc');
  const elSavings = document.getElementById('cashflow-stat-savings');
  const elSavingsDesc = document.getElementById('cashflow-savings-desc');

  if (elInc) elInc.textContent = formatMoney(totalIncome);
  if (elIncCount) elIncCount.textContent = `${incomeList.length} รายการรับ`;
  if (elExp) elExp.textContent = formatMoney(totalExpense);
  if (elExpCount) elExpCount.textContent = `${expenseList.length} รายการจ่าย`;
  
  if (elNet) {
    elNet.textContent = (netBalance >= 0 ? '+' : '') + formatMoney(netBalance);
    elNet.style.color = netBalance >= 0 ? '#38bdf8' : '#ef4444';
  }
  if (elNetDesc) {
    elNetDesc.textContent = 'รายรับ - รายจ่าย';
  }

  if (elSavings) {
    elSavings.textContent = formatMoney(totalSavings);
  }
  if (elSavingsDesc) {
    elSavingsDesc.textContent = `เป้าหมาย: ${formatMoney(savingsGoal)} (${savingsPercent}%)`;
  }

  // Render Table & Charts
  renderCashflowTable();
  renderCashflowCharts(list);
  updateCashflowTitleDatalist();
}

function editSavingsGoal() {
  const currentGoal = parseFloat(localStorage.getItem('cb_savings_goal')) || 10000;
  const input = prompt('🎯 ตั้งเป้าหมายเงินออมประจำเดือนของคุณ (บาท):', currentGoal);
  if (input !== null) {
    const val = parseFloat(input);
    if (!isNaN(val) && val >= 0) {
      localStorage.setItem('cb_savings_goal', val);
      showToast(`บันทึกเป้าหมายเงินออม ${formatMoney(val)} สำเร็จ! 🎯`, 'success');
      if (typeof renderOverviewDashboard === 'function') renderOverviewDashboard();
      if (typeof renderCashflow === 'function') renderCashflow();
    } else {
      showToast('กรุณากรอกจำนวนตัวเลขที่ถูกต้อง', 'warning');
    }
  }
}
window.editSavingsGoal = editSavingsGoal;

function renderCashflowTable() {
  const tbody = document.getElementById('cashflow-tbody');
  if (!tbody) return;

  const filterType = document.getElementById('cashflow-filter-type')?.value || 'all';
  const filterCat = document.getElementById('cashflow-filter-category')?.value || 'all';
  const searchText = (document.getElementById('cashflow-search')?.value || '').toLowerCase().trim();

  let list = [...transactions];

  // Month filter
  if (currentCashflowMonth && currentCashflowMonth !== 'all') {
    list = list.filter(t => t.date && t.date.startsWith(currentCashflowMonth));
  }

  // Type filter
  if (filterType !== 'all') {
    list = list.filter(t => t.type === filterType);
  }

  // Category filter
  if (filterCat !== 'all') {
    list = list.filter(t => t.category === filterCat);
  }

  // Search filter
  if (searchText) {
    list = list.filter(t => 
      (t.title && t.title.toLowerCase().includes(searchText)) ||
      (t.account && t.account.toLowerCase().includes(searchText)) ||
      (t.notes && t.notes.toLowerCase().includes(searchText)) ||
      (getCashflowCategoryMeta(t.category).name.toLowerCase().includes(searchText))
    );
  }

  // Sort by date desc
  list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="empty-state">
          <i class="fa-solid fa-receipt"></i>
          <p>ไม่พบรายการรายรับ - รายจ่าย ตามเงื่อนไขที่เลือก</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map(t => {
    const isInc = t.type === 'income';
    const catMeta = getCashflowCategoryMeta(t.category, t.type);

    return `
      <tr>
        <td style="font-size: 0.84rem; font-weight: 500; white-space: nowrap;">
          <i class="fa-regular fa-calendar" style="color: var(--text-muted); margin-right: 4px;"></i>
          ${formatDateThai(t.date)}
        </td>
        <td>
          <span class="${isInc ? 'badge-income' : 'badge-expense'}">
            <i class="fa-solid ${isInc ? 'fa-arrow-down' : 'fa-arrow-up'}"></i>
            ${isInc ? 'รายรับ (+)' : 'รายจ่าย (-)'}
          </span>
        </td>
        <td>
          <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 0.82rem;">
            <i class="fa-solid ${catMeta.icon}" style="color: ${catMeta.color};"></i>
            ${escapeHtml(catMeta.name)}
          </span>
        </td>
        <td>
          <strong style="color: var(--text-primary); font-size: 0.9rem;">${escapeHtml(t.title)}</strong>
          ${t.notes ? `<div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 2px;">${escapeHtml(t.notes)}</div>` : ''}
        </td>
        <td>
          ${t.account ? `<span class="cashflow-account-pill"><i class="fa-solid fa-wallet"></i> ${escapeHtml(t.account)}</span>` : '<span style="color: var(--text-muted);">-</span>'}
        </td>
        <td class="text-right ${isInc ? 'text-income' : 'text-expense'}" style="font-size: 0.95rem;">
          ${isInc ? '+' : '-'}${formatMoney(t.amount)}
        </td>
        <td class="text-center" style="white-space: nowrap;">
          <button class="btn btn-outline btn-sm" onclick="editCashflowTransaction('${t.id}')" title="แก้ไข">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button class="btn btn-danger btn-sm" onclick="deleteCashflowTransaction('${t.id}')" title="ลบ">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function formatDateThai(dateStr) {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const day = parseInt(parts[2], 10);
    const mon = parseInt(parts[1], 10);
    const year = parseInt(parts[0], 10);
    const mName = THAI_MONTH_NAMES[mon - 1] ? THAI_MONTH_NAMES[mon - 1].slice(0, 3) : '';
    return `${day} ${mName} ${getThaiYear(year).toString().slice(2)}`;
  }
  return dateStr;
}

function renderCashflowCharts(currentList) {
  if (typeof Chart === 'undefined') return;
  const isLight = document.body.classList.contains('theme-light');
  const textColor = isLight ? '#0f172a' : '#f8fafc';

  // Chart 1: Income vs Expense Bar Chart
  const ctxBalance = document.getElementById('chart-cashflow-balance')?.getContext('2d');
  if (ctxBalance) {
    if (chartCashflowBalanceInstance) chartCashflowBalanceInstance.destroy();

    const totalIncome = currentList.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
    const totalExpense = currentList.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    const net = totalIncome - totalExpense;

    chartCashflowBalanceInstance = new Chart(ctxBalance, {
      type: 'bar',
      data: {
        labels: ['รายรับทั้งหมด (+)', 'รายจ่ายทั้งหมด (-)', 'คงเหลือสุทธิ (ออม)'],
        datasets: [{
          label: 'จำนวนเงิน (บาท)',
          data: [totalIncome, totalExpense, Math.max(0, net)],
          backgroundColor: ['#10b981', '#ef4444', '#38bdf8'],
          borderRadius: 8,
          borderWidth: 1,
          borderColor: isLight ? '#ffffff' : '#1e293b'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatMoney(ctx.raw)}`
            }
          }
        },
        scales: {
          x: {
            ticks: { color: textColor, font: { family: 'Prompt', size: 11 } },
            grid: { display: false }
          },
          y: {
            ticks: {
              color: textColor,
              font: { family: 'Plus Jakarta Sans', size: 10 },
              callback: (val) => '฿' + (val >= 1000 ? (val / 1000).toFixed(0) + 'k' : val)
            },
            grid: { color: isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)' }
          }
        }
      }
    });
  }

  // Chart 2: Expenses by Category Doughnut
  const ctxCat = document.getElementById('chart-cashflow-categories')?.getContext('2d');
  if (ctxCat) {
    if (chartCashflowCategoriesInstance) chartCashflowCategoriesInstance.destroy();

    const expenses = currentList.filter(t => t.type === 'expense');
    const catMap = {};

    expenses.forEach(t => {
      const meta = getCashflowCategoryMeta(t.category, 'expense');
      if (!catMap[meta.name]) catMap[meta.name] = { amount: 0, color: meta.color };
      catMap[meta.name].amount += Number(t.amount || 0);
    });

    const labels = Object.keys(catMap);
    const values = labels.map(k => catMap[k].amount);
    const colors = labels.map(k => catMap[k].color);

    chartCashflowCategoriesInstance = new Chart(ctxCat, {
      type: 'doughnut',
      data: {
        labels: labels.length > 0 ? labels : ['ยังไม่มีรายจ่าย'],
        datasets: [{
          data: values.length > 0 ? values : [1],
          backgroundColor: values.length > 0 ? colors : [isLight ? '#cbd5e1' : '#334155'],
          borderWidth: 2,
          borderColor: isLight ? '#ffffff' : '#111827'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: {
              color: textColor,
              font: { family: 'Prompt', size: 11 },
              boxWidth: 12,
              usePointStyle: true
            }
          },
          tooltip: {
            backgroundColor: isLight ? 'rgba(15, 23, 42, 0.92)' : 'rgba(30, 41, 59, 0.95)',
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatMoney(ctx.raw)}`
            }
          }
        },
        cutout: '72%'
      }
    });
  }
}

function updateCashflowTitleDatalist() {
  const datalist = document.getElementById('cashflow-title-suggestions');
  if (!datalist) return;

  const defaultSuggestions = [
    'เงินเดือนประจำ', 'โบนัส', 'ฟรีแลนซ์', 'ปันผลหุ้น', 'คืนเงินรูดบัตร',
    'เงินเก็บประจำเดือน', 'เงินออมฉุกเฉิน', 'เงินเก็บเข้าบัญชีออมทรัพย์', 'ออมหุ้น / กองทุน',
    'ค่าอาหาร & กาแฟ', 'ค่าน้ำมันรถ', 'ค่าทางด่วน', 'ค่าเช่าห้อง', 'ค่าน้ำค่าไฟ',
    'ค่าเน็ตบ้าน / มือถือ', 'ช้อปปิ้ง Lotus / Big C', 'ซื้อของ 7-11', 'ชำระยอดบัตร KTC'
  ];

  const existingTitles = transactions.map(t => t.title.trim()).filter(Boolean);
  const combined = Array.from(new Set([...defaultSuggestions, ...existingTitles]));
  datalist.innerHTML = combined.map(name => `<option value="${escapeHtml(name)}">`).join('');
}

function onCashflowTypeModalChange(type) {
  const catSelect = document.getElementById('cashflow-category');
  if (!catSelect) return;

  const list = type === 'income' ? CASHFLOW_CATEGORIES.income : CASHFLOW_CATEGORIES.expense;
  catSelect.innerHTML = list.map(c => `
    <option value="${c.id}">${c.name}</option>
  `).join('');
}

function openCashflowModal(defaultType = 'expense') {
  const form = document.getElementById('form-cashflow');
  if (form) form.reset();

  document.getElementById('cashflow-id').value = '';
  document.getElementById('cashflow-type').value = defaultType;
  onCashflowTypeModalChange(defaultType);

  const today = new Date().toISOString().slice(0, 10);
  document.getElementById('cashflow-date').value = today;

  document.getElementById('btn-delete-cashflow').style.display = 'none';
  document.getElementById('modal-cashflow-title').innerHTML = `<i class="fa-solid fa-money-bill-wave"></i> เพิ่มรายการ ${defaultType === 'income' ? 'รายรับ (+)' : 'รายจ่าย (-)'}`;
  
  openModal('modal-cashflow');
}

function editCashflowTransaction(txId) {
  const tx = transactions.find(t => t.id === txId);
  if (!tx) return;

  document.getElementById('cashflow-id').value = tx.id;
  document.getElementById('cashflow-type').value = tx.type;
  onCashflowTypeModalChange(tx.type);
  document.getElementById('cashflow-category').value = tx.category;
  document.getElementById('cashflow-date').value = tx.date || '';
  document.getElementById('cashflow-title').value = tx.title || '';
  document.getElementById('cashflow-amount').value = tx.amount || '';
  document.getElementById('cashflow-account').value = tx.account || '';
  document.getElementById('cashflow-notes').value = tx.notes || '';

  document.getElementById('btn-delete-cashflow').style.display = 'inline-flex';
  document.getElementById('modal-cashflow-title').innerHTML = `<i class="fa-solid fa-pen"></i> แก้ไขรายการ รายรับ - รายจ่าย`;

  openModal('modal-cashflow');
}

function deleteCashflowTransaction(txId) {
  const tx = transactions.find(t => t.id === txId);
  if (!tx) return;

  if (!confirm(`คุณต้องการลบรายการ "${tx.title}" (฿${Number(tx.amount).toLocaleString()}) ใช่หรือไม่?`)) {
    return;
  }

  transactions = transactions.filter(t => t.id !== txId);
  saveData();
  closeModal('modal-cashflow');
  renderCashflow();
  showToast(`ลบรายการ ${tx.title} เรียบร้อยแล้ว`, 'success');
}

window.clearAllCashflowTransactions = function() {
  if (!transactions || transactions.length === 0) {
    showToast('ไม่มีรายการรายรับ-รายจ่ายให้ลบ', 'info');
    return;
  }
  if (confirm(`คุณต้องการลบข้อมูลรายรับ-รายจ่ายทั้งหมด ${transactions.length} รายการใช่หรือไม่?`)) {
    transactions = [];
    saveData();
    initCashflowMonthSelector();
    renderCashflow();
    showToast('ลบข้อมูลรายรับ-รายจ่ายทั้งหมดเรียบร้อยแล้ว', 'success');
  }
};

// =========================================================
// PROJECTS & FINANCIAL GOALS ENGINE (เก็บเงินซื้อรถ, ปิดหนี้, เงินสำรอง ฯลฯ)
// =========================================================
let currentProjectCategoryFilter = 'all';

const PROJECT_CATEGORY_CONFIG = {
  car: { name: 'ซื้อรถยนต์', icon: 'fa-car', color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.22)', badgeClass: 'cat-car' },
  debt: { name: 'ปิดหนี้บัตร', icon: 'fa-credit-card', color: '#ef4444', glow: 'rgba(239, 68, 68, 0.22)', badgeClass: 'cat-debt' },
  emergency: { name: 'เงินสำรองฉุกเฉิน', icon: 'fa-shield-halved', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.22)', badgeClass: 'cat-emergency' },
  house: { name: 'บ้าน/คอนโด', icon: 'fa-house', color: '#10b981', glow: 'rgba(16, 185, 129, 0.22)', badgeClass: 'cat-house' },
  travel: { name: 'ท่องเที่ยว', icon: 'fa-plane', color: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.22)', badgeClass: 'cat-travel' },
  invest: { name: 'ลงทุนก้อนใหญ่', icon: 'fa-chart-line', color: '#3b82f6', glow: 'rgba(59, 130, 246, 0.22)', badgeClass: 'cat-invest' },
  other: { name: 'โปรเจกต์อื่นๆ', icon: 'fa-bullseye', color: '#ec4899', glow: 'rgba(236, 72, 153, 0.22)', badgeClass: 'cat-other' }
};

function getProjectCategoryMeta(cat) {
  return PROJECT_CATEGORY_CONFIG[cat] || PROJECT_CATEGORY_CONFIG.other;
}

function filterProjectsCategory(cat) {
  currentProjectCategoryFilter = cat || 'all';
  document.querySelectorAll('#projects-filter-category-wrap .filter-pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-cat') === currentProjectCategoryFilter);
  });
  renderProjects();
}
window.filterProjectsCategory = filterProjectsCategory;

function renderProjects() {
  const container = document.getElementById('projects-cards-container');
  if (!container) return;

  const filterStatus = document.getElementById('projects-filter-status')?.value || 'all';
  const searchTerm = (document.getElementById('projects-search-input')?.value || '').toLowerCase().trim();
  const catFilter = currentProjectCategoryFilter || 'all';

  // 1. Calculate Summary KPIs
  const allProjects = [...projects];
  const totalTarget = allProjects.reduce((s, p) => s + Number(p.targetAmount || 0), 0);
  const totalSaved = allProjects.reduce((s, p) => s + Number(p.currentAmount || 0), 0);
  const totalRemaining = Math.max(0, totalTarget - totalSaved);
  const completedCount = allProjects.filter(p => p.status === 'completed' || Number(p.currentAmount || 0) >= Number(p.targetAmount || 1)).length;
  const avgProgress = totalTarget > 0 ? ((totalSaved / totalTarget) * 100).toFixed(1) : 0;

  // Update Hero KPI elements
  const elTarget = document.getElementById('stat-projects-total-target');
  const elCountDesc = document.getElementById('stat-projects-count-desc');
  const elSaved = document.getElementById('stat-projects-total-saved');
  const elSavedDesc = document.getElementById('stat-projects-saved-desc');
  const elRemaining = document.getElementById('stat-projects-total-remaining');
  const elRemainingDesc = document.getElementById('stat-projects-remaining-desc');
  const elAvg = document.getElementById('stat-projects-avg-progress');
  const elCompletedDesc = document.getElementById('stat-projects-completed-desc');

  if (elTarget) elTarget.textContent = formatMoney(totalTarget);
  if (elCountDesc) elCountDesc.textContent = `${allProjects.length} โปรเจกต์ทั้งหมด`;
  if (elSaved) elSaved.textContent = formatMoney(totalSaved);
  if (elSavedDesc) elSavedDesc.textContent = `ทำได้แล้ว ${avgProgress}% ของเป้าหมายรวม`;
  if (elRemaining) elRemaining.textContent = formatMoney(totalRemaining);
  if (elRemainingDesc) elRemainingDesc.textContent = totalRemaining === 0 ? '🎉 บรรลุครบทุกเป้าหมายแล้ว!' : 'ยอดคงเหลือสู่เป้าหมาย';
  if (elAvg) elAvg.textContent = `${avgProgress}%`;
  if (elCompletedDesc) elCompletedDesc.textContent = `สำเร็จแล้ว ${completedCount} / ${allProjects.length} โปรเจกต์`;

  // 2. Filter list
  let list = allProjects.filter(p => {
    if (catFilter !== 'all' && p.category !== catFilter) return false;
    if (filterStatus === 'active') {
      const isDone = p.status === 'completed' || Number(p.currentAmount || 0) >= Number(p.targetAmount || 1);
      if (isDone) return false;
    } else if (filterStatus === 'completed') {
      const isDone = p.status === 'completed' || Number(p.currentAmount || 0) >= Number(p.targetAmount || 1);
      if (!isDone) return false;
    }
    if (searchTerm) {
      const matchTitle = (p.name || '').toLowerCase().includes(searchTerm);
      const matchNotes = (p.notes || '').toLowerCase().includes(searchTerm);
      const meta = getProjectCategoryMeta(p.category);
      const matchCat = meta.name.toLowerCase().includes(searchTerm);
      if (!matchTitle && !matchNotes && !matchCat) return false;
    }
    return true;
  });

  if (list.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1/-1; text-align: center; padding: 3.5rem 1.5rem; background: var(--bg-card); border-radius: var(--radius-lg); border: 1px dashed var(--border-glass);">
        <i class="fa-solid fa-bullseye" style="font-size: 2.5rem; color: var(--accent-primary); margin-bottom: 12px; opacity: 0.7;"></i>
        <h3 style="color: var(--text-primary); font-size: 1.15rem; margin-bottom: 6px;">ยังไม่มีเป้าหมายการเงิน</h3>
        <p style="color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 1.25rem;">เริ่มต้นสร้างเป้าหมายทางการเงินของคุณ เช่น เก็บเงินซื้อรถ, ปิดหนี้บัตร, หรือเงินสำรองฉุกเฉิน</p>
        <button class="btn btn-primary btn-sm" onclick="openProjectModal()">
          <i class="fa-solid fa-plus"></i> เพิ่มเป้าหมายใหม่
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = list.map(p => {
    const meta = getProjectCategoryMeta(p.category);
    const target = Number(p.targetAmount || 0);
    const current = Number(p.currentAmount || 0);
    const percent = target > 0 ? ((current / target) * 100).toFixed(1) : 0;
    const progressWidth = Math.min(100, Math.max(0, parseFloat(percent)));
    const remaining = Math.max(0, target - current);
    const isCompleted = p.status === 'completed' || current >= target;
    const monthly = Number(p.monthlyPlan || 0);
    const monthsEst = (monthly > 0 && remaining > 0) ? Math.ceil(remaining / monthly) : null;

    return `
      <div class="project-card glass-card ${isCompleted ? 'project-completed' : ''}" style="border-top: 3px solid ${meta.color}; position: relative; display: flex; flex-direction: column; justify-content: space-between;">
        <div>
          <!-- Header: Category & Status Badge -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.85rem;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <div class="project-icon-box" style="background: ${meta.glow}; color: ${meta.color}; width: 34px; height: 34px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 1.05rem;">
                <i class="fa-solid ${meta.icon}"></i>
              </div>
              <span class="mini-item-tag" style="background: ${meta.glow}; color: ${meta.color}; border: 1px solid ${meta.color}40; font-size: 0.72rem; font-weight: 600;">
                ${meta.name}
              </span>
            </div>
            ${isCompleted ? `
              <span class="badge" style="background: rgba(16, 185, 129, 0.18); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.4); font-size: 0.75rem;">
                <i class="fa-solid fa-circle-check"></i> สำเร็จแล้ว 🎉
              </span>
            ` : `
              <span class="badge" style="background: rgba(99, 102, 241, 0.15); color: var(--accent-primary); border: 1px solid rgba(99, 102, 241, 0.3); font-size: 0.72rem;">
                <i class="fa-solid fa-fire"></i> กำลังดำเนินการ
              </span>
            `}
          </div>

          <!-- Project Title & Notes -->
          <h3 style="font-size: 1.12rem; font-weight: 700; color: var(--text-primary); margin-bottom: 4px; line-height: 1.35;">
            ${escapeHtml(p.name)}
          </h3>
          ${p.notes ? `<p style="font-size: 0.8rem; color: var(--text-secondary); margin-bottom: 0.65rem; line-height: 1.4;">${escapeHtml(p.notes)}</p>` : '<div style="margin-bottom: 0.5rem;"></div>'}

          <!-- Storage Location Pill -->
          ${p.account ? `
            <div style="display: flex; align-items: center; gap: 6px; padding: 4px 8px; background: rgba(6, 182, 212, 0.1); border: 1px solid rgba(6, 182, 212, 0.25); border-radius: var(--radius-sm); margin-bottom: 0.85rem; font-size: 0.78rem; color: #38bdf8;">
              <i class="fa-solid fa-vault"></i>
              <span>เก็บเงินไว้ที่: <strong>${escapeHtml(p.account)}</strong></span>
            </div>
          ` : ''}

          <!-- Progress Bar Box -->
          <div class="project-progress-wrap" style="margin-bottom: 1rem;">
            <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px;">
              <span style="font-size: 0.78rem; color: var(--text-muted); font-weight: 500;">ความคืบหน้า</span>
              <strong style="font-size: 0.95rem; font-family: var(--font-en); color: ${isCompleted ? '#10b981' : meta.color}; font-weight: 800;">
                ${percent}%
              </strong>
            </div>
            <div class="project-progress-bar-bg" style="height: 10px; background: rgba(255, 255, 255, 0.08); border-radius: 999px; overflow: hidden; position: relative;">
              <div class="project-progress-bar-fill" style="width: ${progressWidth}%; height: 100%; background: linear-gradient(90deg, ${meta.color}, #38bdf8); border-radius: 999px; transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1); box-shadow: 0 0 10px ${meta.color}60;"></div>
            </div>
          </div>

          <!-- Financial Figures Box -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 0.75rem; background: rgba(0, 0, 0, 0.2); border-radius: var(--radius-md); margin-bottom: 0.85rem; font-size: 0.82rem;">
            <div>
              <span style="color: var(--text-muted); display: block; font-size: 0.72rem;">สะสมได้แล้ว:</span>
              <strong style="color: #10b981; font-family: var(--font-en); font-size: 1.05rem;">${formatMoney(current)}</strong>
            </div>
            <div style="text-align: right;">
              <span style="color: var(--text-muted); display: block; font-size: 0.72rem;">เป้าหมาย:</span>
              <strong style="color: var(--text-primary); font-family: var(--font-en); font-size: 1.05rem;">${formatMoney(target)}</strong>
            </div>
          </div>

          <!-- Milestone / Monthly plan info -->
          <div style="font-size: 0.76rem; color: var(--text-secondary); display: flex; flex-direction: column; gap: 4px; margin-bottom: 1rem;">
            ${!isCompleted && remaining > 0 ? `
              <div style="display: flex; justify-content: space-between;">
                <span><i class="fa-solid fa-hourglass-half" style="color: var(--color-warning);"></i> ยังขาดอีก:</span>
                <strong style="color: var(--color-warning); font-family: var(--font-en);">${formatMoney(remaining)}</strong>
              </div>
            ` : ''}
            ${monthly > 0 ? `
              <div style="display: flex; justify-content: space-between;">
                <span><i class="fa-solid fa-calendar-check" style="color: var(--accent-primary);"></i> แผนเก็บรายเดือน:</span>
                <span><strong>${formatMoney(monthly)}</strong> / เดือน ${monthsEst ? `<span style="color: var(--accent-primary);">(${monthsEst} เดือนสู่เป้าหมาย)</span>` : ''}</span>
              </div>
            ` : ''}
            ${p.targetDate ? `
              <div style="display: flex; justify-content: space-between;">
                <span><i class="fa-regular fa-calendar" style="color: var(--text-muted);"></i> กำหนดวันสิ้นสุด:</span>
                <span>${p.targetDate}</span>
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Action Footer -->
        <div style="display: flex; gap: 6px; padding-top: 0.75rem; border-top: 1px solid var(--border-glass-subtle); justify-content: flex-end;">
          <button class="btn btn-outline btn-sm" onclick="openProjectDepositModal('${p.id}')" style="flex: 1; justify-content: center; font-weight: 600; color: #10b981; border-color: rgba(16, 185, 129, 0.4);" title="บันทึกเงินเก็บเพิ่ม">
            <i class="fa-solid fa-plus"></i> ฝากเงินเพิ่ม
          </button>
          <button class="btn btn-outline btn-sm btn-icon" onclick="editProject('${p.id}')" title="แก้ไขโปรเจกต์">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button class="btn btn-danger btn-sm btn-icon" onclick="deleteProject('${p.id}')" title="ลบโปรเจกต์">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');
}
window.renderProjects = renderProjects;

function renderOverviewProjectsWidget() {
  const container = document.getElementById('overview-projects-list');
  const countBadge = document.getElementById('overview-goals-count');
  const activeProjects = projects.filter(p => p.status !== 'completed' && Number(p.currentAmount || 0) < Number(p.targetAmount || 1));
  if (countBadge) {
    countBadge.textContent = `${activeProjects.length} กำลังทำ`;
  }
  if (!container) return;

  const displayList = (activeProjects.length > 0 ? activeProjects : projects).slice(0, 3);

  if (displayList.length === 0) {
    container.innerHTML = `
      <div class="overview-empty-state-compact">
        <i class="fa-solid fa-bullseye" style="font-size: 1.6rem; color: #06b6d4; opacity: 0.7;"></i>
        <span>ยังไม่มีเป้าหมายที่กำลังดำเนินการ</span>
        <button type="button" class="btn btn-outline btn-xs" onclick="openProjectModal()" style="margin-top: 4px; border-color: #06b6d4; color: #06b6d4;">
          <i class="fa-solid fa-plus"></i> ตั้งเป้าหมายใหม่
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = displayList.map(p => {
    const meta = getProjectCategoryMeta(p.category);
    const target = Number(p.targetAmount || 0);
    const current = Number(p.currentAmount || 0);
    const percent = target > 0 ? ((current / target) * 100).toFixed(1) : 0;
    const progressWidth = Math.min(100, Math.max(0, parseFloat(percent)));
    const remaining = Math.max(0, target - current);

    return `
      <div class="overview-goal-item" onclick="switchTab('goals')" title="คลิกเพื่อดูรายละเอียดเป้าหมายนี้">
        <div class="overview-goal-top">
          <div class="overview-goal-info">
            <span class="overview-goal-icon-badge" style="background: ${meta.color}22; color: ${meta.color}; border: 1px solid ${meta.color}44;">
              <i class="fa-solid ${meta.icon}"></i>
            </span>
            <strong class="overview-goal-name">${escapeHtml(p.name)}</strong>
            ${p.account ? `<span class="overview-goal-account"><i class="fa-solid fa-vault"></i> ${escapeHtml(p.account)}</span>` : ''}
          </div>
          <span class="overview-goal-percent-badge" style="color: ${meta.color}; background: ${meta.color}18; border: 1px solid ${meta.color}33;">
            ${percent}%
          </span>
        </div>
        <div class="overview-goal-bar">
          <div class="overview-goal-fill" style="width: ${progressWidth}%; background: linear-gradient(90deg, ${meta.color}, #38bdf8); box-shadow: 0 0 6px ${meta.color}66;"></div>
        </div>
        <div class="overview-goal-bottom">
          <span>สะสม: <strong style="color: #10b981;">${formatMoney(current)}</strong> / ${formatMoney(target)}</span>
          ${remaining > 0 ? `<span style="font-size: 0.72rem; color: #f59e0b;">(ขาดอีก ${formatMoney(remaining)})</span>` : '<span style="color: #10b981; font-weight: 600;">สำเร็จแล้ว 🎉</span>'}
        </div>
      </div>
    `;
  }).join('');
}
window.renderOverviewProjectsWidget = renderOverviewProjectsWidget;

function openProjectModal(projectId = null) {
  const form = document.getElementById('form-project');
  if (form) form.reset();

  document.getElementById('project-id').value = '';
  document.getElementById('btn-delete-project').style.display = 'none';
  document.getElementById('modal-project-title').innerHTML = '<i class="fa-solid fa-bullseye"></i> สร้างโปรเจกต์ & เป้าหมายการเงิน';
  
  if (projectId) {
    const p = projects.find(it => it.id === projectId);
    if (p) {
      document.getElementById('project-id').value = p.id;
      document.getElementById('project-name').value = p.name || '';
      document.getElementById('project-category').value = p.category || 'other';
      document.getElementById('project-status').value = p.status || 'active';
      document.getElementById('project-target-amount').value = p.targetAmount || '';
      document.getElementById('project-current-amount').value = p.currentAmount || '';
      document.getElementById('project-monthly-plan').value = p.monthlyPlan || '';
      document.getElementById('project-target-date').value = p.targetDate || '';
      document.getElementById('project-account').value = p.account || '';
      document.getElementById('project-color').value = p.color || 'cyan';
      document.getElementById('project-notes').value = p.notes || '';
      
      document.getElementById('modal-project-title').innerHTML = '<i class="fa-solid fa-pen"></i> แก้ไขโปรเจกต์ & เป้าหมาย';
      document.getElementById('btn-delete-project').style.display = 'inline-flex';
    }
  }

  openModal('modal-project');
}
window.openProjectModal = openProjectModal;

function editProject(projectId) {
  openProjectModal(projectId);
}
window.editProject = editProject;

function deleteProject(projectId) {
  const p = projects.find(it => it.id === projectId);
  if (!p) return;

  if (!confirm(`คุณต้องการลบโปรเจกต์ "${p.name}" ใช่หรือไม่?`)) return;

  projects = projects.filter(it => it.id !== projectId);
  saveData();
  closeModal('modal-project');
  renderProjects();
  renderOverviewProjectsWidget();
  showToast(`ลบโปรเจกต์ ${p.name} เรียบร้อยแล้ว`, 'success');
}
window.deleteProject = deleteProject;

function openProjectDepositModal(projectId) {
  const p = projects.find(it => it.id === projectId);
  if (!p) return;

  const form = document.getElementById('form-project-deposit');
  if (form) form.reset();

  document.getElementById('project-deposit-id').value = p.id;
  document.getElementById('project-deposit-project-name').textContent = p.name;
  
  const target = Number(p.targetAmount || 0);
  const current = Number(p.currentAmount || 0);
  const remaining = Math.max(0, target - current);
  document.getElementById('project-deposit-current-info').textContent = `สะสมแล้ว: ${formatMoney(current)} / เป้าหมาย ${formatMoney(target)} (ยังขาดอีก ${formatMoney(remaining)})`;

  openModal('modal-project-deposit');
}
window.openProjectDepositModal = openProjectDepositModal;

// =========================================================
// NOTEBOOK ENGINE (โน๊ตบุ๊ค & แนบไฟล์ / รูปภาพลง attackfile/)
// =========================================================
let creatorAttachments = [];
let modalAttachments = [];

// Helper: Format file size
function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// Helper: Get file icon class
function getFileIconClass(filename) {
  if (!filename) return 'fa-solid fa-file';
  const ext = filename.split('.').pop().toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp'].includes(ext)) return 'fa-solid fa-file-image';
  if (['pdf'].includes(ext)) return 'fa-solid fa-file-pdf';
  if (['doc', 'docx'].includes(ext)) return 'fa-solid fa-file-word';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'fa-solid fa-file-excel';
  if (['zip', 'rar', '7z'].includes(ext)) return 'fa-solid fa-file-zipper';
  return 'fa-solid fa-file';
}

// Helper: Process file inputs (read as DataURL and store path in attackfile/)
function processAttachmentFiles(files, callback) {
  if (!files || files.length === 0) return;
  const newAttachments = [];
  let processedCount = 0;
  const total = files.length;

  Array.from(files).forEach((file, index) => {
    const reader = new FileReader();
    const isImage = file.type.startsWith('image/') || /\.(png|jpe?g|svg|webp|gif)$/i.test(file.name);
    
    reader.onload = function(e) {
      const dataUrl = e.target.result;
      const relativePath = `attackfile/${file.name}`;
      newAttachments.push({
        id: 'att-' + Date.now() + '-' + Math.floor(Math.random() * 10000) + '-' + index,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        path: relativePath,
        url: isImage ? dataUrl : relativePath,
        dataUrl: dataUrl,
        isImage: isImage,
        lastModified: file.lastModified || Date.now()
      });
      processedCount++;
      if (processedCount === total) {
        callback(newAttachments);
      }
    };

    reader.onerror = function() {
      processedCount++;
      if (processedCount === total) {
        callback(newAttachments);
      }
    };

    reader.readAsDataURL(file);
  });
}

// Lightbox Modal for Full Image View
function openAttachmentLightbox(src, caption) {
  const modal = document.getElementById('modal-image-lightbox');
  const img = document.getElementById('lightbox-image');
  const cap = document.getElementById('lightbox-caption');
  if (!modal || !img) return;
  img.src = src;
  if (cap) cap.textContent = caption || 'รูปภาพแนบในโน๊ตบุ๊ค';
  openModal('modal-image-lightbox');
}
window.openAttachmentLightbox = openAttachmentLightbox;

// Export Notebook Notes as JSON file
function exportNotebookJsonFile() {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(keepNotes, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute("href", dataStr);
  downloadAnchor.setAttribute("download", "keep_notes.json");
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  showToast('ส่งออกและดาวน์โหลดไฟล์ keep_notes.json เรียบร้อย 📂', 'success');
}
window.exportNotebookJsonFile = exportNotebookJsonFile;

// Creator Attachments Handling
function handleCreatorFileSelect(event) {
  const files = event.target.files;
  if (!files || files.length === 0) return;
  processAttachmentFiles(files, (newItems) => {
    creatorAttachments.push(...newItems);
    renderCreatorAttachments();
    event.target.value = '';
    showToast(`แนบ ${newItems.length} ไฟล์ลงโน้ตเรียบร้อย 📎`, 'info');
  });
}
window.handleCreatorFileSelect = handleCreatorFileSelect;

function renderCreatorAttachments() {
  const previewEl = document.getElementById('keep-creator-attachments-preview');
  if (!previewEl) return;
  if (creatorAttachments.length === 0) {
    previewEl.style.display = 'none';
    previewEl.innerHTML = '';
    return;
  }
  previewEl.style.display = 'flex';
  previewEl.innerHTML = creatorAttachments.map((att, idx) => `
    <div class="keep-attachment-preview-item" title="${escapeHtml(att.name)} (${formatFileSize(att.size)})">
      ${att.isImage ? `<img src="${att.url || att.dataUrl}" alt="${escapeHtml(att.name)}" onclick="openAttachmentLightbox('${att.url || att.dataUrl}', '${escapeHtml(att.name)}')">` : `
        <div class="keep-attachment-preview-file">
          <i class="${getFileIconClass(att.name)}"></i>
          <span class="file-name">${escapeHtml(att.name)}</span>
        </div>
      `}
      <button type="button" class="keep-attachment-remove-btn" onclick="removeCreatorAttachment(${idx})" title="ลบไฟล์แนบ">&times;</button>
    </div>
  `).join('');
}

function removeCreatorAttachment(idx) {
  creatorAttachments.splice(idx, 1);
  renderCreatorAttachments();
}
window.removeCreatorAttachment = removeCreatorAttachment;

// Modal Attachments Handling
function handleModalFileSelect(event) {
  const files = event.target.files;
  if (!files || files.length === 0) return;
  processAttachmentFiles(files, (newItems) => {
    modalAttachments.push(...newItems);
    renderModalAttachments();
    event.target.value = '';
    showToast(`เพิ่ม ${newItems.length} ไฟล์แนบเรียบร้อย 📎`, 'info');
  });
}
window.handleModalFileSelect = handleModalFileSelect;

function renderModalAttachments() {
  const previewEl = document.getElementById('modal-keep-attachments-preview');
  if (!previewEl) return;
  if (modalAttachments.length === 0) {
    previewEl.style.display = 'none';
    previewEl.innerHTML = '';
    return;
  }
  previewEl.style.display = 'flex';
  previewEl.innerHTML = modalAttachments.map((att, idx) => `
    <div class="keep-attachment-preview-item" title="${escapeHtml(att.name)} (${formatFileSize(att.size)})">
      ${att.isImage ? `<img src="${att.url || att.dataUrl}" alt="${escapeHtml(att.name)}" onclick="openAttachmentLightbox('${att.url || att.dataUrl}', '${escapeHtml(att.name)}')">` : `
        <div class="keep-attachment-preview-file">
          <i class="${getFileIconClass(att.name)}"></i>
          <span class="file-name">${escapeHtml(att.name)}</span>
        </div>
      `}
      <button type="button" class="keep-attachment-remove-btn" onclick="removeModalAttachment(${idx})" title="ลบไฟล์แนบ">&times;</button>
    </div>
  `).join('');
}

function removeModalAttachment(idx) {
  modalAttachments.splice(idx, 1);
  renderModalAttachments();
}
window.removeModalAttachment = removeModalAttachment;

const KEEP_TAG_META = {
  general: { name: 'ทั่วไป', icon: 'fa-regular fa-note-sticky', color: '#94a3b8' },
  finance: { name: 'การเงิน & หนี้', icon: 'fa-solid fa-wallet', color: '#06b6d4' },
  work: { name: 'งาน & ธุรกิจ', icon: 'fa-solid fa-briefcase', color: '#818cf8' },
  idea: { name: 'ไอเดีย', icon: 'fa-solid fa-lightbulb', color: '#f59e0b' },
  shopping: { name: 'ซื้อของ', icon: 'fa-solid fa-cart-shopping', color: '#10b981' },
  personal: { name: 'ส่วนตัว', icon: 'fa-solid fa-house-user', color: '#ec4899' }
};

function getKeepTagMeta(tag) {
  return KEEP_TAG_META[tag] || KEEP_TAG_META.general;
}

function filterKeepNotes(filterKey) {
  currentKeepFilter = filterKey;
  document.querySelectorAll('#keep-filter-pills .filter-pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-keep-cat') === filterKey);
  });
  renderKeepNotes();
}
window.filterKeepNotes = filterKeepNotes;

function onKeepSearchInput(query) {
  currentKeepSearch = (query || '').toLowerCase().trim();
  renderKeepNotes();
}
window.onKeepSearchInput = onKeepSearchInput;

function clearKeepSearch() {
  currentKeepSearch = '';
  const input = document.getElementById('keep-search-input');
  if (input) input.value = '';
  renderKeepNotes();
}
window.clearKeepSearch = clearKeepSearch;

let currentKeepSort = 'newest';

function onKeepSortChange(sortVal) {
  currentKeepSort = sortVal;
  localStorage.setItem('cb_keep_sort', sortVal);
  renderKeepNotes();
  const sortLabels = { newest: 'ล่าสุด', oldest: 'เก่าสุด', title: 'ชื่อ ก-ฮ', color: 'ตามสี' };
  showToast(`จัดเรียง: ${sortLabels[sortVal] || sortVal}`, 'info');
}
window.onKeepSortChange = onKeepSortChange;

function switchKeepViewMode(mode) {
  currentKeepViewMode = mode;
  localStorage.setItem('cb_keep_view_mode', mode);

  const gridBtn = document.getElementById('btn-keep-view-grid');
  const listBtn = document.getElementById('btn-keep-view-list');
  if (gridBtn) gridBtn.classList.toggle('active', mode === 'grid');
  if (listBtn) listBtn.classList.toggle('active', mode === 'list');
  
  const pinnedGrid = document.getElementById('keep-pinned-grid');
  const othersGrid = document.getElementById('keep-others-grid');
  [pinnedGrid, othersGrid].forEach(el => {
    if (el) {
      el.classList.toggle('list-view', mode === 'list');
      el.classList.toggle('view-list', mode === 'list');
    }
  });
}
window.switchKeepViewMode = switchKeepViewMode;

function renderKeepNotes() {
  const pinnedGrid = document.getElementById('keep-pinned-grid');
  const othersGrid = document.getElementById('keep-others-grid');
  const pinnedContainer = document.getElementById('keep-pinned-container');
  const othersHeader = document.getElementById('keep-others-header');
  
  if (!pinnedGrid || !othersGrid) return;

  // Sync sort select and view buttons
  const sortSelect = document.getElementById('keep-sort-select');
  if (sortSelect && sortSelect.value !== currentKeepSort) {
    sortSelect.value = currentKeepSort;
  }
  const gridBtn = document.getElementById('btn-keep-view-grid');
  const listBtn = document.getElementById('btn-keep-view-list');
  if (gridBtn) gridBtn.classList.toggle('active', currentKeepViewMode === 'grid');
  if (listBtn) listBtn.classList.toggle('active', currentKeepViewMode === 'list');

  // Update statistics
  const statTotal = document.getElementById('keep-stat-total');
  const statPinned = document.getElementById('keep-stat-pinned');
  const statChecklist = document.getElementById('keep-stat-checklist');
  if (statTotal) statTotal.textContent = keepNotes.length;
  if (statPinned) statPinned.textContent = keepNotes.filter(n => n.pinned).length;
  if (statChecklist) statChecklist.textContent = keepNotes.filter(n => n.checklist && n.checklist.length > 0).length;

  // Filter list
  let filtered = [...keepNotes];

  if (currentKeepFilter === 'pinned') {
    filtered = filtered.filter(n => n.pinned);
  } else if (currentKeepFilter === 'checklist') {
    filtered = filtered.filter(n => n.checklist && n.checklist.length > 0);
  } else if (currentKeepFilter !== 'all') {
    filtered = filtered.filter(n => n.tag === currentKeepFilter);
  }

  if (currentKeepSearch) {
    filtered = filtered.filter(n => {
      const matchTitle = (n.title || '').toLowerCase().includes(currentKeepSearch);
      const matchBody = (n.body || '').toLowerCase().includes(currentKeepSearch);
      const matchChecklist = (n.checklist || []).some(c => (c.text || '').toLowerCase().includes(currentKeepSearch));
      return matchTitle || matchBody || matchChecklist;
    });
  }

  // Sort list according to currentKeepSort
  filtered.sort((a, b) => {
    if (currentKeepSort === 'oldest') {
      return (new Date(a.createdAt || 0)) - (new Date(b.createdAt || 0));
    } else if (currentKeepSort === 'title') {
      return (a.title || '').localeCompare(b.title || '', 'th');
    } else if (currentKeepSort === 'color') {
      return (a.color || 'default').localeCompare(b.color || 'default');
    } else {
      // newest
      return (new Date(b.updatedAt || b.createdAt || 0)) - (new Date(a.updatedAt || a.createdAt || 0));
    }
  });

  const pinnedNotes = filtered.filter(n => n.pinned);
  const otherNotes = filtered.filter(n => !n.pinned);

  // Render Pinned Section
  if (pinnedNotes.length > 0) {
    if (pinnedContainer) pinnedContainer.style.display = 'block';
    if (othersHeader) othersHeader.style.display = 'flex';
    pinnedGrid.innerHTML = pinnedNotes.map(n => renderKeepCardHtml(n)).join('');
  } else {
    if (pinnedContainer) pinnedContainer.style.display = 'none';
    if (othersHeader) othersHeader.style.display = 'none';
    pinnedGrid.innerHTML = '';
  }

  // Render Others Section
  if (otherNotes.length > 0) {
    othersGrid.innerHTML = otherNotes.map(n => renderKeepCardHtml(n)).join('');
  } else if (pinnedNotes.length === 0) {
    othersGrid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 3rem 1.5rem; color: var(--text-muted);">
        <div style="font-size: 3rem; margin-bottom: 0.75rem; opacity: 0.6;"><i class="fa-regular fa-lightbulb"></i></div>
        <h4 style="font-weight: 600; margin-bottom: 0.35rem; color: var(--text-primary);">ยังไม่มีบันทึกในหมวดนี้</h4>
        <p style="font-size: 0.85rem; margin-bottom: 1.25rem;">พิมพ์ข้อความหรือสร้างเช็คลิสต์ด้านบนเพื่อเริ่มบันทึกได้ทันที</p>
        <button type="button" class="btn btn-primary btn-sm" onclick="expandKeepCreator()" style="background: #f59e0b; border-color: #f59e0b;">
          <i class="fa-solid fa-plus"></i> จดบันทึกใหม่
        </button>
      </div>
    `;
  } else {
    othersGrid.innerHTML = '';
  }

  // Ensure view mode is applied to grids
  const isListView = currentKeepViewMode === 'list';
  [pinnedGrid, othersGrid].forEach(el => {
    if (el) {
      el.classList.toggle('list-view', isListView);
      el.classList.toggle('view-list', isListView);
    }
  });

  // Update Overview widget too
  renderOverviewKeepNotesWidget();
}
window.renderKeepNotes = renderKeepNotes;

function renderKeepCardHtml(note) {
  const tagMeta = getKeepTagMeta(note.tag);
  const colorClass = note.color ? `keep-color-${note.color}` : 'keep-color-default';
  const isPinned = !!note.pinned;
  
  // Format body text with newlines
  const escapedBody = note.body ? escapeHtml(note.body).replace(/\n/g, '<br>') : '';

  // Attachments (Images strip & File chips in attackfile/)
  let attachmentsHtml = '';
  if (note.attachments && note.attachments.length > 0) {
    const images = note.attachments.filter(a => a.isImage || (a.type && a.type.startsWith('image/')) || /\.(png|jpe?g|svg|webp|gif)$/i.test(a.name || ''));
    const otherFiles = note.attachments.filter(a => !images.includes(a));

    let imagesHtml = '';
    if (images.length > 0) {
      imagesHtml = `
        <div class="keep-card-images-strip" onclick="event.stopPropagation()">
          ${images.map(img => `
            <img src="${escapeHtml(img.url || img.dataUrl || img.path)}" alt="${escapeHtml(img.name)}" class="keep-card-img-thumb" onclick="openAttachmentLightbox('${escapeHtml(img.url || img.dataUrl || img.path)}', '${escapeHtml(img.name)}')" title="คลิกดูภาพเต็ม: ${escapeHtml(img.name)}">
          `).join('')}
        </div>
      `;
    }

    let filesHtml = '';
    if (otherFiles.length > 0) {
      filesHtml = `
        <div class="keep-card-files-strip" onclick="event.stopPropagation()">
          ${otherFiles.map(f => `
            <a href="${escapeHtml(f.url || f.dataUrl || f.path)}" download="${escapeHtml(f.name)}" class="keep-file-chip" title="ดาวน์โหลด: ${escapeHtml(f.name)} (${formatFileSize(f.size)})">
              <i class="${getFileIconClass(f.name)}"></i>
              <span class="file-name">${escapeHtml(f.name)}</span>
            </a>
          `).join('')}
        </div>
      `;
    }

    attachmentsHtml = imagesHtml + filesHtml;
  }
  
  // Checklist items
  let checklistHtml = '';
  if (note.checklist && note.checklist.length > 0) {
    checklistHtml = `
      <div class="keep-card-checklist" style="margin: 0.5rem 0; display: flex; flex-direction: column; gap: 4px;">
        ${note.checklist.map(item => `
          <label class="keep-check-item ${item.done ? 'done' : ''}" style="display: flex; align-items: flex-start; gap: 8px; font-size: 0.82rem; cursor: pointer; user-select: none;" onclick="event.stopPropagation()">
            <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleNoteChecklistItem('${note.id}', '${item.id}')" style="margin-top: 3px; cursor: pointer; accent-color: #f59e0b;">
            <span style="${item.done ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${escapeHtml(item.text)}</span>
          </label>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="keep-card ${colorClass}" data-color="${note.color || 'default'}" data-note-id="${note.id}" onclick="openEditKeepNoteModal('${note.id}')" style="cursor: pointer; position: relative;">
      <div class="keep-card-pin-btn" onclick="event.stopPropagation(); toggleKeepNotePin('${note.id}')" title="${isPinned ? 'ยกเลิกการปักหมุด' : 'ปักหมุดโน้ตนี้'}">
        <i class="${isPinned ? 'fa-solid' : 'fa-regular'} fa-star" style="${isPinned ? 'color: #f59e0b;' : ''}"></i>
      </div>

      ${note.title ? `<h4 class="keep-card-title">${escapeHtml(note.title)}</h4>` : ''}

      ${attachmentsHtml}

      ${escapedBody ? `<div class="keep-card-body">${escapedBody}</div>` : ''}

      ${checklistHtml}

      <div style="margin-top: 0.65rem; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px;">
        <span class="keep-tag-badge" style="font-size: 0.72rem; padding: 2px 7px; border-radius: 999px; background: rgba(0,0,0,0.18); border: 1px solid rgba(255,255,255,0.08); color: ${tagMeta.color};">
          <i class="${tagMeta.icon}"></i> ${tagMeta.name}
        </span>
      </div>

      <div class="keep-card-footer" onclick="event.stopPropagation()">
        <div class="keep-card-actions">
          <div class="keep-palette-mini-wrap" style="display: flex; gap: 4px; align-items: center;">
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'default')" style="background: var(--bg-card);" title="ค่าเริ่มต้น"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'coral')" style="background: #f28b82;" title="ส้มอิฐ"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'orange')" style="background: #fbbc04;" title="ส้ม"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'yellow')" style="background: #fff475;" title="เหลือง"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'green')" style="background: #ccff90;" title="เขียวมิ้นต์"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'teal')" style="background: #a7ffeb;" title="เขียวขจี"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'blue')" style="background: #cbf0f8;" title="ฟ้า"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'purple')" style="background: #d7aefb;" title="ม่วง"></span>
            <span class="keep-palette-dot" onclick="changeKeepNoteColor('${note.id}', 'pink')" style="background: #fdcfe8;" title="ชมพู"></span>
          </div>
          <button type="button" class="keep-action-btn" onclick="openEditKeepNoteModal('${note.id}')" title="แก้ไข">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button type="button" class="keep-action-btn" onclick="deleteKeepNote('${note.id}')" title="ลบโน้ต">
            <i class="fa-regular fa-trash-can"></i>
          </button>
        </div>
      </div>
    </div>
  `;
}

// Keep Creator Functions
function expandKeepCreator(forceChecklist = false) {
  const card = document.getElementById('keep-creator-card');
  if (!card) return;
  card.classList.add('expanded');
  
  if (forceChecklist) {
    creatorIsChecklist = true;
    const chkWrap = document.getElementById('keep-creator-checklist-wrap');
    if (chkWrap) chkWrap.style.display = 'flex';
    const chkInput = document.getElementById('keep-creator-new-check-item');
    if (chkInput) setTimeout(() => chkInput.focus(), 50);
  } else {
    const titleInput = document.getElementById('keep-creator-title');
    if (titleInput) setTimeout(() => titleInput.focus(), 50);
  }
}
window.expandKeepCreator = expandKeepCreator;

function closeKeepCreator() {
  const card = document.getElementById('keep-creator-card');
  if (!card) return;
  card.classList.remove('expanded');

  // Reset inputs
  const title = document.getElementById('keep-creator-title');
  const body = document.getElementById('keep-creator-body');
  const chkInput = document.getElementById('keep-creator-new-check-item');
  const chkItems = document.getElementById('keep-creator-checklist-items');
  const chkWrap = document.getElementById('keep-creator-checklist-wrap');

  if (title) title.value = '';
  if (body) body.value = '';
  if (chkInput) chkInput.value = '';
  if (chkItems) chkItems.innerHTML = '';
  if (chkWrap) chkWrap.style.display = 'none';

  creatorPinned = false;
  creatorIsChecklist = false;
  creatorChecklistItems = [];
  creatorAttachments = [];
  renderCreatorAttachments();
  creatorColor = 'default';

  // Reset color palette UI
  selectCreatorColor('default');
  const pinIcon = document.getElementById('icon-creator-pin');
  if (pinIcon) {
    pinIcon.className = 'fa-regular fa-star';
    pinIcon.style.color = '';
  }
}
window.closeKeepCreator = closeKeepCreator;

function toggleCreatorPin() {
  creatorPinned = !creatorPinned;
  const pinIcon = document.getElementById('icon-creator-pin');
  if (pinIcon) {
    pinIcon.className = creatorPinned ? 'fa-solid fa-star' : 'fa-regular fa-star';
    pinIcon.style.color = creatorPinned ? '#f59e0b' : '';
  }
}
window.toggleCreatorPin = toggleCreatorPin;

function toggleCreatorChecklistMode() {
  creatorIsChecklist = !creatorIsChecklist;
  const chkWrap = document.getElementById('keep-creator-checklist-wrap');
  if (chkWrap) {
    chkWrap.style.display = creatorIsChecklist ? 'flex' : 'none';
  }
  if (creatorIsChecklist) {
    const chkInput = document.getElementById('keep-creator-new-check-item');
    if (chkInput) chkInput.focus();
  }
}
window.toggleCreatorChecklistMode = toggleCreatorChecklistMode;

function handleCreatorChecklistKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const input = document.getElementById('keep-creator-new-check-item');
    const text = input ? input.value.trim() : '';
    if (!text) return;

    creatorChecklistItems.push({
      id: 'chk-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      text,
      done: false
    });
    input.value = '';
    renderCreatorChecklistItems();
  }
}
window.handleCreatorChecklistKeydown = handleCreatorChecklistKeydown;

function renderCreatorChecklistItems() {
  const container = document.getElementById('keep-creator-checklist-items');
  if (!container) return;

  container.innerHTML = creatorChecklistItems.map((item, idx) => `
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.82rem; padding: 2px 0;">
      <div style="display: flex; align-items: center; gap: 8px;">
        <input type="checkbox" ${item.done ? 'checked' : ''} onchange="toggleCreatorItemDone(${idx})" style="accent-color: #f59e0b;">
        <span style="${item.done ? 'text-decoration: line-through; opacity: 0.6;' : ''}">${escapeHtml(item.text)}</span>
      </div>
      <button type="button" class="btn-dock-icon" onclick="removeCreatorChecklistItem(${idx})" style="padding: 2px; color: var(--text-muted); font-size: 0.72rem;">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
  `).join('');
}

function toggleCreatorItemDone(idx) {
  if (creatorChecklistItems[idx]) {
    creatorChecklistItems[idx].done = !creatorChecklistItems[idx].done;
    renderCreatorChecklistItems();
  }
}
window.toggleCreatorItemDone = toggleCreatorItemDone;

function removeCreatorChecklistItem(idx) {
  creatorChecklistItems.splice(idx, 1);
  renderCreatorChecklistItems();
}
window.removeCreatorChecklistItem = removeCreatorChecklistItem;

function selectCreatorColor(colorName) {
  creatorColor = colorName;
  const card = document.getElementById('keep-creator-card');
  if (card) {
    const classes = Array.from(card.classList).filter(c => c.startsWith('keep-color-'));
    classes.forEach(c => card.classList.remove(c));
    card.classList.add(`keep-color-${colorName}`);
    card.setAttribute('data-color', colorName);
  }
  document.querySelectorAll('#keep-creator-palette .keep-color-circle').forEach(circle => {
    circle.classList.toggle('active', circle.getAttribute('data-color') === colorName);
  });
}
window.selectCreatorColor = selectCreatorColor;

function saveKeepNoteFromCreator() {
  const title = (document.getElementById('keep-creator-title')?.value || '').trim();
  const body = (document.getElementById('keep-creator-body')?.value || '').trim();
  const tag = document.getElementById('keep-creator-tag')?.value || 'general';

  const pendingChk = (document.getElementById('keep-creator-new-check-item')?.value || '').trim();
  if (pendingChk) {
    creatorChecklistItems.push({
      id: 'chk-' + Date.now(),
      text: pendingChk,
      done: false
    });
  }

  if (!title && !body && creatorChecklistItems.length === 0 && creatorAttachments.length === 0) {
    showToast('กรุณากรอกชื่อเรื่อง เนื้อหา หรือแนบไฟล์', 'warning');
    return;
  }

  const newNote = {
    id: 'keep-' + Date.now(),
    title,
    body,
    tag,
    color: creatorColor || 'default',
    pinned: creatorPinned,
    checklist: [...creatorChecklistItems],
    attachments: [...creatorAttachments],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  keepNotes.unshift(newNote);
  saveData();
  closeKeepCreator();
  renderKeepNotes();
  showToast('บันทึกในโน๊ตบุ๊คเรียบร้อย 📌', 'success');
}
window.saveKeepNoteFromCreator = saveKeepNoteFromCreator;

// Note Actions (Pin, Color, Checklist toggle, Delete)
function toggleKeepNotePin(noteId) {
  const note = keepNotes.find(n => n.id === noteId);
  if (!note) return;
  note.pinned = !note.pinned;
  note.updatedAt = new Date().toISOString();
  saveData();
  renderKeepNotes();
  showToast(note.pinned ? 'ปักหมุดโน้ตแล้ว 📌' : 'ยกเลิกการปักหมุด', 'info');
}
window.toggleKeepNotePin = toggleKeepNotePin;

function changeKeepNoteColor(noteId, colorName) {
  const note = keepNotes.find(n => n.id === noteId);
  if (!note) return;
  note.color = colorName;
  note.updatedAt = new Date().toISOString();
  saveData();
  renderKeepNotes();
}
window.changeKeepNoteColor = changeKeepNoteColor;

function toggleNoteChecklistItem(noteId, checkId) {
  const note = keepNotes.find(n => n.id === noteId);
  if (!note || !note.checklist) return;
  const item = note.checklist.find(c => c.id === checkId);
  if (item) {
    item.done = !item.done;
    note.updatedAt = new Date().toISOString();
    saveData();
    renderKeepNotes();
  }
}
window.toggleNoteChecklistItem = toggleNoteChecklistItem;

function deleteKeepNote(noteId) {
  const note = keepNotes.find(n => n.id === noteId);
  if (!note) return;
  if (!confirm(`ต้องการลบบันทึก "${note.title || 'ไม่มีชื่อเรื่อง'}" หรือไม่?`)) return;

  keepNotes = keepNotes.filter(n => n.id !== noteId);
  saveData();
  renderKeepNotes();
  showToast('ลบบันทึกเรียบร้อย 🗑️', 'info');
}
window.deleteKeepNote = deleteKeepNote;

// Modal Edit Note Logic
let modalNotePinned = false;
let modalNoteColor = 'default';

function openEditKeepNoteModal(noteId) {
  const note = keepNotes.find(n => n.id === noteId);
  if (!note) return;

  document.getElementById('modal-keep-id').value = note.id;
  document.getElementById('modal-keep-title').value = note.title || '';
  document.getElementById('modal-keep-body').value = note.body || '';
  document.getElementById('modal-keep-tag').value = note.tag || 'general';
  
  // Checklist lines
  const chkText = (note.checklist || []).map(c => c.text).join('\n');
  document.getElementById('modal-keep-checklist').value = chkText;

  // Modal Attachments
  modalAttachments = Array.isArray(note.attachments) ? JSON.parse(JSON.stringify(note.attachments)) : [];
  renderModalAttachments();

  modalNotePinned = !!note.pinned;
  const pinIcon = document.getElementById('icon-modal-keep-pin');
  if (pinIcon) {
    pinIcon.className = modalNotePinned ? 'fa-solid fa-star' : 'fa-regular fa-star';
    pinIcon.style.color = modalNotePinned ? '#f59e0b' : '';
  }

  selectModalColor(note.color || 'default');

  const delBtn = document.getElementById('btn-delete-keep-note');
  if (delBtn) delBtn.style.display = 'inline-flex';

  openModal('modal-keep-note');
}
window.openEditKeepNoteModal = openEditKeepNoteModal;

function toggleModalKeepPin() {
  modalNotePinned = !modalNotePinned;
  const pinIcon = document.getElementById('icon-modal-keep-pin');
  if (pinIcon) {
    pinIcon.className = modalNotePinned ? 'fa-solid fa-star' : 'fa-regular fa-star';
    pinIcon.style.color = modalNotePinned ? '#f59e0b' : '';
  }
}
window.toggleModalKeepPin = toggleModalKeepPin;

function selectModalColor(colorName) {
  modalNoteColor = colorName;
  const colorInput = document.getElementById('modal-keep-color');
  if (colorInput) colorInput.value = colorName;
  const modalDialog = document.querySelector('#modal-keep-note .modal-dialog');
  if (modalDialog) {
    const classes = Array.from(modalDialog.classList).filter(c => c.startsWith('keep-color-'));
    classes.forEach(c => modalDialog.classList.remove(c));
    modalDialog.classList.add(`keep-color-${colorName}`);
    modalDialog.setAttribute('data-color', colorName);
  }
  document.querySelectorAll('#modal-keep-palette .keep-color-circle').forEach(circle => {
    circle.classList.toggle('active', circle.getAttribute('data-color') === colorName);
  });
}
window.selectModalColor = selectModalColor;

function handleModalKeepNoteSubmit(e) {
  if (e) e.preventDefault();
  const noteId = document.getElementById('modal-keep-id').value;
  const title = document.getElementById('modal-keep-title').value.trim();
  const body = document.getElementById('modal-keep-body').value.trim();
  const tag = document.getElementById('modal-keep-tag').value;
  const rawChecklist = document.getElementById('modal-keep-checklist').value;

  const lines = rawChecklist.split('\n').map(l => l.trim()).filter(Boolean);
  
  if (!title && !body && lines.length === 0 && modalAttachments.length === 0) {
    showToast('กรุณาระบุชื่อเรื่อง, ข้อความ หรือรายการเช็คลิสต์', 'warning');
    return;
  }

  const existingNote = noteId ? keepNotes.find(n => n.id === noteId) : null;
  const existingChecklist = (existingNote && Array.isArray(existingNote.checklist)) ? existingNote.checklist : [];

  const updatedChecklist = lines.map((line, idx) => {
    const match = existingChecklist.find(c => c.text === line);
    return {
      id: match ? match.id : ('chk-' + Date.now() + '-' + idx),
      text: line,
      done: match ? match.done : false
    };
  });

  if (noteId && existingNote) {
    existingNote.title = title;
    existingNote.body = body;
    existingNote.tag = tag;
    existingNote.color = modalNoteColor || 'default';
    existingNote.pinned = modalNotePinned;
    existingNote.checklist = updatedChecklist;
    existingNote.attachments = [...modalAttachments];
    existingNote.updatedAt = new Date().toISOString();
    showToast('อัปเดตโน๊ตบุ๊คเรียบร้อย 📝', 'success');
  } else {
    const newNote = {
      id: 'keep-' + Date.now(),
      title: title || 'บันทึกใหม่',
      body,
      tag,
      color: modalNoteColor || 'default',
      pinned: modalNotePinned,
      checklist: updatedChecklist,
      attachments: [...modalAttachments],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    keepNotes.unshift(newNote);
    showToast('เพิ่มบันทึกในโน๊ตบุ๊คเรียบร้อย ✨', 'success');
  }

  saveData();
  closeModal('modal-keep-note');
  renderKeepNotes();
  renderOverviewKeepNotesWidget();
}
window.handleModalKeepNoteSubmit = handleModalKeepNoteSubmit;

function deleteModalKeepNote() {
  const noteId = document.getElementById('modal-keep-id').value;
  if (!noteId) return;
  closeModal('modal-keep-note');
  deleteKeepNote(noteId);
}
window.deleteModalKeepNote = deleteModalKeepNote;

// Overview Keep Notes Mini Widget
function renderOverviewKeepNotesWidget() {
  const container = document.getElementById('overview-keep-notes-mini');
  const countBadge = document.getElementById('overview-keep-count');
  if (countBadge) {
    countBadge.textContent = `${keepNotes.length} บันทึก`;
  }
  if (!container) return;

  if (keepNotes.length === 0) {
    container.innerHTML = `
      <div class="overview-empty-state-compact">
        <i class="fa-regular fa-note-sticky" style="font-size: 1.6rem; color: #f59e0b; opacity: 0.7;"></i>
        <span>ยังไม่มีบันทึกในโน๊ตบุ๊ค</span>
        <button type="button" class="btn btn-outline btn-xs" onclick="switchTab('keepnote')" style="margin-top: 4px; border-color: #f59e0b; color: #f59e0b;">
          <i class="fa-solid fa-plus"></i> เพิ่มบันทึกแรก
        </button>
      </div>
    `;
    return;
  }

  // Show top 3 pinned or latest notes
  const sorted = [...keepNotes].sort((a, b) => {
    if (b.pinned !== a.pinned) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  });
  const displayNotes = sorted.slice(0, 3);

  container.innerHTML = displayNotes.map(n => {
    const tagMeta = getKeepTagMeta(n.tag);
    const isPinned = !!n.pinned;
    
    // Checklist progress summary if any
    let snippet = n.body ? (n.body.length > 55 ? n.body.slice(0, 55) + '...' : n.body) : '';
    if (n.checklist && n.checklist.length > 0) {
      const doneCount = n.checklist.filter(c => c.done).length;
      snippet = `☑️ ${doneCount}/${n.checklist.length} เสร็จแล้ว • ${n.checklist[0].text}`;
    }
    if (!snippet) snippet = 'ไม่มีเนื้อหาเพิ่มเติม';

    // Color dot mapping
    const colorDots = {
      default: '#94a3b8',
      coral: '#f28b82',
      orange: '#fbbc04',
      yellow: '#fff475',
      green: '#ccff90',
      teal: '#a7ffeb',
      blue: '#cbf0f8',
      purple: '#d7aefb',
      pink: '#fdcfe8',
      gray: '#9ca3af'
    };
    const dotColor = colorDots[n.color] || '#f59e0b';

    return `
      <div class="overview-note-item" onclick="switchTab('keepnote'); setTimeout(() => openEditKeepNoteModal('${n.id}'), 120);" title="คลิกเพื่อเปิดดูและแก้ไขโน้ตนี้">
        <div class="overview-note-main">
          <div class="overview-note-header-line">
            <span style="width: 8px; height: 8px; border-radius: 50%; background: ${dotColor}; display: inline-block; flex-shrink: 0; box-shadow: 0 0 6px ${dotColor}66;"></span>
            <strong class="overview-note-title">
              ${isPinned ? '<i class="fa-solid fa-star" style="color: #f59e0b; font-size: 0.72rem; margin-right: 3px;"></i>' : ''}
              ${escapeHtml(n.title || 'ไม่มีชื่อเรื่อง')}
            </strong>
          </div>
          <div class="overview-note-preview">${escapeHtml(snippet)}</div>
        </div>
        <div class="overview-note-meta">
          <span style="font-size: 0.68rem; color: ${tagMeta.color}; background: rgba(0,0,0,0.18); padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.06); display: inline-flex; align-items: center; gap: 4px;">
            <i class="${tagMeta.icon}" style="font-size: 0.68rem;"></i> ${tagMeta.name}
          </span>
          <i class="fa-solid fa-chevron-right" style="font-size: 0.65rem; color: var(--text-muted); opacity: 0.6;"></i>
        </div>
      </div>
    `;
  }).join('');
}
window.renderOverviewKeepNotesWidget = renderOverviewKeepNotesWidget;

// Helpers
function getCategoryLabel(cat) {
  const list = typeof getDropdownOptions === 'function' ? getDropdownOptions('item_categories') : [];
  const found = list.find(c => c.id === cat);
  if (found) return found.shortName || found.name;

  switch (cat) {
    case 'investment': return 'ลงทุน';
    case 'savings': return 'เงินเก็บ';
    case 'lent': return 'คนอื่นยืม';
    case 'installment': return 'ผ่อนชำระ';
    case 'personal': return 'ส่วนตัว';
    case 'fixed': return 'บิลประจำ';
    default: return cat;
  }
}

function getStatusLabel(status) {
  switch (status) {
    case 'unpaid': return 'ยังไม่ชำระ';
    case 'waiting_reimburse': return 'รอคนคืนเงิน';
    case 'paid': return 'ชำระแล้ว';
    default: return status;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Update Remaining Calculation in Modal
function updateModalInstallmentPreview(triggerField = null) {
  const currentElem = document.getElementById('item-current-installment');
  const remainingElem = document.getElementById('item-remaining-installments');
  const monthlyElem = document.getElementById('item-monthly-payment');
  const amountElem = document.getElementById('item-amount');
  const previewBadge = document.getElementById('remaining-installments-preview');
  const liveBox = document.getElementById('installment-live-calc-box');

  let current = parseInt(currentElem?.value, 10);
  let remaining = parseInt(remainingElem?.value, 10);
  let monthly = parseFloat(monthlyElem?.value);
  const amount = parseFloat(amountElem?.value);

  // Auto calculate monthly placeholder if empty and remaining is provided
  if (!monthly && amount && remaining && remaining > 0) {
    const calcMonthly = (amount / remaining).toFixed(2);
    if (monthlyElem) monthlyElem.placeholder = `คำนวณให้: ${calcMonthly}`;
  }

  // Live Summary rendering
  if (!isNaN(remaining) && remaining >= 0) {
    if (previewBadge) {
      previewBadge.textContent = `✨ เหลือ ${remaining} งวด`;
      previewBadge.style.display = 'inline-block';
    }
    
    if (liveBox) {
      liveBox.style.display = 'block';
      const remTotal = monthly ? (remaining * monthly) : 0;
      const diff = (remTotal > 0 && !isNaN(amount) && amount > 0) ? (remTotal - amount) : 0;
      liveBox.innerHTML = `
        <div style="font-weight: 700; color: var(--color-warning); margin-bottom: 3px;">
          <i class="fa-solid fa-calculator"></i> สรุปการผ่อนชำระ:
        </div>
        <div>
          • <strong>คงเหลือ ${remaining} งวด</strong> ${!isNaN(current) && current > 0 ? `(งวดปัจจุบันที่ ${current})` : ''}
          ${monthly ? `<br>• ผ่อนเดือนละ <strong>${formatMoney(monthly)}</strong>` : ''}
          ${remTotal > 0 ? `<br>• ยอดรวมคงเหลือที่ต้องจ่ายจริง: <strong style="color: var(--accent-primary);">${formatMoney(remTotal)}</strong>` : ''}
          ${Math.abs(diff) >= 0.5 ? `<br>• ส่วนต่างยอดผ่อนจริง (ดอกเบี้ย/กำไร): <strong style="color: ${diff > 0 ? 'var(--color-danger)' : 'var(--color-success)'};">${diff > 0 ? '+' : ''}${formatMoney(diff)}</strong>` : ''}
        </div>
      `;
    }
  } else if (monthly) {
    if (previewBadge) {
      previewBadge.textContent = `ผ่อนเดือนละ ${formatMoney(monthly)}`;
      previewBadge.style.display = 'inline-block';
    }
    if (liveBox) {
      liveBox.style.display = 'block';
      liveBox.innerHTML = `<div>• ผ่อนเดือนละ <strong>${formatMoney(monthly)}</strong></div>`;
    }
  } else {
    if (previewBadge) previewBadge.textContent = 'เหลือกี่งวด: -';
    if (liveBox) liveBox.style.display = 'none';
  }
}

// Accordion Control
function toggleAccordion(cardId) {
  const cardElem = document.getElementById(`accordion-${cardId}`);
  if (cardElem) {
    cardElem.classList.toggle('open');
  }
}

function openAccordionCard(cardId) {
  setTimeout(() => {
    const cardElem = document.getElementById(`accordion-${cardId}`);
    if (cardElem) {
      cardElem.classList.add('open');
      cardElem.classList.remove('highlight-pulse');
      // Trigger reflow to restart CSS animation
      void cardElem.offsetWidth;
      cardElem.classList.add('highlight-pulse');
      cardElem.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        cardElem.classList.remove('highlight-pulse');
      }, 2600);
    }
  }, 120);
}

// =========================================================
// TRELLO WORKSPACE & LIVE KANBAN ENGINE
// =========================================================
// =========================================================
// TRELLO IN-APP BROWSER & LIVE KANBAN ENGINE
// =========================================================
let trelloSearchQuery = '';
let trelloBoardStarred = false;

function renderTrelloWorkspace() {
  const select = document.getElementById('trello-board-select');
  const addressInput = document.getElementById('trello-browser-address-input');
  const externalLink = document.getElementById('trello-open-external-btn');
  const apiBadge = document.getElementById('trello-api-badge');
  const boardTitle = document.getElementById('trello-current-board-title');
  const tabsContainer = document.getElementById('trello-browser-tabs-list');
  const userStatusEl = document.getElementById('trello-nav-user-status');
  const inlineKeyInput = document.getElementById('inline-trello-key');
  const inlineTokenInput = document.getElementById('inline-trello-token');

  if (!trelloBoards || trelloBoards.length === 0) {
    trelloBoards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_BOARDS));
  }

  // Ensure currentTrelloBoardUrl is valid
  if (!currentTrelloBoardUrl || !trelloBoards.some(b => b.url === currentTrelloBoardUrl)) {
    currentTrelloBoardUrl = trelloBoards[0]?.url || 'https://trello.com';
  }

  // 1. Populate Browser Board Tabs
  if (tabsContainer) {
    tabsContainer.innerHTML = trelloBoards.map(b => `
      <div class="trello-tab-item ${b.url === currentTrelloBoardUrl ? 'active' : ''}" onclick="onTrelloBoardSelect('${escapeHtml(b.url)}')">
        <i class="fa-brands fa-trello" style="font-size: 0.85rem; color: #0079bf;"></i>
        <span>${escapeHtml(b.name)}</span>
      </div>
    `).join('');
  }

  // 2. Populate Board Selector Dropdown & Address Bar
  if (select) {
    select.innerHTML = trelloBoards.map(b => `
      <option value="${escapeHtml(b.url)}" ${b.url === currentTrelloBoardUrl ? 'selected' : ''}>
        📋 ${escapeHtml(b.name)}
      </option>
    `).join('');
  }

  if (addressInput) {
    addressInput.value = currentTrelloBoardUrl;
  }

  // 3. Update active board title
  const currentBoardObj = trelloBoards.find(b => b.url === currentTrelloBoardUrl);
  if (boardTitle && currentBoardObj) {
    boardTitle.innerHTML = `<i class="fa-brands fa-trello" style="color: #0079bf;"></i> ${escapeHtml(currentBoardObj.name)}`;
  }

  // 4. Update external link
  if (externalLink) {
    externalLink.href = currentTrelloBoardUrl || 'https://trello.com';
  }

  // 5. Update User Status / Login Button in Browser Nav
  if (userStatusEl) {
    if (trelloApiKey && trelloApiToken && trelloConnectedUser) {
      userStatusEl.innerHTML = `
        <div style="display: flex; align-items: center; gap: 6px;">
          <span class="badge" style="background: rgba(16, 185, 129, 0.18); color: #10b981; border: 1px solid rgba(16, 185, 129, 0.35); font-size: 0.74rem; padding: 3px 9px; border-radius: var(--radius-full); display: inline-flex; align-items: center; gap: 5px;">
            <i class="fa-solid fa-circle-check" style="font-size: 0.6rem;"></i> @${escapeHtml(trelloConnectedUser.username || trelloConnectedUser.fullName || 'User')}
          </span>
          <button type="button" class="btn btn-outline btn-xs" onclick="disconnectTrelloApi()" title="ออกจากระบบ Trello" style="font-size: 0.72rem; padding: 2px 7px; color: #ef4444; border-color: rgba(239, 68, 68, 0.35);">
            <i class="fa-solid fa-arrow-right-from-bracket"></i>
          </button>
        </div>
      `;
    } else {
      userStatusEl.innerHTML = `
        <button type="button" class="btn btn-primary btn-sm" onclick="toggleTrelloInlineLogin()" style="background: linear-gradient(135deg, #0079bf, #0284c7); border-color: #0079bf; font-size: 0.76rem; padding: 3px 10px; display: inline-flex; align-items: center; gap: 5px; box-shadow: 0 2px 8px rgba(0, 121, 191, 0.35);">
          <i class="fa-solid fa-key"></i> <span>เข้าสู่ระบบ Trello</span>
        </button>
      `;
    }
  }

  // 6. Update Status Badge
  if (apiBadge) {
    if (trelloApiKey && trelloApiToken && trelloConnectedUser) {
      apiBadge.innerHTML = `<i class="fa-solid fa-cloud" style="color: #10b981;"></i> ซิงค์สด Trello Cloud: @${escapeHtml(trelloConnectedUser.username || '')}`;
      apiBadge.style.background = 'rgba(16, 185, 129, 0.18)';
      apiBadge.style.color = '#10b981';
      apiBadge.style.borderColor = 'rgba(16, 185, 129, 0.3)';
    } else {
      apiBadge.innerHTML = `<i class="fa-solid fa-laptop" style="color: #38bdf8;"></i> บอร์ดในระบบพร้อมใช้งาน (ออฟไลน์)`;
      apiBadge.style.background = 'rgba(56, 189, 248, 0.18)';
      apiBadge.style.color = '#38bdf8';
      apiBadge.style.borderColor = 'rgba(56, 189, 248, 0.3)';
    }
  }

  // Pre-fill inputs if available
  if (inlineKeyInput && trelloApiKey) inlineKeyInput.value = trelloApiKey;
  if (inlineTokenInput && trelloApiToken) inlineTokenInput.value = trelloApiToken;

  // Render the Kanban Board Canvas
  renderTrelloLiveBoard();
}
window.renderTrelloWorkspace = renderTrelloWorkspace;

// Render the Live Kanban Board (Columns & Cards)
function renderTrelloLiveBoard(query) {
  const container = document.getElementById('trello-live-columns-container');
  if (!container) return;

  if (typeof query === 'string') {
    trelloSearchQuery = query.toLowerCase().trim();
  }

  if (!trelloLiveLists || trelloLiveLists.length === 0) {
    trelloLiveLists = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_LISTS));
  }
  if (!trelloLiveCards) {
    trelloLiveCards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_CARDS));
  }

  container.innerHTML = trelloLiveLists.map((col, colIdx) => {
    let colCards = trelloLiveCards.filter(c => c.idList === col.id);
    if (trelloSearchQuery) {
      colCards = colCards.filter(c => 
        (c.name && c.name.toLowerCase().includes(trelloSearchQuery)) || 
        (c.desc && c.desc.toLowerCase().includes(trelloSearchQuery))
      );
    }
    const prevListId = colIdx > 0 ? trelloLiveLists[colIdx - 1].id : null;
    const nextListId = colIdx < trelloLiveLists.length - 1 ? trelloLiveLists[colIdx + 1].id : null;

    return `
      <div class="trello-column-box" id="trello-col-${escapeHtml(col.id)}">
        <!-- Column Header -->
        <div class="trello-column-header">
          <div style="display: flex; align-items: center; gap: 8px;">
            <strong style="font-size: 0.92rem; color: var(--text-primary); font-weight: 700;">${escapeHtml(col.name)}</strong>
            <span style="font-size: 0.72rem; font-weight: 700; background: rgba(255,255,255,0.1); color: var(--text-muted); padding: 2px 7px; border-radius: var(--radius-full);">
              ${colCards.length}
            </span>
          </div>
          <div style="display: flex; gap: 2px;">
            <button type="button" class="btn btn-link btn-xs" onclick="openInlineCardComposer('${escapeHtml(col.id)}')" title="เพิ่มการ์ดในช่องนี้" style="color: #38bdf8; font-size: 0.82rem; padding: 2px 6px;">
              <i class="fa-solid fa-plus"></i>
            </button>
          </div>
        </div>

        <!-- Cards List -->
        <div class="trello-cards-container">
          ${colCards.length === 0 ? `
            <div style="text-align: center; padding: 1.5rem 0.5rem; color: var(--text-muted); font-size: 0.78rem; border: 1px dashed rgba(255,255,255,0.08); border-radius: var(--radius-md);">
              ${trelloSearchQuery ? 'ไม่พบการ์ดที่ค้นหา' : 'ไม่มีการ์ดในช่องนี้'}
            </div>
          ` : colCards.map(c => `
            <div class="trello-card-box">
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
                <strong style="font-size: 0.88rem; color: var(--text-primary); line-height: 1.35; flex: 1;">${escapeHtml(c.name)}</strong>
                <button type="button" class="btn btn-link btn-xs" onclick="deleteTrelloCard('${c.id}')" title="ลบการ์ดนี้" style="color: #ef4444; opacity: 0.6; padding: 0 4px; font-size: 0.72rem;">
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>

              ${c.desc ? `
                <p style="font-size: 0.76rem; color: var(--text-secondary); margin: 4px 0 8px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;">
                  ${escapeHtml(c.desc)}
                </p>
              ` : ''}

              <!-- Card Action Bar -->
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px; padding-top: 4px; border-top: 1px solid rgba(255,255,255,0.05); font-size: 0.72rem;">
                <div style="display: flex; gap: 4px;">
                  ${prevListId ? `
                    <button type="button" class="btn btn-outline btn-xs" onclick="moveTrelloCard('${c.id}', '${prevListId}')" title="ย้ายกลับช่องก่อนหน้า" style="padding: 2px 6px; font-size: 0.68rem;">
                      <i class="fa-solid fa-arrow-left"></i>
                    </button>
                  ` : ''}
                </div>
                <span style="color: var(--text-muted); font-size: 0.68rem;">
                  <i class="fa-brands fa-trello" style="color: #0079bf; margin-right: 2px;"></i> การ์ด
                </span>
                <div style="display: flex; gap: 4px;">
                  ${nextListId ? `
                    <button type="button" class="btn btn-primary btn-xs" onclick="moveTrelloCard('${c.id}', '${nextListId}')" title="เลื่อนไปช่องถัดไป" style="padding: 2px 7px; font-size: 0.68rem; background: #0079bf; border-color: #0079bf;">
                      <i class="fa-solid fa-arrow-right"></i>
                    </button>
                  ` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Inline Card Composer (Just type & press Add!) -->
        <div class="trello-inline-card-composer" id="composer-list-${escapeHtml(col.id)}">
          <textarea class="trello-inline-card-textarea" id="input-card-title-${escapeHtml(col.id)}" rows="2" placeholder="พิมพ์ชื่องานที่นี่..."></textarea>
          <div style="display: flex; gap: 6px; margin-top: 6px;">
            <button type="button" class="btn btn-primary btn-xs" onclick="submitInlineAddCard('${escapeHtml(col.id)}')" style="background: #0079bf; border-color: #0079bf; font-weight: 600;">
              เพิ่มการ์ด
            </button>
            <button type="button" class="btn btn-secondary btn-xs" onclick="closeInlineCardComposer('${escapeHtml(col.id)}')">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </div>

        <!-- Add Card Button at bottom -->
        <button type="button" class="btn-kanban-add" id="btn-open-composer-${escapeHtml(col.id)}" onclick="openInlineCardComposer('${escapeHtml(col.id)}')" style="margin-top: 0.65rem; border: 1px dashed var(--border-glass); border-radius: var(--radius-md); padding: 0.45rem; width: 100%; font-size: 0.78rem; text-align: left; color: var(--text-secondary); background: transparent; cursor: pointer; transition: all 0.15s;">
          <i class="fa-solid fa-plus" style="margin-right: 4px;"></i> เพิ่มการ์ดในช่องนี้
        </button>
      </div>
    `;
  }).join('');
}
window.renderTrelloLiveBoard = renderTrelloLiveBoard;

function openInlineCardComposer(listId) {
  const composer = document.getElementById(`composer-list-${listId}`);
  const btn = document.getElementById(`btn-open-composer-${listId}`);
  const textarea = document.getElementById(`input-card-title-${listId}`);
  if (composer) {
    composer.classList.add('open');
    if (btn) btn.style.display = 'none';
    if (textarea) {
      textarea.value = '';
      textarea.focus();
      textarea.onkeydown = function(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitInlineAddCard(listId);
        }
      };
    }
  }
}
window.openInlineCardComposer = openInlineCardComposer;

function closeInlineCardComposer(listId) {
  const composer = document.getElementById(`composer-list-${listId}`);
  const btn = document.getElementById(`btn-open-composer-${listId}`);
  if (composer) composer.classList.remove('open');
  if (btn) btn.style.display = 'block';
}
window.closeInlineCardComposer = closeInlineCardComposer;

async function submitInlineAddCard(listId) {
  const textarea = document.getElementById(`input-card-title-${listId}`);
  if (!textarea) return;
  const name = textarea.value.trim();
  if (!name) return;

  await createTrelloCard(listId, name, '');
  closeInlineCardComposer(listId);
}
window.submitInlineAddCard = submitInlineAddCard;

function toggleTrelloInlineLogin(forceState) {
  const drawer = document.getElementById('trello-inline-login-drawer');
  if (!drawer) return;
  if (typeof forceState === 'boolean') {
    drawer.classList.toggle('show', forceState);
  } else {
    drawer.classList.toggle('show');
  }
}
window.toggleTrelloInlineLogin = toggleTrelloInlineLogin;

function handleTrelloInlineLogin(e) {
  if (e) e.preventDefault();
  const keyInput = document.getElementById('inline-trello-key');
  const tokenInput = document.getElementById('inline-trello-token');
  const msgEl = document.getElementById('inline-trello-login-msg');

  const key = keyInput?.value.trim();
  const token = tokenInput?.value.trim();

  if (!key || !token) {
    if (msgEl) {
      msgEl.textContent = 'กรุณาระบุทั้ง API Key และ Token';
      msgEl.style.color = '#ef4444';
    }
    return;
  }

  if (msgEl) {
    msgEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> กำลังเชื่อมต่อ Trello...';
    msgEl.style.color = '#38bdf8';
  }

  testAndConnectTrelloApi(key, token).then(() => {
    toggleTrelloInlineLogin(false);
  });
}
window.handleTrelloInlineLogin = handleTrelloInlineLogin;

function toggleTrelloBrowserFullscreen() {
  const frame = document.getElementById('trello-browser-main-frame');
  const btn = document.getElementById('btn-trello-fullscreen');
  if (!frame) return;
  frame.classList.toggle('fullscreen');
  const isFull = frame.classList.contains('fullscreen');
  if (btn) {
    btn.innerHTML = `<i class="fa-solid ${isFull ? 'fa-compress' : 'fa-expand'}"></i>`;
    btn.title = isFull ? 'ย่อขนาดกลับ' : 'ขยายเต็มหน้าจอ';
  }
}
window.toggleTrelloBrowserFullscreen = toggleTrelloBrowserFullscreen;

function promptAddNewTrelloColumn() {
  const name = prompt('ระบุชื่อคอลัมน์ใหม่สำหรับบอร์ด Trello:');
  if (name && name.trim()) {
    trelloLiveLists.push({
      id: 'tlist-' + Date.now(),
      name: name.trim()
    });
    saveData();
    renderTrelloLiveBoard();
    showToast(`เพิ่มคอลัมน์ "${name.trim()}" เรียบร้อยแล้ว`, 'success');
  }
}
window.promptAddNewTrelloColumn = promptAddNewTrelloColumn;

function filterTrelloCards(query) {
  renderTrelloLiveBoard(query);
}
window.filterTrelloCards = filterTrelloCards;

function copyCurrentTrelloBoardUrl() {
  copyTrelloUrl(currentTrelloBoardUrl || 'https://trello.com');
}
window.copyCurrentTrelloBoardUrl = copyCurrentTrelloBoardUrl;

function toggleStarCurrentBoard() {
  trelloBoardStarred = !trelloBoardStarred;
  const icon = document.getElementById('trello-star-icon');
  if (icon) {
    icon.className = trelloBoardStarred ? 'fa-solid fa-star' : 'fa-regular fa-star';
  }
  showToast(trelloBoardStarred ? 'ติดดาวบอร์ดนี้แล้ว ⭐' : 'ยกเลิกการติดดาว', 'info');
}
window.toggleStarCurrentBoard = toggleStarCurrentBoard;

function trelloBrowserHistoryBack() {
  showToast('อยู่ที่หน้าหลักของบอร์ด Trello ปัจจุบัน', 'info');
}
window.trelloBrowserHistoryBack = trelloBrowserHistoryBack;

function trelloBrowserHistoryForward() {
  showToast('อยู่ที่หน้าล่าสุดแล้ว', 'info');
}
window.trelloBrowserHistoryForward = trelloBrowserHistoryForward;

function quickOpenTrelloTokenGuide() {
  alert('ขั้นตอนการรับ Trello API Key และ Token:\n\n1. เข้าสู่ระบบ Trello ในเบราว์เซอร์ของคุณ\n2. ไปที่ลิงก์ https://trello.com/power-ups/admin\n3. กดยอมรับข้อกำหนด และสร้าง Integration ใหม่\n4. คุณจะเห็น API Key ให้คัดลอกมาวาง\n5. บนหน้าเดียวกัน กดที่คำว่า "Token" (Generate a Token) แล้วกดยอมรับ จะได้ Token มาวาง\n\nเพียงเท่านี้ บอร์ด Trello ของคุณจะซิงค์ข้อมูลกับโปรแกรมทันทีครับ!');
}
window.quickOpenTrelloTokenGuide = quickOpenTrelloTokenGuide;

// Card Actions: Move Card
async function moveTrelloCard(cardId, targetListId) {
  const card = trelloLiveCards.find(c => c.id === cardId);
  if (!card) return;
  card.idList = targetListId;
  saveData();
  renderTrelloLiveBoard();

  // If connected to live Trello API, send PUT request
  if (trelloApiKey && trelloApiToken && !cardId.startsWith('tcard-')) {
    try {
      const res = await fetch(`https://api.trello.com/1/cards/${cardId}?key=${encodeURIComponent(trelloApiKey)}&token=${encodeURIComponent(trelloApiToken)}&idList=${encodeURIComponent(targetListId)}`, {
        method: 'PUT'
      });
      if (res.ok) {
        showToast('ซิงค์การย้ายการ์ดไปยัง Trello สำเร็จ! 🚀', 'success');
      }
    } catch(e) {
      console.warn('Trello API update card error:', e);
    }
  } else {
    showToast('ย้ายการ์ดเรียบร้อยแล้ว', 'info');
  }
}
window.moveTrelloCard = moveTrelloCard;

// Card Actions: Delete Card
async function deleteTrelloCard(cardId) {
  trelloLiveCards = trelloLiveCards.filter(c => c.id !== cardId);
  saveData();
  renderTrelloLiveBoard();

  if (trelloApiKey && trelloApiToken && !cardId.startsWith('tcard-')) {
    try {
      await fetch(`https://api.trello.com/1/cards/${cardId}?key=${encodeURIComponent(trelloApiKey)}&token=${encodeURIComponent(trelloApiToken)}`, {
        method: 'DELETE'
      });
      showToast('ลบการ์ดบน Trello เรียบร้อย', 'info');
    } catch(e) {
      console.warn('Trello API delete card error:', e);
    }
  } else {
    showToast('ลบการ์ดเรียบร้อย', 'info');
  }
}
window.deleteTrelloCard = deleteTrelloCard;

// Card Actions: Open Modal & Add Card
function openAddTrelloCardModal(preselectedListId) {
  const listSelect = document.getElementById('trello-card-list-select');
  const nameInput = document.getElementById('trello-card-name');
  const descInput = document.getElementById('trello-card-desc');

  if (listSelect && trelloLiveLists.length > 0) {
    listSelect.innerHTML = trelloLiveLists.map(l => `
      <option value="${escapeHtml(l.id)}" ${l.id === preselectedListId ? 'selected' : ''}>
        ${escapeHtml(l.name)}
      </option>
    `).join('');
  }
  if (nameInput) nameInput.value = '';
  if (descInput) descInput.value = '';

  openModal('modal-trello-add-card');
}
window.openAddTrelloCardModal = openAddTrelloCardModal;

async function createTrelloCard(listId, name, desc) {
  const newCard = {
    id: 'tcard-' + Date.now(),
    idList: listId,
    name: name,
    desc: desc || ''
  };

  // If connected to Trello API, send POST request
  if (trelloApiKey && trelloApiToken && !listId.startsWith('tlist-')) {
    try {
      const res = await fetch(`https://api.trello.com/1/cards?key=${encodeURIComponent(trelloApiKey)}&token=${encodeURIComponent(trelloApiToken)}&idList=${encodeURIComponent(listId)}&name=${encodeURIComponent(name)}&desc=${encodeURIComponent(desc || '')}`, {
        method: 'POST'
      });
      if (res.ok) {
        const data = await res.json();
        newCard.id = data.id;
        showToast('เพิ่มการ์ดใหม่บน Trello เรียบร้อยแล้ว! 🎉', 'success');
      }
    } catch(e) {
      console.warn('Trello API create card error:', e);
    }
  } else {
    showToast('บันทึกการ์ดลงในบอร์ดเรียบร้อย', 'success');
  }

  trelloLiveCards.push(newCard);
  saveData();
  closeModal('modal-trello-add-card');
  renderTrelloLiveBoard();
}
window.createTrelloCard = createTrelloCard;

// =========================================================
// TRELLO API CONNECT & LIVE DATA SYNC
// =========================================================
function openTrelloApiConnectModal() {
  const keyInput = document.getElementById('trello-input-api-key');
  const tokenInput = document.getElementById('trello-input-api-token');
  const statusBox = document.getElementById('trello-api-status-box');
  const disconnectBtn = document.getElementById('btn-disconnect-trello');

  if (keyInput) keyInput.value = trelloApiKey || '';
  if (tokenInput) tokenInput.value = trelloApiToken || '';

  if (disconnectBtn) {
    disconnectBtn.style.display = (trelloApiKey && trelloApiToken) ? 'inline-flex' : 'none';
  }

  if (statusBox) {
    if (trelloConnectedUser) {
      statusBox.style.display = 'block';
      statusBox.style.background = 'rgba(16, 185, 129, 0.15)';
      statusBox.style.border = '1px solid rgba(16, 185, 129, 0.3)';
      statusBox.style.color = '#10b981';
      statusBox.innerHTML = `
        <div style="display: flex; align-items: center; gap: 8px;">
          <i class="fa-solid fa-circle-check" style="font-size: 1.1rem;"></i>
          <div>
            <strong>เชื่อมต่อแล้ว:</strong> ${escapeHtml(trelloConnectedUser.fullName || '')} (@${escapeHtml(trelloConnectedUser.username || '')})
          </div>
        </div>
      `;
    } else {
      statusBox.style.display = 'none';
    }
  }

  openModal('modal-trello-api-connect');
}
window.openTrelloApiConnectModal = openTrelloApiConnectModal;

async function testAndConnectTrelloApi(key, token) {
  const statusBox = document.getElementById('trello-api-status-box');
  if (statusBox) {
    statusBox.style.display = 'block';
    statusBox.style.background = 'rgba(56, 189, 248, 0.15)';
    statusBox.style.border = '1px solid rgba(56, 189, 248, 0.3)';
    statusBox.style.color = '#38bdf8';
    statusBox.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> กำลังตรวจสอบการเชื่อมต่อไปยัง Trello...';
  }

  try {
    const res = await fetch(`https://api.trello.com/1/members/me?key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}`);
    if (!res.ok) {
      throw new Error(`การเชื่อมต่อไม่ถูกต้อง (HTTP ${res.status})`);
    }

    const userData = await res.json();
    trelloApiKey = key;
    trelloApiToken = token;
    trelloConnectedUser = {
      id: userData.id,
      username: userData.username,
      fullName: userData.fullName,
      email: userData.email,
      avatarUrl: userData.avatarUrl
    };

    saveData();
    closeModal('modal-trello-api-connect');
    showToast(`เชื่อมต่อ Trello สำเร็จ: ยินดีต้อนรับคุณ ${userData.fullName || userData.username}! 🚀`, 'success');

    // Fetch user's real boards & active board data
    await refreshTrelloLiveData();
    renderTrelloWorkspace();
  } catch (err) {
    if (statusBox) {
      statusBox.style.display = 'block';
      statusBox.style.background = 'rgba(239, 68, 68, 0.15)';
      statusBox.style.border = '1px solid rgba(239, 68, 68, 0.3)';
      statusBox.style.color = '#ef4444';
      statusBox.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> ไม่สามารถเชื่อมต่อได้: โปรดตรวจสอบ API Key และ Token อีกครั้ง`;
    }
    showToast('การเชื่อมต่อ Trello API ล้มเหลว โปรดตรวจสอบข้อมูล', 'danger');
  }
}
window.testAndConnectTrelloApi = testAndConnectTrelloApi;

async function refreshTrelloLiveData() {
  const spin = document.getElementById('trello-spin');
  if (spin) spin.style.display = 'inline-block';

  if (!trelloApiKey || !trelloApiToken) {
    setTimeout(() => {
      if (spin) spin.style.display = 'none';
      renderTrelloWorkspace();
      showToast('รีเฟรชบอร์ดในระบบเรียบร้อย', 'info');
    }, 300);
    return;
  }

  try {
    // 1. Fetch user's boards
    const boardsRes = await fetch(`https://api.trello.com/1/members/me/boards?key=${encodeURIComponent(trelloApiKey)}&token=${encodeURIComponent(trelloApiToken)}&fields=name,url,closed`);
    if (boardsRes.ok) {
      const liveBoards = await boardsRes.json();
      const openBoards = liveBoards.filter(b => !b.closed);
      if (openBoards.length > 0) {
        trelloBoards = openBoards.map(b => ({
          id: b.id,
          name: b.name,
          url: b.url
        }));
        if (!trelloBoards.some(b => b.url === currentTrelloBoardUrl)) {
          currentTrelloBoardUrl = trelloBoards[0].url;
        }
      }
    }

    // 2. Fetch lists and cards for active board
    const currentBoard = trelloBoards.find(b => b.url === currentTrelloBoardUrl);
    if (currentBoard && currentBoard.id && !currentBoard.id.startsWith('trello-')) {
      const listsRes = await fetch(`https://api.trello.com/1/boards/${currentBoard.id}/lists?key=${encodeURIComponent(trelloApiKey)}&token=${encodeURIComponent(trelloApiToken)}&cards=open&card_fields=name,desc,due,labels`);
      if (listsRes.ok) {
        const listsData = await listsRes.json();
        trelloLiveLists = listsData.map(l => ({
          id: l.id,
          name: l.name
        }));
        trelloLiveCards = [];
        listsData.forEach(l => {
          if (Array.isArray(l.cards)) {
            l.cards.forEach(c => {
              trelloLiveCards.push({
                id: c.id,
                idList: l.id,
                name: c.name,
                desc: c.desc || '',
                due: c.due || null
              });
            });
          }
        });
      }
    }

    saveData();
    renderTrelloWorkspace();
    showToast('ซิงค์ข้อมูลสดจาก Trello เรียบร้อยแล้ว! ⚡', 'success');
  } catch(e) {
    console.warn('Refresh Trello live data error:', e);
    showToast('ไม่สามารถดึงข้อมูลสดจาก Trello API ได้ แสดงผลด้วยข้อมูลในระบบ', 'warning');
  } finally {
    if (spin) spin.style.display = 'none';
  }
}
window.refreshTrelloLiveData = refreshTrelloLiveData;

function disconnectTrelloApi() {
  if (confirm('คุณต้องการยกเลิกการเชื่อมต่อกับ Trello API ใช่หรือไม่?')) {
    trelloApiKey = '';
    trelloApiToken = '';
    trelloConnectedUser = null;
    localStorage.removeItem('cb_trello_api_key');
    localStorage.removeItem('cb_trello_api_token');
    localStorage.removeItem('cb_trello_user');
    saveData();
    closeModal('modal-trello-api-connect');
    renderTrelloWorkspace();
    showToast('ยกเลิกการเชื่อมต่อ Trello API เรียบร้อยแล้ว', 'info');
  }
}
window.disconnectTrelloApi = disconnectTrelloApi;

function renderTrelloBoardsLaunchpad() {
  const container = document.getElementById('trello-boards-cards-container');
  const countLabel = document.getElementById('trello-boards-count-label');
  if (!container) return;

  if (countLabel) {
    countLabel.textContent = `${trelloBoards.length} บอร์ดที่เชื่อมต่อไว้`;
  }

  let html = trelloBoards.map((b, idx) => {
    const isActive = b.url === currentTrelloBoardUrl;
    return `
      <div class="glass-card trello-launchpad-card ${isActive ? 'active-board' : ''}" style="display: flex; flex-direction: column; justify-content: space-between; border-radius: var(--radius-lg); padding: 1.25rem; transition: all 0.25s ease; border: 1px solid ${isActive ? '#0284c7' : 'var(--border-glass)'}; background: ${isActive ? 'linear-gradient(135deg, rgba(0, 121, 191, 0.15), rgba(0, 121, 191, 0.05))' : 'var(--bg-card)'};">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <div style="width: 32px; height: 32px; border-radius: var(--radius-sm); background: #0079bf; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 1rem;">
                <i class="fa-brands fa-trello"></i>
              </div>
              <div>
                <h4 style="margin: 0; font-size: 1rem; font-weight: 700; color: var(--text-primary); line-height: 1.2;">${escapeHtml(b.name)}</h4>
                <span style="font-size: 0.7rem; color: var(--text-muted);">บอร์ดที่ #${idx + 1}</span>
              </div>
            </div>
            ${isActive ? `
              <span style="font-size: 0.68rem; font-weight: 700; background: rgba(56, 189, 248, 0.18); color: #38bdf8; padding: 2px 8px; border-radius: var(--radius-full); border: 1px solid rgba(56, 189, 248, 0.3);">
                <i class="fa-solid fa-check"></i> บอร์ดหลัก
              </span>
            ` : `
              <button class="btn btn-outline btn-xs" onclick="onTrelloBoardSelect('${escapeHtml(b.url)}')" style="font-size: 0.72rem; padding: 2px 7px;">
                เลือกบอร์ดนี้
              </button>
            `}
          </div>

          <div style="background: rgba(0,0,0,0.18); padding: 6px 10px; border-radius: var(--radius-sm); margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; gap: 6px;">
            <span style="font-size: 0.72rem; color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;">${escapeHtml(b.url)}</span>
            <button type="button" class="btn btn-link btn-xs" onclick="copyTrelloUrl('${escapeHtml(b.url)}')" title="คัดลอกลิงก์" style="color: var(--accent-primary); padding: 0 4px; font-size: 0.75rem;">
              <i class="fa-regular fa-copy"></i>
            </button>
          </div>
        </div>

        <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: auto; pt: 0.5rem; border-top: 1px solid rgba(255,255,255,0.05);">
          <button type="button" class="btn btn-secondary btn-sm" onclick="openTrelloPopup('${escapeHtml(b.url)}')" style="flex: 1; font-size: 0.78rem; justify-content: center; gap: 5px;">
            <i class="fa-solid fa-up-right-from-square"></i> เปิด Popup
          </button>
          <a href="${escapeHtml(b.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" style="flex: 1; font-size: 0.78rem; justify-content: center; background: #0079bf; border-color: #0079bf; text-decoration: none; gap: 5px;">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> แท็บใหม่
          </a>
          ${trelloBoards.length > 1 ? `
            <button type="button" class="btn btn-danger btn-sm btn-icon" onclick="deleteTrelloBoard('${b.id}')" title="ลบบอร์ดนี้" style="padding: 0 8px;">
              <i class="fa-solid fa-trash"></i>
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');

  // Add Card for new board
  html += `
    <div class="glass-card" onclick="openAddTrelloBoardModal()" style="display: flex; flex-direction: column; align-items: center; justify-content: center; border: 2px dashed var(--border-glass); border-radius: var(--radius-lg); padding: 1.5rem; min-height: 180px; cursor: pointer; background: rgba(0, 121, 191, 0.04); transition: all 0.25s ease;" onmouseenter="this.style.borderColor='#38bdf8'; this.style.background='rgba(0,121,191,0.09)';" onmouseleave="this.style.borderColor='var(--border-glass)'; this.style.background='rgba(0,121,191,0.04)';">
      <div style="width: 42px; height: 42px; border-radius: 50%; background: rgba(0, 121, 191, 0.15); color: #38bdf8; display: flex; align-items: center; justify-content: center; font-size: 1.25rem; margin-bottom: 0.6rem;">
        <i class="fa-solid fa-plus"></i>
      </div>
      <strong style="color: var(--text-primary); font-size: 0.92rem; margin-bottom: 2px;">+ เพิ่มบอร์ด Trello ใหม่</strong>
      <span style="font-size: 0.75rem; color: var(--text-muted); text-align: center;">นำลิงก์บอร์ด Trello ของคุณมาใส่ที่นี่</span>
    </div>
  `;

  container.innerHTML = html;
}
window.renderTrelloBoardsLaunchpad = renderTrelloBoardsLaunchpad;

function openTrelloPopup(url) {
  const targetUrl = url || currentTrelloBoardUrl || 'https://trello.com';
  const w = 1260;
  const h = 820;
  const left = Math.max(0, (window.screen.width / 2) - (w / 2));
  const top = Math.max(0, (window.screen.height / 2) - (h / 2));
  
  const popup = window.open(
    targetUrl,
    'TrelloWorkspaceWindow',
    `toolbar=no,location=no,status=no,menubar=no,scrollbars=yes,resizable=yes,width=${w},height=${h},top=${top},left=${left}`
  );
  if (popup) {
    popup.focus();
    showToast('เปิดหน้าต่าง Trello Workspace สำเร็จ', 'success');
  } else {
    window.open(targetUrl, '_blank');
    showToast('เปิด Trello ในแท็บใหม่แล้ว (Popup ถูกบล็อกในเบราว์เซอร์)', 'info');
  }
}
window.openTrelloPopup = openTrelloPopup;

function copyTrelloUrl(url) {
  if (!url) return;
  navigator.clipboard.writeText(url).then(() => {
    showToast('คัดลอกลิงก์บอร์ด Trello เรียบร้อยแล้ว 📋', 'success');
  }).catch(() => {
    prompt('คัดลอกลิงก์ Trello:', url);
  });
}
window.copyTrelloUrl = copyTrelloUrl;

function onTrelloBoardSelect(url) {
  if (!url) return;
  currentTrelloBoardUrl = url;
  saveData();
  renderTrelloWorkspace();
  showToast('สลับไปยังบอร์ด Trello ที่เลือกแล้ว', 'info');
}
window.onTrelloBoardSelect = onTrelloBoardSelect;

function openAddTrelloBoardModal() {
  const form = document.getElementById('form-trello-board');
  if (form) form.reset();

  renderSavedTrelloBoardsList();
  openModal('modal-trello-board');
}
window.openAddTrelloBoardModal = openAddTrelloBoardModal;

function renderSavedTrelloBoardsList() {
  const listEl = document.getElementById('trello-saved-boards-list');
  if (!listEl) return;

  if (trelloBoards.length === 0) {
    listEl.innerHTML = '<span style="font-size: 0.78rem; color: var(--text-muted);">ยังไม่มีบอร์ดที่บันทึกไว้</span>';
    return;
  }

  listEl.innerHTML = trelloBoards.map(b => `
    <div style="display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; background: rgba(0,0,0,0.2); border-radius: var(--radius-sm); font-size: 0.8rem;">
      <div style="flex: 1; min-width: 0; padding-right: 8px;">
        <strong style="color: var(--text-primary); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeHtml(b.name)}</strong>
        <span style="color: var(--text-muted); font-size: 0.72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block;">${escapeHtml(b.url)}</span>
      </div>
      <div style="display: flex; gap: 4px;">
        <button type="button" class="btn btn-outline btn-sm btn-icon" onclick="selectAndCloseTrelloModal('${escapeHtml(b.url)}')" title="เปิดบอร์ดนี้" style="padding: 2px 6px;">
          <i class="fa-solid fa-arrow-right"></i>
        </button>
        <button type="button" class="btn btn-danger btn-sm btn-icon" onclick="deleteTrelloBoard('${b.id}')" title="ลบบอร์ด" style="padding: 2px 6px;">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>
    </div>
  `).join('');
}

function selectAndCloseTrelloModal(url) {
  currentTrelloBoardUrl = url;
  saveData();
  closeModal('modal-trello-board');
  renderTrelloWorkspace();
  showToast('เปิดบอร์ด Trello เรียบร้อย', 'success');
}
window.selectAndCloseTrelloModal = selectAndCloseTrelloModal;

function deleteTrelloBoard(boardId) {
  if (trelloBoards.length <= 1) {
    showToast('ต้องเก็บบอร์ดไว้อย่างน้อย 1 รายการ', 'warning');
    return;
  }
  trelloBoards = trelloBoards.filter(b => b.id !== boardId);
  if (!trelloBoards.some(b => b.url === currentTrelloBoardUrl)) {
    currentTrelloBoardUrl = trelloBoards[0].url;
  }
  saveData();
  renderSavedTrelloBoardsList();
  renderTrelloWorkspace();
  showToast('ลบบอร์ด Trello เรียบร้อย', 'info');
}
window.deleteTrelloBoard = deleteTrelloBoard;

// =========================================================
// IN-APP TRELLO BROWSER DOCK & SPLIT SCREEN CONTROLLER
// =========================================================
let isTrelloDockOpen = false;
let isTrelloDockPinned = false;
let isTrelloDockMinimized = false;

function toggleTrelloBrowserDock(forceState) {
  const dock = document.getElementById('trello-browser-dock');
  const btn = document.getElementById('btn-toggle-trello-dock');
  if (!dock) return;

  if (typeof forceState === 'boolean') {
    isTrelloDockOpen = forceState;
  } else {
    isTrelloDockOpen = !isTrelloDockOpen;
  }

  if (isTrelloDockOpen) {
    dock.style.display = 'flex';
    isTrelloDockMinimized = false;
    dock.classList.remove('minimized');
    if (btn) btn.classList.add('active');
    updateTrelloDockUI();
    showToast('เปิด Trello Browser แปะข้างจอแล้ว 📌', 'info');
  } else {
    dock.style.display = 'none';
    if (btn) btn.classList.remove('active');
    document.body.classList.remove('has-trello-dock-pinned');
  }
}
window.toggleTrelloBrowserDock = toggleTrelloBrowserDock;

function toggleTrelloDockPinMode() {
  const dock = document.getElementById('trello-browser-dock');
  const pinBtn = document.getElementById('btn-dock-pin');
  if (!dock) return;

  isTrelloDockPinned = !isTrelloDockPinned;
  if (isTrelloDockPinned) {
    dock.classList.add('pinned');
    document.body.classList.add('has-trello-dock-pinned');
    if (pinBtn) pinBtn.classList.add('active-pin');
    showToast('ตรึง Trello Browser เป็นโหมดแบ่งหน้าจอ (Split View) 📌', 'success');
  } else {
    dock.classList.remove('pinned');
    document.body.classList.remove('has-trello-dock-pinned');
    if (pinBtn) pinBtn.classList.remove('active-pin');
    showToast('เปลี่ยนเป็นโหมดหน้าต่างลอยอิสระ 🪟', 'info');
  }
}
window.toggleTrelloDockPinMode = toggleTrelloDockPinMode;

function minimizeTrelloBrowserDock() {
  const dock = document.getElementById('trello-browser-dock');
  if (!dock) return;
  isTrelloDockMinimized = !isTrelloDockMinimized;
  if (isTrelloDockMinimized) {
    dock.classList.add('minimized');
  } else {
    dock.classList.remove('minimized');
  }
}
window.minimizeTrelloBrowserDock = minimizeTrelloBrowserDock;

function expandTrelloBrowserDock() {
  const dock = document.getElementById('trello-browser-dock');
  if (!dock) return;
  dock.classList.remove('minimized');
  isTrelloDockMinimized = false;
}
window.expandTrelloBrowserDock = expandTrelloBrowserDock;

function updateTrelloDockUI() {
  const urlInput = document.getElementById('trello-dock-url-input');
  const boardSelect = document.getElementById('trello-dock-board-select');
  const cardsContainer = document.getElementById('trello-dock-cards-list');

  if (urlInput) {
    urlInput.value = currentTrelloBoardUrl || 'https://trello.com';
  }

  if (boardSelect && trelloBoards.length > 0) {
    boardSelect.innerHTML = trelloBoards.map(b => `
      <option value="${escapeHtml(b.url)}" ${b.url === currentTrelloBoardUrl ? 'selected' : ''}>
        📋 ${escapeHtml(b.name)}
      </option>
    `).join('');
  }

  if (cardsContainer) {
    if (!trelloLiveLists || trelloLiveLists.length === 0) {
      trelloLiveLists = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_LISTS));
    }
    if (!trelloLiveCards) {
      trelloLiveCards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_LIVE_CARDS));
    }

    cardsContainer.innerHTML = trelloLiveLists.map(l => {
      const listCards = trelloLiveCards.filter(c => c.idList === l.id);
      return `
        <div style="background: rgba(0,0,0,0.22); border: 1px solid var(--border-glass); border-radius: var(--radius-md); padding: 8px 10px; margin-bottom: 6px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.06);">
            <strong style="font-size: 0.82rem; color: #38bdf8;">${escapeHtml(l.name)}</strong>
            <span style="font-size: 0.68rem; color: var(--text-muted); background: rgba(255,255,255,0.08); padding: 1px 6px; border-radius: var(--radius-full);">${listCards.length}</span>
          </div>
          <div style="display: flex; flex-direction: column; gap: 5px;">
            ${listCards.length === 0 ? `
              <span style="font-size: 0.72rem; color: var(--text-muted); text-align: center; padding: 4px 0;">ไม่มีการ์ด</span>
            ` : listCards.map(c => `
              <div style="background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.05); border-radius: var(--radius-sm); padding: 6px 8px; font-size: 0.76rem;">
                <div style="font-weight: 600; color: var(--text-primary); line-height: 1.25;">${escapeHtml(c.name)}</div>
                ${c.desc ? `<div style="color: var(--text-secondary); font-size: 0.7rem; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(c.desc)}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }).join('');
  }
}
window.updateTrelloDockUI = updateTrelloDockUI;

function onTrelloDockBoardChange(url) {
  if (!url) return;
  currentTrelloBoardUrl = url;
  saveData();
  renderTrelloWorkspace();
  updateTrelloDockUI();
  showToast('สลับบอร์ดใน Trello Browser แล้ว', 'info');
}
window.onTrelloDockBoardChange = onTrelloDockBoardChange;

function copyTrelloDockUrl() {
  const url = currentTrelloBoardUrl || 'https://trello.com';
  copyTrelloUrl(url);
}
window.copyTrelloDockUrl = copyTrelloDockUrl;

// Navigation Tabs
function switchTab(tabId) {


  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));

  const navTarget = document.querySelector(`.nav-item[data-tab="${tabId}"]`);
  const contentTarget = document.getElementById(`tab-${tabId}`);

  if (navTarget) navTarget.classList.add('active');
  if (contentTarget) contentTarget.classList.add('active');

  if (tabId === 'credit-investment') {
    document.body.classList.add('tab-credit-invest-active');
  } else {
    document.body.classList.remove('tab-credit-invest-active');
  }

  const headerMap = {
    trello: { title: 'งานจาก Trello', sub: 'เลือกบอร์ด ค้นหางาน และติดตามกำหนดส่งได้ในโปรเจกต์นี้' },
    overview: {
      title: 'ภาพรวม',
      sub: 'ศูนย์รวมแดชบอร์ดสรุปสุขภาพการเงิน หนี้บัตร พอร์ตลงทุน และกระแสเงินสดครบทุกมิติ'
    },
    keepnote: {
      title: 'โน๊ตบุ๊ค',
      sub: 'จดบันทึกด่วน บันทึกช่วยจำ เช็คลิสต์สิ่งที่ต้องทำ พร้อมระบบสีสันและแนบไฟล์'
    },
    goals: {
      title: 'เป้าหมายการเงิน',
      sub: 'ตั้งเป้าหมายเก็บเงินซื้อรถ, ปิดหนี้บัตร, เงินสำรองฉุกเฉิน และติดตามความคืบหน้ารายเดือน'
    },
    projects: {
      title: 'เป้าหมายการเงิน',
      sub: 'ตั้งเป้าหมายเก็บเงินซื้อรถ, ปิดหนี้บัตร, เงินสำรองฉุกเฉิน และติดตามความคืบหน้ารายเดือน'
    },
    dashboard: {
      title: 'จัดการบัตร',
      sub: 'เช็คยอดรวม, รายการแยกย่อย, ผ่อนชำระ และยอดที่คนอื่นยืมรูด'
    },
    cards: {
      title: 'รายการบัตรและแจกแจงยอดแต่ละใบ',
      sub: 'จัดการข้อมูลบัตร วงเงิน และเพิ่มแจกแจงรายการย่อยในบัตร'
    },
    breakdown: {
      title: 'รวมรายการย่อยทั้งหมดทุกบัตร',
      sub: 'ตรวจสอบและกรองรายการตามบัตร ประเภท หรือสถานะ'
    },
    investment: {
      title: 'ลงทุน',
      sub: 'ติดตามและบริหารเงินลงทุนจากบัตรเครดิต เงินสด และโปรแกรมคำวณผลตอบแทน'
    },
    'lent-tracker': {
      title: 'ติดตามยอดที่คนอื่นยืมรูดบัตร',
      sub: 'รวมยอดเงินที่คนอื่นต้องนำมาจ่ายคืนเรา แยกตามรายชื่อ'
    },
    cashflow: {
      title: 'บันทึกรายรับ - รายจ่าย',
      sub: 'ติดตามกระแสเงินสด วิเคราะห์รายรับ รายจ่าย และความมั่งคั่งสุทธิ'
    }
  };

  if (headerMap[tabId]) {
    const headEl = document.getElementById('page-heading');
    const subEl = document.getElementById('page-subheading');
    if (headEl) headEl.textContent = headerMap[tabId].title;
    if (subEl) subEl.textContent = headerMap[tabId].sub;
  }

  // Toggle topbar back button
  const topbarBackBtn = document.getElementById('btn-back-dashboard');
  if (topbarBackBtn) {
    topbarBackBtn.style.display = (tabId === 'overview' || tabId === 'dashboard') ? 'none' : 'inline-flex';
  }

  if (tabId === 'overview') {
    renderOverviewDashboard();
    renderOverviewKeepNotesWidget();
  } else if (tabId === 'keepnote') {
    renderKeepNotes();
  } else if (tabId === 'goals' || tabId === 'projects') {
    renderProjects();
  } else if (tabId === 'cashflow') {
    renderCashflow();
  }

  renderCharts();
}

// Modals
function openModal(modalId) {
  document.getElementById(modalId).classList.add('open');
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('open');
}

function openAddItemModal(preselectedCardId = null, defaultCategory = null) {
  updateCardSelectOptions();

  const form = document.getElementById('form-item');
  form.reset();
  document.getElementById('item-id').value = '';
  document.getElementById('modal-item-title').innerHTML = '<i class="fa-solid fa-receipt"></i> เพิ่มรายการในบัตร / แหล่งเงิน';

  if (preselectedCardId) {
    document.getElementById('item-card-id').value = preselectedCardId;
  } else if (cards.length > 0) {
    document.getElementById('item-card-id').value = cards[0].id;
  }

  if (defaultCategory) {
    document.getElementById('item-category').value = defaultCategory;
  }

  document.getElementById('item-remaining-installments').value = '';
  document.getElementById('item-current-installment').value = '';
  document.getElementById('item-monthly-payment').value = '';

  updateModalInstallmentPreview();
  openModal('modal-item');
}

function editItem(itemId) {
  const item = items.find(it => it.id === itemId);
  if (!item) return;

  updateCardSelectOptions();

  document.getElementById('item-id').value = item.id;
  document.getElementById('item-card-id').value = item.cardId;
  document.getElementById('item-name').value = item.name;
  document.getElementById('item-amount').value = item.amount;
  document.getElementById('item-category').value = item.category;
  document.getElementById('item-borrower').value = item.borrower || '';
  document.getElementById('item-due-date').value = item.dueDate || '';
  
  // Installment structured fields
  document.getElementById('item-monthly-payment').value = item.monthlyPayment || '';
  document.getElementById('item-current-installment').value = item.currentInstallment || '';

  let remVal = item.remainingInstallments;
  if (remVal === undefined || remVal === null || remVal === '') {
    if (item.totalInstallments) {
      remVal = Math.max(0, parseInt(item.totalInstallments, 10) - (parseInt(item.currentInstallment, 10) || 1) + 1);
    } else {
      remVal = '';
    }
  }
  document.getElementById('item-remaining-installments').value = remVal;
  
  document.getElementById('item-status').value = item.status || 'unpaid';
  document.getElementById('item-notes').value = item.notes || '';

  document.getElementById('modal-item-title').innerHTML = '<i class="fa-solid fa-pen"></i> แก้ไขรายการ';
  updateModalInstallmentPreview();
  openModal('modal-item');
}

function deleteItem(itemId) {
  if (!confirm('คุณต้องการลบรายการนี้ใช่หรือไม่?')) return;
  items = items.filter(it => it.id !== itemId);
  saveData();
  renderApp();
  showToast('ลบรายการเรียบร้อยแล้ว', 'success');
}

function markItemPaid(itemId) {
  const item = items.find(it => it.id === itemId);
  if (item) {
    item.status = 'paid';
    saveData();
    renderApp();
    showToast(`บันทึกยอด ${item.name} เป็นชำระแล้ว`, 'success');
  }
}

// Bank Logo Management & Custom Uploads Modal
const BANK_LOGO_OPTIONS = [
  { id: 'ktc', name: 'กลุ่มบัตร KTC (เคทีซี / กรุงไทย)', desc: 'บัตรเครดิต KTC Visa, BangChak, Proud' },
  { id: 'cardx', name: 'กลุ่มบัตร Card X / SCB (ไทยพาณิชย์)', desc: 'บัตร Card X, Speedy Cash, SCB Card' },
  { id: 'krungsri', name: 'กลุ่มบัตรกรุงศรี (Krungsri / First Choice / T1)', desc: 'First Choice, The 1, Krungsri Credit' },
  { id: 'kbank', name: 'กลุ่มบัตร KBANK (กสิกรไทย)', desc: 'บัตรเครดิตกสิกรไทย, K-Express Cash' },
  { id: 'ttb', name: 'กลุ่มบัตร TTB (ทีเอ็มบีธนชาต)', desc: 'บัตรเครดิต TTB So Fast, So Smart, Flash' },
  { id: 'uob', name: 'กลุ่มบัตร UOB / Citi (ยูโอบี)', desc: 'บัตรเครดิต UOB, Citi Cards' },
  { id: 'aeon', name: 'กลุ่มบัตร AEON (อิออน)', desc: 'บัตรเครดิตอิออน, สินเชื่อยัวร์แคช' },
  { id: 'bbl', name: 'กลุ่มบัตร BBL (ธนาคารกรุงเทพ)', desc: 'บัตรเครดิตธนาคารกรุงเทพ' },
  { id: 'gsb', name: 'กลุ่มบัตร GSB (ธนาคารออมสิน)', desc: 'บัตรเครดิตธนาคารออมสิน' },
  { id: 'other', name: 'สถาบันการเงินอื่นๆ (Other)', desc: 'สถาบันหรือบัตรอื่นๆ' }
];

function renderBankLogosSettingsModal() {
  const container = document.getElementById('bank-logos-settings-list');
  if (!container) return;

  container.innerHTML = BANK_LOGO_OPTIONS.map(b => {
    const custom = getCustomBankLogo(b.id);
    const defaultSvg = getGroupLogoSvg(b.id);

    return `
      <div class="bank-logo-row">
        <div class="bank-logo-info">
          <div class="bank-logo-preview-box">
            ${custom ? `<img src="${custom}" alt="${b.id}">` : defaultSvg || `<i class="fa-solid fa-credit-card" style="font-size: 1.5rem; color: var(--text-muted);"></i>`}
          </div>
          <div class="bank-logo-meta">
            <h4>${b.name}</h4>
            <span>${b.desc}</span>
          </div>
        </div>
        <div class="bank-logo-actions">
          <label class="btn btn-primary btn-sm" style="cursor: pointer;" title="เลือกไฟล์ภาพ PNG/JPG จากเครื่อง">
            <i class="fa-solid fa-upload"></i> อัปโหลด PNG
            <input type="file" accept="image/png, image/jpeg, image/webp, image/svg+xml" style="display: none;" onchange="handleBankLogoUpload('${b.id}', event)">
          </label>
          ${custom ? `
            <button class="btn btn-outline btn-sm" onclick="resetBankLogo('${b.id}')" title="ลบภาพที่อัปโหลด กลับไปใช้ค่าเริ่มต้น">
              <i class="fa-solid fa-rotate-left"></i> รีเซ็ต
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function handleBankLogoUpload(bankKey, event) {
  const file = event.target.files[0];
  if (!file) return;

  if (file.size > 3 * 1024 * 1024) {
    showToast('ไฟล์ภาพมีขนาดใหญ่เกิน 3MB กรุณาเลือกไฟล์ที่เล็กลง', 'warning');
    return;
  }

  const reader = new FileReader();
  reader.onload = function(e) {
    const base64 = e.target.result;
    customBankLogos[bankKey.toLowerCase()] = base64;
    saveBankLogos();
    showToast(`บันทึกโลโก้ ${bankKey.toUpperCase()} สำเร็จแล้ว!`, 'success');
    renderBankLogosSettingsModal();
    renderApp();
  };
  reader.readAsDataURL(file);
}

function resetBankLogo(bankKey) {
  delete customBankLogos[bankKey.toLowerCase()];
  saveBankLogos();
  showToast(`รีเซ็ตโลโก้ ${bankKey.toUpperCase()} เรียบร้อยแล้ว`, 'info');
  renderBankLogosSettingsModal();
  renderApp();
}

function openBankLogosModal() {
  renderBankLogosSettingsModal();
  openModal('modal-bank-logos');
}

function openSettingsModal() {
  const isLight = document.body.classList.contains('theme-light');
  updateThemeButtonUI(isLight);
  openModal('modal-settings');
}

// Card Management Modals
function openAddCardModal() {
  const form = document.getElementById('form-card');
  form.reset();
  document.getElementById('card-id').value = '';
  document.getElementById('modal-card-title').innerHTML = '<i class="fa-solid fa-credit-card"></i> เพิ่มบัตรใบใหม่';
  document.getElementById('btn-delete-card').style.display = 'none';
  openModal('modal-card');
}

function editCard(cardId) {
  const card = cards.find(c => c.id === cardId);
  if (!card) return;

  document.getElementById('card-id').value = card.id;
  document.getElementById('card-name').value = card.name;
  document.getElementById('card-type').value = card.type || 'credit';
  document.getElementById('card-bank').value = card.bank || 'other';
  document.getElementById('card-color').value = card.color || 'gradient-ktc';
  document.getElementById('card-statement-day').value = card.statementDay || '';
  document.getElementById('card-due-day').value = card.dueDay || '';
  document.getElementById('card-limit').value = card.limit || '';
  document.getElementById('card-notes').value = card.notes || '';

  document.getElementById('modal-card-title').innerHTML = '<i class="fa-solid fa-credit-card"></i> แก้ไขข้อมูลบัตร';
  document.getElementById('btn-delete-card').style.display = 'inline-flex';
  openModal('modal-card');
}

function deleteCard(cardId) {
  const card = cards.find(c => c.id === cardId);
  if (!card) return;

  const cardItems = items.filter(it => it.cardId === cardId);
  if (cardItems.length > 0) {
    if (!confirm(`บัตรนี้มีรายการย่อยอยู่ ${cardItems.length} รายการ การลบบัตรจะลบรายการย่อยทั้งหมดด้วย ยืนยันหรือไม่?`)) {
      return;
    }
  } else {
    if (!confirm(`คุณต้องการลบบัตร "${card.name}" ใช่หรือไม่?`)) return;
  }

  cards = cards.filter(c => c.id !== cardId);
  items = items.filter(it => it.cardId !== cardId);
  saveData();
  closeModal('modal-card');
  renderApp();
  showToast(`ลบบัตร ${card.name} เรียบร้อยแล้ว`, 'success');
}

// Toast Notification
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${type === 'success' ? 'fa-check-circle' : type === 'warning' ? 'fa-triangle-exclamation' : 'fa-info-circle'}"></i>
    <span>${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3500);
}

// Event Listeners
function setupEventListeners() {
  // Nav Click
  document.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', (e) => {
      const tabId = link.getAttribute('data-tab');
      if (!tabId || link.getAttribute('target') === '_blank') {
        // External link (e.g. Trello in new tab)
        return;
      }
      e.preventDefault();
      switchTab(tabId);
      document.getElementById('sidebar').classList.remove('mobile-open');
    });
  });

  // Mobile Toggle
  document.getElementById('mobile-toggle')?.addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('mobile-open');
  });

  // Quick Action Buttons
  document.getElementById('btn-quick-add-item')?.addEventListener('click', () => openAddItemModal());
  document.getElementById('btn-add-card')?.addEventListener('click', () => openAddCardModal());
  document.getElementById('btn-add-new-card')?.addEventListener('click', () => openAddCardModal());

  // Close Modals
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modalId = btn.getAttribute('data-close');
      closeModal(modalId);
    });
  });

  // Close Modal on backdrop click
  window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
      e.target.classList.remove('open');
    }
  });

  // Installment Interactive Live Preview
  document.getElementById('item-remaining-installments')?.addEventListener('input', () => updateModalInstallmentPreview('remaining'));
  document.getElementById('item-current-installment')?.addEventListener('input', () => updateModalInstallmentPreview('current'));
  document.getElementById('item-monthly-payment')?.addEventListener('input', () => updateModalInstallmentPreview('monthly'));
  document.getElementById('item-amount')?.addEventListener('input', () => updateModalInstallmentPreview('amount'));

  // Group By Selector
  document.getElementById('group-by-select')?.addEventListener('change', (e) => {
    currentGroupBy = e.target.value;
    saveData();
    renderDashboardCards();
  });

  // Search in Dashboard
  document.getElementById('dashboard-search')?.addEventListener('input', () => {
    renderDashboardCards();
  });

  // Table Filters (Tab 3)
  document.getElementById('filter-card')?.addEventListener('change', renderAllItemsTable);
  document.getElementById('filter-category')?.addEventListener('change', renderAllItemsTable);
  document.getElementById('filter-item-text')?.addEventListener('input', renderAllItemsTable);

  // Investment Source Filter (Tab 4)
  document.getElementById('filter-invest-source')?.addEventListener('change', renderInvestmentPortfolio);

  // Form Submit: Item
  document.getElementById('form-item')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const itemId = document.getElementById('item-id').value;
    const cardId = document.getElementById('item-card-id').value;
    const name = document.getElementById('item-name').value.trim();
    const amount = parseFloat(document.getElementById('item-amount').value) || 0;
    const category = document.getElementById('item-category').value;
    const borrower = document.getElementById('item-borrower').value.trim();
    const dueDate = document.getElementById('item-due-date').value.trim();
    
    // Structured Installments
    const monthlyPayment = parseFloat(document.getElementById('item-monthly-payment').value) || null;
    const currentInstallment = parseInt(document.getElementById('item-current-installment')?.value, 10) || null;
    const rawRemaining = document.getElementById('item-remaining-installments').value;
    const remainingInstallments = (rawRemaining !== '' && !isNaN(parseInt(rawRemaining, 10))) ? parseInt(rawRemaining, 10) : null;
    
    const status = document.getElementById('item-status').value;
    const notes = document.getElementById('item-notes').value.trim();

    // Calculate totalInstallments & installmentInfo safely
    let totalInstallments = null;
    if (remainingInstallments !== null && remainingInstallments > 0) {
      totalInstallments = (currentInstallment || 1) + remainingInstallments - 1;
    } else if (currentInstallment) {
      totalInstallments = currentInstallment;
    }

    let installmentInfo = '';
    if (monthlyPayment || currentInstallment || remainingInstallments) {
      const curStr = currentInstallment ? `${currentInstallment}` : '1';
      const totStr = totalInstallments ? `/${totalInstallments}` : '';
      const payStr = monthlyPayment ? ` เดือนละ ${formatMoney(monthlyPayment)}` : '';
      installmentInfo = `ผ่อน ${curStr}${totStr}${payStr}`;
    }

    if (itemId) {
      // Edit
      const index = items.findIndex(it => it.id === itemId);
      if (index !== -1) {
        items[index] = {
          ...items[index],
          cardId,
          name,
          amount,
          category,
          borrower,
          dueDate,
          monthlyPayment,
          currentInstallment,
          totalInstallments,
          remainingInstallments,
          installmentInfo,
          status,
          notes
        };
        showToast('อัปเดตรายการเรียบร้อย', 'success');
      }
    } else {
      // Add
      const newItem = {
        id: 'item-' + Date.now(),
        cardId,
        name,
        amount,
        category,
        borrower,
        dueDate,
        monthlyPayment,
        currentInstallment,
        totalInstallments,
        remainingInstallments,
        installmentInfo,
        status,
        notes
      };
      items.push(newItem);
      showToast('เพิ่มรายการเรียบร้อย', 'success');
    }

    saveData();
    closeModal('modal-item');
    renderApp();
  });

  // Form Submit: Card
  document.getElementById('form-card')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const cardId = document.getElementById('card-id').value;
    const name = document.getElementById('card-name').value.trim();
    const type = document.getElementById('card-type').value;
    const bank = document.getElementById('card-bank').value;
    const color = document.getElementById('card-color').value;
    const limit = parseFloat(document.getElementById('card-limit').value) || 0;
    const statementDay = parseInt(document.getElementById('card-statement-day').value, 10) || null;
    const dueDay = parseInt(document.getElementById('card-due-day').value, 10) || null;
    const notes = document.getElementById('card-notes').value.trim();

    if (cardId) {
      // Edit
      const index = cards.findIndex(c => c.id === cardId);
      if (index !== -1) {
        cards[index] = {
          ...cards[index],
          name,
          type,
          bank,
          color,
          limit,
          statementDay,
          dueDay,
          notes
        };
        showToast('อัปเดตข้อมูลบัตรเรียบร้อย', 'success');
      }
    } else {
      // Add
      const newCard = {
        id: 'card-' + Date.now(),
        name,
        type,
        bank,
        color,
        limit,
        statementDay,
        dueDay,
        notes
      };
      cards.push(newCard);
      showToast('เพิ่มบัตรใหม่เรียบร้อย', 'success');
    }

    saveData();
    closeModal('modal-card');
    renderApp();
  });

  // Form Submit: Cashflow (Income / Expense)
  document.getElementById('form-cashflow')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const txId = document.getElementById('cashflow-id').value;
    const type = document.getElementById('cashflow-type').value;
    const date = document.getElementById('cashflow-date').value;
    const title = document.getElementById('cashflow-title').value.trim();
    const amount = parseFloat(document.getElementById('cashflow-amount').value) || 0;
    const category = document.getElementById('cashflow-category').value;
    const account = document.getElementById('cashflow-account').value.trim();
    const notes = document.getElementById('cashflow-notes').value.trim();

    if (txId) {
      // Edit
      const idx = transactions.findIndex(t => t.id === txId);
      if (idx !== -1) {
        transactions[idx] = {
          ...transactions[idx],
          type,
          date,
          title,
          amount,
          category,
          account,
          notes
        };
        showToast('อัปเดตรายการ รายรับ-รายจ่าย เรียบร้อย', 'success');
      }
    } else {
      // Add
      const newTx = {
        id: 'tx-' + Date.now(),
        type,
        date,
        title,
        amount,
        category,
        account,
        notes
      };
      transactions.unshift(newTx);
      showToast(`บันทึก${type === 'income' ? 'รายรับ (+)' : 'รายจ่าย (-)'} เรียบร้อย`, 'success');
    }

    saveData();
    closeModal('modal-cashflow');
    initCashflowMonthSelector();
    renderCashflow();
  });

  // Delete Cashflow Button inside modal
  document.getElementById('btn-delete-cashflow')?.addEventListener('click', () => {
    const txId = document.getElementById('cashflow-id').value;
    if (txId) deleteCashflowTransaction(txId);
  });

  // Form Submit: Project
  document.getElementById('form-project')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const projId = document.getElementById('project-id').value;
    const name = document.getElementById('project-name').value.trim();
    const category = document.getElementById('project-category').value;
    const status = document.getElementById('project-status').value;
    const targetAmount = parseFloat(document.getElementById('project-target-amount').value) || 0;
    const currentAmount = parseFloat(document.getElementById('project-current-amount').value) || 0;
    const monthlyPlan = parseFloat(document.getElementById('project-monthly-plan').value) || null;
    const targetDate = document.getElementById('project-target-date').value;
    const account = document.getElementById('project-account')?.value.trim() || '';
    const color = document.getElementById('project-color').value;
    const notes = document.getElementById('project-notes').value.trim();

    if (projId) {
      // Edit
      const idx = projects.findIndex(p => p.id === projId);
      if (idx !== -1) {
        projects[idx] = {
          ...projects[idx],
          name,
          category,
          status,
          targetAmount,
          currentAmount,
          monthlyPlan,
          targetDate,
          account,
          color,
          notes
        };
        showToast('อัปเดตโปรเจกต์เรียบร้อย', 'success');
      }
    } else {
      // Add
      const newProj = {
        id: 'proj-' + Date.now(),
        name,
        category,
        status,
        targetAmount,
        currentAmount,
        monthlyPlan,
        targetDate,
        account,
        color,
        notes,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      projects.unshift(newProj);
      showToast('สร้างโปรเจกต์ใหม่เรียบร้อย 🎯', 'success');
    }

    saveData();
    closeModal('modal-project');
    renderProjects();
    renderOverviewProjectsWidget();
  });

  // Delete Project Button inside modal
  document.getElementById('btn-delete-project')?.addEventListener('click', () => {
    const projId = document.getElementById('project-id').value;
    if (projId) deleteProject(projId);
  });

  // Form Submit: Project Deposit
  document.getElementById('form-project-deposit')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const projId = document.getElementById('project-deposit-id').value;
    const addAmount = parseFloat(document.getElementById('project-deposit-amount').value) || 0;
    const note = document.getElementById('project-deposit-note').value.trim();

    if (!projId || addAmount <= 0) return;

    const p = projects.find(it => it.id === projId);
    if (p) {
      p.currentAmount = Number(p.currentAmount || 0) + addAmount;
      if (p.currentAmount >= p.targetAmount) {
        p.status = 'completed';
        showToast(`🎉 ยอดเยี่ยมมาก! โปรเจกต์ "${p.name}" บรรลุเป้าหมายแล้ว!`, 'success');
      } else {
        showToast(`บันทึกยอดเพิ่ม ${formatMoney(addAmount)} เข้าสู่โปรเจกต์ ${p.name} สำเร็จ!`, 'success');
      }
      saveData();
      closeModal('modal-project-deposit');
      renderProjects();
      renderOverviewProjectsWidget();
    }
  });

  // Form Submit: Keep Note Modal
  document.getElementById('form-keep-note')?.addEventListener('submit', (e) => {
    handleModalKeepNoteSubmit(e);
  });

  // Delete Card Button inside modal
  document.getElementById('btn-delete-card')?.addEventListener('click', () => {
    const cardId = document.getElementById('card-id').value;
    if (cardId) deleteCard(cardId);
  });

  // Theme Toggle
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('theme-light');
    if (isLight) {
      document.body.classList.remove('theme-dark');
      localStorage.setItem('cb_theme', 'light');
    } else {
      document.body.classList.add('theme-dark');
      localStorage.setItem('cb_theme', 'dark');
    }
    updateThemeButtonUI(isLight);
    renderCharts();
    renderOverviewDashboard();
  });

  // Trello Board Form
  document.getElementById('form-trello-board')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('trello-board-name').value.trim();
    const url = document.getElementById('trello-board-url').value.trim();
    if (!name || !url) return;

    const newBoard = {
      id: 'trello-' + Date.now(),
      name,
      url
    };
    trelloBoards.push(newBoard);
    currentTrelloBoardUrl = url;
    saveData();
    closeModal('modal-trello-board');
    renderTrelloWorkspace();
    showToast(`บันทึกบอร์ด "${name}" เรียบร้อยแล้ว`, 'success');
  });

  // Trello API Connect Form
  document.getElementById('form-trello-api-connect')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = document.getElementById('trello-input-api-key').value.trim();
    const token = document.getElementById('trello-input-api-token').value.trim();
    if (!key || !token) {
      showToast('กรุณากรอกทั้ง API Key และ Token', 'warning');
      return;
    }
    testAndConnectTrelloApi(key, token);
  });

  // Trello Add Card Form
  document.getElementById('form-trello-add-card')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const listId = document.getElementById('trello-card-list-select').value;
    const name = document.getElementById('trello-card-name').value.trim();
    const desc = document.getElementById('trello-card-desc').value.trim();
    if (!listId || !name) return;
    createTrelloCard(listId, name, desc);
  });

  // 1. ล้างแคชหน้าจอและเบราว์เซอร์ (ข้อมูลไม่หาย)
  window.clearAppCacheOnly = async function() {
    await clearBrowserCache(false);
    loadBankLogos();
    loadData();
    renderApp();
    if (typeof initMonthSelector === 'function') initMonthSelector();
    if (typeof initCashflowMonthSelector === 'function') initCashflowMonthSelector();
    showToast('ล้างแคชเบราว์เซอร์และรีเฟรชข้อมูลล่าสุดเรียบร้อยแล้ว (ข้อมูลไม่หาย)', 'success');
  };

  // 2. ลบข้อมูลทั้งหมดและรีเซ็ตระบบ (Factory Reset)
  window.resetAllDataFactory = function() {
    if (confirm('⚠️ คำเตือน: คุณต้องการลบข้อมูลทั้งหมด (บัตร, รายการหนี้, รายรับ-รายจ่าย, โปรเจกต์ & งานประจำวัน, เป้าหมายการเงิน, บอร์ด Trello) และคืนค่าระบบกลับเป็นค่าเริ่มต้นใช่หรือไม่?\n\n(แนะนำให้สำรองข้อมูลเป็นไฟล์ JSON ไว้ก่อน)')) {
      localStorage.removeItem('cb_cards');
      localStorage.removeItem('cb_items');
      localStorage.removeItem('cb_transactions');
      localStorage.removeItem('cb_projects');
      localStorage.removeItem('cb_daily_tasks');
      localStorage.removeItem('cb_mgmt_projects');
      localStorage.removeItem('cb_daily_streak');
      localStorage.removeItem('cb_last_daily_date');
      localStorage.removeItem('cb_full_state_bundle');
      localStorage.removeItem('cb_collapsed_groups');
      localStorage.removeItem('cb_hidden_cards');
      localStorage.removeItem('cb_hide_zero_debt');
      localStorage.removeItem('cb_summary_month');
      localStorage.removeItem('cb_cashflow_month');
      localStorage.removeItem('cb_trello_boards');
      localStorage.removeItem('cb_trello_active_url');
      
      cards = JSON.parse(JSON.stringify(DEFAULT_CARDS));
      items = JSON.parse(JSON.stringify(DEFAULT_ITEMS));
      transactions = JSON.parse(JSON.stringify(DEFAULT_TRANSACTIONS));
      projects = JSON.parse(JSON.stringify(DEFAULT_PROJECTS));
      keepNotes = JSON.parse(JSON.stringify(DEFAULT_KEEP_NOTES));
      trelloBoards = JSON.parse(JSON.stringify(DEFAULT_TRELLO_BOARDS));
      currentTrelloBoardUrl = trelloBoards[0]?.url || 'https://trello.com';
      currentCashflowMonth = 'all';

      saveData();
      renderApp();
      showToast('ลบข้อมูลทั้งหมดและรีเซ็ตระบบเรียบร้อยแล้ว', 'success');
    }
  };

  // Export JSON Backup (Comprehensive Full Ecosystem Snapshot)
  document.getElementById('btn-export')?.addEventListener('click', () => {
    const backupData = getFullAppStateJson();
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aun-management-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('ดาวน์โหลดไฟล์ JSON สำรองข้อมูลครบทุกหน้า ทุกคอนฟิกเรียบร้อย', 'success');
  });

  // Import JSON Backup (Restores full data, configs, logos, theme, and monthly states)
  document.getElementById('import-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (Array.isArray(data.cards) && Array.isArray(data.items)) {
          cards = data.cards;
          items = data.items;

          if (Array.isArray(data.transactions)) {
            transactions = data.transactions;
          }

          if (Array.isArray(data.projects)) {
            projects = data.projects;
          }

          if (Array.isArray(data.keepNotes)) {
            keepNotes = data.keepNotes;
          }

          if (Array.isArray(data.trelloBoards)) {
            trelloBoards = data.trelloBoards;
          }

          // 1. Restore Custom Logos
          if (data.bankLogos && typeof data.bankLogos === 'object') {
            customBankLogos = data.bankLogos;
            saveBankLogos();
          }

          // 2. Restore Configs (Theme, GroupBy, Collapsed, Hidden, Month, Trello)
          if (data.config && typeof data.config === 'object') {
            if (data.config.activeTrelloUrl) {
              currentTrelloBoardUrl = data.config.activeTrelloUrl;
            }
            if (data.config.theme === 'light') {
              document.body.classList.remove('theme-dark');
              document.body.classList.add('theme-light');
              localStorage.setItem('cb_theme', 'light');
              updateThemeButtonUI(true);
            } else if (data.config.theme === 'dark') {
              document.body.classList.remove('theme-light');
              document.body.classList.add('theme-dark');
              localStorage.setItem('cb_theme', 'dark');
              updateThemeButtonUI(false);
            }

            if (data.config.groupBy) {
              currentGroupBy = data.config.groupBy;
              const select = document.getElementById('group-by-select');
              if (select) select.value = currentGroupBy;
            }

            if (data.config.collapsedGroups) {
              setCollapsedGroups(data.config.collapsedGroups);
            }

            if (data.config.hiddenCards) {
              setHiddenCardIds(data.config.hiddenCards);
            }

            if (data.config.hideZeroDebt !== undefined) {
              localStorage.setItem('cb_hide_zero_debt', data.config.hideZeroDebt.toString());
            }

            if (data.config.selectedSummaryMonth && /^\d{4}-\d{2}$/.test(data.config.selectedSummaryMonth)) {
              const [y, m] = data.config.selectedSummaryMonth.split('-').map(n => parseInt(n, 10));
              selectedSummaryYear = y;
              selectedSummaryMonth = m - 1;
            }

            if (data.config.selectedCashflowMonth) {
              currentCashflowMonth = data.config.selectedCashflowMonth;
            }
          }

          // 3. Restore Monthly Summaries Cache if present
          if (data.monthlySummaries && typeof data.monthlySummaries === 'object') {
            Object.assign(MONTHLY_JSON_FALLBACK, data.monthlySummaries);
          }

          saveData();
          renderApp();
          showToast('นำเข้าและซิงค์ข้อมูลทุกหน้า ทุกคอนฟิกสำเร็จแล้ว!', 'success');
        } else {
          showToast('รูปแบบไฟล์ไม่ถูกต้อง', 'warning');
        }
      } catch (err) {
        showToast('เกิดข้อผิดพลาดในการอ่านไฟล์', 'danger');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });
}

function updateThemeButtonUI(isLight) {
  const icon = document.querySelector('#btn-theme-toggle i');
  const text = document.getElementById('theme-text');
  if (isLight) {
    icon.className = 'fa-solid fa-sun';
    text.textContent = 'โหมดสว่าง';
  } else {
    icon.className = 'fa-solid fa-moon';
    text.textContent = 'โหมดมืด';
  }
}
