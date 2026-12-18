const API_BASE = '/api/v1/admin';
const contentArea = document.getElementById('content-area');
const sectionTitle = document.getElementById('section-title');
const sectionDesc = document.getElementById('section-desc');

let currentUser = null;
let currentSection = 'dashboard';
let dateFilter = 'today';
let sortMode = 'queue';
let driverRequestsCache = [];
let insuranceRequestsCache = [];
let statesCache = [];
let notificationPresets = [];
let employeesCache = [];
let refreshInterval = null;

const SECTION_TO_PERM = {
    'dashboard': 'dashboard',
    'driver-requests': 'driver_requests',
    'insurance-requests': 'insurance_requests',
    'states': 'states',
    'borders': 'borders',
    'capacity': 'capacity',
    'tax': 'tax_rates',
    'notification-settings': 'notifications',
    'app-settings': 'app_settings'
};

const ALL_SECTIONS_ORDER = [
    'dashboard',
    'driver-requests',
    'insurance-requests',
    'states',
    'borders',
    'capacity',
    'tax',
    'notification-settings',
    'app-settings'
];

// Intercept 401/403 globally for admin API calls
const _origFetch = window.fetch.bind(window);
window.fetch = async function(input, init) {
    const res = await _origFetch(input, { credentials: 'same-origin', ...(init || {}) });
    const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
    if (urlStr.startsWith('/api/v1/admin/') && !urlStr.startsWith('/api/v1/admin/auth/')) {
        if (res.status === 401 && typeof window.authCancelToLogin === 'function') {
            if (refreshInterval) clearInterval(refreshInterval);
            window.authCancelToLogin();
        } else if (res.status === 403) {
            try { showToast('ACCESS DENIED', 'You do not have permission for this action.', 'error'); } catch (_) {}
        }
    }
    return res;
};

function isAdmin() {
    return currentUser && currentUser.role === 'ADMIN';
}

function canView(permKey) {
    if (!currentUser) return false;
    if (isAdmin()) return true;
    const lvl = (currentUser.permissions || {})[permKey] || 'none';
    return lvl === 'view' || lvl === 'full';
}

