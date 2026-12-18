const API_BASE = '/api/v1/admin';
const contentArea = document.getElementById('content-area');
const sectionTitle = document.getElementById('section-title');
const sectionDesc = document.getElementById('section-desc');

let currentSection = 'dashboard';
let dateFilter = 'today';
let sortMode = 'queue';
let driverRequestsCache = [];
let insuranceRequestsCache = [];
let statesCache = [];
let notificationPresets = [];
let refreshInterval = null;

document.addEventListener('DOMContentLoaded', () => {
    console.log('Console Active');
    showSection('dashboard');
    startAutoRefresh();
});

// --- Core Navigation & UI ---

async function showSection(section) {
    console.log('Switching to section:', section);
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
        'app-settings': { title: 'System Config', desc: 'Global application environment' }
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
        }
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
        filtered = filtered.filter(r => r.paymentStatus === taxStatusFilter);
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
                    <button onclick="openNotificationModal('${vNo}')" class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all shadow-sm"><i class="fas fa-paper-plane text-[10px]"></i></button>
                    <button onclick="openUploadModal(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 hover:bg-emerald-600 hover:text-white transition-all ${r.hasPdf ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : ''}"><i class="fas fa-file-arrow-up text-[11px]"></i></button>
                    ${r.hasPdf ? `
                        <button onclick="downloadPDF(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 hover:bg-indigo-600 hover:text-white transition-all"><i class="fas fa-download text-[11px]"></i></button>
                        <button onclick="copyPDFLink(${r.id}, 'tax')" class="w-8 h-8 rounded-xl bg-pink-50 text-pink-600 flex items-center justify-center border border-pink-100 hover:bg-pink-600 hover:text-white transition-all"><i class="fas fa-link text-[11px]"></i></button>
                    ` : ''}
                    <button onclick="deleteDriverRequest(${r.id})" class="w-8 h-8 rounded-xl bg-slate-100 text-rose-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all border border-rose-50"><i class="fas fa-trash-can text-[11px]"></i></button>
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
                    <button onclick="openNotificationModal('${vNo}')" class="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition-all shadow-sm"><i class="fas fa-paper-plane text-[10px]"></i></button>
                    <button onclick="openUploadModal(${r.id}, 'ins')" class="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center hover:bg-emerald-600 hover:text-white transition-all ${r.hasPdf ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : ''}"><i class="fas fa-file-upload text-[11px]"></i></button>
                    ${r.hasPdf ? `
                        <button onclick="downloadPDF(${r.id}, 'ins')" class="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100 hover:bg-indigo-600 hover:text-white transition-all"><i class="fas fa-download text-[11px]"></i></button>
                    ` : ''}
                    <button onclick="deleteInsuranceRequest(${r.id})" class="w-8 h-8 rounded-xl bg-slate-100 text-rose-500 flex items-center justify-center hover:bg-rose-600 hover:text-white transition-all border border-rose-50"><i class="fas fa-trash text-[11px]"></i></button>
                </div>
            </td>
        </tr>
    `; }).join('');
}