function canEdit(permKey) {
    if (!currentUser) return false;
    if (isAdmin()) return true;
    return ((currentUser.permissions || {})[permKey] || 'none') === 'full';
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function applySidebarPermissions() {
    document.querySelectorAll('.sidebar-item[data-perm]').forEach(el => {
        const perm = el.getAttribute('data-perm');
        el.classList.toggle('hidden', !canView(perm));
    });

    ['nav-group-ops', 'nav-group-master', 'nav-group-settings'].forEach(groupId => {
        const group = document.getElementById(groupId);
        if (!group) return;
        const anyVisible = Array.from(group.querySelectorAll('.sidebar-item')).some(el => !el.classList.contains('hidden'));
        group.classList.toggle('hidden', !anyVisible);
    });

    const secGroup = document.getElementById('nav-group-security');
    if (secGroup) secGroup.classList.toggle('hidden', !isAdmin());

    const avatar = document.getElementById('sidebar-user-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');
    const changePwBtn = document.getElementById('btn-change-own-pw');

    const fullName = currentUser?.fullName || 'User';
    if (avatar) avatar.innerText = fullName.charAt(0).toUpperCase();
    if (nameEl) nameEl.innerText = fullName;
    if (roleEl) {
        roleEl.innerText = isAdmin() ? 'Super Admin • Full Access' : 'Employee • Managed Access';
        roleEl.className = isAdmin()
            ? 'text-[10px] text-emerald-400 font-black uppercase tracking-tighter'
            : 'text-[10px] text-amber-400 font-black uppercase tracking-tighter';
    }
    if (changePwBtn) changePwBtn.classList.toggle('hidden', isAdmin());
}

function enforceReadOnlyUI(section) {
    const permKey = SECTION_TO_PERM[section];
    const readOnlyBadge = document.getElementById('access-mode-badge');
    const readOnly = permKey && section !== 'dashboard' && !canEdit(permKey);
    if (readOnlyBadge) readOnlyBadge.classList.toggle('hidden', !readOnly);

    if (!readOnly) return;

    // Hide mutating controls visually (backend middleware strictly enforces 403 regardless!)
    const selectors = [
        'button[onclick*="delete"]',
        'button[onclick*="Delete"]',
        'button[onclick*="openUploadModal"]',
        'button[onclick*="openNotificationModal"]',
        'button[onclick*="openAdd"]',
        'button[onclick*="openEdit"]',
        'button[onclick*="save"]',
        'button[onclick*="submit"]',
        'button[onclick*="update"]',
        'button[onclick*="sendBroadcast"]',
        'button[onclick*="uploadFirebase"]'
    ];
    contentArea.querySelectorAll(selectors.join(',')).forEach(btn => {
        btn.style.display = 'none';
    });
    contentArea.querySelectorAll('input, select, textarea').forEach(inp => {
        if (['searchVehicle', 'searchIns', 'stateSelect', 'taxStateSelect', 'taxCapSelect'].includes(inp.id)) return;
        inp.disabled = true;
        inp.classList.add('opacity-70', 'cursor-not-allowed');
    });
}

window.initAdminConsole = function(user) {
    currentUser = user;
    applySidebarPermissions();

    const firstAllowed = ALL_SECTIONS_ORDER.find(s => canView(SECTION_TO_PERM[s])) || (isAdmin() ? 'employees' : null);
    if (!firstAllowed) {
        sectionTitle.innerText = 'Access Locked';
        sectionDesc.innerText = 'No sections assigned to your account';
        contentArea.innerHTML = `
            <div class="max-w-lg mx-auto mt-20 card p-10 text-center border-t-4 border-amber-500">
                <div class="w-16 h-16 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <i class="fas fa-lock text-2xl"></i>
                </div>
                <h3 class="text-xl font-black text-slate-800 mb-2">All Sections Are Locked</h3>
                <p class="text-xs font-bold text-slate-500 mb-6">Your account is active, but the Administrator has not granted view permissions to any section yet. Please contact Parvej Group Admin.</p>
                <button onclick="logoutAdmin()" class="px-6 py-3 rounded-2xl bg-slate-900 text-white text-xs font-black uppercase tracking-widest hover:bg-rose-600 transition-all">Logout</button>
            </div>
        `;
        return;
    }

    showSection(firstAllowed);
    startAutoRefresh();
};

// --- Core Navigation & UI ---

async function showSection(section) {
    if ((section === 'employees' || section === 'audit-logs') && !isAdmin()) {
        showToast('ACCESS DENIED', 'Admin access required.', 'error');
        return;
    }
    const permKey = SECTION_TO_PERM[section];
    if (permKey && !canView(permKey)) {
        showToast('LOCKED', 'Administrator has locked this section.', 'error');
        return;
    }

    currentSection = section;
    document.querySelectorAll('.sidebar-item').forEach(el => el.classList.remove('active'));
    const activeNav = document.getElementById(`nav-${section}`);
    if (activeNav) activeNav.classList.add('active');

    const meta = {
        'dashboard': { title: 'Dashboard', desc: 'System overview and live health' },
        'driver-requests': { title: 'Tax Requests', desc: 'Professional One-View Management' },
        'insurance-requests': { title: 'Insurance Requests', desc: 'Vehicle insurance inquiries' },
        'states': { title: 'States Master', desc: 'Manage geographical regions' },
        'borders': { title: 'Border Master', desc: 'Entry points and checkposts' },
        'capacity': { title: 'Seat Capacity', desc: 'Vehicle seating configurations' },
        'tax': { title: 'Pricing Engine', desc: 'Configure tax rules per state/capacity' },
        'notification-settings': { title: 'Notifications', desc: 'Manage message and image presets' },
        'app-settings': { title: 'System Config', desc: 'Global application environment' },
        'employees': { title: 'Employees & Access', desc: 'Manage staff accounts, Aadhaar & section permissions' },
        'audit-logs': { title: 'Audit Logs', desc: 'Security trail of logins and admin actions' }
    };

    sectionTitle.innerText = meta[section]?.title || 'Admin';
    sectionDesc.innerText = meta[section]?.desc || '';

    contentArea.innerHTML = `<div class="flex items-center justify-center h-64"><div class="animate-spin rounded-full h-12 w-12 border-[3px] border-blue-100 border-t-blue-600"></div></div>`;

    try {
        switch(section) {
            case 'dashboard': await renderDashboard(); break;
            case 'driver-requests': await renderDriverRequests(); break;
            case 'insurance-requests': await renderInsuranceRequests(); break;
            case 'states': await renderStates(); break;
            case 'borders': await renderBorders(); break;
            case 'capacity': await renderCapacity(); break;
            case 'tax': await renderTaxRates(); break;
            case 'notification-settings': await renderNotificationSettings(); break;
            case 'app-settings': await renderAppSettings(); break;
            case 'employees': await renderEmployees(); break;
            case 'audit-logs': await renderAuditLogs(); break;
        }
        enforceReadOnlyUI(section);
    } catch (error) {
        console.error('Error:', error);
        showToast('System Error', error.message, 'error');
    }
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('collapsed');
}

function startAutoRefresh() {
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = setInterval(() => {
        if (['driver-requests', 'insurance-requests', 'dashboard'].includes(currentSection)) {
            refreshData(true);
        }
    }, 30000);
}

function formatDateTime(isoString) {
    if (!isoString) return { date: 'N/A', time: '' };
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return { date: 'N/A', time: '' };
    const date = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
    return { date, time };
}

function getStatusStyle(status) {
    const s = (status || '').toUpperCase();
    if (s === 'SUCCESS') return 'bg-emerald-100 text-emerald-700 border border-emerald-200';
    if (s === 'FAILED') return 'bg-rose-100 text-rose-700 border border-rose-200';
    return 'bg-amber-100 text-amber-700 border border-amber-200';
}

let customFromDate = '';
let customToDate = '';
let dashboardFilter = 'today';

function getFormattedDate(preset) {
    const d = new Date();
    if (preset === 'yesterday') {
        d.setDate(d.getDate() - 1);
    }
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getActiveFilters() {
    const f = {};
    const today = getFormattedDate('today');
    if (dateFilter === 'today') {
        f.fromDate = today;
        f.toDate = today;
    } else if (dateFilter === 'yesterday') {
        const yest = getFormattedDate('yesterday');
        f.fromDate = yest;
        f.toDate = yest;
    } else if (dateFilter === 'this_week') {
        const d = new Date(); d.setDate(d.getDate() - 7);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        f.fromDate = `${year}-${month}-${day}`;
        f.toDate = today;
    } else if (dateFilter === 'this_month') {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        f.fromDate = `${year}-${month}-01`;
        f.toDate = today;
    } else if (dateFilter === 'custom') {
        if (customFromDate) f.fromDate = customFromDate;
        if (customToDate) f.toDate = customToDate;
    }
    return f;
}

function setDateFilter(preset) {
    dateFilter = preset;
    customFromDate = '';
    customToDate = '';
    showSection(currentSection);
}

function setDashboardFilter(preset) {
    dashboardFilter = preset;
    renderDashboard();
}

function setSortMode(mode) {
    sortMode = mode;
    showSection(currentSection);
}

function refreshData(isSilent = false) {
    if (!isSilent) showToast('Refreshing', 'Fetching latest data...', 'info');
    showSection(currentSection);
}

function clearAllFilters() {
    dateFilter = 'all';
    customFromDate = '';
    customToDate = '';
    taxStatusFilter = 'ALL';
    insStatusFilter = 'ALL';
    const sV = document.getElementById('searchVehicle'); if (sV) sV.value = '';
    const sI = document.getElementById('searchIns'); if (sI) sI.value = '';
    showSection(currentSection);
    showToast('FILTERS CLEARED', 'Search & Date filters reset to default', 'info');
}

function clearSearchInput(inputId) {
    const el = document.getElementById(inputId);
    if (el) {
        el.value = '';
        if (inputId === 'searchVehicle') filterDriverTable();
        if (inputId === 'searchIns') filterInsTable();
    }
}

function openCustomDateModal() {
    showModal(`
        <div class="p-10">
            <h3 class="text-xl font-black mb-6 border-b pb-4 uppercase tracking-tight text-slate-800 flex items-center space-x-2">
                <i class="fas fa-calendar-days text-blue-600"></i> <span>Custom Date Range Filter</span>
            </h3>
            <div class="space-y-6">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                        <label class="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">From Date</label>
                        <input id="modFromDate" type="date" value="${customFromDate || ''}" class="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-xs text-slate-800 outline-none">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-2">To Date</label>
                        <input id="modToDate" type="date" value="${customToDate || ''}" class="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-xs text-slate-800 outline-none">
                    </div>
                </div>
                <div class="flex justify-between items-center pt-4 border-t border-slate-100">
                    <button onclick="closeModal()" class="px-6 py-3 rounded-2xl font-black text-xs uppercase text-slate-400 hover:text-slate-600">Cancel</button>
                    <button onclick="applyCustomDateFilter()" class="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl hover:bg-blue-700 transition-all">
                        Apply Filter
                    </button>
                </div>
            </div>
        </div>
    `);
}

function applyCustomDateFilter() {
    const fD = document.getElementById('modFromDate').value;
    const tD = document.getElementById('modToDate').value;
    if (!fD && !tD) {
        showToast('ERROR', 'Please select From Date or To Date', 'error');
        return;
    }
    customFromDate = fD;
    customToDate = tD;
    dateFilter = 'custom';
    closeModal();
    showSection(currentSection);
    showToast('DATE FILTER APPLIED', `Filtered from ${fD || 'start'} to ${tD || 'today'}`, 'success');
}

// --- Render Dashboard ---
async function renderDashboard() {
    let dUrl = `${API_BASE}/requests/drivers`;
    let iUrl = `${API_BASE}/requests/insurance`;
    if (dashboardFilter === 'today') {
        const today = getFormattedDate('today');
        dUrl += `?fromDate=${today}&toDate=${today}`;
        iUrl += `?fromDate=${today}&toDate=${today}`;
    } else if (dashboardFilter === 'yesterday') {
        const yest = getFormattedDate('yesterday');
        dUrl += `?fromDate=${yest}&toDate=${yest}`;
        iUrl += `?fromDate=${yest}&toDate=${yest}`;
    } else if (dashboardFilter === 'this_week') {
        const d = new Date(); d.setDate(d.getDate() - 7);
        const w = d.toISOString().split('T')[0];
        dUrl += `?fromDate=${w}`;
        iUrl += `?fromDate=${w}`;
    } else if (dashboardFilter === 'this_month') {
        const d = new Date(); d.setDate(1);
        const m = d.toISOString().split('T')[0];
        dUrl += `?fromDate=${m}`;
        iUrl += `?fromDate=${m}`;
    }

    const [dRes, iRes] = await Promise.all([
        fetch(dUrl),
        fetch(iUrl)
    ]);
    const drivers = (await dRes.json()) || [];
    const insurance = (await iRes.json()) || [];

    const taxRevenue = drivers.reduce((sum, r) => sum + (r.totalPayment || 0), 0);
    const taxPending = drivers.filter(r => r.paymentStatus === 'PENDING').length;
    const taxSuccess = drivers.filter(r => r.paymentStatus === 'SUCCESS').length;
    const taxFailed = drivers.filter(r => r.paymentStatus === 'FAILED').length;

    const insPending = insurance.filter(r => (r.status || 'PENDING') === 'PENDING').length;
    const insSuccess = insurance.filter(r => (r.status || 'PENDING') === 'SUCCESS').length;
    const insFailed = insurance.filter(r => (r.status || 'PENDING') === 'FAILED').length;

    const totalRequests = drivers.length + insurance.length;
    const totalPending = taxPending + insPending;
    const totalSuccess = taxSuccess + insSuccess;
    const totalFailed = taxFailed + insFailed;

    contentArea.innerHTML = `
        <div class="space-y-8">
            <!-- Global Dashboard Filter Bar -->
            <div class="card p-6 bg-white flex flex-wrap items-center justify-between gap-4 border-l-4 border-indigo-600 shadow-md">
                <div class="flex items-center space-x-2">
                    <span class="text-[10px] font-black uppercase text-slate-400 tracking-widest mr-2">Overview Range:</span>
                    ${['today', 'yesterday', 'this_week', 'this_month', 'all'].map(p => `
                        <button onclick="setDashboardFilter('${p}')" class="filter-chip ${dashboardFilter === p ? 'active' : ''}">${p.replace('_', ' ').toUpperCase()}</button>
                    `).join('')}
                </div>
                <div class="flex items-center space-x-2 text-xs font-black text-slate-500 bg-slate-50 px-4 py-2 rounded-xl border">
                    <i class="fas fa-clock text-indigo-500"></i>
                    <span>Real-Time Stream Active</span>
                </div>
            </div>

            <!-- Revenue Cards Grid -->
            <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
                <!-- Card 1: TOTAL REVENUE -->
                <div class="card p-8 border-b-4 border-blue-500 hover:shadow-xl transition-all">
                    <div class="flex justify-between items-start mb-3">
                        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Revenue</p>
                        <i class="fas fa-wallet text-blue-500 text-lg"></i>
                    </div>
                    <p class="text-3xl font-black text-slate-800 tracking-tight">₹${taxRevenue.toLocaleString()}</p>
                    <p class="text-[10px] text-slate-400 font-bold mt-2">Tax & Service Earnings</p>
                </div>

                <!-- Card 2: TAX REQUESTS & REVENUE -->
                <div class="card p-8 border-b-4 border-indigo-500 hover:shadow-xl transition-all">
                    <div class="flex justify-between items-start mb-2">
                        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Tax Requests</p>
                        <i class="fas fa-car text-indigo-500 text-lg"></i>
                    </div>
                    <p class="text-2xl font-black text-slate-800 tracking-tight">₹${taxRevenue.toLocaleString()}</p>
                    <p class="text-[11px] font-black text-indigo-600 mt-1 mb-2">${drivers.length} Requests</p>
                    <div class="flex flex-wrap items-center gap-1.5 text-[9px] font-black pt-2 border-t border-slate-100">
                        <span class="bg-amber-50 text-amber-600 px-2 py-0.5 rounded border border-amber-100">Pending: ${taxPending}</span>
                        <span class="bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded border border-emerald-100">Success: ${taxSuccess}</span>
                        <span class="bg-rose-50 text-rose-600 px-2 py-0.5 rounded border border-rose-100">Failed: ${taxFailed}</span>
                    </div>
                </div>

                <!-- Card 3: POLICY REQUESTS -->
                <div class="card p-8 border-b-4 border-emerald-500 hover:shadow-xl transition-all">
                    <div class="flex justify-between items-start mb-2">
                        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Policy Requests</p>
                        <i class="fas fa-shield-halved text-emerald-500 text-lg"></i>
                    </div>
                    <p class="text-2xl font-black text-slate-800 tracking-tight">₹0</p>
                    <p class="text-[11px] font-black text-emerald-600 mt-1 mb-2">${insurance.length} Inquiries</p>
                    <div class="flex flex-wrap items-center gap-1.5 text-[9px] font-black pt-2 border-t border-slate-100">
                        <span class="bg-amber-50 text-amber-600 px-2 py-0.5 rounded border border-amber-100">Pending: ${insPending}</span>
                        <span class="bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded border border-emerald-100">Success: ${insSuccess}</span>
                        <span class="bg-rose-50 text-rose-600 px-2 py-0.5 rounded border border-rose-100">Failed: ${insFailed}</span>
                    </div>
                </div>

                <!-- Card 4: TOTAL REQUESTS & STATUS -->
                <div class="card p-8 border-b-4 border-purple-500 hover:shadow-xl transition-all">
                    <div class="flex justify-between items-start mb-2">
                        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Volume</p>
                        <i class="fas fa-list-check text-purple-500 text-lg"></i>
                    </div>
                    <p class="text-3xl font-black text-slate-800 tracking-tight">${totalRequests}</p>
                    <p class="text-[10px] text-slate-400 font-bold mt-1 mb-2">Combined Inquiries</p>
                    <div class="flex flex-wrap items-center gap-1.5 text-[9px] font-black pt-2 border-t border-slate-100">
                        <span class="bg-amber-50 text-amber-600 px-2 py-0.5 rounded border border-amber-100">Pending: ${totalPending}</span>
                        <span class="bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded border border-emerald-100">Success: ${totalSuccess}</span>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// --- Driver & Insurance Main Lists ---

let taxStatusFilter = 'ALL';
let insStatusFilter = 'ALL';

function setTaxStatusFilter(st) {
    taxStatusFilter = st;
    filterDriverTable();
}

function setInsStatusFilter(st) {
    insStatusFilter = st;
    filterInsTable();
}

function filterDriverTable() {
    const q = (document.getElementById('searchVehicle')?.value || '').toUpperCase().trim();
    let filtered = driverRequestsCache || [];
    if (q) {
        filtered = filtered.filter(r => {
            const vNo = (r.vehicleNumber || '').toUpperCase();
            const state = (r.visitingState || '').toUpperCase();
            const border = (r.entryBorder || '').toUpperCase();
            const phone = (r.whatsappNumber || '');
            return vNo.includes(q) || state.includes(q) || border.includes(q) || phone.includes(q);
        });
    }
    if (taxStatusFilter !== 'ALL') {
        filtered = filtered.filter(r => (r.paymentStatus || 'PENDING') === taxStatusFilter);
    }
    renderDriverRows(filtered);
}

function filterInsTable() {
    const q = (document.getElementById('searchIns')?.value || '').toUpperCase().trim();
    let filtered = insuranceRequestsCache || [];
    if (q) {
        filtered = filtered.filter(r => {
            const vNo = (r.vehicleNumber || '').toUpperCase();
            const phone = (r.whatsappNumber || '');
            return vNo.includes(q) || phone.includes(q);
        });
    }
    if (insStatusFilter !== 'ALL') {
        filtered = filtered.filter(r => (r.status || 'PENDING') === insStatusFilter);
    }
    renderInsRows(filtered);
}

async function renderDriverRequests() {
    const filters = getActiveFilters();
    filters.sort = sortMode;
    const response = await fetch(`${API_BASE}/requests/drivers?${new URLSearchParams(filters)}`);
    driverRequestsCache = (await response.json()) || [];

    const totalCount = driverRequestsCache.length;
    const pendingCount = driverRequestsCache.filter(r => r.paymentStatus === 'PENDING').length;
    const successCount = driverRequestsCache.filter(r => r.paymentStatus === 'SUCCESS').length;
    const failedCount = driverRequestsCache.filter(r => r.paymentStatus === 'FAILED').length;
    const totalRev = driverRequestsCache.reduce((sum, r) => sum + (r.totalPayment || 0), 0);

    contentArea.innerHTML = `
        <div class="flex flex-col space-y-6">
            <!-- Filter Bar -->
            <div class="card p-6 bg-white flex flex-wrap items-center justify-between gap-4 border-l-4 border-blue-600 shadow-md">
                <div class="flex flex-wrap items-center gap-2">
                    ${['today', 'yesterday', 'this_week', 'this_month', 'all'].map(p => `
                        <button onclick="setDateFilter('${p}')" class="filter-chip ${dateFilter === p ? 'active' : ''}">${p.replace('_', ' ').toUpperCase()}</button>
                    `).join('')}
                    <button onclick="openCustomDateModal()" class="filter-chip ${dateFilter === 'custom' ? 'active' : ''}">
                        <i class="fas fa-calendar-days mr-1"></i> CUSTOM DATE ${customFromDate ? '✓' : ''}
                    </button>
                    <button onclick="clearAllFilters()" class="filter-chip bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-600 hover:text-white transition-all">
                        <i class="fas fa-broom mr-1"></i> CLEAR FILTERS
                    </button>
                </div>
                <div class="flex items-center space-x-3">
                    <div class="flex bg-slate-100 p-1 rounded-xl">
                        <button onclick="setSortMode('queue')" class="px-5 py-1.5 rounded-lg text-[10px] font-black transition-all ${sortMode === 'queue' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'} uppercase">Queue</button>
                        <button onclick="setSortMode('stack')" class="px-5 py-1.5 rounded-lg text-[10px] font-black transition-all ${sortMode === 'stack' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'} uppercase">Stack</button>
                    </div>
                    <div class="relative w-64">
                        <input id="searchVehicle" onkeyup="filterDriverTable()" type="text" placeholder="Quick Search Vehicle..." class="w-full pl-5 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-blue-500">
                        <button onclick="clearSearchInput('searchVehicle')" class="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"><i class="fas fa-times"></i></button>
                    </div>
                </div>
            </div>

            <!-- Filter Analytics Summary Bar (Directly Inline!) -->
            <div id="tax-summary-bar" class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div onclick="setTaxStatusFilter('ALL'); renderDriverRequests();" class="card p-4 border cursor-pointer transition-all ${taxStatusFilter === 'ALL' ? 'bg-blue-100/90 border-blue-600 shadow-md ring-2 ring-blue-500' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black ${taxStatusFilter === 'ALL' ? 'text-blue-800' : 'text-slate-400'} uppercase tracking-widest">FILTERED TOTAL</p>
                        ${taxStatusFilter === 'ALL' ? `<i class="fas fa-circle-check text-blue-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-slate-800">${totalCount}</p>
                </div>
                <div onclick="setTaxStatusFilter('PENDING'); renderDriverRequests();" class="card p-4 border cursor-pointer transition-all ${taxStatusFilter === 'PENDING' ? 'bg-amber-100 border-amber-600 shadow-md ring-2 ring-amber-500' : 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-amber-800 uppercase tracking-widest">PENDING</p>
                        ${taxStatusFilter === 'PENDING' ? `<i class="fas fa-circle-check text-amber-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-amber-800">${pendingCount}</p>
                </div>
                <div onclick="setTaxStatusFilter('SUCCESS'); renderDriverRequests();" class="card p-4 border cursor-pointer transition-all ${taxStatusFilter === 'SUCCESS' ? 'bg-emerald-100 border-emerald-600 shadow-md ring-2 ring-emerald-500' : 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-emerald-800 uppercase tracking-widest">SUCCESS</p>
                        ${taxStatusFilter === 'SUCCESS' ? `<i class="fas fa-circle-check text-emerald-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-emerald-800">${successCount}</p>
                </div>
                <div onclick="setTaxStatusFilter('FAILED'); renderDriverRequests();" class="card p-4 border cursor-pointer transition-all ${taxStatusFilter === 'FAILED' ? 'bg-rose-100 border-rose-600 shadow-md ring-2 ring-rose-500' : 'bg-rose-50/60 border-rose-200 hover:bg-rose-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-rose-800 uppercase tracking-widest">FAILED</p>
                        ${taxStatusFilter === 'FAILED' ? `<i class="fas fa-circle-check text-rose-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-rose-800">${failedCount}</p>
                </div>
                <div class="card p-4 bg-blue-50/60 border border-blue-200 col-span-2 md:col-span-1">
                    <p class="text-[9px] font-black text-blue-700 uppercase tracking-widest">FILTERED REVENUE</p>
                    <p class="text-xl font-black text-blue-700">₹${totalRev.toLocaleString()}</p>
                </div>
            </div>

            <div class="card overflow-hidden">
                <div class="overflow-x-auto">
                    <table class="w-full text-left border-collapse min-w-[1500px]">
                        <thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest">
                            <tr>
                                <th class="p-4 w-12 text-center">ID</th>
                                <th class="p-4 w-32">Vehicle No</th>
                                <th class="p-4 w-40">Visiting State</th>
                                <th class="p-4 w-32">Border</th>
                                <th class="p-4 w-16 text-center">Seats</th>
                                <th class="p-4 w-32 text-center">Duration</th>
                                <th class="p-4 w-56 text-center">Validity Range</th>
                                <th class="p-4 w-40 text-center">Request Time</th>
                                <th class="p-4 w-32 text-center">Whatsapp</th>
                                <th class="p-4 w-24 text-center">Total</th>
                                <th class="p-4 w-24 text-center">Status</th>
                                <th class="p-4 w-40 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody id="driver-rows" class="divide-y divide-slate-100"></tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    filterDriverTable();
}

function renderDriverRows(data) {
    const container = document.getElementById('driver-rows');
    if (!container) return;
    if (!data || data.length === 0) {
        container.innerHTML = `<tr><td colspan="12" class="p-10 text-center text-slate-400 font-bold">No tax requests found for the selected filter</td></tr>`;
        return;
    }
    container.innerHTML = data.map(r => {
        const created = formatDateTime(r.createdAt);
        const vNo = r.vehicleNumber || 'N/A';
        const vState = r.visitingState || 'N/A';
        const eBorder = r.entryBorder || 'N/A';
        const seats = r.seatCapacity || 0;
        const duration = r.taxDuration || 'N/A';

        let fromD = 'N/A';
        let toD = 'N/A';
        try { if (r.taxFromDate) fromD = new Date(r.taxFromDate).toLocaleDateString(); } catch(e){}
        try { if (r.taxToDate) toD = new Date(r.taxToDate).toLocaleDateString(); } catch(e){}

        const phone = r.whatsappNumber || 'N/A';
        const total = r.totalPayment || 0;
        const status = r.paymentStatus || 'PENDING';

        return `
        <tr class="hover:bg-blue-50/20 text-[11px] font-bold text-slate-600">
            <td class="p-4 text-center text-slate-300">#${r.id}</td>
            <td class="p-4"><span class="copyable font-black text-slate-800" onclick="copyText('${vNo}')">${vNo}</span></td>
            <td class="p-4 uppercase"><span class="copyable" onclick="copyText('${vState}')">${vState}</span></td>
            <td class="p-4 uppercase"><span class="copyable" onclick="copyText('${eBorder}')">${eBorder}</span></td>
            <td class="p-4 text-center font-black text-slate-400">${seats}S</td>
            <td class="p-4 text-center font-black text-slate-500 uppercase">${duration}</td>
            <td class="p-4">
                 <div class="flex flex-col text-[8px] uppercase tracking-tighter text-slate-300 font-black">
                    <div class="flex justify-between px-1 mb-0.5"><span>From</span> <span>To</span></div>
                    <div class="flex items-center justify-between bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 text-[10px] font-black text-slate-500">
                        <span class="copyable" onclick="copyText('${fromD}')">${fromD}</span>
                        <i class="fas fa-caret-right text-slate-200"></i>
                        <span class="copyable" onclick="copyText('${toD}')">${toD}</span>
                    </div>
                 </div>
            </td>
            <td class="p-4 text-center">
                <p class="text-slate-800 font-black">${created.date}</p>
                <p class="text-[9px] font-black text-slate-400 uppercase tracking-tighter">${created.time}</p>
            </td>
            <td class="p-4 text-center"><span class="copyable text-emerald-600 font-black bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-100" onclick="copyText('${phone}')"><i class="fab fa-whatsapp"></i> ${phone}</span></td>
            <td class="p-4 text-center font-black text-blue-600">₹${total}</td>
            <td class="p-4 text-center"><span class="status-pill ${getStatusStyle(status)}">${status}</span></td>
            <td class="p-4 text-right">
                <div class="flex justify-end space-x-1">
                    ${canEdit('driver_requests') ? `
                        <button onclick="openNotificationModal('${vNo}')" class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all shadow-sm"><i class="fas fa-paper-plane text-[10px]"></i></button>
                        <button onclick="openUploadModal(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-emerald-600 hover:text-white transition-all ${r.hasPdf ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : ''}"><i class="fas fa-file-arrow-up text-[11px]"></i></button>
                    ` : ''}
                    ${r.hasPdf ? `
                        <button onclick="downloadPDF(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 hover:bg-indigo-600 hover:text-white transition-all"><i class="fas fa-download text-[11px]"></i></button>
                        <button onclick="copyPDFLink(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center border border-pink-100 hover:bg-pink-600 hover:text-white transition-all"><i class="fas fa-link text-[11px]"></i></button>
                    ` : ''}
                    ${canEdit('driver_requests') ? `
                        <button onclick="deleteDriverRequest(${r.id})" class="w-8 h-8 rounded-xl bg-slate-100 text-rose-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all border border-rose-50"><i class="fas fa-trash-can text-[11px]"></i></button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `; }).join('');
}

async function renderInsuranceRequests() {
    const filters = getActiveFilters();
    filters.sort = sortMode;
    const response = await fetch(`${API_BASE}/requests/insurance?${new URLSearchParams(filters)}`);
    insuranceRequestsCache = (await response.json()) || [];

    const totalCount = insuranceRequestsCache.length;
    const pendingCount = insuranceRequestsCache.filter(r => (r.status || 'PENDING') === 'PENDING').length;
    const successCount = insuranceRequestsCache.filter(r => (r.status || 'PENDING') === 'SUCCESS').length;
    const failedCount = insuranceRequestsCache.filter(r => (r.status || 'PENDING') === 'FAILED').length;

    contentArea.innerHTML = `
        <div class="flex flex-col space-y-6">
            <!-- Filter Bar -->
            <div class="card p-6 bg-white flex flex-wrap items-center justify-between gap-4 border-l-4 border-emerald-600 shadow-md">
                <div class="flex flex-wrap items-center gap-2">
                    ${['today', 'yesterday', 'this_week', 'this_month', 'all'].map(p => `
                        <button onclick="setDateFilter('${p}')" class="filter-chip ${dateFilter === p ? 'active' : ''}">${p.replace('_', ' ').toUpperCase()}</button>
                    `).join('')}
                    <button onclick="openCustomDateModal()" class="filter-chip ${dateFilter === 'custom' ? 'active' : ''}">
                        <i class="fas fa-calendar-days mr-1"></i> CUSTOM DATE ${customFromDate ? '✓' : ''}
                    </button>
                    <button onclick="clearAllFilters()" class="filter-chip bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-600 hover:text-white transition-all">
                        <i class="fas fa-broom mr-1"></i> CLEAR FILTERS
                    </button>
                </div>
                <div class="flex items-center space-x-3">
                    <div class="flex bg-slate-100 p-1 rounded-xl">
                        <button onclick="setSortMode('queue')" class="px-5 py-1.5 rounded-lg text-[10px] font-black transition-all ${sortMode === 'queue' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500'} uppercase">Queue</button>
                        <button onclick="setSortMode('stack')" class="px-5 py-1.5 rounded-lg text-[10px] font-black transition-all ${sortMode === 'stack' ? 'bg-white text-emerald-600 shadow-sm' : 'text-slate-500'} uppercase">Stack</button>
                    </div>
                    <div class="relative w-64">
                        <input id="searchIns" onkeyup="filterInsTable()" type="text" placeholder="Quick Search Vehicle..." class="w-full pl-5 pr-8 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500">
                        <button onclick="clearSearchInput('searchIns')" class="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 text-xs"><i class="fas fa-times"></i></button>
                    </div>
                </div>
            </div>

            <!-- Filter Analytics Summary Bar (Always Inline!) -->
            <div id="ins-summary-bar" class="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div onclick="setInsStatusFilter('ALL'); renderInsuranceRequests();" class="card p-4 border cursor-pointer transition-all ${insStatusFilter === 'ALL' ? 'bg-emerald-100/90 border-emerald-600 shadow-md ring-2 ring-emerald-500' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black ${insStatusFilter === 'ALL' ? 'text-emerald-800' : 'text-slate-400'} uppercase tracking-widest">FILTERED TOTAL</p>
                        ${insStatusFilter === 'ALL' ? `<i class="fas fa-circle-check text-emerald-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-slate-800">${totalCount}</p>
                </div>
                <div onclick="setInsStatusFilter('PENDING'); renderInsuranceRequests();" class="card p-4 border cursor-pointer transition-all ${insStatusFilter === 'PENDING' ? 'bg-amber-100 border-amber-600 shadow-md ring-2 ring-amber-500' : 'bg-amber-50/60 border-amber-200 hover:bg-amber-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-amber-800 uppercase tracking-widest">PENDING</p>
                        ${insStatusFilter === 'PENDING' ? `<i class="fas fa-circle-check text-amber-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-amber-800">${pendingCount}</p>
                </div>
                <div onclick="setInsStatusFilter('SUCCESS'); renderInsuranceRequests();" class="card p-4 border cursor-pointer transition-all ${insStatusFilter === 'SUCCESS' ? 'bg-emerald-100 border-emerald-600 shadow-md ring-2 ring-emerald-500' : 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-emerald-800 uppercase tracking-widest">SUCCESS</p>
                        ${insStatusFilter === 'SUCCESS' ? `<i class="fas fa-circle-check text-emerald-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-emerald-800">${successCount}</p>
                </div>
                <div onclick="setInsStatusFilter('FAILED'); renderInsuranceRequests();" class="card p-4 border cursor-pointer transition-all ${insStatusFilter === 'FAILED' ? 'bg-rose-100 border-rose-600 shadow-md ring-2 ring-rose-500' : 'bg-rose-50/60 border-rose-200 hover:bg-rose-100/50'}">
                    <div class="flex justify-between items-center mb-1">
                        <p class="text-[9px] font-black text-rose-800 uppercase tracking-widest">FAILED</p>
                        ${insStatusFilter === 'FAILED' ? `<i class="fas fa-circle-check text-rose-600 text-sm"></i>` : ''}
                    </div>
                    <p class="text-xl font-black text-rose-800">${failedCount}</p>
                </div>
                <div class="card p-4 bg-emerald-50/60 border border-emerald-200 col-span-2 md:col-span-1">
                    <p class="text-[9px] font-black text-emerald-700 uppercase tracking-widest">FILTERED REVENUE</p>
                    <p class="text-xl font-black text-emerald-700">₹0</p>
                </div>
            </div>

            <div class="card overflow-hidden">
                <table class="w-full text-left border-collapse">
                    <thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        <tr>
                            <th class="p-6 w-16 text-center">ID</th>
                            <th class="p-6">Vehicle No</th>
                            <th class="p-6">Contact Info</th>
                            <th class="p-6 text-center">Request Time</th>
                            <th class="p-6 text-center">Status</th>
                            <th class="p-6 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody id="ins-rows" class="divide-y divide-slate-100"></tbody>
                </table>
            </div>
        </div>
    `;
    filterInsTable();
}

function renderInsRows(data) {
    const container = document.getElementById('ins-rows');
    if (!container) return;
    if (!data || data.length === 0) {
        container.innerHTML = `<tr><td colspan="6" class="p-10 text-center text-slate-400 font-bold">No insurance requests found for the selected filter</td></tr>`;
        return;
    }
    container.innerHTML = data.map(r => {
        const created = formatDateTime(r.createdAt);
        const st = r.status || 'PENDING';
        const vNo = r.vehicleNumber || 'N/A';
        const phone = r.whatsappNumber || 'N/A';
        return `
        <tr class="hover:bg-emerald-50/20 font-bold text-slate-600 text-xs">
            <td class="p-6 text-center text-slate-300">#${r.id}</td>
            <td class="p-6"><span class="copyable font-black text-slate-800 text-sm" onclick="copyText('${vNo}')">${vNo}</span></td>
            <td class="p-6"><span class="copyable text-emerald-600 font-black bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100" onclick="copyText('${phone}')"><i class="fab fa-whatsapp"></i> ${phone}</span></td>
            <td class="p-6 text-center">
                <p class="text-slate-700 font-black">${created.date}</p>
                <p class="text-[9px] font-black text-slate-400 uppercase tracking-tighter">${created.time}</p>
            </td>
            <td class="p-6 text-center"><span class="status-pill ${getStatusStyle(st)}">${st}</span></td>
            <td class="p-6 text-right">
                <div class="flex justify-end space-x-1">
                    ${canEdit('insurance_requests') ? `
                        <button onclick="openNotificationModal('${vNo}')" class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all shadow-sm"><i class="fas fa-paper-plane text-[10px]"></i></button>
                        <button onclick="openUploadModal(${r.id}, 'ins')" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center hover:bg-emerald-600 hover:text-white transition-all ${r.hasPdf ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : ''}"><i class="fas fa-file-upload text-[11px]"></i></button>
                    ` : ''}
                    ${r.hasPdf ? `
                        <button onclick="downloadPDF(${r.id}, 'ins')" class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 hover:bg-indigo-600 hover:text-white transition-all"><i class="fas fa-download text-[11px]"></i></button>
                    ` : ''}
                    ${canEdit('insurance_requests') ? `
                        <button onclick="deleteInsuranceRequest(${r.id})" class="w-8 h-8 rounded-xl bg-slate-100 text-rose-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all border border-rose-50"><i class="fas fa-trash text-[11px]"></i></button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `; }).join('');
}

async function renderNotificationSettings() {
    let presets = [];
    try {
        const res = await fetch(`${API_BASE}/notifications/presets`);
        presets = await res.json();
        notificationPresets = presets;
    } catch (e) {
        presets = notificationPresets || [];
    }

    contentArea.innerHTML = `
        <div class="space-y-8">
            <!-- Broadcast Notification Card -->
            <div class="card p-8 border-l-8 border-purple-600 shadow-xl">
                <h3 class="font-black text-sm uppercase text-slate-800 tracking-wider mb-6 flex items-center space-x-2">
                    <i class="fas fa-bullhorn text-purple-600"></i> <span>Broadcast Push Notification (ALL App Devices)</span>
                </h3>
                <div class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Broadcast Title</label>
                            <input id="broadcastTitle" type="text" placeholder="🎉 Important Announcement" class="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-xs text-slate-800 outline-none">
                        </div>
                        <div>
                            <label class="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Image URL (Optional)</label>
                            <input id="broadcastImage" type="text" placeholder="https://..." class="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-xs text-slate-800 outline-none">
                        </div>
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-500 uppercase tracking-widest block mb-1">Message Body</label>
                        <textarea id="broadcastMsg" rows="3" placeholder="Type your broadcast notification message for all mobile app drivers..." class="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-xs text-slate-800 resize-none outline-none"></textarea>
                    </div>
                    <div class="flex justify-end pt-2">
                        <button onclick="sendBroadcastNotification()" class="bg-purple-600 text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl hover:bg-purple-700 transition-all">
                            <i class="fas fa-paper-plane mr-2"></i> Broadcast To ALL Users
                        </button>
                    </div>
                </div>
            </div>

            <!-- Push Templates Management Card -->
            <div class="card p-8 border-l-8 border-blue-600 shadow-xl">
                <div class="flex justify-between items-center mb-8 border-b pb-6">
                    <div>
                        <h3 class="font-black text-slate-800 uppercase text-xs tracking-widest flex items-center space-x-2">
                            <i class="fas fa-bookmark text-blue-600"></i> <span>Push Notification Presets</span>
                        </h3>
                        <p class="text-[10px] text-slate-400 font-bold mt-1">Reusable templates for quick push notifications</p>
                    </div>
                    <button onclick="openAddPresetModal()" class="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl hover:bg-blue-700 transition-all">
                        <i class="fas fa-plus mr-1"></i> New Template
                    </button>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    ${!presets || presets.length === 0 ? `<div class="col-span-3 text-center py-16 bg-slate-50 rounded-3xl border border-slate-200"><i class="fas fa-bell-slash text-slate-300 text-3xl mb-3 block"></i><p class="text-slate-500 font-bold text-xs">No notification presets created yet.</p><button onclick="openAddPresetModal()" class="mt-4 bg-blue-600 text-white px-6 py-2.5 rounded-xl text-[10px] font-black uppercase">Create First Template</button></div>` : presets.map(p => `
                        <div class="p-6 bg-slate-50 rounded-3xl border border-slate-200 relative group hover:bg-white hover:shadow-xl transition-all">
                            ${p.isDefault ? `<span class="absolute -top-2 -right-2 bg-emerald-500 text-white text-[8px] font-black px-3 py-1 rounded-full shadow-lg border-2 border-white">DEFAULT</span>` : ''}
                            <p class="text-[10px] font-black text-blue-600 uppercase mb-2 tracking-widest">${p.title}</p>
                            <p class="text-xs font-bold text-slate-700 line-clamp-3 mb-6">${p.message}</p>
                            ${p.imageUrl ? `<img src="${p.imageUrl}" class="w-full h-32 object-cover rounded-xl mb-6 border border-slate-100">` : ''}
                            <div class="flex justify-end space-x-2 pt-2 border-t border-slate-200">
                                <button onclick='openEditPresetModal(${JSON.stringify(p)})' class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all"><i class="fas fa-pen text-[9px]"></i></button>
                                <button onclick="deletePreset(${p.id})" class="w-8 h-8 rounded-xl bg-rose-50 text-red-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all"><i class="fas fa-trash text-[9px]"></i></button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
}

function openAddPresetModal() {
    showModal(`
        <div class="p-10">
            <h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter text-slate-800">New Notification Template</h3>
            <div class="space-y-6">
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Title</label><input id="presetTitle" type="text" placeholder="e.g. Tax Receipt Ready" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-black text-xs"></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Message Body</label><textarea id="presetMsg" rows="3" placeholder="Your tax receipt for vehicle has been issued." class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs resize-none"></textarea></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Image URL (Optional)</label><input id="presetImage" type="text" placeholder="https://..." class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs"></div>
                <div class="flex items-center space-x-2"><input id="presetDefault" type="checkbox" class="w-4 h-4 text-blue-600 rounded"><label for="presetDefault" class="text-xs font-bold text-slate-600">Set as Default Template</label></div>
                <div class="flex justify-end pt-4"><button onclick="savePreset(0)" class="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl">Save Template</button></div>
            </div>
        </div>
    `);
}

function openEditPresetModal(p) {
    showModal(`
        <div class="p-10">
            <h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter text-slate-800">Edit Template: ${p.title}</h3>
            <div class="space-y-6">
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Title</label><input id="presetTitle" type="text" value="${p.title}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-black text-xs"></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Message Body</label><textarea id="presetMsg" rows="3" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs resize-none">${p.message}</textarea></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Image URL</label><input id="presetImage" type="text" value="${p.imageUrl || ''}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs"></div>
                <div class="flex items-center space-x-2"><input id="presetDefault" type="checkbox" ${p.isDefault ? 'checked' : ''} class="w-4 h-4 text-blue-600 rounded"><label for="presetDefault" class="text-xs font-bold text-slate-600">Set as Default Template</label></div>
                <div class="flex justify-end pt-4"><button onclick="savePreset(${p.id})" class="bg-blue-600 text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl">Update Template</button></div>
            </div>
        </div>
    `);
}

async function savePreset(id) {
    const data = {
        title: document.getElementById('presetTitle').value,
        message: document.getElementById('presetMsg').value,
        imageUrl: document.getElementById('presetImage').value,
        isDefault: document.getElementById('presetDefault').checked
    };
    const method = id === 0 ? 'POST' : 'PUT';
    const url = id === 0 ? `${API_BASE}/notifications/presets` : `${API_BASE}/notifications/presets/${id}`;
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (res.ok) {
        closeModal();
        renderNotificationSettings();
        showToast('SUCCESS', 'Notification template saved', 'success');
    } else {
        showToast('FAILED', 'Could not save template', 'error');
    }
}

async function deletePreset(id) {
    if (!confirm('Delete this notification template?')) return;
    await fetch(`${API_BASE}/notifications/presets/${id}`, { method: 'DELETE' });
    renderNotificationSettings();
    showToast('DELETED', 'Template removed', 'success');
}

async function sendBroadcastNotification() {
    const title = document.getElementById('broadcastTitle').value;
    const message = document.getElementById('broadcastMsg').value;
    const imageUrl = document.getElementById('broadcastImage').value;
    if (!title || !message) {
        showToast('ERROR', 'Title and Message are required for broadcast', 'error');
        return;
    }
    const data = { recipientId: 'ALL', title, message, imageUrl };
    const res = await fetch(`${API_BASE}/notifications/send`, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });
    if (res.ok) {
        showToast('BROADCAST SENT', 'Push notification dispatched to ALL registered app devices', 'success');
        document.getElementById('broadcastTitle').value = '';
        document.getElementById('broadcastMsg').value = '';
    } else {
        showToast('FAILED', 'Could not send broadcast', 'error');
    }
}

function openNotificationModal(recipient) {
    const def = notificationPresets.find(p => p.isDefault) || { title: '', message: '', imageUrl: '' };
    showModal(`
        <div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter">PUSH NOTIF: ${recipient}</h3>
            <div class="space-y-6">
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1 tracking-widest">Select Template</label><select onchange="applyPreset(this.value)" class="w-full px-5 py-3 border rounded-2xl font-black text-xs uppercase outline-none"><option value="">MANUAL BROADCAST</option>${notificationPresets.map(p => `<option value="${p.id}">${p.title}</option>`).join('')}</select></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Title</label><input id="notifTitle" type="text" value="${def.title}" class="w-full px-5 py-3 bg-slate-50 border rounded-2xl font-black text-sm"></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Message</label><textarea id="notifMsg" rows="3" class="w-full px-5 py-3 bg-slate-50 border rounded-2xl font-black text-sm resize-none">${def.message}</textarea></div>
                <div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Image URL</label><input id="notifImage" type="text" value="${def.imageUrl}" class="w-full px-5 py-3 bg-slate-50 border rounded-2xl font-bold text-xs"></div>
                <div class="flex justify-end pt-6"><button onclick="sendPush('${recipient}')" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest shadow-2xl">Broadcast now</button></div>
            </div>
        </div>
    `);
}

function applyPreset(id) {
    const p = notificationPresets.find(x => x.id == id); if (!p) return;
    document.getElementById('notifTitle').value = p.title;
    document.getElementById('notifMsg').value = p.message;
    document.getElementById('notifImage').value = p.imageUrl;
}

async function sendPush(recipient) {
    const data = { recipientId: recipient, title: document.getElementById('notifTitle').value, message: document.getElementById('notifMsg').value, imageUrl: document.getElementById('notifImage').value };
    await fetch(`${API_BASE}/notifications/send`, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });
    closeModal(); showToast('DISPATCHED', 'Cloud node received push for ' + recipient, 'success');
}

// --- Master Data (States, Borders, Capacity) ---

async function renderStates() {
    const res = await fetch(`${API_BASE}/states`);
    statesCache = await res.json();
    contentArea.innerHTML = `
        <div class="card p-8"><div class="flex justify-between items-center mb-10 border-b pb-6"><h3 class="font-black text-slate-800 uppercase text-xs tracking-widest">Global Region Master</h3><button onclick="openAddStateModal()" class="bg-blue-600 text-white px-8 py-3 rounded-2xl font-black text-[10px] uppercase shadow-xl tracking-widest">New State</button></div>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
            ${statesCache.map(s => `
                <div class="p-6 bg-slate-50 rounded-3xl border group hover:bg-white hover:shadow-xl transition-all duration-300">
                    <div class="flex justify-between items-start mb-4 text-[9px] font-black text-slate-300">ORDER ${s.DisplayOrder} <div class="flex space-x-1 opacity-0 group-hover:opacity-100 transition-opacity"><button onclick='openEditStateModal(${s.ID})' class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all"><i class="fas fa-pen"></i></button><button onclick="deleteState(${s.ID})" class="text-rose-500 hover:bg-rose-50 w-8 h-8 rounded-xl flex items-center justify-center border border-rose-50"><i class="fas fa-trash"></i></button></div></div>
                    <p class="text-sm font-black text-slate-800 uppercase tracking-tight">${s.StateName}</p>
                </div>
            `).join('')}
        </div></div>
    `;
}

function openAddStateModal() { showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter">Register New Region</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">State name</label><input id="modStateName" type="text" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Display Priority</label><input id="modStateOrder" type="number" value="1" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div class="flex justify-end pt-4"><button onclick="submitNewState()" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase shadow-2xl tracking-widest">Commit node</button></div></div></div>`); }
async function submitNewState() { const name = document.getElementById('modStateName').value.toUpperCase(); const ord = parseInt(document.getElementById('modStateOrder').value); const res = await fetch(`${API_BASE}/states`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stateName: name, displayOrder: ord }) }); if (res.ok) { closeModal(); renderStates(); showToast('SUCCESS', 'State committed', 'success'); } }
function openEditStateModal(id) {
    const s = statesCache.find(x => x.ID === id); if(!s) return;
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase">Modify State: ${s.StateName}</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Update name</label><input id="editStateName" type="text" value="${s.StateName}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Priority</label><input id="editStateOrder" type="number" value="${s.DisplayOrder}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div class="flex justify-end pt-4"><button onclick="updateState(${id})" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase">Commit Sync</button></div></div></div>`);
}
async function updateState(id) { const name = document.getElementById('editStateName').value.toUpperCase(); const ord = parseInt(document.getElementById('editStateOrder').value); await fetch(`${API_BASE}/states/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stateName: name, displayOrder: ord }) }); closeModal(); renderStates(); }

async function renderBorders() {
    if (statesCache.length === 0) { const res = await fetch(`${API_BASE}/states`); statesCache = await res.json(); }
    contentArea.innerHTML = `<div class="card p-8"><div class="flex items-center space-x-6 mb-10 border-b pb-6"><h3 class="font-black uppercase text-[10px] tracking-widest mr-4">Entry Master</h3><select id="stateSelect" onchange="loadStateBorders(this.value)" class="bg-slate-50 border px-6 py-3 rounded-2xl text-[10px] font-black uppercase outline-none focus:ring-4 focus:ring-blue-100"><option value="">SELECT TARGET STATE</option>${statesCache.map(s => `<option value="${s.ID}">${s.StateName}</option>`).join('')}</select><button onclick="openAddBorderModal()" class="bg-slate-900 text-white px-8 py-3 rounded-2xl font-black text-[10px] uppercase shadow-xl">New Border</button></div><div id="border-data-container" class="text-center text-slate-300 py-20 font-black text-[10px] tracking-widest uppercase italic">Select region above</div></div>`;
}

function openAddBorderModal() {
    const sId = document.getElementById('stateSelect').value; if(!sId) return showToast('ERROR', 'Region context required', 'error');
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter text-slate-800">New entry point registration</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Checkpost Label</label><input id="modBorderName" type="text" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none focus:ring-4 focus:ring-slate-100"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Display Priority</label><input id="modBorderOrder" type="number" value="0" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div class="flex justify-end pt-4"><button onclick="submitNewBorder(${sId})" class="bg-slate-900 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase shadow-2xl tracking-widest">Register Point</button></div></div></div>`);
}

async function loadStateBorders(id) {
    if (!id) return; const res = await fetch(`${API_BASE}/borders?stateId=${id}`); const data = await res.json();
    const container = document.getElementById('border-data-container'); container.className = "card overflow-hidden border-none";
    container.innerHTML = `<table class="w-full text-left"><thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest"><tr><th class="p-6 w-20 text-center">ORDER</th><th class="p-6">BORDER POINT NAME</th><th class="p-6 text-right">ACTIONS</th></tr></thead><tbody class="divide-y">${data.map(b => `<tr class="hover:bg-slate-50 font-bold text-xs"><td class="p-6 text-center text-slate-300">${b.DisplayOrder}</td><td class="p-6 uppercase text-slate-800 font-black">${b.BorderName}</td><td class="p-6 text-right"><div class="flex justify-end space-x-1"><button onclick='openEditBorderModal(${JSON.stringify(b)})' class="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all"><i class="fas fa-pen"></i></button><button onclick="deleteBorder(${b.ID})" class="text-rose-500 hover:bg-rose-50 w-7 h-7 rounded-lg transition-colors flex items-center justify-center border border-rose-50"><i class="fas fa-trash-can"></i></button></div></td></tr>`).join('')}</tbody></table>`;
}

function openEditBorderModal(b) {
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase text-slate-800 tracking-tighter">Edit Border: ${b.BorderName}</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Update Name</label><input id="editBorderName" type="text" value="${b.BorderName}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Priority</label><input id="editBorderOrder" type="number" value="${b.DisplayOrder}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div class="flex justify-end pt-4"><button onclick="updateBorder(${b.ID})" class="bg-slate-900 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest">Synchronize</button></div></div></div>`);
}

async function updateBorder(id) { const name = document.getElementById('editBorderName').value; const ord = parseInt(document.getElementById('editBorderOrder').value); const sId = document.getElementById('stateSelect').value; await fetch(`${API_BASE}/borders/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ borderName: name, displayOrder: ord, isActive: true }) }); closeModal(); loadStateBorders(sId); showToast('SUCCESS', 'Checkpost modified', 'success'); }

async function renderCapacity() {
    if (statesCache.length === 0) { const res = await fetch(`${API_BASE}/states`); statesCache = await res.json(); }
    contentArea.innerHTML = `<div class="card p-8"><div class="flex items-center space-x-6 mb-10 border-b pb-6"><h3 class="font-black uppercase text-[10px] tracking-widest mr-4 text-indigo-600">Seating levels</h3><select id="stateSelect" onchange="loadStateCapacities(this.value)" class="bg-slate-50 border px-6 py-3 rounded-2xl text-[10px] font-black uppercase outline-none focus:ring-4 focus:ring-indigo-100"><option value="">SELECT TARGET STATE</option>${statesCache.map(s => `<option value="${s.ID}">${s.StateName}</option>`).join('')}</select><button onclick="openAddCapacityModal()" class="bg-indigo-600 text-white px-8 py-3 rounded-2xl font-black text-[10px] uppercase shadow-xl shadow-indigo-100">Deploy Config</button></div><div id="capacity-data-container" class="text-center text-slate-300 py-20 font-black text-[10px] tracking-widest uppercase italic">Select region above</div></div>`;
}

function openAddCapacityModal() {
    const sId = document.getElementById('stateSelect').value; if(!sId) return showToast('ERROR', 'Select a state first', 'error');
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter">Deploy Seating Option</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1 tracking-widest">Label (e.g. 7 Seater)</label><input id="modCapName" type="text" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black text-slate-700 outline-none"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1 tracking-widest">Priority order</label><input id="modCapOrder" type="number" value="1" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div class="flex justify-end pt-4"><button onclick="submitNewCapacity(${sId})" class="bg-indigo-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest shadow-2xl">Commit Config</button></div></div></div>`);
}

async function loadStateCapacities(id) {
    if (!id) return; const res = await fetch(`${API_BASE}/capacities?stateId=${id}`); const data = await res.json();
    const container = document.getElementById('capacity-data-container'); container.className = "card overflow-hidden border-none";
    container.innerHTML = `<table class="w-full text-left"><thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest"><tr><th class="p-6 w-20 text-center">ORDER</th><th class="p-6">CONFIGURATION</th><th class="p-6 text-right">ACTIONS</th></tr></thead><tbody class="divide-y">${data.map(c => `<tr class="hover:bg-slate-50 font-bold text-xs"><td class="p-6 text-center text-slate-300">${c.DisplayOrder}</td><td class="p-6 uppercase text-slate-800 font-black">${c.SeatCapacityName}</td><td class="p-6 text-right"><div class="flex justify-end space-x-1"><button onclick='openEditCapacityModal(${JSON.stringify(c)})' class="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center hover:bg-indigo-600 hover:text-white transition-all"><i class="fas fa-pen"></i></button><button onclick="deleteCapacity(${c.ID})" class="text-rose-500 hover:bg-rose-50 w-7 h-7 rounded-lg flex items-center justify-center border border-rose-50"><i class="fas fa-trash-can"></i></button></div></td></tr>`).join('')}</tbody></table>`;
}

function openEditCapacityModal(c) {
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase text-indigo-600 tracking-tighter">Modify seating: ${c.SeatCapacityName}</h3><div class="space-y-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Label</label><input id="editCapName" type="text" value="${c.SeatCapacityName}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black text-slate-700 outline-none"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Priority</label><input id="editCapOrder" type="number" value="${c.DisplayOrder}" class="w-full px-6 py-4 bg-slate-50 border rounded-3xl font-black outline-none"></div><div class="flex justify-end pt-4"><button onclick="updateCapacity(${c.ID})" class="bg-indigo-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase">Commit Changes</button></div></div></div>`);
}
async function updateCapacity(id) { const name = document.getElementById('editCapName').value; const ord = parseInt(document.getElementById('editCapOrder').value); const sId = document.getElementById('stateSelect').value; await fetch(`${API_BASE}/capacities/${id}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seatCapacityName: name, displayOrder: ord, isActive: true }) }); closeModal(); loadStateCapacities(sId); showToast('SUCCESS', 'Master node updated', 'success'); }

// --- Pricing Engine & Tax Rates ---

async function renderTaxRates() {
    const res = await fetch(`${API_BASE}/states`); const states = await res.json();
    contentArea.innerHTML = `<div class="card p-8 border-l-8 border-blue-600"><div class="flex items-center space-x-4 mb-10 border-b pb-6"><h3 class="font-black uppercase text-[10px] mr-8 text-blue-600 tracking-widest">Dynamic Pricing Node</h3><select id="taxStateSelect" onchange="loadCapacitiesForTax(this.value)" class="bg-slate-50 border px-6 py-3 rounded-2xl text-[10px] font-black outline-none uppercase"><option value="">SELECT STATE</option>${states.map(s => `<option value="${s.ID}">${s.StateName}</option>`).join('')}</select><select id="taxCapSelect" onchange="loadTaxTable()" class="bg-slate-50 border px-6 py-3 rounded-2xl text-[10px] font-black outline-none uppercase"><option value="">Select Capacity</option></select><button id="btnAddPricing" onclick="openAddPricingRuleModal()" class="hidden bg-blue-600 text-white px-8 py-3 rounded-2xl font-black text-[10px] uppercase shadow-xl ml-auto">Add Pricing Rule</button></div><div id="tax-rates-container" class="py-20 text-center text-slate-300 font-black text-[10px] uppercase tracking-[0.3em] italic">Parameters required for engine</div></div>`;
}

async function loadCapacitiesForTax(id) {
    const res = await fetch(`${API_BASE}/capacities?stateId=${id}`); const data = await res.json();
    document.getElementById('taxCapSelect').innerHTML = '<option value="">SELECT CAPACITY</option>' + data.map(c => `<option value="${c.ID}">${c.SeatCapacityName}</option>`).join('');
    document.getElementById('btnAddPricing').classList.add('hidden');
}

async function loadTaxTable() {
    const sId = document.getElementById('taxStateSelect').value; const cId = document.getElementById('taxCapSelect').value;
    if (!sId || !cId) return;
    document.getElementById('btnAddPricing').classList.remove('hidden');
    const container = document.getElementById('tax-rates-container');
    const res = await fetch(`${API_BASE}/tax/rates?stateId=${sId}&capacityId=${cId}`);
    const rates = await res.json();
    container.className = "card overflow-hidden border-none";
    container.innerHTML = `<table class="w-full text-left"><thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest"><tr><th class="p-6 w-16 text-center">ORDER</th><th class="p-6">DURATION LABEL</th><th class="p-6 text-center">DAYS</th><th class="p-6">TOTAL RATE</th><th class="p-6 text-right">ACTION</th></tr></thead><tbody class="divide-y">${rates.map(r => `<tr class="hover:bg-slate-50 font-bold text-xs"><td class="p-6 text-center text-slate-300">${r.displayOrder}</td><td class="p-6 uppercase font-black text-slate-800">${r.durationName}</td><td class="p-6 text-center">${r.totalDays} Days</td><td class="p-6 font-black text-blue-600 uppercase">₹${r.totalPayment}</td><td class="p-6 text-right"><div class="flex justify-end space-x-1"><button onclick='openEditPricingModal(${JSON.stringify(r)})' class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all"><i class="fas fa-pen"></i></button><button onclick="deletePricingRule(${r.id})" class="w-8 h-8 rounded-xl bg-rose-50 text-red-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all"><i class="fas fa-trash-can"></i></button></div></td></tr>`).join('')}</tbody></table>`;
}

function openAddPricingRuleModal() {
    const sId = document.getElementById('taxStateSelect').value;
    const cId = document.getElementById('taxCapSelect').value;
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter">NEW PRICING RULE</h3><div class="space-y-6"><div class="grid grid-cols-2 gap-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Name</label><input id="ruleName" type="text" placeholder="e.g. 7 DAYS" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Days</label><input id="ruleDays" type="number" value="1" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div></div><div class="grid grid-cols-2 gap-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Total Payment (₹)</label><input id="rulePay" type="text" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Order</label><input id="ruleOrder" type="number" value="1" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div></div><div class="flex justify-end pt-6"><button onclick="savePricingRule(${sId}, ${cId}, 0)" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest shadow-2xl">Deploy rule</button></div></div></div>`);
}

function openEditPricingModal(r) {
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase">Update Rule: ${r.durationName}</h3><div class="space-y-6"><div class="grid grid-cols-2 gap-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Duration Label</label><input id="ruleName" type="text" value="${r.durationName}" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Days</label><input id="ruleDays" type="number" value="${r.totalDays}" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div></div><div class="grid grid-cols-2 gap-6"><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Payment (₹)</label><input id="rulePay" type="text" value="${r.totalPayment}" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div><div><label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Display Order</label><input id="ruleOrder" type="number" value="${r.displayOrder}" class="w-full px-5 py-4 bg-slate-50 border rounded-3xl font-bold"></div></div><div class="flex justify-end pt-6"><button onclick="savePricingRule(${r.stateId}, ${r.seatCapacityId}, ${r.id})" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest shadow-2xl">Sync Changes</button></div></div></div>`);
}

async function savePricingRule(sId, cId, id) {
    const data = { id, stateId: parseInt(sId), seatCapacityId: parseInt(cId), durationName: document.getElementById('ruleName').value.toUpperCase(), totalDays: parseInt(document.getElementById('ruleDays').value), totalPayment: document.getElementById('rulePay').value, displayOrder: parseInt(document.getElementById('ruleOrder').value), isActive: true };
    await fetch(`${API_BASE}/tax/rates`, { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } });
    closeModal(); loadTaxTable(); showToast('SYNCHRONIZED', 'Pricing engine updated', 'success');
}

async function deletePricingRule(id) {
    if (!confirm('DELETE PRICING RULE?')) return;
    await fetch(`${API_BASE}/tax/rates/${id}`, { method: 'DELETE' });
    loadTaxTable(); showToast('PURGED', 'Rule removed', 'success');
}

// --- Logic Helpers ---

function copyText(t) { navigator.clipboard.writeText(t).then(() => showToast('COPIED!', t, 'success')); }

// --- Global UI Components ---

function showToast(title, text, type = 'success') {
    const t = document.getElementById('toast'); document.getElementById('toast-title').innerText = title; document.getElementById('toast-text').innerText = text;
    const styles = { 'success': 'border-emerald-500 text-emerald-500', 'error': 'border-rose-500 text-rose-500', 'info': 'border-blue-500 text-blue-500' };
    document.getElementById('toast-body').className = `bg-white px-6 py-4 rounded-3xl shadow-2xl flex items-center space-x-4 border-l-8 ${styles[type] || styles.success}`;
    t.classList.remove('translate-x-80', 'opacity-0'); setTimeout(() => t.classList.add('translate-x-80', 'opacity-0'), 4000);
}

function showModal(html) { document.getElementById('modal-body').innerHTML = html; document.getElementById('modal-container').classList.remove('hidden'); document.getElementById('modal-container').classList.add('flex'); document.body.classList.add('overflow-hidden'); }
function closeModal() { document.getElementById('modal-container').classList.add('hidden'); document.getElementById('modal-container').classList.remove('flex'); document.body.classList.remove('overflow-hidden'); }


// --- Specific Node Operations ---

async function deleteDriverRequest(id) { if(confirm('Purge record?')) { await fetch(`${API_BASE}/requests/drivers/${id}`, { method: 'DELETE' }); renderDriverRequests(); } }
async function deleteInsuranceRequest(id) { if(confirm('Erase inquiry?')) { await fetch(`${API_BASE}/requests/insurance/${id}`, { method: 'DELETE' }); renderInsuranceRequests(); } }
async function deleteState(id) { if(confirm('ERASE STATE MASTER?')) { await fetch(`${API_BASE}/states/${id}`, { method: 'DELETE' }); renderStates(); } }
async function deleteBorder(id) { if(confirm('Purge point?')) { await fetch(`${API_BASE}/borders/${id}`, { method: 'DELETE' }); loadStateBorders(document.getElementById('stateSelect').value); } }
async function deleteCapacity(id) { if(confirm('Purge config?')) { await fetch(`${API_BASE}/capacities/${id}`, { method: 'DELETE' }); loadStateCapacities(document.getElementById('stateSelect').value); } }

async function submitNewBorder(sId) { const name = document.getElementById('modBorderName').value; const ord = parseInt(document.getElementById('modBorderOrder').value); await fetch(`${API_BASE}/borders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stateId: parseInt(sId), borderName: name, displayOrder: ord }) }); closeModal(); loadStateBorders(sId); }
async function submitNewCapacity(sId) { const name = document.getElementById('modCapName').value; const ord = parseInt(document.getElementById('modCapOrder').value); await fetch(`${API_BASE}/capacities`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stateId: parseInt(sId), seatCapacityName: name, displayOrder: ord }) }); closeModal(); loadStateCapacities(sId); }

// --- PDF Logic ---

let activeUploadId = null; let activeUploadType = '';
function openUploadModal(id, type) { activeUploadId = id; activeUploadType = type; document.getElementById('pdf-upload-input').click(); }
document.getElementById('pdf-upload-input').addEventListener('change', async function(e) {
    if (!e.target.files.length) return;
    const formData = new FormData(); formData.append('pdf', e.target.files[0]);
    const endpoint = activeUploadType === 'tax' ? `drivers/${activeUploadId}/upload-pdf` : `insurance/${activeUploadId}/upload-pdf`;
    showToast('UPLOADING', 'Linking document node...', 'info');
    try {
        const res = await fetch(`${API_BASE}/requests/${endpoint}`, { method: 'POST', body: formData });
        if (res.ok) { showToast('SUCCESS', 'Document encrypted', 'success'); showSection(currentSection); }
    } catch (e) { showToast('FAULT', e.message, 'error'); }
});

function downloadPDF(id, type) { const f = type === 'tax' ? `pdf_tax_${id}.pdf` : `pdf_ins_${id}.pdf`; window.open(`${API_BASE}/pdfs/${f}?t=${Date.now()}`, '_blank'); }
function copyPDFLink(id, type) { const f = type === 'tax' ? `pdf_tax_${id}.pdf` : `pdf_ins_${id}.pdf`; copyText(`${window.location.origin}${API_BASE}/pdfs/${f}`); }

async function viewRequestDetails(id) {
    const r = driverRequestsCache.find(x => x.id === id); if(!r) return;
    showModal(`<div class="p-10"><h3 class="text-xl font-black mb-8 border-b pb-4 uppercase tracking-tighter">Trace: TX-${r.id}</h3><div class="grid grid-cols-2 gap-4">${Object.entries(r).map(([k, v]) => `<div><p class="text-[9px] font-black text-slate-400 uppercase tracking-widest">${k}</p><p class="text-xs font-black text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100">${v}</p></div>`).join('')}</div></div>`);
}

async function renderAppSettings() {
    try {
        const res = await fetch(`${API_BASE}/settings`);
        const s = await res.json();

        contentArea.innerHTML = `
        <div class="space-y-8">
            <!-- App System Status -->
            <div class="card p-8 border-l-8 border-blue-600">
                <h3 class="font-black text-sm uppercase text-slate-800 tracking-wider mb-6 flex items-center space-x-2">
                    <i class="fas fa-sliders text-blue-600"></i> <span>Global App Status & Fees</span>
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">App Service Status</label>
                        <select id="cfgAppOnOff" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                            <option value="on" ${s.AppOnOffFunction === 'on' ? 'selected' : ''}>ONLINE (Service Active)</option>
                            <option value="off" ${s.AppOnOffFunction === 'off' ? 'selected' : ''}>OFFLINE (Maintenance Mode)</option>
                        </select>
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">App Charge Fee (₹)</label>
                        <input id="cfgAppCharge" type="text" value="${s.AppChargeFee || '20'}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Payment Fee (%)</label>
                        <input id="cfgGwFee" type="text" value="${s.PaymentGatewayFee || '2%'}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">GST (%)</label>
                        <input id="cfgGst" type="text" value="${s.GST || '18%'}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">App Version</label>
                        <input id="cfgVersion" type="text" value="${s.AppVersion || '1.0.0+1'}" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-2">Offline Reason</label>
                        <input id="cfgOffReason" type="text" value="${s.AppOffReason || ''}" placeholder="Maintenance in progress" class="w-full px-5 py-3.5 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                </div>
            </div>

            <!-- Firebase Admin SDK Service Account JSON Upload Card -->
            <div class="card p-8 border-l-8 ${s.HasFirebaseJson ? 'border-emerald-500' : 'border-amber-500'} shadow-xl">
                <div class="flex items-center justify-between mb-4 border-b pb-4">
                    <h3 class="font-black text-sm uppercase text-slate-800 tracking-wider flex items-center space-x-2">
                        <i class="fas fa-file-code ${s.HasFirebaseJson ? 'text-emerald-500' : 'text-amber-500'}"></i> <span>Firebase Admin SDK Service Account JSON</span>
                    </h3>
                    <span class="text-xs font-black uppercase tracking-wider px-3.5 py-1 rounded-full border ${s.HasFirebaseJson ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-amber-50 text-amber-600 border-amber-200'}">
                        ${s.HasFirebaseJson ? '🟢 STATUS: ACTIVE & CONNECTED' : '⚠️ STATUS: NOT UPLOADED'}
                    </span>
                </div>
                <p class="text-xs text-slate-500 font-bold mb-4">
                    Official Firebase HTTP v1 Push Notification Engine uses <code class="bg-slate-100 text-slate-800 px-2 py-0.5 rounded font-mono text-[11px]">service_account.json</code> file.
                </p>
                ${s.HasFirebaseJson ? `
                    <div class="mb-6 p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
                        <div class="flex items-center space-x-3">
                            <i class="fas fa-circle-check text-emerald-600 text-lg"></i>
                            <div>
                                <span class="text-xs font-black text-emerald-900 block uppercase tracking-wider">Active Service Account Credentials</span>
                                <span class="text-[11px] font-mono font-bold text-emerald-700">Path: ./service_account.json (Project: mycartaxapp)</span>
                            </div>
                        </div>
                        <span class="text-[10px] font-black text-emerald-700 uppercase tracking-widest bg-white px-3 py-1 rounded-lg border border-emerald-200">100% READY</span>
                    </div>
                ` : ''}
                <div class="flex items-center space-x-4 bg-slate-50 p-6 rounded-3xl border-2 border-dashed border-slate-200">
                    <div class="flex-1">
                        <label class="text-[10px] font-black text-slate-600 uppercase tracking-widest block mb-1">Select / Replace Firebase Service Account JSON File</label>
                        <input id="firebaseJsonFileInput" type="file" accept=".json" class="w-full text-xs font-bold text-slate-600 file:mr-4 file:py-2.5 file:px-6 file:rounded-2xl file:border-0 file:text-xs file:font-black file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 file:cursor-pointer">
                    </div>
                    <button onclick="uploadFirebaseJSON()" class="bg-indigo-600 text-white px-8 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl hover:bg-indigo-700 transition-all flex items-center space-x-2">
                        <i class="fas fa-cloud-arrow-up"></i> <span>Upload & Activate JSON</span>
                    </button>
                </div>
            </div>

            <!-- Payment Gateway Options Card -->
            <div class="card p-8 border-l-8 border-indigo-600">
                <h3 class="font-black text-sm uppercase text-slate-800 tracking-wider mb-6 flex items-center space-x-2">
                    <i class="fas fa-credit-card text-indigo-600"></i> <span>Payment Gateway Selector</span>
                </h3>
                <div class="space-y-6">
                    <div>
                        <label class="text-[11px] font-black text-indigo-600 uppercase tracking-widest block mb-2">Active Gateway for Mobile App</label>
                        <select id="cfgActiveGw" class="w-full px-6 py-4 bg-indigo-50/50 border border-indigo-200 rounded-3xl font-black text-sm text-slate-800">
                            <option value="razorpay" ${(s.ActivePaymentGateway || 'razorpay') === 'razorpay' ? 'selected' : ''}>1. Razorpay (Cards, Netbanking, UPI, Wallets)</option>
                            <option value="upi_intent" ${s.ActivePaymentGateway === 'upi_intent' ? 'selected' : ''}>2. Direct UPI Intent (PhonePe, Paytm, Google Pay Apps)</option>
                            <option value="hdfc_smartgateway" ${(s.ActivePaymentGateway === 'hdfc_smartgateway' || s.ActivePaymentGateway === 'hdfc_payment_link') ? 'selected' : ''}>3. HDFC Smart Gateway / Payment Links (HDFC Bank Official)</option>
                            <option value="phonepe" ${s.ActivePaymentGateway === 'phonepe' ? 'selected' : ''}>4. PhonePe Gateway</option>
                            <option value="paytm" ${s.ActivePaymentGateway === 'paytm' ? 'selected' : ''}>5. Paytm Gateway</option>
                            <option value="cashfree" ${s.ActivePaymentGateway === 'cashfree' ? 'selected' : ''}>6. Cashfree Payments</option>
                        </select>
                    </div>

                    <!-- Razorpay Fields with Environment Toggle & Separate Test/Live Inputs -->
                    <div id="gw-razorpay-fields" class="space-y-6 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <!-- Mode Selector Banner -->
                        <div class="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
                            <div>
                                <span class="text-[11px] font-black uppercase tracking-widest text-slate-700 block">Razorpay Environment Mode</span>
                                <span class="text-[10px] text-slate-500 font-bold">Select active mode for mobile app requests</span>
                            </div>
                            <div class="flex items-center space-x-3">
                                <span id="rzp-mode-label" class="text-xs font-black uppercase tracking-wider ${s.RazorpayMode === 'live' ? 'text-emerald-600' : 'text-amber-600'}">
                                    ${s.RazorpayMode === 'live' ? '🟢 LIVE PRODUCTION' : '🧪 TEST MODE'}
                                </span>
                                <label class="switch">
                                    <input type="checkbox" id="cfgRzpModeSwitch" ${s.RazorpayMode === 'live' ? 'checked' : ''} onchange="toggleRzpMode(this)">
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>

                        <!-- TEST ENVIRONMENT CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-amber-200 bg-amber-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-amber-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-flask"></i> <span>TEST ENVIRONMENT CREDENTIALS</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">Razorpay Test Key ID</label>
                                    <input id="cfgRzpTestKeyId" type="text" value="${s.RazorpayTestKeyID || 'rzp_test_5g2K418J9h4Fkl'}" placeholder="rzp_test_5g2K418J9h4Fkl" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">Razorpay Test Key Secret</label>
                                    <input id="cfgRzpTestKeySecret" type="password" value="${s.RazorpayTestKeySecret || ''}" placeholder="••••••••••••" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <!-- LIVE PRODUCTION CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-emerald-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-shield-check"></i> <span>LIVE PRODUCTION CREDENTIALS</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">Razorpay Live Key ID</label>
                                    <input id="cfgRzpLiveKeyId" type="text" value="${s.RazorpayLiveKeyID || 'rzp_live_UBHsscdXYSISp1'}" placeholder="rzp_live_UBHsscdXYSISp1" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">Razorpay Live Key Secret</label>
                                    <input id="cfgRzpLiveKeySecret" type="password" value="${s.RazorpayLiveKeySecret || ''}" placeholder="••••••••••••" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <input id="cfgRzpKeyId" type="hidden" value="${s.RazorpayKeyID || ''}">
                        <input id="cfgRzpKeySecret" type="hidden" value="${s.RazorpayKeySecret || ''}">
                    </div>

                    <!-- Direct UPI Intent Fields with Mode Toggle & Separate Test/Live Inputs -->
                    <div id="gw-upi-fields" class="space-y-6 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <!-- Mode Selector Banner -->
                        <div class="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
                            <div>
                                <span class="text-[11px] font-black uppercase tracking-widest text-slate-700 block">Direct UPI Environment Mode</span>
                                <span class="text-[10px] text-slate-500 font-bold">Select active VPA mode for mobile app requests</span>
                            </div>
                            <div class="flex items-center space-x-3">
                                <span id="upi-mode-label" class="text-xs font-black uppercase tracking-wider ${s.UPIMode === 'live' ? 'text-emerald-600' : 'text-amber-600'}">
                                    ${s.UPIMode === 'live' ? '🟢 LIVE PRODUCTION VPA' : '🧪 TEST VPA'}
                                </span>
                                <label class="switch">
                                    <input type="checkbox" id="cfgUpiModeSwitch" ${s.UPIMode === 'live' ? 'checked' : ''} onchange="toggleUpiMode(this)">
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>

                        <!-- TEST VPA CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-amber-200 bg-amber-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-amber-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-flask"></i> <span>TEST VPA CREDENTIALS</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">Test UPI VPA Address</label>
                                    <input id="cfgUpiTestVpa" type="text" value="${s.UPITestVpa || '9896386144@ybl'}" placeholder="9896386144@ybl" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">Test Payee Business Name</label>
                                    <input id="cfgUpiTestName" type="text" value="${s.UPITestName || 'PARVEJ GROUP TEST'}" placeholder="PARVEJ GROUP TEST" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <!-- LIVE VPA CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-emerald-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-shield-check"></i> <span>LIVE HDFC SMARTHUB PRODUCTION VPA</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">Live UPI VPA Address (HDFC SmartHub)</label>
                                    <input id="cfgUpiLiveVpa" type="text" value="${s.UPILiveVpa || 'parvejgroup.36990394@hdfcbank'}" placeholder="parvejgroup.36990394@hdfcbank" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">Live Payee Business Name</label>
                                    <input id="cfgUpiLiveName" type="text" value="${s.UPILiveName || 'PARVEJ GROUP'}" placeholder="PARVEJ GROUP" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <input id="cfgUpiVpa" type="hidden" value="${s.UPIVpa || ''}">
                        <input id="cfgUpiName" type="hidden" value="${s.UPIName || ''}">
                    </div>

                    <!-- HDFC Smart Gateway / Payment Links Fields -->
                    <div id="gw-hdfc-fields" class="space-y-6 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <!-- Mode Selector Banner -->
                        <div class="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
                            <div>
                                <span class="text-[11px] font-black uppercase tracking-widest text-slate-700 block">HDFC Smart Gateway Environment Mode</span>
                                <span class="text-[10px] text-slate-500 font-bold">Select active mode for HDFC Smart Gateway / Links</span>
                            </div>
                            <div class="flex items-center space-x-3">
                                <span id="hdfc-mode-label" class="text-xs font-black uppercase tracking-wider ${s.HDFCSmartGatewayMode === 'live' ? 'text-emerald-600' : 'text-amber-600'}">
                                    ${s.HDFCSmartGatewayMode === 'live' ? '🟢 LIVE PRODUCTION' : '🧪 TEST MODE'}
                                </span>
                                <label class="switch">
                                    <input type="checkbox" id="cfgHdfcModeSwitch" ${s.HDFCSmartGatewayMode === 'live' ? 'checked' : ''} onchange="toggleHdfcMode(this)">
                                    <span class="slider"></span>
                                </label>
                            </div>
                        </div>

                        <!-- TEST ENVIRONMENT CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-amber-200 bg-amber-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-amber-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-flask"></i> <span>TEST ENVIRONMENT CREDENTIALS (HDFC SANDBOX)</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">HDFC Test Merchant ID (MID)</label>
                                    <input id="cfgHdfcTestMerchantId" type="text" value="${s.HDFCTestMerchantID || 'hdfcmaster'}" placeholder="hdfcmaster" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">HDFC Test API Key / Secret</label>
                                    <input id="cfgHdfcTestApiKey" type="password" value="${s.HDFCTestApiKey || ''}" placeholder="••••••••••••" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div class="col-span-1 md:col-span-2">
                                    <label class="text-[10px] font-black text-amber-800 uppercase tracking-widest block mb-1">HDFC Test Payment Link Base URL</label>
                                    <input id="cfgHdfcTestLinkUrl" type="text" value="${s.HDFCTestPaymentLinkUrl || 'https://smartgateway.hdfcbank.com/session'}" placeholder="https://smartgateway.hdfcbank.com/session" class="w-full px-5 py-3 bg-white border border-amber-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <!-- LIVE PRODUCTION CREDENTIALS -->
                        <div class="p-5 rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 space-y-4">
                            <div class="flex items-center space-x-2 text-emerald-700 font-black text-xs uppercase tracking-wider">
                                <i class="fas fa-shield-check"></i> <span>LIVE PRODUCTION CREDENTIALS (HDFC BANK OFFICIAL)</span>
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">HDFC Live Merchant ID (MID)</label>
                                    <input id="cfgHdfcLiveMerchantId" type="text" value="${s.HDFCLiveMerchantID || '87658'}" placeholder="87658" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div>
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">HDFC Live API Key / Secret</label>
                                    <input id="cfgHdfcLiveApiKey" type="password" value="${s.HDFCLiveApiKey || ''}" placeholder="••••••••••••" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                                <div class="col-span-1 md:col-span-2">
                                    <label class="text-[10px] font-black text-emerald-800 uppercase tracking-widest block mb-1">HDFC Live Payment Link Base URL</label>
                                    <input id="cfgHdfcLiveLinkUrl" type="text" value="${s.HDFCLivePaymentLinkUrl || 'https://smartgateway.hdfcbank.com/session'}" placeholder="https://smartgateway.hdfcbank.com/session" class="w-full px-5 py-3 bg-white border border-emerald-200 rounded-2xl font-mono text-xs font-bold text-slate-800">
                                </div>
                            </div>
                        </div>

                        <input id="cfgHdfcMerchantId" type="hidden" value="${s.HDFCMerchantID || ''}">
                        <input id="cfgHdfcApiKey" type="hidden" value="${s.HDFCApiKey || ''}">
                        <input id="cfgHdfcLinkUrl" type="hidden" value="${s.HDFCPaymentLinkUrl || ''}">
                    </div>

                    <!-- PhonePe Gateway Fields -->
                    <div id="gw-phonepe-fields" class="space-y-4 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <div class="flex items-center space-x-2 text-purple-700 font-black text-xs uppercase tracking-wider">
                            <i class="fas fa-mobile-alt"></i> <span>PHONEPE GATEWAY CREDENTIALS</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label class="text-[10px] font-black text-slate-600 uppercase tracking-widest block mb-1">PhonePe Merchant ID</label>
                                <input id="cfgPhonePeMerchantId" type="text" value="${s.PhonePeMerchantID || ''}" placeholder="PGAT_MERCHANT_ID" class="w-full px-5 py-3.5 bg-white border rounded-2xl font-mono text-xs font-bold text-slate-800">
                            </div>
                        </div>
                    </div>

                    <!-- Paytm Gateway Fields -->
                    <div id="gw-paytm-fields" class="space-y-4 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <div class="flex items-center space-x-2 text-sky-700 font-black text-xs uppercase tracking-wider">
                            <i class="fas fa-wallet"></i> <span>PAYTM GATEWAY CREDENTIALS</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label class="text-[10px] font-black text-slate-600 uppercase tracking-widest block mb-1">Paytm Merchant ID</label>
                                <input id="cfgPaytmMerchantId" type="text" value="${s.PaytmMerchantID || ''}" placeholder="PAYTM_MID_xxxx" class="w-full px-5 py-3.5 bg-white border rounded-2xl font-mono text-xs font-bold text-slate-800">
                            </div>
                        </div>
                    </div>

                    <!-- Cashfree Fields -->
                    <div id="gw-cashfree-fields" class="space-y-4 bg-slate-50 p-6 rounded-3xl border border-slate-200">
                        <div class="flex items-center space-x-2 text-emerald-700 font-black text-xs uppercase tracking-wider">
                            <i class="fas fa-money-bill-wave"></i> <span>CASHFREE PAYMENTS CREDENTIALS</span>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label class="text-[10px] font-black text-slate-600 uppercase tracking-widest block mb-1">Cashfree App ID</label>
                                <input id="cfgCashfreeAppId" type="text" value="${s.CashfreeAppID || ''}" placeholder="CASHFREE_APP_ID" class="w-full px-5 py-3.5 bg-white border rounded-2xl font-mono text-xs font-bold text-slate-800">
                            </div>
                        </div>
                    </div>
                </div>

                <div class="flex justify-end pt-8">
                    <button onclick="saveAppSettings()" class="bg-blue-600 text-white px-12 py-5 rounded-3xl font-black text-[11px] uppercase tracking-widest shadow-2xl hover:bg-blue-700 transition-all">
                        <i class="fas fa-save mr-2"></i> Save System Config
                    </button>
                </div>
            </div>
        </div>`;
    } catch (e) {
        showToast('ERROR', e.message, 'error');
    }
}

function toggleRzpMode(switchEl) {
    const label = document.getElementById('rzp-mode-label');
    if (switchEl.checked) {
        if (label) {
            label.innerText = '🟢 LIVE PRODUCTION';
            label.className = 'text-xs font-black uppercase tracking-wider text-emerald-600';
        }
        showToast('LIVE MODE SELECTED', 'Active mode set to LIVE PRODUCTION. Click Save System Config!', 'success');
    } else {
        if (label) {
            label.innerText = '🧪 TEST MODE';
            label.className = 'text-xs font-black uppercase tracking-wider text-amber-600';
        }
        showToast('TEST MODE SELECTED', 'Active mode set to TEST MODE. Click Save System Config!', 'info');
    }
}

function toggleUpiMode(switchEl) {
    const label = document.getElementById('upi-mode-label');
    if (switchEl.checked) {
        if (label) {
            label.innerText = '🟢 LIVE PRODUCTION VPA';
            label.className = 'text-xs font-black uppercase tracking-wider text-emerald-600';
        }
        showToast('LIVE VPA SELECTED', 'Active VPA set to HDFC SmartHub Live VPA. Click Save System Config!', 'success');
    } else {
        if (label) {
            label.innerText = '🧪 TEST VPA';
            label.className = 'text-xs font-black uppercase tracking-wider text-amber-600';
        }
        showToast('TEST VPA SELECTED', 'Active VPA set to TEST VPA. Click Save System Config!', 'info');
    }
}

function toggleHdfcMode(switchEl) {
    const label = document.getElementById('hdfc-mode-label');
    if (switchEl.checked) {
        if (label) {
            label.innerText = '🟢 LIVE PRODUCTION';
            label.className = 'text-xs font-black uppercase tracking-wider text-emerald-600';
        }
        showToast('HDFC LIVE MODE SELECTED', 'Active mode set to LIVE HDFC Smart Gateway. Click Save System Config!', 'success');
    } else {
        if (label) {
            label.innerText = '🧪 TEST MODE';
            label.className = 'text-xs font-black uppercase tracking-wider text-amber-600';
        }
        showToast('HDFC TEST MODE SELECTED', 'Active mode set to TEST HDFC Smart Gateway. Click Save System Config!', 'info');
    }
}

async function saveAppSettings() {
    const isLive = document.getElementById('cfgRzpModeSwitch') ? document.getElementById('cfgRzpModeSwitch').checked : false;
    const mode = isLive ? 'live' : 'test';
    const testKey = document.getElementById('cfgRzpTestKeyId') ? document.getElementById('cfgRzpTestKeyId').value : '';
    const testSecret = document.getElementById('cfgRzpTestKeySecret') ? document.getElementById('cfgRzpTestKeySecret').value : '';
    const liveKey = document.getElementById('cfgRzpLiveKeyId') ? document.getElementById('cfgRzpLiveKeyId').value : '';
    const liveSecret = document.getElementById('cfgRzpLiveKeySecret') ? document.getElementById('cfgRzpLiveKeySecret').value : '';

    const isUpiLive = document.getElementById('cfgUpiModeSwitch') ? document.getElementById('cfgUpiModeSwitch').checked : false;
    const upiMode = isUpiLive ? 'live' : 'test';
    const upiTestVpa = document.getElementById('cfgUpiTestVpa') ? document.getElementById('cfgUpiTestVpa').value : '';
    const upiTestName = document.getElementById('cfgUpiTestName') ? document.getElementById('cfgUpiTestName').value : '';
    const upiLiveVpa = document.getElementById('cfgUpiLiveVpa') ? document.getElementById('cfgUpiLiveVpa').value : '';
    const upiLiveName = document.getElementById('cfgUpiLiveName') ? document.getElementById('cfgUpiLiveName').value : '';

    const isHdfcLive = document.getElementById('cfgHdfcModeSwitch') ? document.getElementById('cfgHdfcModeSwitch').checked : false;
    const hdfcMode = isHdfcLive ? 'live' : 'test';
    const hdfcTestMid = document.getElementById('cfgHdfcTestMerchantId') ? document.getElementById('cfgHdfcTestMerchantId').value : '';
    const hdfcTestKey = document.getElementById('cfgHdfcTestApiKey') ? document.getElementById('cfgHdfcTestApiKey').value : '';
    const hdfcTestUrl = document.getElementById('cfgHdfcTestLinkUrl') ? document.getElementById('cfgHdfcTestLinkUrl').value : '';
    const hdfcLiveMid = document.getElementById('cfgHdfcLiveMerchantId') ? document.getElementById('cfgHdfcLiveMerchantId').value : '';
    const hdfcLiveKey = document.getElementById('cfgHdfcLiveApiKey') ? document.getElementById('cfgHdfcLiveApiKey').value : '';
    const hdfcLiveUrl = document.getElementById('cfgHdfcLiveLinkUrl') ? document.getElementById('cfgHdfcLiveLinkUrl').value : '';

    const body = {
        appVersion: document.getElementById('cfgVersion').value,
        appChargeFee: document.getElementById('cfgAppCharge').value,
        paymentGatewayFee: document.getElementById('cfgGwFee').value,
        gst: document.getElementById('cfgGst').value,
        appOnOffFunction: document.getElementById('cfgAppOnOff').value,
        appOffReason: document.getElementById('cfgOffReason').value,
        activePaymentGateway: document.getElementById('cfgActiveGw').value,
        razorpayMode: mode,
        razorpayTestKeyId: testKey,
        razorpayTestKeySecret: testSecret,
        razorpayLiveKeyId: liveKey,
        razorpayLiveKeySecret: liveSecret,
        razorpayKeyId: mode === 'live' ? liveKey : testKey,
        razorpayKeySecret: mode === 'live' ? liveSecret : testSecret,
        upiMode: upiMode,
        upiTestVpa: upiTestVpa,
        upiTestName: upiTestName,
        upiLiveVpa: upiLiveVpa,
        upiLiveName: upiLiveName,
        upiVpa: upiMode === 'live' ? upiLiveVpa : upiTestVpa,
        upiName: upiMode === 'live' ? upiLiveName : upiTestName,
        hdfcSmartGatewayMode: hdfcMode,
        hdfcTestMerchantId: hdfcTestMid,
        hdfcTestApiKey: hdfcTestKey,
        hdfcTestPaymentLinkUrl: hdfcTestUrl,
        hdfcLiveMerchantId: hdfcLiveMid,
        hdfcLiveApiKey: hdfcLiveKey,
        hdfcLivePaymentLinkUrl: hdfcLiveUrl,
        hdfcMerchantId: hdfcMode === 'live' ? hdfcLiveMid : hdfcTestMid,
        hdfcApiKey: hdfcMode === 'live' ? hdfcLiveKey : hdfcTestKey,
        hdfcPaymentLinkUrl: hdfcMode === 'live' ? hdfcLiveUrl : hdfcTestUrl,
        phonepeMerchantId: document.getElementById('cfgPhonePeMerchantId') ? document.getElementById('cfgPhonePeMerchantId').value : '',
        paytmMerchantId: document.getElementById('cfgPaytmMerchantId') ? document.getElementById('cfgPaytmMerchantId').value : '',
        cashfreeAppId: document.getElementById('cfgCashfreeAppId') ? document.getElementById('cfgCashfreeAppId').value : '',
        firebaseServerKey: document.getElementById('cfgFirebaseKey') ? document.getElementById('cfgFirebaseKey').value : ''
    };

    try {
        const res = await fetch(`${API_BASE}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (res.ok) {
            showToast('SUCCESS', `System configuration updated! Active Mode: ${mode.toUpperCase()}`, 'success');
        } else {
            showToast('FAILED', 'Could not update settings', 'error');
        }
    } catch (e) {
        showToast('ERROR', e.message, 'error');
    }
}

async function uploadFirebaseJSON() {
    const fileInput = document.getElementById('firebaseJsonFileInput');
    if (!fileInput || !fileInput.files.length) {
        showToast('ERROR', 'Please select your Firebase service_account.json file first', 'error');
        return;
    }
    const formData = new FormData();
    formData.append('jsonFile', fileInput.files[0]);

    showToast('UPLOADING', 'Activating Firebase HTTP v1 Push Engine...', 'info');
    try {
        const res = await fetch(`${API_BASE}/settings/upload-firebase-json`, {
            method: 'POST',
            body: formData
        });
        if (res.ok) {
            showToast('SUCCESS', 'Firebase Admin SDK JSON uploaded & Push Engine Active!', 'success');
        } else {
            showToast('FAILED', 'Could not upload Firebase JSON', 'error');
        }
    } catch (e) {
        showToast('ERROR', e.message, 'error');
    }
}

// ======================================================
// SECURITY, LOGOUT, CHANGE PASSWORD, EMPLOYEES & AUDIT
// ======================================================

async function logoutAdmin() {
    if (refreshInterval) clearInterval(refreshInterval);
    try {
        await fetch(`${API_BASE}/auth/logout`, { method: 'POST' });
    } catch (_) {}
    currentUser = null;
    if (typeof window.authCancelToLogin === 'function') {
        window.authCancelToLogin();
    } else {
        window.location.reload();
    }
}

function openChangeOwnPasswordModal() {
    showModal(`
        <div class="p-10">
            <h3 class="text-xl font-black mb-6 border-b pb-4 uppercase tracking-tighter text-slate-800">Change My Password</h3>
            <div class="space-y-4">
                <div>
                    <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Current Password</label>
                    <input id="ownCurPw" type="password" class="w-full px-5 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                </div>
                <div>
                    <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">New Password (min 8 chars)</label>
                    <input id="ownNewPw" type="password" class="w-full px-5 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                </div>
                <div class="flex justify-end pt-3">
                    <button onclick="submitOwnPasswordChange()" class="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg">Update Password</button>
                </div>
            </div>
        </div>
    `);
}

async function submitOwnPasswordChange() {
    const currentPassword = document.getElementById('ownCurPw').value;
    const newPassword = document.getElementById('ownNewPw').value;
    if (newPassword.length < 8) {
        showToast('ERROR', 'New password must be at least 8 characters.', 'error');
        return;
    }
    const res = await fetch(`${API_BASE}/auth/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();
    if (res.ok) {
        closeModal();
        showToast('UPDATED', 'Password changed successfully!', 'success');
    } else {
        showToast('FAILED', data.error || 'Could not change password.', 'error');
    }
}

const PERMISSION_META = [
    { key: 'dashboard', label: 'Dashboard', viewOnly: true },
    { key: 'driver_requests', label: 'Tax Requests', viewOnly: false },
    { key: 'insurance_requests', label: 'Insurance Req', viewOnly: false },
    { key: 'states', label: 'States Master', viewOnly: false },
    { key: 'borders', label: 'Borders', viewOnly: false },
    { key: 'capacity', label: 'Seat Capacity', viewOnly: false },
    { key: 'tax_rates', label: 'Pricing Engine', viewOnly: false },
    { key: 'notifications', label: 'Notifications', viewOnly: false },
    { key: 'app_settings', label: 'App Config', viewOnly: false }
];

function summarizePermissions(perms) {
    if (!perms) return '<span class="text-slate-400 text-[10px] font-bold">All Locked</span>';
    const badges = [];
    for (const m of PERMISSION_META) {
        const lvl = perms[m.key] || 'none';
        if (lvl === 'full') {
            badges.push(`<span class="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black">${escapeHtml(m.label)}: FULL</span>`);
        } else if (lvl === 'view') {
            badges.push(`<span class="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black">${escapeHtml(m.label)}: VIEW</span>`);
        }
    }
    return badges.length ? badges.join(' ') : '<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[9px] font-black">ALL LOCKED</span>';
}

async function renderEmployees() {
    const res = await fetch(`${API_BASE}/employees`);
    employeesCache = (await res.json()) || [];

    const activeCount = employeesCache.filter(e => e.isActive).length;
    const blockedCount = employeesCache.length - activeCount;
    const twoFaCount = employeesCache.filter(e => e.totpEnabled).length;

    contentArea.innerHTML = `
        <div class="space-y-6">
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div class="card p-5 border-b-4 border-blue-600">
                    <p class="text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Employees</p>
                    <p class="text-2xl font-black text-slate-800 mt-1">${employeesCache.length}</p>
                </div>
                <div class="card p-5 border-b-4 border-emerald-500">
                    <p class="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Active Accounts</p>
                    <p class="text-2xl font-black text-emerald-700 mt-1">${activeCount}</p>
                </div>
                <div class="card p-5 border-b-4 border-rose-500">
                    <p class="text-[9px] font-black text-rose-600 uppercase tracking-widest">Blocked Accounts</p>
                    <p class="text-2xl font-black text-rose-700 mt-1">${blockedCount}</p>
                </div>
                <div class="card p-5 border-b-4 border-indigo-500">
                    <p class="text-[9px] font-black text-indigo-600 uppercase tracking-widest">2FA Enrolled</p>
                    <p class="text-2xl font-black text-indigo-700 mt-1">${twoFaCount}</p>
                </div>
            </div>

            <div class="card p-6 flex flex-wrap justify-between items-center gap-4 border-l-4 border-blue-600">
                <div>
                    <h3 class="font-black text-slate-800 uppercase text-xs tracking-wider">Team & Granular Access Control</h3>
                    <p class="text-[11px] font-bold text-slate-400 mt-0.5">New employees start with <b>ALL sections locked</b>. Grant View-Only or Full access per section.</p>
                </div>
                <button onclick="openEmployeeModal(0)" class="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg transition-all">
                    <i class="fas fa-user-plus mr-2"></i> Add Employee
                </button>
            </div>

            <div class="card overflow-x-auto">
                <table class="w-full text-left border-collapse min-w-[950px]">
                    <thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        <tr>
                            <th class="p-4">Employee</th>
                            <th class="p-4">Mobile / Email</th>
                            <th class="p-4">Aadhaar</th>
                            <th class="p-4">Permissions</th>
                            <th class="p-4 text-center">Status / 2FA</th>
                            <th class="p-4 text-center">Last Login</th>
                            <th class="p-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-xs font-bold text-slate-600">
                        ${employeesCache.length === 0 ? `
                            <tr><td colspan="7" class="p-12 text-center text-slate-400 font-bold">No employees added yet. Click "Add Employee" to create a staff account.</td></tr>
                        ` : employeesCache.map(emp => {
                            const lastLogin = emp.lastLoginAt ? formatDateTime(emp.lastLoginAt) : null;
                            return `
                            <tr class="hover:bg-blue-50/20">
                                <td class="p-4">
                                    <p class="font-black text-slate-800">${escapeHtml(emp.fullName)}</p>
                                    <p class="text-[10px] text-slate-400">Age: ${emp.age} • ${escapeHtml(emp.address || 'No address')}</p>
                                </td>
                                <td class="p-4">
                                    <p class="text-slate-800 font-black"><i class="fas fa-phone text-blue-500 mr-1 text-[10px]"></i> ${escapeHtml(emp.mobile)}</p>
                                    <p class="text-[10px] text-slate-400">${escapeHtml(emp.email || '—')}</p>
                                </td>
                                <td class="p-4">
                                    <div class="flex items-center space-x-2">
                                        <span id="aadhaar-val-${emp.id}" class="font-mono text-[11px] bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">${escapeHtml(emp.aadhaarMasked || '—')}</span>
                                        <button onclick="revealEmployeeAadhaar(${emp.id})" title="Reveal full Aadhaar (Audit Logged)" class="w-7 h-7 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-500 flex items-center justify-center transition-all">
                                            <i class="fas fa-eye text-[10px]"></i>
                                        </button>
                                    </div>
                                </td>
                                <td class="p-4 max-w-xs">
                                    <div class="flex flex-wrap gap-1">${summarizePermissions(emp.permissions)}</div>
                                </td>
                                <td class="p-4 text-center">
                                    <div class="flex flex-col items-center gap-1">
                                        <span class="status-pill ${emp.isActive ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-rose-100 text-rose-700 border border-rose-200'}">${emp.isActive ? 'ACTIVE' : 'BLOCKED'}</span>
                                        <span class="text-[9px] font-black ${emp.totpEnabled ? 'text-indigo-600' : (emp.require2fa ? 'text-amber-600' : 'text-slate-400')}">
                                            ${emp.totpEnabled ? '2FA ON' : (emp.require2fa ? '2FA PENDING' : '2FA OFF')}
                                        </span>
                                    </div>
                                </td>
                                <td class="p-4 text-center">
                                    ${lastLogin ? `<p class="text-[11px] text-slate-700 font-black">${lastLogin.date}</p><p class="text-[9px] text-slate-400">${lastLogin.time} • ${escapeHtml(emp.lastLoginIp || '')}</p>` : '<span class="text-slate-400 text-[10px]">Never</span>'}
                                </td>
                                <td class="p-4 text-right">
                                    <div class="flex justify-end space-x-1">
                                        <button onclick="openEmployeeModal(${emp.id})" title="Edit / Permissions" class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-all"><i class="fas fa-pen text-[10px]"></i></button>
                                        <button onclick="toggleEmployeeActive(${emp.id}, ${!emp.isActive})" title="${emp.isActive ? 'Block & Logout' : 'Unblock'}" class="w-8 h-8 rounded-xl ${emp.isActive ? 'bg-amber-50 text-amber-600 hover:bg-amber-500' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-500'} hover:text-white flex items-center justify-center transition-all"><i class="fas ${emp.isActive ? 'fa-ban' : 'fa-check'} text-[10px]"></i></button>
                                        ${emp.totpEnabled ? `<button onclick="resetEmployee2FA(${emp.id})" title="Reset 2FA" class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white flex items-center justify-center transition-all"><i class="fas fa-mobile-screen text-[10px]"></i></button>` : ''}
                                        <button onclick="deleteEmployee(${emp.id})" title="Delete Employee" class="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white flex items-center justify-center transition-all"><i class="fas fa-trash text-[10px]"></i></button>
                                    </div>
                                </td>
                            </tr>
                        `; }).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

function openEmployeeModal(id) {
    const emp = id ? employeesCache.find(e => e.id === id) : null;
    const perms = emp?.permissions || {};
    const permRows = PERMISSION_META.map(m => {
        const cur = perms[m.key] || 'none';
        return `
            <div class="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span class="text-xs font-black text-slate-700">${escapeHtml(m.label)}</span>
                <select id="perm-${m.key}" class="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-slate-800">
                    <option value="none" ${cur === 'none' ? 'selected' : ''}>🔒 LOCKED (No Access)</option>
                    <option value="view" ${cur === 'view' ? 'selected' : ''}>👁 VIEW ONLY (Read Only)</option>
                    ${m.viewOnly ? '' : `<option value="full" ${cur === 'full' ? 'selected' : ''}>✅ FULL ACCESS (Edit/Delete/Upload)</option>`}
                </select>
            </div>
        `;
    }).join('');

    showModal(`
        <div class="p-8">
            <h3 class="text-xl font-black mb-6 border-b pb-4 uppercase tracking-tighter text-slate-800">${emp ? `Edit Employee: ${escapeHtml(emp.fullName)}` : 'Add New Employee'}</h3>
            <div class="space-y-4">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Full Name *</label>
                        <input id="empName" type="text" value="${escapeHtml(emp?.fullName || '')}" placeholder="e.g. Rahul Sharma" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Age (18-100) *</label>
                        <input id="empAge" type="number" min="18" max="100" value="${emp?.age || 25}" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Mobile Number (Login ID, 10 digits) *</label>
                        <input id="empMobile" type="text" maxlength="10" value="${escapeHtml(emp?.mobile || '')}" placeholder="9876543210" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Email ID</label>
                        <input id="empEmail" type="email" value="${escapeHtml(emp?.email || '')}" placeholder="employee@parvejgroup.com" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div class="md:col-span-2">
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Address</label>
                        <input id="empAddress" type="text" value="${escapeHtml(emp?.address || '')}" placeholder="Full residential address" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Aadhaar Number (12 digits) ${emp ? '(leave blank to keep)' : '*'}</label>
                        <input id="empAadhaar" type="text" maxlength="14" value="" placeholder="${emp ? escapeHtml(emp.aadhaarMasked || 'XXXX-XXXX-XXXX') : '123456789012'}" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-mono font-bold text-xs">
                    </div>
                    <div>
                        <label class="text-[10px] font-black text-slate-400 uppercase block mb-1">Password (min 8 chars) ${emp ? '(leave blank to keep)' : '*'}</label>
                        <input id="empPassword" type="password" placeholder="••••••••" class="w-full px-4 py-3 bg-slate-50 border rounded-2xl font-bold text-xs">
                    </div>
                </div>

                <div class="flex flex-wrap gap-6 p-4 rounded-2xl bg-slate-50 border border-slate-200">
                    <label class="flex items-center space-x-2 text-xs font-black text-slate-700 cursor-pointer">
                        <input id="empActive" type="checkbox" ${!emp || emp.isActive ? 'checked' : ''} class="w-4 h-4 accent-emerald-600">
                        <span>Account Active</span>
                    </label>
                    <label class="flex items-center space-x-2 text-xs font-black text-slate-700 cursor-pointer">
                        <input id="empRequire2FA" type="checkbox" ${emp?.require2fa ? 'checked' : ''} class="w-4 h-4 accent-indigo-600">
                        <span>Require Google Authenticator 2FA</span>
                    </label>
                </div>

                <div>
                    <div class="flex items-center justify-between mb-2">
                        <p class="text-[10px] font-black text-slate-500 uppercase tracking-widest">Section Permissions (Default: All Locked)</p>
                        <div class="space-x-2">
                            <button type="button" onclick="setAllEmpPerms('none')" class="text-[10px] font-black text-slate-500 hover:text-rose-600">Lock All</button>
                            <button type="button" onclick="setAllEmpPerms('view')" class="text-[10px] font-black text-amber-600 hover:text-amber-800">All View-Only</button>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 gap-2">${permRows}</div>
                </div>

                <div class="flex justify-end pt-4">
                    <button onclick="saveEmployee(${id || 0})" class="bg-blue-600 hover:bg-blue-700 text-white px-10 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl">
                        <i class="fas fa-save mr-2"></i> ${emp ? 'Save Changes' : 'Create Employee'}
                    </button>
                </div>
            </div>
        </div>
    `);
}

function setAllEmpPerms(level) {
    PERMISSION_META.forEach(m => {
        const el = document.getElementById(`perm-${m.key}`);
        if (el) el.value = level;
    });
}

async function saveEmployee(id) {
    const permissions = {};
    PERMISSION_META.forEach(m => {
        permissions[m.key] = document.getElementById(`perm-${m.key}`)?.value || 'none';
    });

    const payload = {
        fullName: document.getElementById('empName').value.trim(),
        age: parseInt(document.getElementById('empAge').value, 10) || 0,
        mobile: document.getElementById('empMobile').value.trim(),
        email: document.getElementById('empEmail').value.trim(),
        address: document.getElementById('empAddress').value.trim(),
        isActive: document.getElementById('empActive').checked,
        require2fa: document.getElementById('empRequire2FA').checked,
        permissions
    };
    const aadhaar = document.getElementById('empAadhaar').value.trim();
    const password = document.getElementById('empPassword').value;
    if (!id || aadhaar) payload.aadhaarNumber = aadhaar;
    if (!id || password) payload.password = password;

    const url = id ? `${API_BASE}/employees/${id}` : `${API_BASE}/employees`;
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
        closeModal();
        showToast('SUCCESS', id ? 'Employee updated & permissions synced!' : 'Employee account created!', 'success');
        renderEmployees();
    } else {
        showToast('ERROR', data.error || 'Could not save employee.', 'error');
    }
}

async function revealEmployeeAadhaar(id) {
    const res = await fetch(`${API_BASE}/employees/${id}/aadhaar`);
    const data = await res.json();
    if (res.ok && data.aadhaarNumber) {
        const el = document.getElementById(`aadhaar-val-${id}`);
        if (el) el.innerText = data.aadhaarNumber.replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
        showToast('AUDIT LOGGED', 'Aadhaar reveal recorded in Audit Logs.', 'info');
    } else {
        showToast('ERROR', data.error || 'Unable to reveal Aadhaar.', 'error');
    }
}

async function toggleEmployeeActive(id, newActive) {
    const action = newActive ? 'unblock' : 'block & immediately log out';
    if (!confirm(`Are you sure you want to ${action} this employee?`)) return;
    const res = await fetch(`${API_BASE}/employees/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: newActive })
    });
    if (res.ok) {
        showToast('UPDATED', newActive ? 'Employee activated.' : 'Employee blocked & kicked out.', 'success');
        renderEmployees();
    }
}

async function resetEmployee2FA(id) {
    if (!confirm('Reset this employee\'s Google Authenticator 2FA and revoke their sessions?')) return;
    const res = await fetch(`${API_BASE}/employees/${id}/reset-2fa`, { method: 'POST' });
    if (res.ok) {
        showToast('RESET', 'Employee 2FA cleared.', 'success');
        renderEmployees();
    }
}

async function deleteEmployee(id) {
    if (!confirm('Permanently delete this employee account?')) return;
    const res = await fetch(`${API_BASE}/employees/${id}`, { method: 'DELETE' });
    if (res.ok) {
        showToast('DELETED', 'Employee removed.', 'success');
        renderEmployees();
    }
}

async function renderAuditLogs() {
    contentArea.innerHTML = `
        <div class="space-y-6">
            <div class="card p-5 flex flex-wrap gap-3 items-center justify-between border-l-4 border-indigo-600">
                <div class="flex flex-wrap gap-2 items-center">
                    <input id="auditSearch" type="text" placeholder="Search user, IP, target..." onkeyup="if(event.key==='Enter') loadAuditLogsTable()" class="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 w-64">
                    <select id="auditAction" onchange="loadAuditLogsTable()" class="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700">
                        <option value="ALL">All Actions</option>
                        <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
                        <option value="LOGIN_FAILED">LOGIN_FAILED</option>
                        <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
                        <option value="2FA_ENABLED">2FA_ENABLED</option>
                        <option value="LOGOUT">LOGOUT</option>
                        <option value="EMPLOYEE_CREATED">EMPLOYEE_CREATED</option>
                        <option value="EMPLOYEE_UPDATED">EMPLOYEE_UPDATED</option>
                        <option value="EMPLOYEE_DELETED">EMPLOYEE_DELETED</option>
                        <option value="AADHAAR_VIEWED">AADHAAR_VIEWED</option>
                        <option value="DRIVER_PDF_UPLOADED">DRIVER_PDF_UPLOADED</option>
                        <option value="DRIVER_DELETED">DRIVER_DELETED</option>
                        <option value="SETTINGS_UPDATED">SETTINGS_UPDATED</option>
                        <option value="NOTIFICATION_SENT">NOTIFICATION_SENT</option>
                    </select>
                    <button onclick="loadAuditLogsTable()" class="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black uppercase tracking-wider">Filter</button>
                </div>
                <span class="text-[10px] font-black text-slate-400 uppercase tracking-widest">Latest 200 Events</span>
            </div>
            <div class="card overflow-x-auto">
                <table class="w-full text-left border-collapse min-w-[900px]">
                    <thead class="bg-slate-50 border-b text-[9px] font-black text-slate-400 uppercase tracking-widest">
                        <tr>
                            <th class="p-4">Time</th>
                            <th class="p-4">User</th>
                            <th class="p-4">Action</th>
                            <th class="p-4">Target</th>
                            <th class="p-4">Details</th>
                            <th class="p-4">IP Address</th>
                        </tr>
                    </thead>
                    <tbody id="audit-rows" class="divide-y divide-slate-100 text-xs font-bold text-slate-600"></tbody>
                </table>
            </div>
        </div>
    `;
    await loadAuditLogsTable();
}

async function loadAuditLogsTable() {
    const search = document.getElementById('auditSearch')?.value.trim() || '';
    const action = document.getElementById('auditAction')?.value || 'ALL';
    const params = new URLSearchParams({ action, search });
    const res = await fetch(`${API_BASE}/audit-logs?${params}`);
    const logs = (await res.json()) || [];
    const tbody = document.getElementById('audit-rows');
    if (!tbody) return;
    if (!logs.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-10 text-center text-slate-400 font-bold">No audit log entries found.</td></tr>`;
        return;
    }
    tbody.innerHTML = logs.map(l => {
        const dt = formatDateTime(l.createdAt);
        const badgeCls = l.action.includes('FAIL') || l.action.includes('LOCK') || l.action.includes('DELETE')
            ? 'bg-rose-50 text-rose-700 border border-rose-200'
            : (l.action.includes('LOGIN') || l.action.includes('2FA')
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-blue-50 text-blue-700 border border-blue-200');
        return `
            <tr class="hover:bg-slate-50">
                <td class="p-4 whitespace-nowrap"><p class="text-slate-800 font-black">${dt.date}</p><p class="text-[9px] text-slate-400">${dt.time}</p></td>
                <td class="p-4"><p class="text-slate-800 font-black">${escapeHtml(l.actorName)}</p><p class="text-[9px] text-slate-400 uppercase">${escapeHtml(l.actorRole)}</p></td>
                <td class="p-4"><span class="status-pill ${badgeCls}">${escapeHtml(l.action)}</span></td>
                <td class="p-4 text-[11px]">${escapeHtml(l.target)}</td>
                <td class="p-4 text-[11px] text-slate-500">${escapeHtml(l.details)}</td>
                <td class="p-4 font-mono text-[11px] text-slate-500">${escapeHtml(l.ipAddress)}</td>
            </tr>
        `;
    }).join('');
}
