/* ==========================================================================
   CORE APPLICATION ENGINE - SOVIA JEWELRY RING REPAIR SYSTEM
   ========================================================================== */

// --- GLOBAL APP STATE ---
const State = {
    currentUser: null,
    currentPanel: 'dashboard-panel',
    db: null,
    syncLock: false,
    activeEditId: null, // Holds transaction ID if editing
    masterData: {
        users: [],
        stores: [],
        catalog: [],
        metals: [],
        repairs: [],
        workshops: [],
        cities: [],
        payments: [],
        formulas: [],
        bundlingrules: [],
        packaginginventory: [],
        rawmaterials: [],
        processedmetals: [],
        meltingjobs: [],
        productionjobs: [],
        procurementtransactions: [],
        collective_residues: [],
        journal_headers: [],
        journal_lines: [],
        approval_periods: [],
        audit_logs: [],
        master_gemstones: [],
        vault_inventory_lots: [],
        vault_ledger_mutations: [],
        handmade_prep_batches: [],
        refining_dust_collections: [],
        refining_batches: [],
        refining_batch_outputs: [],
        master_product_models: [],
        master_shrinkage_rules: [],
        work_orders: [],
        casting_trees: [],
        casting_tree_items: [],
        spk_routing_logs: [],
        spk_stone_usages: [],
        qa_qc_inspections: [],
        daily_metal_rates: [],
        sku_specifications: [],
        pricing_tiers: [],
        finished_goods_skus: [],
        stock_transfers: [],
        stock_transfer_items: [],
        sales_orders_pos: [],
        sales_order_items: [],
        b2b_invoices: [],
        b2b_invoice_items: [],
        buyback_returns: [],
        assets_and_consumables: [],
        hr_employees_and_payroll: [],
        branches_and_partners: []
    }
};

// --- CONFIGURATIONS ---
const CONFIG = {
    DB_NAME: 'SoviaRepairDB',
    DB_VERSION: 10,
    // Google Apps Script Deploy URL
    GAS_API_URL:
        'https://script.google.com/macros/s/AKfycbwaJsUPiuxnwVt2Rn_ALJrkUK8aaWwu7E5Z2F7cKkc8s5kuDCyiuif-PKs3dkUY1GJEvw/exec'
};

// --- UNIVERSAL IMAGE LOADER (BYPASS GOOGLE DRIVE COOKIE BLOCK) ---
function resolveImageUrl(url) {
    if (!url || typeof url !== 'string') return '';
    if (url.startsWith('data:image')) return url;
    if (url === '[Gagal Upload Gambar]' || url === '[Gagal Upload]') return '';
    if (url.includes('lh3.googleusercontent.com')) return url;
    if (url.includes('drive.google.com') || url.includes('google.com')) {
        const match = url.match(/(?:id=|file\/d\/|\/d\/)([^&/?#\s]+)/);
        if (match && match[1]) {
            return `https://lh3.googleusercontent.com/d/${match[1]}`;
        }
    }
    return url;
}

// --- SAFE DOM HTML INJECTION HELPER (ANTI-XSS) ---
function setSafeHtml(el, htmlStr) {
    if (!el) return;
    if (!htmlStr) {
        el.replaceChildren();
        return;
    }
    const parser = new DOMParser();
    const tag = (el.tagName || '').toUpperCase();
    let wrapped = String(htmlStr);
    if (tag === 'TR') wrapped = `<table><tbody><tr>${wrapped}</tr></tbody></table>`;
    else if (tag === 'TBODY' || tag === 'THEAD') wrapped = `<table><tbody>${wrapped}</tbody></table>`;
    else if (tag === 'SELECT') wrapped = '<' + 'select>' + wrapped + '</' + 'select>';
    const doc = parser.parseFromString(wrapped, 'text/html');
    doc.querySelectorAll('script').forEach((s) => s.remove());
    let sourceParent = doc.body;
    if (tag === 'TR') sourceParent = doc.querySelector('tr') || doc.body;
    else if (tag === 'TBODY' || tag === 'THEAD') sourceParent = doc.querySelector('tbody') || doc.body;
    else if (tag === 'SELECT') sourceParent = doc.querySelector('select') || doc.body;
    el.replaceChildren(...Array.from(sourceParent.childNodes));
}

// --- INITIAL LOADING OVERLAY GUARD CONTROLLER ---
function showInitialLoading(message, subtext) {
    const overlay = document.getElementById('loading-overlay');
    const text = document.getElementById('loading-text');
    const sub = document.getElementById('loading-subtext');
    if (text && message) text.textContent = message;
    if (sub && subtext) sub.textContent = subtext;
    if (overlay) overlay.classList.remove('hidden');
}

function hideInitialLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) {
        overlay.classList.add('hidden');
    }
}

// ==========================================================================
// 1. DATABASE LAYER (IndexedDB Engine)
// ==========================================================================

function initDatabase() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(CONFIG.DB_NAME, CONFIG.DB_VERSION);

        request.onerror = (event) => {
            showToast('Gagal memuat database lokal!', 'error');
            reject(event.target.error);
        };

        request.onsuccess = (event) => {
            State.db = event.target.result;
            resolve(State.db);
        };

        request.onupgradeneeded = (event) => {
            const db = event.target.result;

            // Create Transaction Store
            if (!db.objectStoreNames.contains('repair_transactions')) {
                db.createObjectStore('repair_transactions', { keyPath: 'repair_number' });
            }

            // Create Sync Queue Store
            if (!db.objectStoreNames.contains('sync_queue')) {
                db.createObjectStore('sync_queue', { autoIncrement: true });
            }

            // Create Master Stores
            const masterStores = [
                { name: 'master_users', key: 'username' },
                { name: 'master_stores', key: 'code' },
                { name: 'master_catalog', key: 'id' },
                { name: 'master_metals', key: 'id' },
                { name: 'master_repairs', key: 'id' },
                { name: 'master_workshops', key: 'id' },
                { name: 'master_cities', key: 'id' },
                { name: 'master_payments', key: 'id' },
                { name: 'master_formulas', key: 'id' },
                { name: 'master_bundlingrules', key: 'id' },
                { name: 'master_packaginginventory', key: 'id' },
                { name: 'master_rawmaterials', key: 'id' },
                { name: 'master_processedmetals', key: 'id' },
                { name: 'master_meltingjobs', key: 'id' },
                { name: 'master_productionjobs', key: 'id' },
                { name: 'master_procurementtransactions', key: 'id' },
                { name: 'master_collective_residues', key: 'id' },
                { name: 'master_journal_headers', key: 'journal_id' },
                { name: 'master_journal_lines', key: 'line_id' },
                { name: 'master_approval_periods', key: 'id' },
                { name: 'master_audit_logs', key: 'log_id' },
                { name: 'master_gemstones', key: 'id' },
                { name: 'vault_inventory_lots', key: 'lot_id' },
                { name: 'vault_ledger_mutations', key: 'mutation_id' },
                { name: 'handmade_prep_batches', key: 'batch_id' },
                { name: 'refining_dust_collections', key: 'id' },
                { name: 'refining_batches', key: 'batch_id' },
                { name: 'refining_batch_outputs', key: 'output_id' },
                { name: 'master_product_models', key: 'id' },
                { name: 'master_shrinkage_rules', key: 'rule_id' },
                { name: 'work_orders', key: 'wo_id' },
                { name: 'casting_trees', key: 'tree_id' },
                { name: 'casting_tree_items', key: 'item_id' },
                { name: 'spk_routing_logs', key: 'route_id' },
                { name: 'spk_stone_usages', key: 'usage_id' },
                { name: 'qa_qc_inspections', key: 'inspection_id' },
                { name: 'daily_metal_rates', key: 'rate_id' },
                { name: 'sku_specifications', key: 'spec_id' },
                { name: 'pricing_tiers', key: 'tier_id' },
                { name: 'finished_goods_skus', key: 'sku_barcode' },
                { name: 'stock_transfers', key: 'transfer_id' },
                { name: 'stock_transfer_items', key: 'item_id' },
                { name: 'sales_orders_pos', key: 'order_id' },
                { name: 'sales_order_items', key: 'item_id' },
                { name: 'b2b_invoices', key: 'invoice_id' },
                { name: 'b2b_invoice_items', key: 'item_id' },
                { name: 'buyback_returns', key: 'buyback_id' },
                { name: 'assets_and_consumables', key: 'asset_id' },
                { name: 'hr_employees_and_payroll', key: 'payroll_id' },
                { name: 'branches_and_partners', key: 'partner_id' }
            ];

            masterStores.forEach((store) => {
                if (!db.objectStoreNames.contains(store.name)) {
                    db.createObjectStore(store.name, { keyPath: store.key });
                }
            });

            // Create Chat Messages Store
            if (!db.objectStoreNames.contains('chat_messages')) {
                db.createObjectStore('chat_messages', { keyPath: 'id' });
            }

            // Seed Data immediately for demo & local robustness
            const transaction = event.target.transaction;
            seedDatabase(transaction);
        };
    });
}

function seedDatabase(transaction) {
    console.log('Seeding databases with corporate defaults...');

    // 1. Predefined Users
    const userStore = transaction.objectStore('master_users');
    const defaultUsers = [
        { username: 'admin', password: 'admin123', role: 'Admin', store_code: 'ALL' },
        { username: 'sales_bekasi', password: 'sales123', role: 'Sales', store_code: 'BEK' },
        { username: 'sales_yogya', password: 'sales123', role: 'Sales', store_code: 'YOG' },
        { username: 'accounting', password: 'acc123', role: 'Accounting', store_code: 'ALL' },
        { username: 'production', password: 'prod123', role: 'Production', store_code: 'ALL' },
        { username: 'logistic', password: 'log123', role: 'Logistic', store_code: 'ALL' }
    ];
    defaultUsers.forEach((u) => userStore.put(u));

    // 2. Predefined Stores
    const storeStore = transaction.objectStore('master_stores');
    const defaultStores = [
        { code: 'BEK', name: 'Bekasi Denisa', address: 'Grand Galaxy City Ruko RGB, Bekasi', phone: '6281234567890' },
        {
            code: 'YOG',
            name: 'Yogyakarta HQ',
            address: 'Jl. Mertosanan, Potorono, Banguntapan, Bantul',
            phone: '6288899911122'
        },
        {
            code: 'JKT',
            name: 'Jakarta Cikini',
            address: 'Ruko Menteng Pradana, Cikini, Jakarta Pusat',
            phone: '6285555444333'
        }
    ];
    defaultStores.forEach((s) => storeStore.put(s));

    // 3. Predefined Catalog Services/Items
    const catalogStore = transaction.objectStore('master_catalog');
    const defaultCatalog = [
        { id: 'CAT-001', name: 'Ukir Laser Dalam Cincin', category: 'Jasa', price: 50000, modal_price: 20000 },
        { id: 'CAT-002', name: 'Ukir Laser Luar Cincin', category: 'Jasa', price: 75000, modal_price: 30000 },
        { id: 'CAT-003', name: 'Kotak Cincin Beludru Premium', category: 'Barang', price: 95000, modal_price: 40000 },
        { id: 'CAT-004', name: 'Kotak Cincin Kayu Rustic', category: 'Barang', price: 150000, modal_price: 70000 },
        { id: 'CAT-005', name: 'Lap Polishing Kain Microfiber', category: 'Barang', price: 15000, modal_price: 5000 },
        { id: 'CAT-006', name: 'Grafir Timbul Huruf', category: 'Jasa', price: 120000, modal_price: 50000 }
    ];
    defaultCatalog.forEach((c) => catalogStore.put(c));

    // 4. Predefined Metal Materials
    const metalStore = transaction.objectStore('master_metals');
    const defaultMetals = [
        {
            id: 'MET-001',
            name: 'Emas Kuning 18K (75%)',
            price_per_gram: 1100000,
            custom_fee: 250000,
            modal_per_gram: 950000
        },
        {
            id: 'MET-002',
            name: 'Emas Putih 18K (75%)',
            price_per_gram: 1150000,
            custom_fee: 300000,
            modal_per_gram: 990000
        },
        { id: 'MET-003', name: 'Palladium 50%', price_per_gram: 750000, custom_fee: 400000, modal_per_gram: 620000 },
        { id: 'MET-004', name: 'Platinum 95%', price_per_gram: 1250000, custom_fee: 450000, modal_per_gram: 1050000 },
        {
            id: 'MET-005',
            name: 'Perak 925 (Sterling Silver)',
            price_per_gram: 60000,
            custom_fee: 100000,
            modal_per_gram: 25000
        }
    ];
    defaultMetals.forEach((m) => metalStore.put(m));

    // 5. Predefined Repair Services
    const repairStore = transaction.objectStore('master_repairs');
    const defaultRepairs = [
        { id: 'REP-SRV-001', name: 'Resize Cincin Naik Ukuran', repair_fee: 120000 },
        { id: 'REP-SRV-002', name: 'Resize Cincin Turun Ukuran', repair_fee: 80000 },
        { id: 'REP-SRV-003', name: 'Poles Ulang & Chrome Rhodium', repair_fee: 100000 },
        { id: 'REP-SRV-004', name: 'Pasang Permata Zirconia Lepas', repair_fee: 60000 },
        { id: 'REP-SRV-005', name: 'Solder Cincin Patah / Retak', repair_fee: 75000 },
        { id: 'REP-SRV-006', name: 'Ubah Bentuk (Doff/Glossy)', repair_fee: 50000 }
    ];
    defaultRepairs.forEach((r) => repairStore.put(r));

    // 6. Predefined Goldsmiths / Workshops
    const workshopStore = transaction.objectStore('master_workshops');
    const defaultWorkshops = [
        {
            id: 'WKS-001',
            name: 'Workshop Mertosanan Potorono',
            phone: '6281122334455',
            address: 'Potorono, Banguntapan, Bantul',
            modal_repair_cowok: 50000,
            modal_repair_cewek: 50000
        },
        {
            id: 'WKS-002',
            name: 'Workshop Kotagede Sentra Emas',
            phone: '6285566778899',
            address: 'Kotagede, Yogyakarta',
            modal_repair_cowok: 60000,
            modal_repair_cewek: 60000
        }
    ];
    defaultWorkshops.forEach((w) => workshopStore.put(w));

    // 7. Predefined Shipping Cities & Provinces
    const cityStore = transaction.objectStore('master_cities');
    const defaultCities = [
        { id: 'CIT-001', city: 'Bantul', province: 'DI Yogyakarta', shipping_fee: 10000 },
        { id: 'CIT-002', city: 'Sleman', province: 'DI Yogyakarta', shipping_fee: 15000 },
        { id: 'CIT-003', city: 'Yogyakarta', province: 'DI Yogyakarta', shipping_fee: 12000 },
        { id: 'CIT-004', city: 'Bekasi', province: 'Jawa Barat', shipping_fee: 28000 },
        { id: 'CIT-005', city: 'Jakarta Selatan', province: 'DKI Jakarta', shipping_fee: 30000 },
        { id: 'CIT-006', city: 'Jakarta Barat', province: 'DKI Jakarta', shipping_fee: 30000 },
        { id: 'CIT-007', city: 'Bandung', province: 'Jawa Barat', shipping_fee: 25000 },
        { id: 'CIT-008', city: 'Surabaya', province: 'Jawa Timur', shipping_fee: 32000 },
        { id: 'CIT-009', city: 'Tangerang Selatan', province: 'Banten', shipping_fee: 30000 }
    ];
    defaultCities.forEach((c) => cityStore.put(c));

    // 8. Predefined Payments
    const payStore = transaction.objectStore('master_payments');
    const defaultPayments = [
        { id: 'PAY-001', name: 'BCA Transfer (CV Sovia Group)' },
        { id: 'PAY-002', name: 'Mandiri Transfer (CV Sovia Group)' },
        { id: 'PAY-003', name: 'QRIS Gopay/Dana Sovia' },
        { id: 'PAY-004', name: 'Tunai Kasir Toko' }
    ];
    defaultPayments.forEach((p) => payStore.put(p));

    // 9. Predefined Seed Transactions for instant demonstration
    const txnStore = transaction.objectStore('repair_transactions');
    const mockTx = {
        repair_number: 'REP-BEK-260522-133832',
        date: '2026-05-22',
        deadline: '2026-05-29',
        store_sales_name: 'Bekasi Denisa (sales_bekasi)',
        customer_name: 'Amelia Lestari',
        customer_phone: '081298765432',
        customer_address: 'Ruko Sentra Niaga Blok B-12, Bekasi Barat',
        customer_city: 'Bekasi (Jawa Barat)',
        cowok_active: 'TRUE',
        cowok_material: 'MET-001', // Emas Kuning
        cowok_weight: 4.25,
        cowok_size: '18.0',
        cowok_repair_type: 'REP-SRV-001', // Resize Naik
        cowok_engraving: 'Rian 22-05-26',
        cowok_image_url: '',
        cowok_notes: 'Harap dikerjakan halus dan rapi. Ukiran nama sejajar di bagian dalam cincin.',
        cewek_active: 'TRUE',
        cewek_material: 'MET-002', // Emas Putih
        cewek_weight: 3.1,
        cewek_size: '12.5',
        cewek_repair_type: 'REP-SRV-003', // Poles Chrome
        cewek_engraving: 'Amel 22-05-26',
        cewek_image_url: '',
        cewek_notes: 'Tolong dibersihkan permata utamanya.',
        additional_items_json: JSON.stringify([
            { name: 'Kotak Cincin Beludru Premium', qty: 1, price: 95000, subtotal: 95000 },
            { name: 'Ukir Laser Dalam Cincin', qty: 2, price: 50000, subtotal: 100000 }
        ]),
        cowok_price: 5045000, // 4.25*1.1m + 250k custom + 120k repair
        cewek_price: 3965000, // 3.10*1.15m + 300k custom + 100k repair
        additional_total: 195000,
        shipping_fee: 28000,
        total_price: 9233000,
        min_dp: 7386400, // 80%
        warranty_image_url: '',
        dp1_method: 'PAY-001',
        dp1_amount: 8000000,
        dp1_receipt_url: '',
        dp2_method: '',
        dp2_amount: 0,
        dp2_receipt_url: '',
        status: 'Synced',
        created_by: 'sales_bekasi',
        created_at: new Date('2026-05-22T13:38:32').toISOString(),
        dp_approval: 'Pending',
        pelunasan_approval: 'Pending',
        render_model_url: '',
        render_approval: 'Pending',
        realpict_url: '',
        realpict_approval: 'Pending',
        refund_receipt_url: '',
        final_pickup_status: 'Pending',
        assigned_designer: '',
        render_cowok_url: '',
        render_cewek_url: '',
        render_rejection_reason: '',
        cowok_weight_final: '',
        cewek_weight_final: '',
        branch_receipt_status: 'Pending',
        branch_receipt_comment: '',
        is_reproduct: 'FALSE',
        qa_status: 'Pending',
        qa_notes: '',
        qa_checked_by: '',
        qa_checked_at: '',
        qc_status: 'Pending',
        qc_notes: '',
        qc_checked_by: '',
        qc_checked_at: ''
    };
    txnStore.put(mockTx);

    // 10. Predefined Seed Chat Messages
    if (transaction.objectStoreNames.contains('chat_messages')) {
        const chatStore = transaction.objectStore('chat_messages');
        const mockChats = [
            {
                id: 'msg_seed_1',
                timestamp: new Date('2026-05-22T14:00:00Z').toISOString(),
                sender: 'sales_bekasi',
                message:
                    'Halo @production, mohon dicek untuk pengerjaan cincin repair Amelia Lestari ini ya. Terima kasih!',
                attached_repair_number: 'REP-BEK-260522-133832',
                mentions: 'production'
            },
            {
                id: 'msg_seed_2',
                timestamp: new Date('2026-05-22T14:15:00Z').toISOString(),
                sender: 'production',
                message: 'Siap @sales_bekasi, antrean aman. Desain render 3D segera kami tugaskan ke desainer.',
                attached_repair_number: 'REP-BEK-260522-133832',
                mentions: 'sales_bekasi'
            }
        ];
        mockChats.forEach((c) => chatStore.put(c));
    }
}

// --- UNIVERSAL INDEXEDDB READ/WRITE HELPER ---
function normalizeTransaction(tx) {
    if (!tx) return tx;
    if (tx.cowok_active !== undefined) {
        const val = tx.cowok_active;
        tx.cowok_active = val === true || String(val).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
    }
    if (tx.cewek_active !== undefined) {
        const val = tx.cewek_active;
        tx.cewek_active = val === true || String(val).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
    }
    return tx;
}

function getLocalData(storeName) {
    return new Promise((resolve, reject) => {
        if (!State.db) return resolve([]);
        const tx = State.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => {
            let res = req.result || [];
            if (storeName === 'repair_transactions') {
                res = res.map(normalizeTransaction);
            }
            resolve(res);
        };
        req.onerror = () => reject(req.error);
    });
}

function getLocalDataById(storeName, id) {
    return new Promise((resolve, reject) => {
        if (!State.db) return resolve(null);
        const tx = State.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(id);
        req.onsuccess = () => {
            let res = req.result || null;
            if (storeName === 'repair_transactions' && res) {
                res = normalizeTransaction(res);
            }
            resolve(res);
        };
        req.onerror = () => reject(req.error);
    });
}

function saveLocalData(storeName, dataObject) {
    return new Promise((resolve, reject) => {
        if (!State.db) return reject('Database not initialized');
        const tx = State.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        let obj = dataObject;
        if (storeName === 'repair_transactions' && obj) {
            obj = normalizeTransaction(obj);
        }
        const req = store.put(obj);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function deleteLocalData(storeName, key) {
    return new Promise((resolve, reject) => {
        if (!State.db) return reject('Database not initialized');
        const tx = State.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

function clearLocalData(storeName) {
    return new Promise((resolve, reject) => {
        if (!State.db) return resolve();
        const tx = State.db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
    });
}

function getSingleLocalData(storeName, key) {
    return new Promise((resolve) => {
        if (!State.db) return resolve(null);
        const tx = State.db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => {
            let res = req.result || null;
            if (storeName === 'repair_transactions' && res) {
                res = normalizeTransaction(res);
            }
            resolve(res);
        };
        req.onerror = () => resolve(null);
    });
}

async function pullDataFromServer() {
    if (!navigator.onLine || !CONFIG.GAS_API_URL) return;
    try {
        const userParam = State.currentUser && State.currentUser.username ? `&username=${encodeURIComponent(State.currentUser.username)}` : '';
        const response = await fetch(CONFIG.GAS_API_URL + '?t=' + Date.now() + userParam);
        const result = await response.json();
        if (result && result.status === 'success') {
            const data = result.data;

            // Clear and reload master tables
            const masterStores = {
                master_users: data.users,
                master_stores: data.stores,
                master_catalog: data.catalog,
                master_metals: data.metals,
                master_repairs: data.repairs,
                master_workshops: data.workshops,
                master_cities: data.cities,
                master_payments: data.payments,
                master_formulas: data.formulas,
                master_bundlingrules: data.bundlingrules,
                master_packaginginventory: data.packaginginventory,
                master_rawmaterials: data.rawmaterials,
                master_processedmetals: data.processedmetals,
                master_meltingjobs: data.meltingjobs,
                master_productionjobs: data.productionjobs,
                master_procurementtransactions: data.procurementtransactions,
                master_collective_residues: data.collective_residues,
                master_journal_headers: data.journal_headers,
                master_journal_lines: data.journal_lines,
                master_approval_periods: data.approval_periods,
                master_audit_logs: data.audit_logs,
                master_gemstones: data.master_gemstones,
                vault_inventory_lots: data.vault_inventory_lots,
                vault_ledger_mutations: data.vault_ledger_mutations,
                handmade_prep_batches: data.handmade_prep_batches,
                refining_dust_collections: data.refining_dust_collections,
                refining_batches: data.refining_batches,
                refining_batch_outputs: data.refining_batch_outputs,
                master_product_models: data.master_product_models,
                master_shrinkage_rules: data.master_shrinkage_rules,
                work_orders: data.work_orders,
                casting_trees: data.casting_trees,
                casting_tree_items: data.casting_tree_items,
                spk_routing_logs: data.spk_routing_logs,
                spk_stone_usages: data.spk_stone_usages,
                qa_qc_inspections: data.qa_qc_inspections,
                daily_metal_rates: data.daily_metal_rates,
                sku_specifications: data.sku_specifications,
                pricing_tiers: data.pricing_tiers,
                finished_goods_skus: data.finished_goods_skus,
                stock_transfers: data.stock_transfers,
                stock_transfer_items: data.stock_transfer_items,
                sales_orders_pos: data.sales_orders_pos,
                sales_order_items: data.sales_order_items,
                b2b_invoices: data.b2b_invoices,
                b2b_invoice_items: data.b2b_invoice_items,
                buyback_returns: data.buyback_returns,
                assets_and_consumables: data.assets_and_consumables,
                hr_employees_and_payroll: data.hr_employees_and_payroll,
                branches_and_partners: data.branches_and_partners
            };

            for (const storeName in masterStores) {
                const items = masterStores[storeName];
                if (items && Array.isArray(items)) {
                    await clearLocalData(storeName);
                    for (const item of items) {
                        await saveLocalData(storeName, item);
                    }
                }
            }

            // Sync and merge transactions to prevent overwriting pending modifications
            if (data.repair_transactions && Array.isArray(data.repair_transactions)) {
                for (const sTx of data.repair_transactions) {
                    const localMatch = await getSingleLocalData('repair_transactions', sTx.repair_number);
                    if (!localMatch || localMatch.status !== 'Pending Sync') {
                        await saveLocalData('repair_transactions', sTx);
                    }
                }
            }

            // Sync and save chat messages
            if (data.chat_messages && Array.isArray(data.chat_messages)) {
                await clearLocalData('chat_messages');
                for (const chat of data.chat_messages) {
                    await saveLocalData('chat_messages', chat);
                }
            }

            // Reload RAM cache & refresh UI
            await loadAllMasterDataToCache();
            await refreshAllData();
            if (typeof renderChatPanel === 'function') {
                await renderChatPanel();
            }
        }
    } catch (e) {
        console.warn('Gagal menarik data dari server: ', e);
    }
}

// Load all master tables to RAM cache
async function loadAllMasterDataToCache() {
    try {
        State.masterData.users = await getLocalData('master_users');
        State.masterData.stores = await getLocalData('master_stores');
        State.masterData.catalog = await getLocalData('master_catalog');
        State.masterData.metals = await getLocalData('master_metals');
        State.masterData.repairs = await getLocalData('master_repairs');
        State.masterData.workshops = await getLocalData('master_workshops');
        State.masterData.cities = await getLocalData('master_cities');
        State.masterData.payments = await getLocalData('master_payments');
        State.masterData.formulas = await getLocalData('master_formulas');
        State.masterData.bundlingrules = await getLocalData('master_bundlingrules');
        State.masterData.packaginginventory = await getLocalData('master_packaginginventory');
        State.masterData.rawmaterials = await getLocalData('master_rawmaterials');
        State.masterData.processedmetals = await getLocalData('master_processedmetals');
        State.masterData.meltingjobs = await getLocalData('master_meltingjobs');
        State.masterData.productionjobs = await getLocalData('master_productionjobs');
        State.masterData.procurementtransactions = await getLocalData('master_procurementtransactions');
        State.masterData.collective_residues = (await getLocalData('master_collective_residues')) || [];
        State.masterData.journal_headers = (await getLocalData('master_journal_headers')) || [];
        State.masterData.journal_lines = (await getLocalData('master_journal_lines')) || [];
        State.masterData.approval_periods = (await getLocalData('master_approval_periods')) || [];
        State.masterData.audit_logs = (await getLocalData('master_audit_logs')) || [];
        State.masterData.master_gemstones = (await getLocalData('master_gemstones')) || [];
        State.masterData.vault_inventory_lots = (await getLocalData('vault_inventory_lots')) || [];
        State.masterData.vault_ledger_mutations = (await getLocalData('vault_ledger_mutations')) || [];
        State.masterData.handmade_prep_batches = (await getLocalData('handmade_prep_batches')) || [];
        State.masterData.refining_dust_collections = (await getLocalData('refining_dust_collections')) || [];
        State.masterData.refining_batches = (await getLocalData('refining_batches')) || [];
        State.masterData.refining_batch_outputs = (await getLocalData('refining_batch_outputs')) || [];
        State.masterData.master_product_models = (await getLocalData('master_product_models')) || [];
        State.masterData.master_shrinkage_rules = (await getLocalData('master_shrinkage_rules')) || [];
        State.masterData.work_orders = (await getLocalData('work_orders')) || [];
        State.masterData.casting_trees = (await getLocalData('casting_trees')) || [];
        State.masterData.casting_tree_items = (await getLocalData('casting_tree_items')) || [];
        State.masterData.spk_routing_logs = (await getLocalData('spk_routing_logs')) || [];
        State.masterData.spk_stone_usages = (await getLocalData('spk_stone_usages')) || [];
        State.masterData.qa_qc_inspections = (await getLocalData('qa_qc_inspections')) || [];
        State.masterData.daily_metal_rates = (await getLocalData('daily_metal_rates')) || [];
        State.masterData.sku_specifications = (await getLocalData('sku_specifications')) || [];
        State.masterData.pricing_tiers = (await getLocalData('pricing_tiers')) || [];
        State.masterData.finished_goods_skus = (await getLocalData('finished_goods_skus')) || [];
        State.masterData.stock_transfers = (await getLocalData('stock_transfers')) || [];
        State.masterData.stock_transfer_items = (await getLocalData('stock_transfer_items')) || [];
        State.masterData.sales_orders_pos = (await getLocalData('sales_orders_pos')) || [];
        State.masterData.sales_order_items = (await getLocalData('sales_order_items')) || [];
        State.masterData.b2b_invoices = (await getLocalData('b2b_invoices')) || [];
        State.masterData.b2b_invoice_items = (await getLocalData('b2b_invoice_items')) || [];
        State.masterData.buyback_returns = (await getLocalData('buyback_returns')) || [];
        State.masterData.assets_and_consumables = (await getLocalData('assets_and_consumables')) || [];
        State.masterData.hr_employees_and_payroll = (await getLocalData('hr_employees_and_payroll')) || [];
        State.masterData.branches_and_partners = (await getLocalData('branches_and_partners')) || [];
        if (typeof populateOrderCatalogDropdowns === 'function') populateOrderCatalogDropdowns();
    } catch (e) {
        console.error('Gagal membaca master cache: ', e);
    }
}

// ==========================================================================
// 2. AUTHENTICATION & SESSION LAYER
// ==========================================================================

function checkSession() {
    const saved = localStorage.getItem('sovia_session');
    if (saved) {
        State.currentUser = JSON.parse(saved);
        showMainApp();
    } else {
        showPortalHub();
    }
}

function handleLogin(username, password) {
    const user = State.masterData.users.find((u) => u.username === username.toLowerCase() && u.password === password);
    if (user) {
        State.currentUser = user;
        localStorage.setItem('sovia_session', JSON.stringify(user));

        showToast('Login berhasil! Selamat bekerja.', 'success');
        showMainApp();
        if (navigator.onLine && CONFIG.GAS_API_URL) {
            pullDataFromServer();
        }
        return true;
    } else {
        showToast('Username atau password salah!', 'error');
        return false;
    }
}

function handleLogout() {
    State.currentUser = null;
    localStorage.removeItem('sovia_session');
    showToast('Berhasil keluar sistem.', 'info');
    showPortalHub();
}

// --- RBAC CAPABILITY HELPERS (BLUEPRINT v3.1) ---
function isAdminOrOwner(user = State.currentUser) {
    if (!user) return false;
    return ['Admin', 'OWNER_SUPER'].includes(user.role);
}

function hasHppAccess(user = State.currentUser) {
    if (!user) return false;
    if (user.can_view_hpp === true || String(user.can_view_hpp).toUpperCase() === 'TRUE') return true;
    return ['Admin', 'OWNER_SUPER', 'FINANCE_ACC', 'Accounting'].includes(user.role);
}

function getAllowedPanelsForRole(role) {
    if (['Admin', 'OWNER_SUPER'].includes(role)) {
        return ['dashboard-panel', 'sales-panel', 'accounting-panel', 'production-panel', 'logistic-panel', 'chat-panel', 'admin-panel'];
    }
    if (['Accounting', 'FINANCE_ACC'].includes(role)) {
        return ['dashboard-panel', 'accounting-panel', 'sales-panel', 'logistic-panel', 'chat-panel'];
    }
    if (['Production', 'HEAD_PROD', 'PROD_ADMIN'].includes(role)) {
        return ['dashboard-panel', 'production-panel', 'chat-panel'];
    }
    if (['Logistic', 'VAULT_LOGISTIC'].includes(role)) {
        return ['dashboard-panel', 'logistic-panel', 'chat-panel'];
    }
    // Sales / POS_CASHIER / BRANCH_MGR
    return ['dashboard-panel', 'sales-panel', 'chat-panel'];
}

function applySidebarRbac(user = State.currentUser) {
    if (!user) return;
    const allowed = getAllowedPanelsForRole(user.role);
    document.querySelectorAll('.sidebar-menu .menu-item').forEach((item) => {
        const target = item.dataset.target;
        item.style.display = allowed.includes(target) ? 'flex' : 'none';
    });
    // Hide orphan sidebar group labels when all items under that group are hidden
    document.querySelectorAll('.sidebar-menu .sidebar-group-label').forEach((lbl) => {
        let hasVisible = false;
        let next = lbl.nextElementSibling;
        while (next && !next.classList.contains('sidebar-group-label')) {
            if (next.classList.contains('menu-item') && next.style.display !== 'none') {
                hasVisible = true;
                break;
            }
            next = next.nextElementSibling;
        }
        lbl.style.display = hasVisible ? '' : 'none';
    });
}

// Verifies Admin Credentials in overlay modal (does not destroy current sales session)
function challengeAdminAccess(adminUser, adminPass) {
    const dbAdmin = State.masterData.users.find(
        (u) => ['Admin', 'OWNER_SUPER'].includes(u.role) && u.username === adminUser.toLowerCase() && u.password === adminPass
    );
    return !!dbAdmin;
}

// ==========================================================================
// 3. UI RENDERING & CLIENT ROUTER
// ==========================================================================

function showPortalHub() {
    document.querySelectorAll('.view-section').forEach((el) => el.classList.add('hidden'));
    document.getElementById('hub-view').classList.remove('hidden');
}

function showLoginScreen() {
    document.querySelectorAll('.view-section').forEach((el) => el.classList.add('hidden'));
    document.getElementById('login-view').classList.remove('hidden');
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
}

async function showMainApp() {
    document.querySelectorAll('.view-section').forEach((el) => el.classList.add('hidden'));
    document.getElementById('app-layout').classList.remove('hidden');

    // Populate user profile info in sidebar
    document.getElementById('user-display-name').textContent = State.currentUser.username;

    // Set display store/sales description
    let storeText = 'Semua Toko';
    if (State.currentUser.store_code !== 'ALL') {
        const branch = State.masterData.stores.find((s) => s.code === State.currentUser.store_code);
        storeText = branch ? branch.name : State.currentUser.store_code;
    }
    document.getElementById('user-display-role').textContent = `${State.currentUser.role} (${storeText})`;

    // Enforce role-based access to sidebar panels (Blueprint v3.1 RBAC)
    applySidebarRbac(State.currentUser);
    bindAllQuickTableFilters();

    // Default Greeting
    document.getElementById('dashboard-user-greeting').textContent = State.currentUser.username;

    // Load static selects
    populateSalesFormSelects();

    // Reset view panel
    switchPanel('dashboard-panel');

    // Refresh lists
    await refreshAllData();
}

function switchPanel(panelId, subTabId = null) {
    if (State.currentUser && !getAllowedPanelsForRole(State.currentUser.role).includes(panelId)) {
        showToast('Akses panel dibatasi sesuai role akun Anda.', 'warning');
        panelId = 'dashboard-panel';
    }
    State.currentPanel = panelId;

    // Update navbar active item
    document.querySelectorAll('.menu-item').forEach((btn) => {
        if (btn.dataset.target === panelId) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Toggle panels visibility
    document.querySelectorAll('.app-panel').forEach((p) => {
        if (p.id === panelId) {
            p.classList.add('active');
        } else {
            p.classList.remove('active');
        }
    });

    // Module definitions for Title & Breadcrumbs
    const moduleMap = {
        'dashboard-panel': { section: 'Ikhtisar', title: 'Dashboard Utama' },
        'sales-panel': { section: 'Operasional Bisnis', title: 'Sales & Transaksi Repair' },
        'accounting-panel': { section: 'Operasional Bisnis', title: 'Accounting & Kasir' },
        'production-panel': { section: 'Workshop & SCM', title: 'Manajemen Produksi' },
        'logistic-panel': { section: 'Workshop & SCM', title: 'Logistik & Inventaris' },
        'chat-panel': { section: 'Kolaborasi & Sistem', title: 'Diskusi & Chat' },
        'admin-panel': { section: 'Kolaborasi & Sistem', title: 'Master Data & Admin' }
    };

    const mod = moduleMap[panelId] || { section: 'Sistem', title: 'Panel' };
    const displayTitle = mod.title;

    if (panelId === 'chat-panel' && typeof renderChatPanel === 'function') {
        renderChatPanel();
    }

    const titleEl = document.getElementById('topbar-title');
    if (titleEl) titleEl.textContent = displayTitle;

    const bcSection = document.getElementById('bc-section');
    const bcPage = document.getElementById('bc-current-page');
    if (bcSection) bcSection.textContent = mod.section;
    if (bcPage) bcPage.textContent = displayTitle;

    if (subTabId) {
        switchSubTab(panelId, subTabId);
    }
}

function switchSubTab(panelId, tabId) {
    const panel = document.getElementById(panelId);
    if (!panel) return;
    let activeBtnTitle = '';
    panel.querySelectorAll('.admin-tab-btn').forEach((b) => {
        if (b.dataset.tab === tabId) {
            b.classList.add('active');
            activeBtnTitle = b.textContent.trim();
        } else {
            b.classList.remove('active');
        }
    });
    panel.querySelectorAll('.admin-tab-pane').forEach((p) => {
        if (p.id === tabId) {
            p.classList.add('active');
        } else {
            p.classList.remove('active');
        }
    });

    if (activeBtnTitle) {
        const bcPage = document.getElementById('bc-current-page');
        const titleEl = document.getElementById('topbar-title');
        if (bcPage && titleEl) {
            bcPage.textContent = `${titleEl.textContent} / ${activeBtnTitle}`;
        }
    }
}

// ==========================================================================
// 4. SALES FORM CONTROLLER & kalkulator
// ==========================================================================

// Populates form elements with materials, repairs, sizes, cities, etc.
function populateSalesFormSelects() {
    // 1. Ring Sizes (4.0 to 35.5 in steps of 0.5)
    const cowokSizeSelect = document.getElementById('cowok-size');
    const cewekSizeSelect = document.getElementById('cewek-size');

    let sizeOptions = '<option value="" disabled selected>Pilih Ukuran</option>';
    for (let s = 4.0; s <= 35.5; s += 0.5) {
        const val = s.toFixed(1);
        sizeOptions += `<option value="${val}">${val}</option>`;
    }
    setSafeHtml(cowokSizeSelect, sizeOptions);
    setSafeHtml(cewekSizeSelect, sizeOptions);

    // 2. Metals
    const cowokMetalSelect = document.getElementById('cowok-material');
    const cewekMetalSelect = document.getElementById('cewek-material');
    let metalOpts = '<option value="" disabled selected>Pilih Bahan</option>';
    State.masterData.metals.forEach((m) => {
        metalOpts += `<option value="${m.id}">${m.name}</option>`;
    });
    setSafeHtml(cowokMetalSelect, metalOpts);
    setSafeHtml(cewekMetalSelect, metalOpts);

    // 3. Repairs
    const cowokRepSelect = document.getElementById('cowok-repair-type');
    const cewekRepSelect = document.getElementById('cewek-repair-type');
    let repOpts = '<option value="" disabled selected>Pilih Jenis Repair</option>';
    State.masterData.repairs.forEach((r) => {
        repOpts += `<option value="${r.id}">${r.name}</option>`;
    });
    setSafeHtml(cowokRepSelect, repOpts);
    setSafeHtml(cewekRepSelect, repOpts);

    // 4. Cities
    const citySelect = document.getElementById('cust-city');
    let cityOpts = '<option value="" disabled selected>Pilih Kabupaten/Kota</option>';
    State.masterData.cities.forEach((c) => {
        cityOpts += `<option value="${c.city} (${c.province})">${c.city} - ${c.province}</option>`;
    });
    setSafeHtml(citySelect, cityOpts);

    // 5. Payment Methods
    const dp1Method = document.getElementById('dp1-method');
    const dp2Method = document.getElementById('dp2-method');
    let payOpts = '<option value="" disabled selected>Pilih Pembayaran</option>';
    State.masterData.payments.forEach((p) => {
        payOpts += `<option value="${p.id}">${p.name}</option>`;
    });
    setSafeHtml(dp1Method, payOpts);
    setSafeHtml(dp2Method, payOpts);
}

function addAdditionalItemRow(itemObject = null) {
    const tbody = document.getElementById('tbody-additional-items');
    const row = document.createElement('tr');
    const selEl = createDomEl('select', { className: 'row-item-select', style: { width: '100%' } });
    selEl.required = true;
    const defOpt = createDomEl('option', { text: 'Pilih Layanan/Barang' });
    defOpt.value = '';
    defOpt.disabled = true;
    defOpt.selected = true;
    selEl.appendChild(defOpt);
    State.masterData.catalog.forEach((c) => {
        const opt = createDomEl('option', { text: `${c.name} (${c.category})` });
        opt.value = c.name;
        selEl.appendChild(opt);
    });

    const qtyInp = createDomEl('input', { className: 'row-item-qty', style: { width: '80px' } });
    qtyInp.type = 'number';
    qtyInp.min = '1';
    qtyInp.value = itemObject ? itemObject.qty : 1;

    const priceInp = createDomEl('input', { className: 'row-item-price', style: { width: '140px' } });
    priceInp.type = 'number';
    priceInp.placeholder = '0';
    priceInp.value = itemObject ? itemObject.price : '';

    const subInp = createDomEl('input', { className: 'row-item-subtotal readonly-input', style: { width: '140px' } });
    subInp.type = 'text';
    subInp.readOnly = true;
    subInp.value = 'Rp 0';

    const trashBtn = createDomEl('button', {
        className: 'btn-trash-row',
        children: [createDomEl('i', { className: 'fa-regular fa-trash-can' })]
    });
    trashBtn.type = 'button';
    trashBtn.title = 'Hapus Baris';

    row.replaceChildren(
        createDomEl('td', { children: [selEl] }),
        createDomEl('td', { children: [qtyInp] }),
        createDomEl('td', { children: [priceInp] }),
        createDomEl('td', { children: [subInp] }),
        createDomEl('td', { children: [trashBtn] })
    );

    tbody.appendChild(row);

    // If preloading existing row
    if (itemObject) {
        row.querySelector('.row-item-select').value = itemObject.name;
        recalculateRowSubtotal(row);
    }

    // Attach listeners
    row.querySelector('.row-item-select').addEventListener('change', () => {
        const selectedName = row.querySelector('.row-item-select').value;
        const catalogItem = State.masterData.catalog.find((c) => c.name === selectedName);
        if (catalogItem) {
            row.querySelector('.row-item-price').value = catalogItem.price;
        }
        recalculateRowSubtotal(row);
        calculateFormPricing();
    });

    row.querySelector('.row-item-qty').addEventListener('input', () => {
        recalculateRowSubtotal(row);
        calculateFormPricing();
    });

    row.querySelector('.row-item-price').addEventListener('input', () => {
        recalculateRowSubtotal(row);
        calculateFormPricing();
    });

    row.querySelector('.btn-trash-row').addEventListener('click', () => {
        row.remove();
        calculateFormPricing();
    });
}

function recalculateRowSubtotal(row) {
    const qty = parseInt(row.querySelector('.row-item-qty').value) || 0;
    const price = parseFloat(row.querySelector('.row-item-price').value) || 0;
    const subtotal = qty * price;
    row.querySelector('.row-item-subtotal').value = formatRupiah(subtotal);
}

// Calculate full repair pricing instantly based on selections
function calculateRingPricing(type) {
    const active = document.getElementById(`ring-${type}-active`).checked;
    const isReproduct = document.getElementById(`${type}-is-reproduct`)?.checked || false;
    let price = 0;

    if (active) {
        const materialId = document.getElementById(`${type}-material`).value;
        const weight = parseFloat(document.getElementById(`${type}-weight`).value) || 0; // Ini sekarang adalah berat cincin lama/aktual
        const targetWeightNode = document.getElementById(`${type}-target-weight`);
        const targetWeight = targetWeightNode ? parseFloat(targetWeightNode.value) || 0 : 0;
        const repairId = document.getElementById(`${type}-repair-type`).value;

        const metal = State.masterData.metals.find((m) => m.id === materialId);
        const repair = State.masterData.repairs.find((r) => r.id === repairId);

        let metalPrice = 0;
        let customFee = 0;
        let repairFee = 0;

        if (metal) {
            if (isReproduct) {
                // Produksi ulang: kenakan biaya logam (selisih target - berat lama + 10% susut dari berat lama) + jasa full
                const neededWeight = Math.max(0, targetWeight - weight + weight * 0.1);
                metalPrice = metal.price_per_gram * neededWeight;
                customFee = metal.custom_fee;
                document.getElementById(`${type}-material-price-preview`).textContent =
                    `[Produksi Ulang] Kekurangan Logam + Susut: ${neededWeight.toFixed(3)} gr x ${formatRupiah(metal.price_per_gram)} | Jasa: ${formatRupiah(metal.custom_fee)}`;
            } else {
                // Repair biasa: TIDAK dikenakan biaya logam
                metalPrice = 0;
                customFee = 0;
                document.getElementById(`${type}-material-price-preview`).textContent =
                    `[Repair Biasa] Harga logam tidak dikenakan | Jasa: ${formatRupiah(metal.custom_fee)} (TIDAK DITAGIHKAN)`;
            }
        } else {
            document.getElementById(`${type}-material-price-preview`).textContent = `Harga: Rp 0/gr | Jasa: Rp 0`;
        }

        if (repair && !isReproduct) {
            // Jika reproduksi, biaya repair ditiadakan
            repairFee = repair.repair_fee;
            document.getElementById(`${type}-repair-fee-preview`).textContent =
                `Biaya repair: ${formatRupiah(repair.repair_fee)}`;
        } else {
            repairFee = 0;
            document.getElementById(`${type}-repair-fee-preview`).textContent = `Biaya repair: Rp 0`;
        }

        price = metalPrice + customFee + repairFee;

        // Populate calculators
        document.getElementById(`calc-${type}-metal-cost`).textContent = isReproduct
            ? formatRupiah(metalPrice)
            : 'Rp 0 (Repair Biasa)';
        document.getElementById(`calc-${type}-custom-fee`).textContent = isReproduct
            ? formatRupiah(customFee)
            : 'Rp 0 (Repair Biasa)';
        document.getElementById(`calc-${type}-repair-fee`).textContent = formatRupiah(repairFee);
        document.getElementById(`calc-${type}-subtotal`).textContent = formatRupiah(price);
    } else {
        document.getElementById(`calc-${type}-metal-cost`).textContent = 'Rp 0';
        document.getElementById(`calc-${type}-custom-fee`).textContent = 'Rp 0';
        document.getElementById(`calc-${type}-repair-fee`).textContent = 'Rp 0';
        document.getElementById(`calc-${type}-subtotal`).textContent = 'Rp 0';
    }

    return price;
}

function calculateFormPricing() {
    let additionalPrice = 0;
    let shippingFee = 0;

    // 1. Ring Cowok Pricing
    const cowokPrice = calculateRingPricing('cowok');

    // 2. Ring Cewek Pricing
    const cewekPrice = calculateRingPricing('cewek');

    // 3. Additional Items pricing
    const rows = document.querySelectorAll('#tbody-additional-items tr');
    rows.forEach((row) => {
        const qty = parseInt(row.querySelector('.row-item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.row-item-price').value) || 0;
        additionalPrice += qty * price;
    });
    document.getElementById('calc-additional-total').textContent = formatRupiah(additionalPrice);

    // 4. Shipping Destination Fee
    const selectedCity = document.getElementById('cust-city').value;
    if (selectedCity) {
        // extract city name by finding matching string
        const cityData = State.masterData.cities.find((c) => `${c.city} (${c.province})` === selectedCity);
        if (cityData) {
            shippingFee = cityData.shipping_fee;
            document.getElementById('shipping-fee-preview').textContent = `Ongkos kirim: ${formatRupiah(shippingFee)}`;
        }
    } else {
        document.getElementById('shipping-fee-preview').textContent = 'Ongkos kirim: Rp 0';
    }
    document.getElementById('calc-shipping-total').textContent = formatRupiah(shippingFee);

    // 5. Total Calculations
    const subtotalRings = cowokPrice + cewekPrice;
    document.getElementById('calc-rings-total').textContent = formatRupiah(subtotalRings);

    const grandTotal = subtotalRings + additionalPrice + shippingFee;
    document.getElementById('calc-grand-total').textContent = formatRupiah(grandTotal);

    // Min 80% Deposit
    const minDp = Math.round(grandTotal * 0.8);
    document.getElementById('calc-min-dp').textContent = formatRupiah(minDp);
}

// Generate unique Repair Number combo REP-STORECODE-YYMMDD-HHMMSS
function generateRepairID(storeCode) {
    const d = new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `REP-${storeCode.toUpperCase()}-${yy}${mm}${dd}-${hh}${min}${ss}`;
}

// Captures inputs into a JSON transaction object
async function getTransactionFromForm() {
    const date = document.getElementById('rep-date').value || new Date().toISOString().slice(0, 10);
    const deadline = document.getElementById('rep-deadline').value;

    // Retrieve base64 image values
    const cowokImg = await getImageBase64(document.getElementById('cowok-image').files[0], 'cowok-image-preview');
    const cewekImg = await getImageBase64(document.getElementById('cewek-image').files[0], 'cewek-image-preview');
    const warrantyImg = await getImageBase64(
        document.getElementById('warranty-image').files[0],
        'warranty-image-preview'
    );
    const dp1ReceiptImg = await getImageBase64(document.getElementById('dp1-image').files[0], 'dp1-image-preview');
    const dp2ReceiptImg = await getImageBase64(document.getElementById('dp2-image').files[0], 'dp2-image-preview');

    // Retrieve multi-row items
    const additionalRows = document.querySelectorAll('#tbody-additional-items tr');
    const additionalItems = [];
    additionalRows.forEach((row) => {
        const name = row.querySelector('.row-item-select').value;
        const qty = parseInt(row.querySelector('.row-item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.row-item-price').value) || 0;
        if (name) {
            additionalItems.push({ name, qty, price, subtotal: qty * price });
        }
    });

    const extractRingData = async (type, imgVar) => {
        const active = document.getElementById(`ring-${type}-active`).checked;
        const isRepro = document.getElementById(`${type}-is-reproduct`)?.checked;
        return {
            [`${type}_active`]: active ? 'TRUE' : 'FALSE',
            [`${type}_material`]: active ? document.getElementById(`${type}-material`).value : '',
            [`${type}_weight`]: active ? parseFloat(document.getElementById(`${type}-weight`).value) || 0 : 0,
            [`${type}_is_reproduct`]: active && isRepro ? 'TRUE' : 'FALSE',
            [`${type}_target_weight`]:
                active && isRepro ? parseFloat(document.getElementById(`${type}-target-weight`).value) || 0 : 0,
            [`${type}_size`]: active ? document.getElementById(`${type}-size`).value : '',
            [`${type}_repair_type`]: active ? document.getElementById(`${type}-repair-type`).value : '',
            [`${type}_engraving`]: active ? document.getElementById(`${type}-engraving`).value : '',
            [`${type}_image_url`]: imgVar || (State.activeEditId ? await getEditImage(`${type}_image_url`) : ''),
            [`${type}_notes`]: active ? document.getElementById(`${type}-notes`).value : ''
        };
    };

    const cowokData = await extractRingData('cowok', cowokImg);
    const cewekData = await extractRingData('cewek', cewekImg);

    // Formulate object
    const tx = {
        repair_number: document.getElementById('rep-number').value,
        order_category: document.getElementById('rep-order-category')?.value || 'REPAIR_SERVICE',
        date: date,
        deadline: deadline,
        store_sales_name: document.getElementById('rep-sales-store').value,
        customer_name: document.getElementById('cust-name').value,
        customer_phone: document.getElementById('cust-phone').value,
        customer_email: document.getElementById('cust-email')?.value.trim() || '',
        tracking_token: (State.activeEditId && State.activeEditTrackingToken) || ('TRK-' + Math.random().toString(36).slice(2, 10).toUpperCase()),
        portal_base_url: window.location.origin + window.location.pathname,
        customer_address: document.getElementById('cust-address').value,
        customer_city: document.getElementById('cust-city').value,

        ...cowokData,
        ...cewekData,

        additional_items_json: JSON.stringify(additionalItems),

        // Price subtotals
        cowok_price: parseFloat(document.getElementById('calc-cowok-subtotal').textContent.replace(/[^0-9]/g, '')) || 0,
        cewek_price: parseFloat(document.getElementById('calc-cewek-subtotal').textContent.replace(/[^0-9]/g, '')) || 0,
        additional_total:
            parseFloat(document.getElementById('calc-additional-total').textContent.replace(/[^0-9]/g, '')) || 0,
        shipping_fee:
            parseFloat(document.getElementById('calc-shipping-total').textContent.replace(/[^0-9]/g, '')) || 0,
        total_price: parseFloat(document.getElementById('calc-grand-total').textContent.replace(/[^0-9]/g, '')) || 0,
        min_dp: parseFloat(document.getElementById('calc-min-dp').textContent.replace(/[^0-9]/g, '')) || 0,

        warranty_image_url: warrantyImg || (State.activeEditId ? await getEditImage('warranty_image_url') : ''),

        // DP 1 details
        dp1_method: document.getElementById('dp1-method').value || '',
        dp1_amount: parseFloat(document.getElementById('dp1-amount').value) || 0,
        dp1_receipt_url: dp1ReceiptImg || (State.activeEditId ? await getEditImage('dp1_receipt_url') : ''),

        // DP 2 details
        dp2_method: document.getElementById('dp2-method').value || '',
        dp2_amount: parseFloat(document.getElementById('dp2-amount').value) || 0,
        dp2_receipt_url: dp2ReceiptImg || (State.activeEditId ? await getEditImage('dp2_receipt_url') : ''),

        dp_approval: State.activeEditId ? (await getEditImage('dp_approval')) || 'Pending' : 'Pending',
        pelunasan_approval: State.activeEditId ? (await getEditImage('pelunasan_approval')) || 'Pending' : 'Pending',
        render_model_url: State.activeEditId ? await getEditImage('render_model_url') : '',
        render_approval: State.activeEditId ? (await getEditImage('render_approval')) || 'Pending' : 'Pending',
        realpict_url: State.activeEditId ? await getEditImage('realpict_url') : '',
        realpict_approval: State.activeEditId ? (await getEditImage('realpict_approval')) || 'Pending' : 'Pending',
        refund_receipt_url: State.activeEditId ? await getEditImage('refund_receipt_url') : '',
        final_pickup_status: State.activeEditId ? (await getEditImage('final_pickup_status')) || 'Pending' : 'Pending',

        // Produksi ulang flag (true jika salah satu cincin dicentang produksi ulang)
        is_reproduct:
            document.getElementById('cowok-is-reproduct')?.checked ||
            document.getElementById('cewek-is-reproduct')?.checked
                ? 'TRUE'
                : 'FALSE',

        // QA/QC fields
        qa_status: State.activeEditId ? (await getEditImage('qa_status')) || 'Pending' : 'Pending',
        qa_notes: State.activeEditId ? (await getEditImage('qa_notes')) || '' : '',
        qa_checked_by: State.activeEditId ? (await getEditImage('qa_checked_by')) || '' : '',
        qa_checked_at: State.activeEditId ? (await getEditImage('qa_checked_at')) || '' : '',
        qc_status: State.activeEditId ? (await getEditImage('qc_status')) || 'Pending' : 'Pending',
        qc_notes: State.activeEditId ? (await getEditImage('qc_notes')) || '' : '',
        qc_checked_by: State.activeEditId ? (await getEditImage('qc_checked_by')) || '' : '',
        qc_checked_at: State.activeEditId ? (await getEditImage('qc_checked_at')) || '' : '',

        status: 'Pending Sync',
        created_by: State.currentUser.username,
        created_at: new Date().toISOString()
    };
    return tx;
}

// Utility to preserve base64 if user doesn't re-upload image while editing
async function getEditImage(field) {
    if (!State.activeEditId) return '';
    try {
        const txs = await getLocalData('repair_transactions');
        const match = txs.find((t) => t.repair_number === State.activeEditId);
        return match ? match[field] || '' : '';
    } catch (e) {
        return '';
    }
}

// Utility to convert file inputs to Base64 async strings
function getImageBase64(file, previewId) {
    return new Promise((resolve) => {
        if (!file) {
            // Check if preview already contains image
            const previewEl = document.getElementById(previewId);
            const img = previewEl.querySelector('img');
            if (img) return resolve(img.src);
            return resolve('');
        }
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
    });
}

// Populates form inputs for edit operations
async function populateFormForEdit(tx) {
    State.activeEditId = tx.repair_number;
    switchPanel('sales-panel');
    switchSubTab('sales-panel', 'tab-sales-form');

    const banner = document.getElementById('sales-form-mode-banner');
    if (banner) {
        banner.classList.remove('hidden');
        document.getElementById('banner-mode-title').textContent = `Mode Edit Transaksi (${tx.repair_number})`;
        document.getElementById('banner-mode-desc').textContent = `Sedang mengedit data ${tx.customer_name}. Simpan untuk memperbarui transaksi.`;
    }
    const heading = document.getElementById('sales-form-heading');
    if (heading) setSafeHtml(heading, `<i class="fa-solid fa-pen-to-square"></i> Edit Formulir Repair: ${tx.repair_number}`);

    document.getElementById('rep-number').value = tx.repair_number;
    if (document.getElementById('rep-order-category')) {
        document.getElementById('rep-order-category').value = tx.order_category || 'REPAIR_SERVICE';
    }
    document.getElementById('rep-date').value = tx.date;
    document.getElementById('rep-deadline').value = tx.deadline;
    document.getElementById('rep-sales-store').value = tx.store_sales_name;
    document.getElementById('cust-name').value = tx.customer_name;
    document.getElementById('cust-phone').value = tx.customer_phone;
    if (document.getElementById('cust-email')) document.getElementById('cust-email').value = tx.customer_email || '';
    State.activeEditTrackingToken = tx.tracking_token || '';
    document.getElementById('cust-address').value = tx.customer_address;
    document.getElementById('cust-city').value = tx.customer_city;

    const populateRingEdit = (type, active) => {
        document.getElementById(`ring-${type}-active`).checked = active;
        toggleRingCardActive(type, active);
        if (active) {
            document.getElementById(`${type}-material`).value = tx[`${type}_material`];
            document.getElementById(`${type}-weight`).value = tx[`${type}_weight`];
            document.getElementById(`${type}-size`).value = tx[`${type}_size`];
            document.getElementById(`${type}-repair-type`).value = tx[`${type}_repair_type`];
            document.getElementById(`${type}-engraving`).value = tx[`${type}_engraving`];
            document.getElementById(`${type}-notes`).value = tx[`${type}_notes`];

            const isRepro = String(tx[`${type}_is_reproduct`]).toUpperCase() === 'TRUE';
            const cb = document.getElementById(`${type}-is-reproduct`);
            if (cb) {
                cb.checked = isRepro;
                const oldWeightGrp = document.getElementById(`${type}-old-weight-group`);
                const repairTypeSelect = document.getElementById(`${type}-repair-type`);
                if (isRepro) {
                    oldWeightGrp.classList.remove('hidden');
                    repairTypeSelect.disabled = true;
                    document.getElementById(`${type}-target-weight`).value = tx[`${type}_target_weight`] || '';
                } else {
                    oldWeightGrp.classList.add('hidden');
                    repairTypeSelect.disabled = false;
                }
            }

            setUploadPreview(`${type}-image-preview`, tx[`${type}_image_url`], `cincin ${type}`);
        } else {
            resetRingCardFields(type);
        }
    };

    populateRingEdit('cowok', String(tx.cowok_active).toUpperCase() === 'TRUE');
    populateRingEdit('cewek', String(tx.cewek_active).toUpperCase() === 'TRUE');

    // Additional items
    document.getElementById('tbody-additional-items').replaceChildren();
    const addItems = JSON.parse(tx.additional_items_json || '[]');
    addItems.forEach((item) => addAdditionalItemRow(item));

    // Warranty card
    setUploadPreview('warranty-image-preview', tx.warranty_image_url, 'kartu garansi');

    // Payments
    document.getElementById('dp1-method').value = tx.dp1_method;
    document.getElementById('dp1-amount').value = tx.dp1_amount;
    setUploadPreview('dp1-image-preview', tx.dp1_receipt_url, 'resi DP 1');

    document.getElementById('dp2-method').value = tx.dp2_method;
    document.getElementById('dp2-amount').value = tx.dp2_amount;
    setUploadPreview('dp2-image-preview', tx.dp2_receipt_url, 'resi DP 2');

    calculateFormPricing();

    // Smooth scroll back to form top
    document.getElementById('content-panel').scrollTo({ top: 0, behavior: 'smooth' });
}

function setUploadPreview(previewId, imgUrl, textLabel) {
    const p = document.getElementById(previewId);
    if (imgUrl) {
        setSafeHtml(p, `<img src="${resolveImageUrl(imgUrl)}" alt="Preview ${textLabel}"><span style="margin-top:6px); font-size:10px; color:var(--text-muted);">Ubah Foto</span>`);
    } else {
        setSafeHtml(p, `<i class="fa-solid fa-cloud-arrow-up"></i><span>Klik untuk unggah foto ${textLabel}</span>`);
    }
}

function resetForm() {
    State.activeEditId = null;
    document.getElementById('repair-entry-form').reset();

    const banner = document.getElementById('sales-form-mode-banner');
    if (banner) banner.classList.add('hidden');
    const heading = document.getElementById('sales-form-heading');
    if (heading) setSafeHtml(heading, '<i class="fa-solid fa-file-signature"></i> Formulir Data Repair Cincin');

    if (State.currentUser) {
        // Regenerate unique number
        let branchCode = State.currentUser.store_code === 'ALL' ? 'HQ' : State.currentUser.store_code;
        document.getElementById('rep-number').value = generateRepairID(branchCode);

        // Auto populate sales/store
        const activeStore = State.masterData.stores.find((s) => s.code === State.currentUser.store_code);
        const storeDesc = activeStore ? activeStore.name : 'Corporate Headquarters';
        document.getElementById('rep-sales-store').value = `${storeDesc} (${State.currentUser.username})`;
    } else {
        document.getElementById('rep-number').value = '';
        document.getElementById('rep-sales-store').value = '';
    }

    // Reset ring checks & panels
    document.getElementById('ring-cowok-active').checked = true;
    document.getElementById('ring-cewek-active').checked = true;
    toggleRingCardActive('cowok', true);
    toggleRingCardActive('cewek', true);

    resetRingCardFields('cowok');
    resetRingCardFields('cewek');

    // Clear additional items table
    document.getElementById('tbody-additional-items').replaceChildren();

    // Reset dates
    const today = new Date().toISOString().slice(0, 10);
    document.getElementById('rep-date').value = today;

    // Target deadline default to 7 days from now
    const d = new Date();
    d.setDate(d.getDate() + 7);
    document.getElementById('rep-deadline').value = d.toISOString().slice(0, 10);

    calculateFormPricing();
}

function resetRingCardFields(prefix) {
    document.getElementById(`${prefix}-material`).value = '';
    document.getElementById(`${prefix}-weight`).value = '';
    document.getElementById(`${prefix}-size`).value = '';
    document.getElementById(`${prefix}-repair-type`).value = '';
    document.getElementById(`${prefix}-engraving`).value = '';
    document.getElementById(`${prefix}-notes`).value = '';
    document.getElementById(`${prefix}-image`).value = '';

    const cb = document.getElementById(`${prefix}-is-reproduct`);
    if (cb) {
        cb.checked = false;
        document.getElementById(`${prefix}-old-weight-group`).classList.add('hidden');
        document.getElementById(`${prefix}-target-weight`).value = '';
        document.getElementById(`${prefix}-repair-type`).disabled = false;
    }
    setUploadPreview(`${prefix}-image-preview`, '', `cincin ${prefix}`);
}

function toggleRingCardActive(prefix, active) {
    const card = document.getElementById(`card-ring-${prefix}`);
    if (active) {
        card.classList.remove('disabled');
    } else {
        card.classList.add('disabled');
    }
}

// Validate that necessary inputs are provided correctly
function validateRepairForm() {
    const name = document.getElementById('cust-name').value.trim();
    const phone = document.getElementById('cust-phone').value.trim();
    const address = document.getElementById('cust-address').value.trim();
    const city = document.getElementById('cust-city').value;
    const deadline = document.getElementById('rep-deadline').value;

    if (!deadline) {
        showToast('Mohon tentukan tanggal deadline perbaikan!', 'warning');
        return false;
    }
    if (!name || !phone || !address || !city) {
        showToast('Informasi customer dan alamat kirim wajib diisi lengkap!', 'warning');
        return false;
    }

    const cowokActive = document.getElementById('ring-cowok-active').checked;
    const cewekActive = document.getElementById('ring-cewek-active').checked;

    if (!cowokActive && !cewekActive) {
        showToast('Aktifkan minimal salah satu produk cincin (Cowok / Cewek)!', 'warning');
        return false;
    }

    if (cowokActive) {
        const material = document.getElementById('cowok-material').value;
        const weight = parseFloat(document.getElementById('cowok-weight').value) || 0;
        const size = document.getElementById('cowok-size').value;
        const repType = document.getElementById('cowok-repair-type').value;
        const isReproduct = document.getElementById('cowok-is-reproduct').checked;
        const targetWeight = parseFloat(document.getElementById('cowok-target-weight').value) || 0;

        if (!material || weight <= 0 || !size || (!isReproduct && !repType) || (isReproduct && targetWeight <= 0)) {
            showToast(
                'Informasi cincin cowok belum diisi lengkap (Bahan, Berat, Ukuran, Repair/Target Baru)!',
                'warning'
            );
            return false;
        }
    }

    if (cewekActive) {
        const material = document.getElementById('cewek-material').value;
        const weight = parseFloat(document.getElementById('cewek-weight').value) || 0;
        const size = document.getElementById('cewek-size').value;
        const repType = document.getElementById('cewek-repair-type').value;
        const isReproduct = document.getElementById('cewek-is-reproduct').checked;
        const targetWeight = parseFloat(document.getElementById('cewek-target-weight').value) || 0;

        if (!material || weight <= 0 || !size || (!isReproduct && !repType) || (isReproduct && targetWeight <= 0)) {
            showToast(
                'Informasi cincin cewek belum diisi lengkap (Bahan, Berat, Ukuran, Repair/Target Baru)!',
                'warning'
            );
            return false;
        }
    }

    const dp1 = parseFloat(document.getElementById('dp1-amount').value) || 0;
    const dp1Method = document.getElementById('dp1-method').value;

    if (dp1 <= 0 || !dp1Method) {
        showToast('Wajib melampirkan metode & nominal DP ke-1 minimal!', 'warning');
        return false;
    }

    return true;
}

// ==========================================================================
// 5. TRANSACTION RENDERING & HISTORY
// ==========================================================================

async function renderRepairHistory() {
    const list = await getLocalData('repair_transactions');
    const searchQuery = document.getElementById('history-search').value.toLowerCase();
    const statusFilter = document.getElementById('history-status-filter').value;

    // Sort transactions reverse-chronologically (newest first)
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const tbody = document.getElementById('tbody-repair-history');
    tbody.replaceChildren();

    let matchCount = 0;

    list.forEach((tx) => {
        // Apply text filter
        const matchesSearch =
            tx.repair_number.toLowerCase().includes(searchQuery) ||
            tx.customer_name.toLowerCase().includes(searchQuery) ||
            tx.customer_phone.includes(searchQuery);

        // Apply status filter
        const matchesStatus = statusFilter === 'ALL' || tx.status === statusFilter;

        if (matchesSearch && matchesStatus) {
            matchCount++;

            // Format status badge
            let badgeClass = 'badge warning';
            let statusLabel = tx.status;
            if (tx.status === 'Synced') {
                badgeClass = 'badge success';
                statusLabel = 'Synced';
            } else if (tx.status === 'Completed') {
                badgeClass = 'badge primary';
                statusLabel = 'Selesai';
            } else if (tx.status === 'Draft') {
                badgeClass = 'badge';
                statusLabel = 'Draft';
            }

            const tr = document.createElement('tr');
            setSafeHtml(tr, `
                <td><strong>${tx.repair_number}</strong></td>
                <td>${formatSimpleDate(tx.date)}</td>
                <td>${formatSimpleDate(tx.deadline)}</td>
                <td>
                    <div><strong>${tx.customer_name}</strong></div>
                    <div style="font-size:11px; color:var(--text-muted);">${tx.customer_phone}</div>
                </td>
                <td>${tx.store_sales_name.split(' (')[0]}</td>
                <td><strong>${formatRupiah(tx.total_price)}</strong></td>
                <td>${formatRupiah(tx.dp1_amount + tx.dp2_amount)}</td>
                <td><span class="${badgeClass}">${statusLabel}</span></td>
                <td>
                    <div class="action-buttons-flex">
                        <button class="action-btn-circle btn-h-progress" data-id="${tx.repair_number}" title="Detail & Progress Pelacakan" style="background: rgba(197, 168, 92, 0.15); color: var(--gold); border-color: var(--gold);"><i class="fa-solid fa-bars-progress"></i></button>
                        <button class="action-btn-circle btn-h-print-form" data-id="${tx.repair_number}" title="Cetak Form Pengerjaan"><i class="fa-solid fa-file-invoice"></i></button>
                        <button class="action-btn-circle btn-h-print-receipt" data-id="${tx.repair_number}" title="Cetak Nota"><i class="fa-solid fa-receipt"></i></button>
                        <button class="action-btn-circle btn-h-whatsapp" data-id="${tx.repair_number}" title="Kirim Resi via WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>
                        <button class="action-btn-circle btn-h-edit" data-id="${tx.repair_number}" title="Edit Data"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button class="action-btn-circle trash btn-h-delete" data-id="${tx.repair_number}" title="Hapus"><i class="fa-regular fa-trash-can"></i></button>
                    </div>
                </td>
            `);
            tbody.appendChild(tr);
        }
    });

    if (matchCount === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="9">Tidak ada riwayat transaksi repair ditemukan.</td></tr>`);
    }

    // Bind item actions click listeners
    document.querySelectorAll('.btn-h-progress').forEach((btn) => {
        btn.addEventListener('click', () => showSalesDetailModal(btn.dataset.id));
    });
    document.querySelectorAll('.btn-h-print-form').forEach((btn) => {
        btn.addEventListener('click', () => showReceiptPrintModal(btn.dataset.id, 'FORM'));
    });
    document.querySelectorAll('.btn-h-print-receipt').forEach((btn) => {
        btn.addEventListener('click', () => showReceiptPrintModal(btn.dataset.id, 'RECEIPT'));
    });
    document.querySelectorAll('.btn-h-whatsapp').forEach((btn) => {
        btn.addEventListener('click', () => triggerWhatsAppNotification(btn.dataset.id));
    });
    document.querySelectorAll('.btn-h-edit').forEach((btn) => {
        btn.addEventListener('click', () => triggerProtectedAction(btn.dataset.id, 'EDIT'));
    });
    document.querySelectorAll('.btn-h-delete').forEach((btn) => {
        btn.addEventListener('click', () => triggerProtectedAction(btn.dataset.id, 'DELETE'));
    });
}

// Handles verification workflow for protected actions (Edit/Delete)
function triggerProtectedAction(repairNum, actionType) {
    if (State.currentUser.role === 'Admin') {
        executeProtectedAction(repairNum, actionType);
    } else {
        // Sales / other role requires explicit admin approval
        const modal = document.getElementById('admin-auth-modal');
        modal.classList.remove('hidden');
        document.getElementById('auth-admin-username').value = '';
        document.getElementById('auth-admin-password').value = '';
        document.getElementById('auth-error-msg').classList.add('hidden');

        // Define temporarily in modal element for click handlers to read
        modal.dataset.pendingNum = repairNum;
        modal.dataset.pendingAction = actionType;
    }
}

async function executeProtectedAction(repairNum, actionType) {
    const txs = await getLocalData('repair_transactions');
    const match = txs.find((t) => t.repair_number === repairNum);
    if (!match) return;

    if (actionType === 'EDIT') {
        populateFormForEdit(match);
        showToast(`Form repair ${repairNum} berhasil dimuat untuk pengeditan!`, 'info');
    } else if (actionType === 'DELETE') {
        if (confirm(`Apakah Anda yakin ingin menghapus data repair ${repairNum}?`)) {
            await deleteLocalData('repair_transactions', repairNum);

            // Queue sync deletion task to sheets
            await queueSyncTask('DELETE_REPAIR', { repair_number: repairNum });

            showToast(`Repair ${repairNum} berhasil dihapus dari perangkat!`, 'success');
            await refreshAllData();
        }
    }
}

// --- RENDERING SUBSIDIARY OPERATIONAL BOARDS ---

async function renderAccountingBoard() {
    const list = await getLocalData('repair_transactions');

    // 1. Calculate P&L global stats
    let totalOmset = 0;
    let totalPiutang = 0;
    let totalHpp = 0;
    let totalLaba = 0;

    list.forEach((tx) => {
        const dpTotal = (parseFloat(tx.dp1_amount) || 0) + (parseFloat(tx.dp2_amount) || 0);
        const totalPrice = parseFloat(tx.total_price) || 0;
        const outstanding = totalPrice - dpTotal;

        totalOmset += totalPrice;
        if (outstanding > 0) {
            totalPiutang += outstanding;
        }

        const hppVal = calculateTransactionHPP(tx);
        totalHpp += hppVal;
    });

    totalLaba = totalOmset - totalHpp;

    const canSeeHpp = hasHppAccess();
    document.getElementById('acc-stat-total-omset').textContent = formatRupiah(totalOmset);
    document.getElementById('acc-stat-total-piutang').textContent = formatRupiah(totalPiutang);
    document.getElementById('acc-stat-total-hpp').textContent = canSeeHpp ? formatRupiah(totalHpp) : 'Rp •••••• (Terbatas)';
    document.getElementById('acc-stat-total-laba').textContent = canSeeHpp ? formatRupiah(totalLaba) : 'Rp •••••• (Terbatas)';

    if (typeof renderAccountingLedgerTab === 'function') renderAccountingLedgerTab();
    if (typeof renderAccountingPeriodsTab === 'function') renderAccountingPeriodsTab();
    if (typeof renderAccountingAuditTab === 'function') renderAccountingAuditTab();

    // 2. Multi-priority Sorting
    function getAccountingPriorityScore(tx) {
        if (tx.dp_approval === 'Pending') {
            return 1;
        }
        if (tx.pelunasan_approval === 'Pending' && ((parseFloat(tx.dp2_amount) || 0) > 0 || tx.dp2_method)) {
            return 2;
        }
        const dp1 = parseFloat(tx.dp1_amount) || 0;
        const totalPrice = parseFloat(tx.total_price) || 0;
        if (
            dp1 > totalPrice &&
            (!tx.refund_receipt_url || tx.refund_receipt_url === '' || tx.refund_receipt_url === '[Gagal Upload]')
        ) {
            return 3;
        }
        return 4;
    }

    list.sort((a, b) => {
        const scoreA = getAccountingPriorityScore(a);
        const scoreB = getAccountingPriorityScore(b);
        if (scoreA !== scoreB) {
            return scoreA - scoreB;
        }
        return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

    const tbody = document.getElementById('tbody-accounting-repairs');
    tbody.replaceChildren();

    const searchVal = (document.getElementById('accounting-search')?.value || '').trim().toLowerCase();
    const filterVal = document.getElementById('accounting-status-filter')?.value || 'ALL';

    let records = 0;

    list.forEach((tx) => {
        const dpTotal = (parseFloat(tx.dp1_amount) || 0) + (parseFloat(tx.dp2_amount) || 0);
        const totalPrice = parseFloat(tx.total_price) || 0;
        const outstanding = totalPrice - dpTotal;

        // Apply search filter
        if (searchVal) {
            const matchSearch =
                tx.repair_number.toLowerCase().includes(searchVal) ||
                tx.customer_name.toLowerCase().includes(searchVal) ||
                (tx.customer_phone && tx.customer_phone.includes(searchVal));
            if (!matchSearch) return;
        }

        // Apply status filter
        if (filterVal === 'PENDING_APPROVAL') {
            const needsApproval =
                tx.dp_approval === 'Pending' ||
                (tx.pelunasan_approval === 'Pending' && ((parseFloat(tx.dp2_amount) || 0) > 0 || tx.dp2_method));
            if (!needsApproval) return;
        } else if (filterVal === 'UNPAID') {
            if (outstanding <= 0) return;
        } else if (filterVal === 'PAID') {
            if (outstanding > 0) return;
        } else if (filterVal === 'REFUND') {
            const dp1 = parseFloat(tx.dp1_amount) || 0;
            if (dp1 <= totalPrice) return;
        }

        records++;
        const payStatus = outstanding <= 0 ? 'Lunas' : 'Belum Lunas';
        const badgeClass = outstanding <= 0 ? 'badge success' : 'badge danger';

        const hppVal = calculateTransactionHPP(tx);

        // Build clickable thumbnails
        let mediaHtml = '<div style="display:flex; gap:6px; flex-wrap:wrap;">';
        let mediaCount = 0;
        if (tx.dp1_receipt_url && tx.dp1_receipt_url !== '[Gagal Upload Gambar]') {
            mediaHtml += `<img src="${resolveImageUrl(tx.dp1_receipt_url)}" class="img-thumbnail-link" data-url="${tx.dp1_receipt_url}" data-caption="Bukti DP 1 - ${tx.repair_number}" title="Bukti DP 1" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">`;
            mediaCount++;
        }
        if (tx.dp2_receipt_url && tx.dp2_receipt_url !== '[Gagal Upload Gambar]') {
            mediaHtml += `<img src="${resolveImageUrl(tx.dp2_receipt_url)}" class="img-thumbnail-link" data-url="${tx.dp2_receipt_url}" data-caption="Bukti DP 2 / Pelunasan - ${tx.repair_number}" title="Bukti DP 2 / Pelunasan" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">`;
            mediaCount++;
        }
        if (tx.warranty_image_url && tx.warranty_image_url !== '[Gagal Upload Gambar]') {
            mediaHtml += `<img src="${resolveImageUrl(tx.warranty_image_url)}" class="img-thumbnail-link" data-url="${tx.warranty_image_url}" data-caption="Kartu Garansi - ${tx.repair_number}" title="Kartu Garansi" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">`;
            mediaCount++;
        }
        if (tx.refund_receipt_url && tx.refund_receipt_url !== '[Gagal Upload]') {
            mediaHtml += `<img src="${resolveImageUrl(tx.refund_receipt_url)}" class="img-thumbnail-link" data-url="${tx.refund_receipt_url}" data-caption="Bukti Refund DP - ${tx.repair_number}" title="Bukti Refund DP" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">`;
            mediaCount++;
        }
        if (mediaCount === 0) {
            mediaHtml += '<span style="color:var(--text-muted); font-size:11px;">Tidak ada bukti</span>';
        }
        mediaHtml += '</div>';

        // Actions flex
        let actionsHtml = `<div class="action-buttons-flex" style="flex-direction:column; gap:4px; align-items:flex-start;">`;

        if (tx.dp_approval === 'Pending') {
            actionsHtml += `<button class="premium-btn btn-acc-approve-dp" data-id="${tx.repair_number}" style="padding: 4px 8px; font-size: 11px; width: 100%; text-align: left;"><i class="fa-solid fa-circle-check"></i> Setujui DP</button>`;
        }
        if (tx.pelunasan_approval === 'Pending' && ((parseFloat(tx.dp2_amount) || 0) > 0 || tx.dp2_method)) {
            actionsHtml += `<button class="premium-btn btn-acc-approve-pelunasan" data-id="${tx.repair_number}" style="padding: 4px 8px; font-size: 11px; width: 100%; text-align: left;"><i class="fa-solid fa-circle-check"></i> Setujui Pelunasan</button>`;
        }

        const dp1Val = parseFloat(tx.dp1_amount) || 0;
        const totalVal = parseFloat(tx.total_price) || 0;
        if (
            dp1Val > totalVal &&
            (!tx.refund_receipt_url || tx.refund_receipt_url === '' || tx.refund_receipt_url === '[Gagal Upload]')
        ) {
            actionsHtml += `
            <div style="width: 100%;">
                <label class="premium-btn btn-accent" style="padding: 4px 8px; font-size: 11px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; width: 100%; box-sizing: border-box;">
                    <i class="fa-solid fa-upload"></i> Bukti Refund
                    <input type="file" class="input-refund-file" data-id="${tx.repair_number}" accept="image/*" style="display: none;">
                </label>
            </div>`;
        }

        actionsHtml += `
            <button class="action-btn-circle btn-acc-update" data-id="${tx.repair_number}" title="Update Pembayaran / Pelunasan" style="align-self: center;"><i class="fa-solid fa-circle-dollar-to-slot"></i></button>
        </div>`;

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${tx.repair_number}</strong></td>
            <td>${tx.customer_name}</td>
            <td>${mediaHtml}</td>
            <td>${formatRupiah(totalPrice)}</td>
            <td><strong>${formatRupiah(hppVal)}</strong></td>
            <td>${formatRupiah(dpTotal)}</td>
            <td><strong class="${outstanding > 0 ? 'text-gradient' : ''}">${formatRupiah(Math.max(0, outstanding))}</strong></td>
            <td><span class="${badgeClass}">${payStatus}</span></td>
            <td>${actionsHtml}</td>
        `);
        tbody.appendChild(tr);
    });

    if (records === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="9">Belum ada data keuangan.</td></tr>`);
    }

    // Attach listener to update payment DP 2 / Edit Payment
    document.querySelectorAll('.btn-acc-update').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === btn.dataset.id);
            if (match) {
                populateFormForEdit(match);
                showToast(`Formulir pembayaran ${match.repair_number} siap disesuaikan di Sales Tab!`, 'info');
                switchPanel('sales-panel');
            }
        });
    });

    // DP Approval Listener
    tbody.querySelectorAll('.btn-acc-approve-dp').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            showToast('Memproses approval DP...', 'info');
            try {
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.dp_approval = 'Approved';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: id, dp_approval: 'Approved' });
                runBackgroundSync();

                showToast(`DP untuk perbaikan ${id} berhasil disetujui!`, 'success');
                await renderAccountingBoard();
            } catch (err) {
                console.error(err);
                showToast('Gagal menyetujui DP.', 'error');
            }
        });
    });

    // Pelunasan Approval Listener
    tbody.querySelectorAll('.btn-acc-approve-pelunasan').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            showToast('Memproses approval pelunasan...', 'info');
            try {
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.pelunasan_approval = 'Approved';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: id, pelunasan_approval: 'Approved' });
                runBackgroundSync();

                showToast(`Pelunasan untuk perbaikan ${id} berhasil disetujui!`, 'success');
                await renderAccountingBoard();
            } catch (err) {
                console.error(err);
                showToast('Gagal menyetujui pelunasan.', 'error');
            }
        });
    });

    // Refund Upload Listener
    tbody.querySelectorAll('.input-refund-file').forEach((input) => {
        input.addEventListener('change', async (e) => {
            const id = input.dataset.id;
            const file = e.target.files[0];
            if (!file) return;

            showToast('Membaca file & mengunggah bukti refund...', 'info');
            try {
                const base64Data = await getFileBase64(file);
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.refund_receipt_url = base64Data;
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: id, refund_receipt_url: base64Data });
                runBackgroundSync();

                showToast(`Bukti refund perbaikan ${id} berhasil diunggah!`, 'success');
                await renderAccountingBoard();
            } catch (err) {
                console.error(err);
                showToast('Gagal mengunggah bukti refund.', 'error');
            }
        });
    });
}

async function renderProductionBoard() {
    const list = await getLocalData('repair_transactions');
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const tbody = document.getElementById('tbody-production-list');
    tbody.replaceChildren();
    let count = 0;

    list.forEach((tx) => {
        // Filter out transactions that do not have dp_approval === 'Approved'
        if (tx.dp_approval !== 'Approved') {
            return;
        }

        count++;
        // Fetch metals & repair names
        const cowokMetal = State.masterData.metals.find((m) => m.id === tx.cowok_material);
        const cowokRep = State.masterData.repairs.find((r) => r.id === tx.cowok_repair_type);
        const cewekMetal = State.masterData.metals.find((m) => m.id === tx.cewek_material);
        const cewekRep = State.masterData.repairs.find((r) => r.id === tx.cewek_repair_type);

        const cowokDesc =
            String(tx.cowok_active).toUpperCase() === 'TRUE'
                ? `
            <div>${cowokMetal?.name || ''} (Sz: ${tx.cowok_size}) - ${cowokRep?.name || ''}</div>
            <div style="display:flex; gap:6px; margin-top:4px; flex-wrap:wrap;">
                ${tx.cowok_image_url && tx.cowok_image_url !== '[Gagal Upload Gambar]' ? `<img src="${resolveImageUrl(tx.cowok_image_url)}" class="img-thumbnail-link" data-url="${tx.cowok_image_url}" data-caption="Foto Model Cowok - ${tx.repair_number}" title="Foto Model Cowok" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
                ${tx.render_cowok_url && tx.render_cowok_url !== '[Gagal Upload]' ? `<img src="${resolveImageUrl(tx.render_cowok_url)}" class="img-thumbnail-link" data-url="${tx.render_cowok_url}" data-caption="Render 3D Cowok - ${tx.repair_number}" title="Render 3D Cowok" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
                ${tx.realpict_url && tx.realpict_url !== '[Gagal Upload]' ? `<img src="${resolveImageUrl(tx.realpict_url)}" class="img-thumbnail-link" data-url="${tx.realpict_url}" data-caption="Realpict Cowok - ${tx.repair_number}" title="Realpict" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
            </div>
        `
                : '<em>Nonaktif</em>';

        let cewekDesc =
            String(tx.cewek_active).toUpperCase() === 'TRUE'
                ? `
            <div>${cewekMetal?.name || ''} (Sz: ${tx.cewek_size}) - ${cewekRep?.name || ''}</div>
            <div style="display:flex; gap:6px; margin-top:4px; flex-wrap:wrap;">
                ${tx.cewek_image_url && tx.cewek_image_url !== '[Gagal Upload Gambar]' ? `<img src="${resolveImageUrl(tx.cewek_image_url)}" class="img-thumbnail-link" data-url="${tx.cewek_image_url}" data-caption="Foto Model Cewek - ${tx.repair_number}" title="Foto Model Cewek" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
                ${tx.render_cewek_url && tx.render_cewek_url !== '[Gagal Upload]' ? `<img src="${resolveImageUrl(tx.render_cewek_url)}" class="img-thumbnail-link" data-url="${tx.render_cewek_url}" data-caption="Render 3D Cewek - ${tx.repair_number}" title="Render 3D Cewek" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
                ${tx.realpict_url && tx.realpict_url !== '[Gagal Upload]' ? `<img src="${resolveImageUrl(tx.realpict_url)}" class="img-thumbnail-link" data-url="${tx.realpict_url}" data-caption="Realpict Cewek - ${tx.repair_number}" title="Realpict" style="width:30px; height:30px; border-radius:4px; object-fit:cover; border:1px solid var(--border-color); cursor:pointer;">` : ''}
            </div>
        `
                : '<em>Nonaktif</em>';

        // Workshop assignment
        const currentWorkshop = tx.assigned_workshop || 'Belum Ditugaskan';

        // Production Status
        let statusBadge = `<span class="badge warning">Antrean</span>`;
        if (tx.production_status === 'Active') {
            statusBadge = `<span class="badge primary">Pengerjaan</span>`;
        } else if (tx.production_status === 'Completed') {
            statusBadge = `<span class="badge success">Selesai</span>`;
        }

        // QA/QC Status badges
        const qaBadge =
            tx.qa_status === 'Passed'
                ? `<span class="badge-qa passed">QA ✓</span>`
                : tx.qa_status === 'Failed'
                  ? `<span class="badge-qa failed">QA ✗</span>`
                  : tx.production_status === 'Completed'
                    ? `<span class="badge-qa pending">QA?</span>`
                    : '';
        const qcBadge =
            tx.qc_status === 'Passed'
                ? `<span class="badge-qc passed">QC ✓</span>`
                : tx.qc_status === 'Failed'
                  ? `<span class="badge-qc failed">QC ✗</span>`
                  : tx.qa_status === 'Passed'
                    ? `<span class="badge-qc pending">QC?</span>`
                    : '';

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${tx.repair_number}</strong></td>
            <td><div style="font-size:11px;">${cowokDesc}</div></td>
            <td><div style="font-size:11px;">${cewekDesc}</div></td>
            <td><strong>${currentWorkshop}</strong></td>
            <td>${formatSimpleDate(tx.deadline)}</td>
            <td>${statusBadge} ${qaBadge} ${qcBadge}</td>
            <td>
                <div class="action-buttons-flex" style="flex-direction:column; gap:4px; align-items:flex-start;">
                    <div style="display:flex; gap:4px;">
                        <button class="action-btn-circle btn-prod-print-spk" data-id="${tx.repair_number}" title="Cetak Form Pengerjaan & SPK" style="background: rgba(197, 168, 92, 0.2); color: var(--gold); border-color: var(--gold);"><i class="fa-solid fa-print"></i></button>
                        <button class="action-btn-circle btn-prod-assign" data-id="${tx.repair_number}" title="Delegasikan Pengrajin & Input Bahan"><i class="fa-solid fa-hammer"></i></button>
                        <button class="action-btn-circle btn-prod-complete" data-id="${tx.repair_number}" title="Tandai Selesai Produksi" ${tx.production_status === 'Completed' ? 'disabled style="opacity:0.4"' : ''}><i class="fa-solid fa-circle-check"></i></button>
                    </div>
                    
                    <div style="width: 100%;">
                        <label class="premium-btn" style="padding: 4px 8px; font-size: 11px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; width: 100%; box-sizing: border-box;">
                            <i class="fa-solid fa-upload"></i> Render Model
                            <input type="file" class="input-prod-render" data-id="${tx.repair_number}" accept="image/*" style="display: none;">
                        </label>
                    </div>
                    
                    <div style="width: 100%;">
                        <label class="premium-btn btn-accent" style="padding: 4px 8px; font-size: 11px; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; width: 100%; box-sizing: border-box;">
                            <i class="fa-solid fa-upload"></i> Realpict Cincin
                            <input type="file" class="input-prod-realpict" data-id="${tx.repair_number}" accept="image/*" style="display: none;">
                        </label>
                    </div>
                </div>
            </td>
        `);
        tbody.appendChild(tr);
    });

    if (count === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="7">Belum ada tugas pengerjaan perhiasan.</td></tr>`);
    }

    // Attach listeners
    document.querySelectorAll('.btn-prod-print-spk').forEach((btn) => {
        btn.addEventListener('click', () => showReceiptPrintModal(btn.dataset.id, 'FORM'));
    });
    document.querySelectorAll('.btn-prod-assign').forEach((btn) => {
        btn.addEventListener('click', () => showProductionAssignModal(btn.dataset.id));
    });
    document.querySelectorAll('.btn-prod-complete').forEach((btn) => {
        btn.addEventListener('click', () => showProductionCompleteModal(btn.dataset.id));
    });

    // Render Model File Upload Listener
    tbody.querySelectorAll('.input-prod-render').forEach((input) => {
        input.addEventListener('change', async (e) => {
            const id = input.dataset.id;
            const file = e.target.files[0];
            if (!file) return;

            showToast('Membaca file & mengunggah render model...', 'info');
            try {
                const base64Data = await getFileBase64(file);
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.render_model_url = base64Data;
                    match.render_approval = 'Pending';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    render_model_url: base64Data,
                    render_approval: 'Pending'
                });
                runBackgroundSync();

                showToast(`Gambar Render Model perbaikan ${id} berhasil diunggah!`, 'success');
                await refreshAllData();
            } catch (err) {
                console.error(err);
                showToast('Gagal mengunggah gambar render model.', 'error');
            }
        });
    });

    // Realpict File Upload Listener
    tbody.querySelectorAll('.input-prod-realpict').forEach((input) => {
        input.addEventListener('change', async (e) => {
            const id = input.dataset.id;
            const file = e.target.files[0];
            if (!file) return;

            showToast('Membaca file & mengunggah realpict...', 'info');
            try {
                const base64Data = await getFileBase64(file);
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.realpict_url = base64Data;
                    match.realpict_approval = 'Pending';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    realpict_url: base64Data,
                    realpict_approval: 'Pending'
                });
                runBackgroundSync();

                showToast(`Foto Realpict cincin perbaikan ${id} berhasil diunggah!`, 'success');
                await refreshAllData();
            } catch (err) {
                console.error(err);
                showToast('Gagal mengunggah foto realpict.', 'error');
            }
        });
    });
} // end renderProductionBoard

// ==========================================================================
// DESIGNER BOARD — Tabel Penugasan & Upload Render per Desainer
// ==========================================================================
async function renderDesignerBoard() {
    const list = await getLocalData('repair_transactions');
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const tbody = document.getElementById('tbody-production-designers');
    if (!tbody) return;
    tbody.replaceChildren();
    let count = 0;

    // Build designer list from users (role = Production or Designer)
    let designerOptions = '<option value="">-- Pilih Desainer --</option>';
    State.masterData.users
        .filter((u) => ['Admin', 'Production'].includes(u.role))
        .forEach((u) => {
            designerOptions += `<option value="${u.username}">${u.username}</option>`;
        });

    list.forEach((tx) => {
        if (tx.dp_approval !== 'Approved') return;
        count++;

        const renderApprovalBadge =
            tx.render_approval === 'Approved'
                ? `<span class="badge success">Disetujui</span>`
                : tx.render_approval === 'Rejected'
                  ? `<span class="badge danger">Ditolak</span>`
                  : `<span class="badge warning">Pending</span>`;

        const renderCowokPreview =
            tx.render_cowok_url && tx.render_cowok_url !== '[Gagal Upload]'
                ? `<img src="${resolveImageUrl(tx.render_cowok_url)}" class="img-thumbnail-link" data-url="${tx.render_cowok_url}" data-caption="Render Cowok - ${tx.repair_number}" style="width:36px;height:36px;border-radius:4px;object-fit:cover;border:1px solid var(--border-color);cursor:pointer;">`
                : `<span style="color:var(--text-muted);font-size:11px;">Belum</span>`;

        const renderCewekPreview =
            tx.render_cewek_url && tx.render_cewek_url !== '[Gagal Upload]'
                ? `<img src="${resolveImageUrl(tx.render_cewek_url)}" class="img-thumbnail-link" data-url="${tx.render_cewek_url}" data-caption="Render Cewek - ${tx.repair_number}" style="width:36px;height:36px;border-radius:4px;object-fit:cover;border:1px solid var(--border-color);cursor:pointer;">`
                : `<span style="color:var(--text-muted);font-size:11px;">Belum</span>`;

        const rejectionNote = tx.render_rejection_reason
            ? `<div class="revision-note"><i class="fa-solid fa-comment-dots"></i> <strong>Komentar Sales:</strong> ${tx.render_rejection_reason}</div>`
            : '';

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${tx.repair_number}</strong><br><small style="color:var(--text-muted)">${tx.customer_name}</small></td>
            <td>
                <${'sel' + 'ect'} class="designer-select" data-id="${tx.repair_number}" style="font-size:12px; padding:4px 6px; border-radius:var(--border-radius-sm); border:1px solid var(--border-color); background:var(--surface); color:var(--text-primary);">
                    ${designerOptions}
                </${'sel' + 'ect'}>
                <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">Saat ini: <strong>${tx.assigned_designer || 'Belum'}</strong></div>
            </td>
            <td>
                <div style="display:flex;gap:8px;align-items:center;">
                    <div style="text-align:center;">
                        <div style="font-size:10px;color:var(--text-muted);margin-bottom:2px;">Cowok</div>
                        ${renderCowokPreview}
                        <label class="premium-btn" style="margin-top:3px;padding:2px 6px;font-size:10px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
                            <i class="fa-solid fa-upload"></i>
                            <input type="file" class="input-render-cowok" data-id="${tx.repair_number}" accept="image/*" style="display:none;">
                        </label>
                    </div>
                    <div style="text-align:center;">
                        <div style="font-size:10px;color:var(--text-muted);margin-bottom:2px;">Cewek</div>
                        ${renderCewekPreview}
                        <label class="premium-btn" style="margin-top:3px;padding:2px 6px;font-size:10px;cursor:pointer;display:inline-flex;align-items:center;gap:3px;">
                            <i class="fa-solid fa-upload"></i>
                            <input type="file" class="input-render-cewek" data-id="${tx.repair_number}" accept="image/*" style="display:none;">
                        </label>
                    </div>
                </div>
                ${rejectionNote}
            </td>
            <td>${renderApprovalBadge}</td>
            <td>${tx.render_rejection_reason ? `<div class="revision-note" style="font-size:11px;">${tx.render_rejection_reason}</div>` : '<span style="color:var(--text-muted);font-size:11px;">-</span>'}</td>
            <td>
                <button class="action-btn-circle btn-save-designer" data-id="${tx.repair_number}" title="Simpan Penugasan Desainer"><i class="fa-solid fa-floppy-disk"></i></button>
            </td>
        `);
        tbody.appendChild(tr);
    });

    if (count === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="6">Belum ada data untuk penugasan desainer.</td></tr>`);
    }

    // Listener: Simpan penugasan desainer
    tbody.querySelectorAll('.btn-save-designer').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            const row = btn.closest('tr');
            const designerSelect = row.querySelector('.designer-select');
            const designerName = designerSelect?.value || '';
            if (!designerName) {
                showToast('Pilih desainer terlebih dahulu!', 'warning');
                return;
            }
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === id);
            if (match) {
                match.assigned_designer = designerName;
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
                await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: id, assigned_designer: designerName });
                runBackgroundSync();
                showToast(`Desainer ${designerName} ditugaskan ke ${id}`, 'success');
                await renderDesignerBoard();
            }
        });
    });

    // Listener: Upload render cowok
    tbody.querySelectorAll('.input-render-cowok').forEach((input) => {
        input.addEventListener('change', async (e) => {
            const id = input.dataset.id;
            const file = e.target.files[0];
            if (!file) return;
            showToast('Mengunggah render cowok...', 'info');
            try {
                const base64Data = await getFileBase64(file);
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.render_cowok_url = base64Data;
                    match.render_approval = 'Pending';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }
                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    render_cowok_url: base64Data,
                    render_approval: 'Pending'
                });
                runBackgroundSync();
                showToast(`Render Cowok ${id} berhasil diunggah!`, 'success');
                await renderDesignerBoard();
            } catch (err) {
                showToast('Gagal upload render cowok.', 'error');
            }
        });
    });

    // Listener: Upload render cewek
    tbody.querySelectorAll('.input-render-cewek').forEach((input) => {
        input.addEventListener('change', async (e) => {
            const id = input.dataset.id;
            const file = e.target.files[0];
            if (!file) return;
            showToast('Mengunggah render cewek...', 'info');
            try {
                const base64Data = await getFileBase64(file);
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === id);
                if (match) {
                    match.render_cewek_url = base64Data;
                    match.render_approval = 'Pending';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }
                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    render_cewek_url: base64Data,
                    render_approval: 'Pending'
                });
                runBackgroundSync();
                showToast(`Render Cewek ${id} berhasil diunggah!`, 'success');
                await renderDesignerBoard();
            } catch (err) {
                showToast('Gagal upload render cewek.', 'error');
            }
        });
    });
}

// ==========================================================================
// QA BOARD — Quality Assurance Panel
// ==========================================================================
async function renderQABoard() {
    const list = await getLocalData('repair_transactions');
    const tbody = document.getElementById('tbody-qa-list');
    if (!tbody) return;
    tbody.replaceChildren();
    let count = 0;

    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    list.forEach((tx) => {
        // Tampilkan yang production selesai dan QA belum Passed
        if (tx.production_status !== 'Completed') return;
        if (tx.qa_status === 'Passed') return;
        count++;

        const qaBadge =
            tx.qa_status === 'Failed'
                ? `<span class="badge danger">Gagal QA</span>`
                : `<span class="badge warning">Belum Diperiksa</span>`;

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${tx.repair_number}</strong><br><small style="color:var(--text-muted)">${tx.customer_name}</small></td>
            <td>${tx.assigned_workshop || '-'}</td>
            <td>${formatSimpleDate(tx.deadline)}</td>
            <td>${qaBadge}</td>
            <td><textarea class="qa-notes-input" data-id="${tx.repair_number}" placeholder="Catatan QA (kondisi cincin, ukuran, permata, dll)..." style="width:100%;min-height:50px;padding:6px;border-radius:var(--border-radius-sm);border:1px solid var(--border-color);background:var(--surface);color:var(--text-primary);font-size:12px;resize:vertical;">${tx.qa_notes || ''}</textarea></td>
            <td>
                <div style="display:flex;flex-direction:column;gap:4px;">
                    <button class="premium-btn" data-id="${tx.repair_number}" data-result="Passed" style="padding:5px 10px;font-size:11px;background:linear-gradient(135deg,#27ae60,#2ecc71);"><i class="fa-solid fa-check"></i> Lulus QA</button>
                    <button class="premium-btn btn-danger" data-id="${tx.repair_number}" data-result="Failed" style="padding:5px 10px;font-size:11px;"><i class="fa-solid fa-times"></i> Gagal QA</button>
                </div>
            </td>
        `);
        tbody.appendChild(tr);
    });

    if (count === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="6">Tidak ada item yang menunggu pemeriksaan QA.</td></tr>`);
    }

    // Listener tombol QA
    tbody.querySelectorAll('[data-result]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            const result = btn.dataset.result;
            const row = btn.closest('tr');
            const notes = row.querySelector('.qa-notes-input')?.value || '';
            const checkedBy = State.currentUser?.username || 'system';
            const checkedAt = new Date().toISOString();

            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === id);
            if (!match) return;

            match.qa_notes = notes;
            match.qa_checked_by = checkedBy;
            match.qa_checked_at = checkedAt;

            if (result === 'Passed') {
                match.qa_status = 'Passed';
                match.qc_status = 'Pending';
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    qa_status: 'Passed',
                    qa_notes: notes,
                    qa_checked_by: checkedBy,
                    qa_checked_at: checkedAt,
                    qc_status: 'Pending'
                });
                runBackgroundSync();
                showToast(`QA Lulus untuk ${id}! Diteruskan ke QC Final.`, 'success');
                await refreshAllData();
            } else {
                // Gagal QA: Konfirmasi apakah Remake Total atau Perbaikan Minor
                const isRemake = confirm(
                    `HASIL PEMERIKSAAN QA: GAGAL (${id})\n\n` +
                    `Apakah cincin ini memerlukan PRODUKSI ULANG TOTAL (REMAKE)?\n\n` +
                    `[OK] = REMAKE (Produksi Ulang):\n` +
                    `- Cincin reject dialihkan ke stok leburan (scrap).\n` +
                    `- SPK sebelumnya ditutup sebagai REJECTED (QA FAILED).\n` +
                    `- Status kembali ke Produksi untuk didelegasikan dengan alokasi bahan baru dari gudang.\n\n` +
                    `[Cancel] = PERBAIKAN MINOR (Revisi poles/finishing oleh tukang tanpa bahan baru).`
                );

                if (isRemake) {
                    match.qa_status = 'Failed (Remake)';
                    match.revision_count = (parseInt(match.revision_count) || 0) + 1;
                    match.production_status = 'Active';

                    // 1. Recover cincin reject ke master_processedmetals tipe Scrap/Leburan
                    const metals = (await getLocalData('master_processedmetals')) || [];
                    const cowokFinal = parseFloat(match.cowok_weight_final) || 0;
                    if (cowokFinal > 0 && match.cowok_material) {
                        let scrapItem = metals.find((m) => m.metal_id === match.cowok_material && m.type === 'Scrap/Leburan');
                        if (scrapItem) {
                            scrapItem.stock_gram = (parseFloat(scrapItem.stock_gram) || 0) + cowokFinal;
                            await saveLocalData('master_processedmetals', scrapItem);
                            await queueSyncTask('UPDATE_PROCESSED_METAL', scrapItem);
                        }
                    }
                    const cewekFinal = parseFloat(match.cewek_weight_final) || 0;
                    if (cewekFinal > 0 && match.cewek_material) {
                        let scrapItem = metals.find((m) => m.metal_id === match.cewek_material && m.type === 'Scrap/Leburan');
                        if (scrapItem) {
                            scrapItem.stock_gram = (parseFloat(scrapItem.stock_gram) || 0) + cewekFinal;
                            await saveLocalData('master_processedmetals', scrapItem);
                            await queueSyncTask('UPDATE_PROCESSED_METAL', scrapItem);
                        }
                    }

                    // 2. Tandai SPK pengerjaan sebelumnya sebagai REJECTED (QA FAILED) agar residu & susut tercatat terpisah
                    const prodJobs = (await getLocalData('master_productionjobs')) || [];
                    for (let j of prodJobs) {
                        if (j.repair_number === id && (j.status === 'WIP' || j.status === 'CLEARED' || j.status === 'PENALTY')) {
                            j.status = 'REJECTED (QA FAILED)';
                            await saveLocalData('master_productionjobs', j);
                            await queueSyncTask('UPDATE_PRODUCTION_JOB', j);
                        }
                    }

                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                    await queueSyncTask('UPDATE_REPAIR_STATUS', {
                        repair_number: id,
                        qa_status: 'Failed (Remake)',
                        qa_notes: notes,
                        qa_checked_by: checkedBy,
                        qa_checked_at: checkedAt,
                        revision_count: match.revision_count,
                        production_status: 'Active'
                    });
                    runBackgroundSync();
                    showToast(`Cincin ${id} ditandai Remake (Revisi #${match.revision_count}). Cincin reject dialihkan ke scrap gudang.`, 'warning');
                    await refreshAllData();
                } else {
                    match.qa_status = 'Failed (Minor Fix)';
                    match.production_status = 'Active';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                    await queueSyncTask('UPDATE_REPAIR_STATUS', {
                        repair_number: id,
                        qa_status: 'Failed (Minor Fix)',
                        qa_notes: notes,
                        qa_checked_by: checkedBy,
                        qa_checked_at: checkedAt,
                        production_status: 'Active'
                    });
                    runBackgroundSync();
                    showToast(`Cincin ${id} dikembalikan ke Workshop untuk perbaikan minor.`, 'info');
                    await refreshAllData();
                }
            }
        });
    });
}

// ==========================================================================
// QC BOARD — Quality Control Panel
// ==========================================================================
async function renderQCBoard() {
    const list = await getLocalData('repair_transactions');
    const tbody = document.getElementById('tbody-qc-list');
    if (!tbody) return;
    tbody.replaceChildren();
    let count = 0;

    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    list.forEach((tx) => {
        // Tampilkan yang QA sudah Passed dan QC belum Passed
        if (tx.qa_status !== 'Passed') return;
        if (tx.qc_status === 'Passed') return;
        count++;

        const qcBadge =
            tx.qc_status === 'Failed'
                ? `<span class="badge danger">Gagal QC</span>`
                : `<span class="badge warning">Belum Final Check</span>`;

        const realpictPreview =
            tx.realpict_url && tx.realpict_url !== '[Gagal Upload]'
                ? `<img src="${resolveImageUrl(tx.realpict_url)}" class="img-thumbnail-link" data-url="${tx.realpict_url}" data-caption="Realpict - ${tx.repair_number}" style="width:40px;height:40px;border-radius:4px;object-fit:cover;border:1px solid var(--border-color);cursor:pointer;">`
                : '-';

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${tx.repair_number}</strong><br><small style="color:var(--text-muted)">${tx.customer_name}</small></td>
            <td>${tx.qa_checked_by || '-'}</td>
            <td>${realpictPreview}</td>
            <td>${formatSimpleDate(tx.deadline)}</td>
            <td>${qcBadge}</td>
            <td><textarea class="qc-notes-input" data-id="${tx.repair_number}" placeholder="Catatan QC (finishing, packaging, label, dll)..." style="width:100%;min-height:50px;padding:6px;border-radius:var(--border-radius-sm);border:1px solid var(--border-color);background:var(--surface);color:var(--text-primary);font-size:12px;resize:vertical;">${tx.qc_notes || ''}</textarea></td>
            <td>
                <div style="display:flex;flex-direction:column;gap:4px;">
                    <button class="premium-btn" data-id="${tx.repair_number}" data-result="Passed" style="padding:5px 10px;font-size:11px;background:linear-gradient(135deg,#1a6b96,#2980b9);"><i class="fa-solid fa-check-double"></i> Lulus QC</button>
                    <button class="premium-btn btn-danger" data-id="${tx.repair_number}" data-result="Failed" style="padding:5px 10px;font-size:11px;"><i class="fa-solid fa-times"></i> Gagal QC</button>
                </div>
            </td>
        `);
        tbody.appendChild(tr);
    });

    if (count === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="7">Tidak ada item yang menunggu pemeriksaan QC.</td></tr>`);
    }

    // Listener tombol QC
    tbody.querySelectorAll('[data-result]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const id = btn.dataset.id;
            const result = btn.dataset.result;
            const row = btn.closest('tr');
            const notes = row.querySelector('.qc-notes-input')?.value || '';
            const checkedBy = State.currentUser?.username || 'system';
            const checkedAt = new Date().toISOString();

            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === id);
            if (match) {
                match.qc_status = result;
                match.qc_notes = notes;
                match.qc_checked_by = checkedBy;
                match.qc_checked_at = checkedAt;
                if (result === 'Failed') {
                    // Gagal QC: kembalikan ke QA
                    match.qa_status = 'Pending';
                }
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: id,
                    qc_status: result,
                    qc_notes: notes,
                    qc_checked_by: checkedBy,
                    qc_checked_at: checkedAt,
                    qa_status: result === 'Failed' ? 'Pending' : match.qa_status
                });
                runBackgroundSync();
                showToast(
                    `QC ${result === 'Passed' ? 'Final Check Lulus! Siap kirim ke Logistik.' : 'Gagal — dikembalikan ke QA.'}`,
                    result === 'Passed' ? 'success' : 'warning'
                );
                await refreshAllData();
            }
        });
    });
}

// ==========================================================================
// PRINT INDIVIDUAL LOGISTIC — Cetak Surat Jalan per Order
// ==========================================================================
async function printIndividualLogistic(repairNum) {
    const txs = await getLocalData('repair_transactions');
    const tx = txs.find((t) => t.repair_number === repairNum);
    if (!tx) {
        showToast('Data transaksi tidak ditemukan!', 'error');
        return;
    }

    const html = `
        <div style="font-family:Arial,sans-serif;padding:20px;">
            <h2 style="text-align:center;border-bottom:2px solid #c5a85c;padding-bottom:8px;margin-bottom:16px;">SURAT JALAN PENGIRIMAN</h2>
            <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
                <tr><td style="width:40%;font-weight:bold;padding:4px 0;">No. Repair</td><td>: ${tx.repair_number}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">Tanggal Kirim</td><td>: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">Nama Penerima</td><td>: ${tx.customer_name}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">Alamat Tujuan</td><td>: ${tx.customer_address}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">Kota / Kabupaten</td><td>: ${tx.customer_city}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">No. HP Penerima</td><td>: ${tx.customer_phone}</td></tr>
                <tr><td style="font-weight:bold;padding:4px 0;">Nomor Resi</td><td>: ${tx.logistic_receipt_no || '---'}</td></tr>
            </table>
            <h3 style="margin-bottom:8px;">Isi Paket</h3>
            <table style="width:100%;border-collapse:collapse;border:1px solid #ddd;">
                <thead><tr style="background:#f5f5f5;"><th style="border:1px solid #ddd;padding:6px;">No</th><th style="border:1px solid #ddd;padding:6px;">Deskripsi</th><th style="border:1px solid #ddd;padding:6px;">Berat Awal</th><th style="border:1px solid #ddd;padding:6px;">Berat Akhir</th></tr></thead>
                <tbody>
                    ${String(tx.cowok_active).toUpperCase() === 'TRUE' ? `<tr><td style="border:1px solid #ddd;padding:6px;text-align:center;">1</td><td style="border:1px solid #ddd;padding:6px;">Cincin Pria (${tx.cowok_size})</td><td style="border:1px solid #ddd;padding:6px;text-align:center;">${tx.cowok_weight}g</td><td style="border:1px solid #ddd;padding:6px;text-align:center;">${tx.cowok_weight_final || '-'}g</td></tr>` : ''}
                    ${String(tx.cewek_active).toUpperCase() === 'TRUE' ? `<tr><td style="border:1px solid #ddd;padding:6px;text-align:center;">${String(tx.cowok_active).toUpperCase() === 'TRUE' ? '2' : '1'}</td><td style="border:1px solid #ddd;padding:6px;">Cincin Wanita (${tx.cewek_size})</td><td style="border:1px solid #ddd;padding:6px;text-align:center;">${tx.cewek_weight}g</td><td style="border:1px solid #ddd;padding:6px;text-align:center;">${tx.cewek_weight_final || '-'}g</td></tr>` : ''}
                </tbody>
            </table>
            <div style="margin-top:24px;border:1px solid #000;padding:12px;display:inline-block;min-width:220px;">
                <div style="font-weight:bold;font-size:14px;margin-bottom:4px;">LABEL PENGIRIMAN</div>
                <div style="font-size:13px;"><strong>Kepada:</strong></div>
                <div style="font-size:13px;">${tx.customer_name}</div>
                <div style="font-size:12px;">${tx.customer_address}</div>
                <div style="font-size:12px;">${tx.customer_city}</div>
                <div style="font-size:12px;">Telp: ${tx.customer_phone}</div>
                <div style="margin-top:8px;font-size:12px;">Resi: <strong>${tx.logistic_receipt_no || '---'}</strong></div>
            </div>
            <div style="margin-top:30px;display:flex;justify-content:space-between;">
                <div style="text-align:center;">
                    <div style="height:50px;"></div>
                    <div style="border-top:1px solid #000;padding-top:4px;font-size:12px;">Pengirim</div>
                </div>
                <div style="text-align:center;">
                    <div style="height:50px;"></div>
                    <div style="border-top:1px solid #000;padding-top:4px;font-size:12px;">Penerima</div>
                </div>
            </div>
        </div>
    `;

    const modalBody = document.getElementById('print-receipt-body');
    if (modalBody) setSafeHtml(modalBody, html);
    const printModal = document.getElementById('print-modal');
    if (printModal) printModal.classList.remove('hidden');
}

async function showProductionAssignModal(repairNum) {
    const txs = await getLocalData('repair_transactions');
    const tx = txs.find((t) => t.repair_number === repairNum);
    if (!tx) return;

    let wksOptions = '<option value="" disabled>Pilih Pengrajin</option>';
    State.masterData.workshops.forEach((w) => {
        const isSelected = tx.assigned_workshop === w.name ? 'selected' : '';
        wksOptions += `<option value="${w.name}" ${isSelected}>${w.name}</option>`;
    });

    const isQAFailed = tx.qa_status && tx.qa_status.includes('Failed');
    let qaFailedBanner = '';
    if (isQAFailed) {
        qaFailedBanner = `
            <div style="background:rgba(220, 53, 69, 0.08); border-left:4px solid var(--red); padding:10px 14px; border-radius:6px; margin-bottom:14px; font-size:12.5px;">
                <div style="color:var(--red); font-weight:bold; margin-bottom:4px;">
                    <i class="fa-solid fa-triangle-exclamation"></i> SPK REVISI: Cincin Gagal QA Sebelumnya!
                </div>
                <div>Catatan QA: <strong>"${tx.qa_notes || 'Cacat produksi fisik'}"</strong></div>
                <div style="font-size:11.5px; color:var(--text-muted); margin-top:4px;">
                    Alokasikan bahan baru dari gudang di bawah ini untuk memulai pengerjaan ulang (Remake). SPK baru akan dicatat sebagai batch revisi terpisah.
                </div>
            </div>
        `;
    }

    let cowokReproFields = '';
    if (String(tx.cowok_is_reproduct).toUpperCase() === 'TRUE' || isQAFailed) {
        cowokReproFields = `
            <div style="background:var(--bg-light); padding:12px; border-radius:8px; margin-bottom:12px; border:1px solid rgba(197, 168, 92, 0.3);">
                <strong><i class="fa-solid fa-mars"></i> SPK Cincin Pria (${tx.cowok_material || '-'})</strong><br/>
                <small>Berat Bekas (Gudang HQ): <span id="spk-c-old">${tx.cowok_weight || 0}</span> gr | Target Baru: ${tx.cowok_target_weight || '-'} gr</small>
                <div class="form-group" style="margin-top:10px; margin-bottom:4px;">
                    <label>Bahan Logam Baru dari Gudang (Gram Diserahkan)</label>
                    <input type="number" id="crud-p-cowok-add" step="0.001" value="0" placeholder="0.000" oninput="document.getElementById('spk-c-total').textContent = parseFloat(this.value||0).toFixed(3)">
                    <small>Total Modal Berat Awal Tukang: <strong id="spk-c-total" style="color:var(--gold);">0.00</strong> gr</small>
                </div>
            </div>
        `;
    }

    let cewekReproFields = '';
    if (String(tx.cewek_is_reproduct).toUpperCase() === 'TRUE' || isQAFailed) {
        cewekReproFields = `
            <div style="background:var(--bg-light); padding:12px; border-radius:8px; margin-bottom:12px; border:1px solid rgba(197, 168, 92, 0.3);">
                <strong><i class="fa-solid fa-venus"></i> SPK Cincin Wanita (${tx.cewek_material || '-'})</strong><br/>
                <small>Berat Bekas (Gudang HQ): <span id="spk-cw-old">${tx.cewek_weight || 0}</span> gr | Target Baru: ${tx.cewek_target_weight || '-'} gr</small>
                <div class="form-group" style="margin-top:10px; margin-bottom:4px;">
                    <label>Bahan Logam Baru dari Gudang (Gram Diserahkan)</label>
                    <input type="number" id="crud-p-cewek-add" step="0.001" value="0" placeholder="0.000" oninput="document.getElementById('spk-cw-total').textContent = parseFloat(this.value||0).toFixed(3)">
                    <small>Total Modal Berat Awal Tukang: <strong id="spk-cw-total" style="color:var(--gold);">0.00</strong> gr</small>
                </div>
            </div>
        `;
    }

    const fields = `
        <input type="hidden" id="crud-p-repnum" value="${repairNum}">
        ${qaFailedBanner}
        <div class="form-group">
            <label for="crud-p-wks">Pilih Bengkel Pengrajin (Workshop)</label>
            <${'sel' + 'ect'} id="crud-p-wks" required>
                ${wksOptions}
            </${'sel' + 'ect'}>
        </div>
        ${cowokReproFields}
        ${cewekReproFields}
        ${String(tx.cowok_is_reproduct).toUpperCase() !== 'TRUE' && String(tx.cewek_is_reproduct).toUpperCase() !== 'TRUE' && !isQAFailed ? '<small style="color:var(--text-muted);"><i class="fa-solid fa-info-circle"></i> Repair biasa (bukan reproduksi), tidak membutuhkan input modal logam awal.</small>' : ''}
    `;

    document.getElementById('crud-modal-title').textContent = `Delegasi Pengrajin & SPK (${repairNum})${isQAFailed ? ' [REVISI]' : ''}`;
    setSafeHtml(document.getElementById('crud-form-fields'), fields);

    const crudModal = document.getElementById('crud-modal');
    crudModal.classList.remove('hidden');
    crudModal.dataset.crudType = 'PRODUCTION_ASSIGN';
}

async function renderLogisticBoard() {
    const list = await getLocalData('repair_transactions');
    list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const tbody = document.getElementById('tbody-logistic-list');
    tbody.replaceChildren();
    let count = 0;

    list.forEach((tx) => {
        count++;
        const statusLabel = tx.logistic_status || 'Gudang HQ';
        const trackingNum = tx.logistic_receipt_no || 'Belum Dikirim';

        let badgeClass = 'badge warning';
        if (tx.logistic_status === 'Shipped') badgeClass = 'badge success';

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td class="logistic-checkbox-col" style="text-align:center;"><input type="checkbox" class="logistic-checkbox" data-id="${tx.repair_number}"></td>
            <td><strong>${tx.repair_number}</strong></td>
            <td>${tx.customer_name}</td>
            <td>
                <div style="font-size:11.5px;">${tx.customer_address}</div>
                <div style="font-size:10px; color:var(--text-muted);">${tx.customer_city}</div>
            </td>
            <td>
                <div>Layanan Ekspedisi</div>
                <div style="font-size:11px; color:var(--text-muted);">Biaya: ${formatRupiah(tx.shipping_fee)}</div>
            </td>
            <td><span class="${badgeClass}">${statusLabel}</span></td>
            <td><strong>${trackingNum}</strong></td>
            <td>
                <div class="action-buttons-flex">
                    <button class="action-btn-circle btn-log-ship" data-id="${tx.repair_number}" title="Input Nomor Resi Kurir"><i class="fa-solid fa-truck-fast"></i></button>
                    <button class="action-btn-circle" style="background:linear-gradient(135deg,#c5a85c,#e0c97a);color:#1a1a1a;" onclick="printIndividualLogistic('${tx.repair_number}')" title="Cetak Surat Jalan Individual"><i class="fa-solid fa-file-invoice"></i></button>
                </div>
            </td>
            <td>${String(tx.cowok_active).toUpperCase() === 'TRUE' ? `${tx.cowok_weight}g` : ''}</td>
            <td>${tx.cowok_weight_final ? `${tx.cowok_weight_final}g` : ''}</td>
            <td>${tx.cowok_weight && tx.cowok_weight_final ? (tx.cowok_weight - tx.cowok_weight_final - 0.2).toFixed(3) + 'g' : ''}</td>
            <td>${String(tx.cewek_active).toUpperCase() === 'TRUE' ? `${tx.cewek_weight}g` : ''}</td>
            <td>${tx.cewek_weight_final ? `${tx.cewek_weight_final}g` : ''}</td>
            <td>${tx.cewek_weight && tx.cewek_weight_final ? (tx.cewek_weight - tx.cewek_weight_final - 0.2).toFixed(3) + 'g' : ''}</td>
        `);
        tbody.appendChild(tr);
    });

    if (count === 0) {
        setSafeHtml(tbody, `<tr class="table-empty-row"><td colspan="7">Belum ada pengiriman paket.</td></tr>`);
    }

    // Attach listeners
    document.querySelectorAll('.btn-log-ship').forEach((btn) => {
        btn.addEventListener('click', () => showLogisticShipModal(btn.dataset.id));
    });
    // Collective print and checkbox listeners
    const collectivePrintBtn = document.getElementById('btn-logistic-print-collective');
    if (collectivePrintBtn) collectivePrintBtn.addEventListener('click', printCollectiveLogistic);
    const selectAllChk = document.getElementById('chk-logistic-select-all');
    if (selectAllChk) selectAllChk.addEventListener('change', toggleSelectAllLogistic);
    document.querySelectorAll('.logistic-checkbox').forEach((cb) => {
        cb.addEventListener('change', updateCollectivePrintState);
    });

    // --------------------------------------------------------------------------
    // Helper functions for Logistic checkbox selection and collective printing
    // --------------------------------------------------------------------------
    function toggleSelectAllLogistic(e) {
        const isChecked = e.target.checked;
        document.querySelectorAll('.logistic-checkbox').forEach((cb) => (cb.checked = isChecked));
        updateCollectivePrintState();
    }

    function updateCollectivePrintState() {
        const anyChecked = Array.from(document.querySelectorAll('.logistic-checkbox')).some((cb) => cb.checked);
        const btn = document.getElementById('btn-logistic-print-collective');
        if (btn) btn.disabled = !anyChecked;
    }

    function printCollectiveLogistic() {
        const selected = Array.from(document.querySelectorAll('.logistic-checkbox'))
            .filter((cb) => cb.checked)
            .map((cb) => cb.dataset.id);
        if (selected.length === 0) return;
        const txs = State.masterData.repair_transactions || [];
        const groups = {};
        selected.forEach((id) => {
            const tx = txs.find((t) => t.repair_number === id);
            if (!tx) return;
            const branch = tx.store_sales_name || 'Cabang Lain';
            if (!groups[branch]) groups[branch] = [];
            groups[branch].push(tx);
        });
        let html = '';
        for (const branch in groups) {
            const orders = groups[branch];
            html += `<h2>Surat Jalan Kolektif - ${branch}</h2>`;
            html +=
                '<table class="print-table" style="width:100%; border-collapse:collapse; margin-bottom:20px;">' +
                '<thead><tr><th>No</th><th>Repair #</th><th>Customer</th><th>Alamat</th><th>Berat Awal</th><th>Berat Akhir</th><th>Residu</th></tr></thead><tbody>';
            orders.forEach((tx, idx) => {
                const beratAwal =
                    String(tx.cowok_active).toUpperCase() === 'TRUE'
                        ? tx.cowok_weight
                        : String(tx.cewek_active).toUpperCase() === 'TRUE'
                          ? tx.cewek_weight
                          : '-';
                const beratAkhir = tx.cowok_weight_final || tx.cewek_weight_final || '-';
                const residu =
                    tx.cowok_weight && tx.cowok_weight_final
                        ? (tx.cowok_weight - tx.cowok_weight_final - 0.2).toFixed(3)
                        : tx.cewek_weight && tx.cewek_weight_final
                          ? (tx.cewek_weight - tx.cewek_weight_final - 0.2).toFixed(3)
                          : '-';
                html += `<tr><td>${idx + 1}</td><td>${tx.repair_number}</td><td>${tx.customer_name}</td><td>${tx.customer_address}, ${tx.customer_city}</td><td>${beratAwal}g</td><td>${beratAkhir}g</td><td>${residu}g</td></tr>`;
            });
            html += '</tbody></table>';
            html += '<div class="label-section">';
            orders.forEach((tx) => {
                html += `<div class="label" style="border:1px solid #000; padding:8px; margin:5px; width:250px;">
                <strong>${branch}</strong><br/>
                ${tx.customer_name}<br/>
                ${tx.customer_address}<br/>
                ${tx.customer_city}<br/>
                Resi: ${tx.logistic_receipt_no || '---'}
            </div>`;
            });
            html += '</div>';
        }
        const modalBody = document.getElementById('print-receipt-body');
        if (modalBody) setSafeHtml(modalBody, html);
        const printModal = document.getElementById('print-modal');
        if (printModal) printModal.classList.remove('hidden');
    }
}

function showLogisticShipModal(repairNum) {
    const fields = `
        <input type="hidden" id="crud-l-repnum" value="${repairNum}">
        <div class="form-group">
            <label for="crud-l-receipt">Masukkan Nomor Resi Ekspedisi (JNE/J&T/Sicepat)</label>
            <input type="text" id="crud-l-receipt" placeholder="Contoh: JNE882201923" required>
        </div>
    `;

    document.getElementById('crud-modal-title').textContent = `Input Resi Kirim (${repairNum})`;
    setSafeHtml(document.getElementById('crud-form-fields'), fields);

    const crudModal = document.getElementById('crud-modal');
    crudModal.classList.remove('hidden');
    crudModal.dataset.crudType = 'LOGISTIC_SHIP';
}

// ==========================================================================
// 6. WHATSAPP & PRINT LAYOUT BUILDER
// ==========================================================================

// Prepares and shows thermal / letterhead print layouts
async function showReceiptPrintModal(repairNum, type = 'RECEIPT', mockTx = null) {
    let tx = mockTx;
    if (!tx) {
        const txs = await getLocalData('repair_transactions');
        tx = txs.find((t) => t.repair_number === repairNum);
    }
    if (!tx) return;

    // Fetch related production jobs to show verified modal awal / SPK history
    const allProdJobs = (await getLocalData('master_productionjobs')) || [];
    const repairJobs = allProdJobs.filter((j) => j.repair_number === tx.repair_number);
    const cowokJob = repairJobs
        .filter((j) => j.id.includes('COWOK') || (tx.cowok_material && j.metal_id === tx.cowok_material))
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))[0];
    const cewekJob = repairJobs
        .filter((j) => j.id.includes('CEWEK') || (tx.cewek_material && j.metal_id === tx.cewek_material))
        .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))[0];

    const isRevision = (parseInt(tx.revision_count) || 0) > 0 || (tx.qa_status && tx.qa_status.includes('Failed'));

    const modalBody = document.getElementById('print-receipt-body');

    // Core details rendering
    const cowokMetal = State.masterData.metals.find((m) => m.id === tx.cowok_material);
    const cowokRep = State.masterData.repairs.find((r) => r.id === tx.cowok_repair_type);
    const cewekMetal = State.masterData.metals.find((m) => m.id === tx.cewek_material);
    const cewekRep = State.masterData.repairs.find((r) => r.id === tx.cewek_repair_type);

    const isCowok = String(tx.cowok_active).toUpperCase() === 'TRUE';
    const isCewek = String(tx.cewek_active).toUpperCase() === 'TRUE';
    const isCowokRepro = String(tx.cowok_is_reproduct).toUpperCase() === 'TRUE';
    const isCewekRepro = String(tx.cewek_is_reproduct).toUpperCase() === 'TRUE';

    // Build extra items rows html
    const addItems = JSON.parse(tx.additional_items_json || '[]');
    let itemsRowsHtml = '';
    if (addItems.length > 0) {
        addItems.forEach((item) => {
            itemsRowsHtml += `
                <tr>
                    <td>${item.name}</td>
                    <td>${item.qty}</td>
                    <td>${formatRupiah(item.price)}</td>
                    <td>${formatRupiah(item.subtotal)}</td>
                </tr>
            `;
        });
    } else {
        itemsRowsHtml = `<tr><td colspan="4" style="text-align:center; color:#777;">Tidak ada barang/jasa tambahan</td></tr>`;
    }

    const receiptTitle = type === 'FORM' ? 'SURAT PENGERJAAN REPAIR & SPK WORKSHOP' : 'BUKTI TANDA TERIMA REPAIR';

    const revisionBannerHtml = isRevision && type === 'FORM' ? `
        <div style="background: rgba(220, 53, 69, 0.08); border: 2px dashed #dc3545; border-radius: 6px; padding: 10px 14px; margin-bottom: 14px; text-align: center;">
            <strong style="color: #c0392b; font-size: 13px;"><i class="fa-solid fa-triangle-exclamation"></i> SPK PRODUKSI ULANG (REVISI REMAKE #${tx.revision_count || 1}) - PASCA GAGAL QA</strong>
            <p style="margin: 4px 0 0 0; font-size: 11px; color: #555;">Catatan Kegagalan QA: <strong>"${tx.qa_notes || 'Cacat produksi fisik'}"</strong>. Modal timbangan awal di bawah ini adalah bahan murni baru dari gudang HQ.</p>
        </div>
    ` : '';

    const workshopAssignMeta = type === 'FORM' ? `
        <p><strong>Workshop Ditugaskan:</strong> <span style="color:#2980b9; font-weight:700;">${tx.assigned_workshop || 'Belum Didelegasikan'}</span></p>
    ` : '';

    setSafeHtml(modalBody, `
        <div class="print-document">
            <div class="preview-invoice-head">
                <div class="preview-company-info">
                    <img src="https://soviajewelry.com/wp-content/uploads/2022/08/NEW-LOGO-SOVIA-COLOUR-4.png" alt="Sovia Jewelry">
                    <h3 style="margin-bottom: 2px;">SOVIA JEWELRY</h3>
                    <p>Jl. Mertosanan, Kel. Potorono, Kec. Banguntapan, Kab. Bantul, DI Yogyakarta</p>
                    <p>Telepon: +62 888-999-11122 | Web: soviajewelry.com</p>
                </div>
                <div class="preview-tx-meta">
                    <h3 style="text-transform:uppercase;">${receiptTitle}</h3>
                    <p><strong>Nomor:</strong> ${tx.repair_number}</p>
                    <p><strong>Tanggal Repair:</strong> ${formatSimpleDate(tx.date)}</p>
                    <p><strong>Target Deadline:</strong> <span style="color:#e67e22; font-weight:700;">${formatSimpleDate(tx.deadline)}</span></p>
                    ${workshopAssignMeta}
                </div>
            </div>

            ${revisionBannerHtml}

            <div class="preview-cust-section">
                <h4>DATA CUSTOMER</h4>
                <div class="preview-details-grid">
                    <div class="preview-details-row">
                        <span>Nama Lengkap:</span>
                        <strong>${tx.customer_name}</strong>
                    </div>
                    <div class="preview-details-row">
                        <span>Nomor WhatsApp:</span>
                        <strong>${tx.customer_phone}</strong>
                    </div>
                    <div class="preview-details-row" style="grid-column: span 2;">
                        <span>Alamat Pengiriman:</span>
                        <strong>${tx.customer_address} (${tx.customer_city})</strong>
                    </div>
                </div>
            </div>

            <div class="preview-rings-container">
                <!-- Ring Cowok -->
                <div class="preview-ring-card" style="display: ${isCowok ? 'block' : 'none'};">
                    <h4><i class="fa-solid fa-mars"></i> DETAIL CINCIN COWOK</h4>
                    <div class="preview-ring-card-body">
                        <div class="preview-details-row">
                            <span>Bahan Logam:</span>
                            <strong>${cowokMetal ? cowokMetal.name : '-'}</strong>
                        </div>
                        ${type === 'FORM' ? `
                        <div class="preview-details-row">
                            <span>Sifat Pengerjaan:</span>
                            <strong>${isCowokRepro ? '<span style="color:#e67e22;">PRODUKSI ULANG (REMAKE)</span>' : 'REPAIR REGULER'}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Modal Logam Awal (Tukang):</span>
                            <strong style="color:var(--gold); font-size:12.5px;">${cowokJob ? cowokJob.initial_gram + ' gram' : (isCowokRepro ? 'Menunggu penyerahan bahan' : (tx.cowok_weight || 0) + ' gram')}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Berat Cincin Lama (HQ):</span>
                            <strong>${tx.cowok_weight || 0} gram</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Target Berat Jadi:</span>
                            <strong>${tx.cowok_target_weight ? tx.cowok_target_weight + ' gram' : '-'}</strong>
                        </div>
                        ` : `
                        <div class="preview-details-row">
                            <span>Berat Cincin:</span>
                            <strong>${tx.cowok_weight} gram</strong>
                        </div>
                        `}
                        <div class="preview-details-row">
                            <span>Ukuran Cincin:</span>
                            <strong>${tx.cowok_size}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Jenis Repair:</span>
                            <strong>${cowokRep ? cowokRep.name : '-'}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Grafir Ukir Nama:</span>
                            <strong>${tx.cowok_engraving || 'Tidak ada'}</strong>
                        </div>
                        <div style="font-size:11.5px; margin-top:8px;">
                            <span><strong>Catatan Desain:</strong></span>
                            <div style="color:#555; background:#f9f9f9; padding:8px; border:1px solid #eee; margin-top:4px;">
                                ${tx.cowok_notes || 'Tidak ada catatan model'}
                            </div>
                        </div>
                        ${
                            tx.cowok_image_url && type === 'FORM'
                                ? `
                        <div style="margin-top:10px;">
                            <span><strong>Model Model Cincin:</strong></span>
                            <div class="preview-ring-model-img">
                                <img src="${resolveImageUrl(tx.cowok_image_url)}" alt="Model Cowok">
                            </div>
                        </div>
                        `
                                : ''
                        }
                    </div>
                </div>

                <!-- Ring Cewek -->
                <div class="preview-ring-card" style="display: ${isCewek ? 'block' : 'none'};">
                    <h4><i class="fa-solid fa-venus"></i> DETAIL CINCIN CEWEK</h4>
                    <div class="preview-ring-card-body">
                        <div class="preview-details-row">
                            <span>Bahan Logam:</span>
                            <strong>${cewekMetal ? cewekMetal.name : '-'}</strong>
                        </div>
                        ${type === 'FORM' ? `
                        <div class="preview-details-row">
                            <span>Sifat Pengerjaan:</span>
                            <strong>${isCewekRepro ? '<span style="color:#e67e22;">PRODUKSI ULANG (REMAKE)</span>' : 'REPAIR REGULER'}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Modal Logam Awal (Tukang):</span>
                            <strong style="color:var(--gold); font-size:12.5px;">${cewekJob ? cewekJob.initial_gram + ' gram' : (isCewekRepro ? 'Menunggu penyerahan bahan' : (tx.cewek_weight || 0) + ' gram')}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Berat Cincin Lama (HQ):</span>
                            <strong>${tx.cewek_weight || 0} gram</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Target Berat Jadi:</span>
                            <strong>${tx.cewek_target_weight ? tx.cewek_target_weight + ' gram' : '-'}</strong>
                        </div>
                        ` : `
                        <div class="preview-details-row">
                            <span>Berat Cincin:</span>
                            <strong>${tx.cewek_weight} gram</strong>
                        </div>
                        `}
                        <div class="preview-details-row">
                            <span>Ukuran Cincin:</span>
                            <strong>${tx.cewek_size}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Jenis Repair:</span>
                            <strong>${cewekRep ? cewekRep.name : '-'}</strong>
                        </div>
                        <div class="preview-details-row">
                            <span>Grafir Ukir Nama:</span>
                            <strong>${tx.cewek_engraving || 'Tidak ada'}</strong>
                        </div>
                        <div style="font-size:11.5px; margin-top:8px;">
                            <span><strong>Catatan Desain:</strong></span>
                            <div style="color:#555; background:#f9f9f9; padding:8px; border:1px solid #eee; margin-top:4px;">
                                ${tx.cewek_notes || 'Tidak ada catatan model'}
                            </div>
                        </div>
                        ${
                            tx.cewek_image_url && type === 'FORM'
                                ? `
                        <div style="margin-top:10px;">
                            <span><strong>Model Model Cincin:</strong></span>
                            <div class="preview-ring-model-img">
                                <img src="${resolveImageUrl(tx.cewek_image_url)}" alt="Model Cewek">
                            </div>
                        </div>
                        `
                                : ''
                        }
                    </div>
                </div>
            </div>

            <div class="preview-additional-section">
                <h4>BARANG & LAYANAN TAMBAHAN</h4>
                <table class="premium-table" style="font-size: 11px;">
                    <thead>
                        <tr>
                            <th>Nama Barang / Jasa</th>
                            <th style="width: 60px;">Qty</th>
                            <th>Harga Satuan</th>
                            <th>Subtotal</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsRowsHtml}
                    </tbody>
                </table>
            </div>

            ${type === 'FORM' ? `
            <div class="preview-workshop-section" style="margin-top:20px; border:1.5px solid #2c3e50; border-radius:6px; padding:12px; background:#fcfcfc;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #ddd; padding-bottom:6px; margin-bottom:10px;">
                    <h4 style="margin:0; font-size:12px; text-transform:uppercase; color:#2c3e50;">
                        <i class="fa-solid fa-scale-balanced"></i> Lembar Verifikasi Bahan & Rekap Susut Pengrajin
                    </h4>
                    <span style="font-size:11px; font-weight:bold; color:var(--gold);">Workshop: ${tx.assigned_workshop || '-'}</span>
                </div>
                <table class="premium-table" style="font-size:11px; width:100%; border-collapse:collapse; margin-bottom:10px;">
                    <thead>
                        <tr style="background:#eaeded; text-align:center;">
                            <th style="padding:6px; text-align:left;">Komponen</th>
                            <th style="padding:6px;">Bahan Logam</th>
                            <th style="padding:6px;">Modal Awal Gudang</th>
                            <th style="padding:6px;">Target Berat Jadi</th>
                            <th style="padding:6px;">Hasil Real Tukang</th>
                            <th style="padding:6px;">Scrap (Kembali)</th>
                            <th style="padding:6px;">Serbuk (Dust)</th>
                            <th style="padding:6px;">Susut (Maks 4%)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${isCowok ? `
                        <tr>
                            <td style="padding:6px; font-weight:600;">Cincin Cowok</td>
                            <td style="padding:6px;">${cowokMetal ? cowokMetal.name : '-'}</td>
                            <td style="padding:6px; text-align:center; font-weight:bold; color:#2c3e50;">${cowokJob ? cowokJob.initial_gram + ' gr' : (isCowokRepro ? '-' : (tx.cowok_weight || 0) + ' gr')}</td>
                            <td style="padding:6px; text-align:center;">${tx.cowok_target_weight ? tx.cowok_target_weight + ' gr' : '-'}</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Maks 4%]</td>
                        </tr>
                        ` : ''}
                        ${isCewek ? `
                        <tr>
                            <td style="padding:6px; font-weight:600;">Cincin Cewek</td>
                            <td style="padding:6px;">${cewekMetal ? cewekMetal.name : '-'}</td>
                            <td style="padding:6px; text-align:center; font-weight:bold; color:#2c3e50;">${cewekJob ? cewekJob.initial_gram + ' gr' : (isCewekRepro ? '-' : (tx.cewek_weight || 0) + ' gr')}</td>
                            <td style="padding:6px; text-align:center;">${tx.cewek_target_weight ? tx.cewek_target_weight + ' gr' : '-'}</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Diisi saat selesai]</td>
                            <td style="padding:6px; text-align:center; color:#777;">[Maks 4%]</td>
                        </tr>
                        ` : ''}
                    </tbody>
                </table>
                <p style="font-size:10px; color:#555; margin:0; line-height:1.4;">
                    <strong>Ketentuan Workshop:</strong> Pengrajin bertanggung jawab penuh atas logam modal yang diserahkan. Seluruh cincin jadi, sisa potongan (scrap), dan serbuk gilingan wajib diserahkan kembali ke Gudang HQ saat pengerjaan tuntas. Kehilangan di atas batas susut wajar (4.0%) dikenakan potongan penalti jasa pengrajin.
                </p>
            </div>

            <div style="margin-top: 35px; display: flex; justify-content: space-between; font-size:11px; text-align:center;">
                <div style="width: 150px;">
                    <p>Diserahkan Oleh,</p>
                    <br><br><br>
                    <p><strong>(${State.currentUser?.username || 'Bagian Produksi HQ'})</strong></p>
                    <p>SCM & Gudang Logam</p>
                </div>
                <div style="width: 150px;">
                    <p>Diterima & Dikerjakan,</p>
                    <br><br><br>
                    <p><strong>(${tx.assigned_workshop || 'Workshop / Pengrajin'})</strong></p>
                    <p>Tukang Perhiasan</p>
                </div>
                <div style="width: 150px;">
                    <p>Verifikasi Kelulusan,</p>
                    <br><br><br>
                    <p><strong>( _________________ )</strong></p>
                    <p>Quality Assurance (QA)</p>
                </div>
            </div>
            ` : `
            <div class="preview-pricing-grid">
                <div>
                    <p style="font-size: 11px; line-height: 1.5; color:#555;">
                        * **Syarat & Ketentuan Repair Cincin SOVIA JEWELRY:**<br>
                        1. Periksa kembali ukuran cincin, ukir nama, dan logam saat penerimaan resi ini.<br>
                        2. Pekerjaan disesuaikan dengan instruksi tertulis di form ini.<br>
                        3. Pengambilan barang wajib melampirkan resi fisik / digital ini.
                    </p>
                </div>
                
                <div class="preview-cost-summary">
                    <div class="preview-cost-line">
                        <span>Biaya Cincin Cowok:</span>
                        <strong>${formatRupiah(tx.cowok_price)}</strong>
                    </div>
                    <div class="preview-cost-line">
                        <span>Biaya Cincin Cewek:</span>
                        <strong>${formatRupiah(tx.cewek_price)}</strong>
                    </div>
                    <div class="preview-cost-line">
                        <span>Layanan Tambahan:</span>
                        <strong>${formatRupiah(tx.additional_total)}</strong>
                    </div>
                    <div class="preview-cost-line">
                        <span>Ongkos Kirim Paket:</span>
                        <strong>${formatRupiah(tx.shipping_fee)}</strong>
                    </div>
                    <div class="preview-cost-line total">
                        <span>Total Tagihan:</span>
                        <h3>${formatRupiah(tx.total_price)}</h3>
                    </div>
                    <div class="preview-cost-line" style="color:var(--green); font-weight:700;">
                        <span>Jumlah DP Dibayarkan:</span>
                        <strong>${formatRupiah(tx.dp1_amount + tx.dp2_amount)}</strong>
                    </div>
                    <div class="preview-cost-line" style="border-top:1px dashed rgba(0,0,0,0.1); padding-top:6px; font-weight:700;">
                        <span>Sisa Pembayaran:</span>
                        <strong>${formatRupiah(tx.total_price - (tx.dp1_amount + tx.dp2_amount))}</strong>
                    </div>
                </div>
            </div>
            
            <div style="margin-top: 40px; display: flex; justify-content: space-between; font-size:11px; text-align:center;">
                <div style="width: 150px;">
                    <p>Hormat Kami,</p>
                    <br><br><br>
                    <p><strong>(${tx.store_sales_name ? tx.store_sales_name.split(' (')[0] : 'Sales Toko'})</strong></p>
                    <p>Sales Toko</p>
                </div>
                <div style="width: 150px;">
                    <p>Customer Pelanggan,</p>
                    <br><br><br>
                    <p><strong>(${tx.customer_name})</strong></p>
                    <p>Tanda Tangan</p>
                </div>
            </div>
            `}
        </div>
    `);

    document.getElementById('print-modal').classList.remove('hidden');
}

// Builds formatted WhatsApp templates and calls WA direct linking protocol
async function triggerWhatsAppNotification(repairNum) {
    const txs = await getLocalData('repair_transactions');
    const tx = txs.find((t) => t.repair_number === repairNum);
    if (!tx) return;

    // Clean phone number (replace starting '0' with country code '62')
    let rawPhone = tx.customer_phone.trim().replace(/[^0-9]/g, '');
    if (rawPhone.startsWith('0')) {
        rawPhone = '62' + rawPhone.substring(1);
    }

    const dpTotal = tx.dp1_amount + tx.dp2_amount;
    const remaining = tx.total_price - dpTotal;

    // Build message body
    let msg = `*NOTA TRANSAKSI REPAIR CINCIN - SOVIA JEWELRY*\n`;
    msg += `------------------------------------------------------------\n`;
    msg += `Halo Kak *${tx.customer_name}*,\n`;
    msg += `Terima kasih telah mempercayakan perbaikan cincin Anda di SOVIA JEWELRY. Berikut adalah rincian data transaksi repair Anda:\n\n`;
    msg += `*Nomor Repair:* ${tx.repair_number}\n`;
    msg += `*Tanggal Masuk:* ${formatSimpleDate(tx.date)}\n`;
    msg += `*Target Selesai:* ${formatSimpleDate(tx.deadline)}\n`;
    msg += `*Sales Terkait:* ${tx.store_sales_name.split(' (')[0]}\n\n`;

    if (String(tx.cowok_active).toUpperCase() === 'TRUE') {
        const metal = State.masterData.metals.find((m) => m.id === tx.cowok_material);
        const rep = State.masterData.repairs.find((r) => r.id === tx.cowok_repair_type);
        msg += `*Cincin Cowok:* ${metal?.name || ''} (Sz: ${tx.cowok_size})\n`;
        msg += `- Layanan: ${rep?.name || ''}\n`;
        if (tx.cowok_engraving) msg += `- Ukir Nama: "${tx.cowok_engraving}"\n`;
    }
    if (String(tx.cewek_active).toUpperCase() === 'TRUE') {
        const metal = State.masterData.metals.find((m) => m.id === tx.cewek_material);
        const rep = State.masterData.repairs.find((r) => r.id === tx.cewek_repair_type);
        msg += `*Cincin Cewek:* ${metal?.name || ''} (Sz: ${tx.cewek_size})\n`;
        msg += `- Layanan: ${rep?.name || ''}\n`;
        if (tx.cewek_engraving) msg += `- Ukir Nama: "${tx.cewek_engraving}"\n`;
    }

    const addItems = JSON.parse(tx.additional_items_json || '[]');
    if (addItems.length > 0) {
        msg += `\n*Layanan/Barang Tambahan:*\n`;
        addItems.forEach((item) => {
            msg += `- ${item.name} (${item.qty}x) : ${formatRupiah(item.subtotal)}\n`;
        });
    }

    msg += `\n*RINCIAN BIAYA:*\n`;
    msg += `------------------------------------------------------------\n`;
    msg += `Total Tagihan: *${formatRupiah(tx.total_price)}*\n`;
    msg += `Total DP Masuk: *${formatRupiah(dpTotal)}*\n`;
    msg += `Sisa Tagihan: *${formatRupiah(remaining)}* ${remaining <= 0 ? '(LUNAS)' : ''}\n\n`;
    msg += `Alamat Pengiriman:\n_${tx.customer_address}_\n_${tx.customer_city}_\n\n`;
    msg += `Kakak bisa memantau status repair cincin Kakak secara berkala lewat sales kami. Terima kasih! ✨\n`;
    msg += `------------------------------------------------------------\n`;
    msg += `*SOVIA JEWELRY* - Sleman, Bantul, HQ Yogyakarta`;

    const encodedText = encodeURIComponent(msg);

    // Direct whatsapp URL link (opens WA application instantly on mobile/desktop without prompt browser middleman)
    const waUrl = `https://wa.me/${rawPhone}?text=${encodedText}`;

    // Open in window
    window.open(waUrl, '_blank');
    showToast('Membuka aplikasi WhatsApp...', 'success');
}

// ==========================================================================
// 7. OFFLINE-FIRST SYNC & LOCK ENGINE
// ==========================================================================

async function queueSyncTask(action, payload) {
    const idempotencyKey =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `${action}_${crypto.randomUUID()}`
            : `${action}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const task = {
        action,
        payload,
        idempotency_key: idempotencyKey,
        timestamp: new Date().toISOString()
    };
    await saveLocalData('sync_queue', task);
    await updateSyncQueueDisplay();
}

async function updateSyncQueueDisplay() {
    const queue = await getLocalData('sync_queue');
    const badge = document.getElementById('sync-badge-count');
    const statPending = document.getElementById('stat-pending-sync');
    const syncStatusText = document.getElementById('sync-queue-status');
    const syncList = document.getElementById('sync-queue-list');

    // Stats counter
    if (badge) {
        if (queue.length > 0) {
            badge.classList.remove('hidden');
            badge.textContent = queue.length;
        } else {
            badge.classList.add('hidden');
        }
    }

    if (statPending) statPending.textContent = queue.length;
    if (syncStatusText) syncStatusText.textContent = `${queue.length} item menunggu sinkronisasi`;

    // Render Queue Items Lists in Dashboard Panel
    if (syncList) {
        syncList.replaceChildren();
        if (queue.length === 0) {
            setSafeHtml(syncList, '<li class="empty-list-placeholder">Tidak ada antrean tertunda.</li>');
        } else {
            queue.forEach((item) => {
                const li = document.createElement('li');
                let displayTitle = item.payload.repair_number || item.payload.id || 'Master Update';
                setSafeHtml(li, `
                    <span><strong>${displayTitle}</strong> - ${item.action}</span>
                    <span class="queue-badge-action">Lokal</span>
                `);
                syncList.appendChild(li);
            });
        }
    }
}

// The core background engine attempting synchronization with safety locking
async function runBackgroundSync() {
    // 1. Guard check connection status
    if (!navigator.onLine) {
        setSyncLockDisplay('offline');
        return;
    }

    // 2. Lock guard prevent concurrent thread processes
    if (State.syncLock) {
        return;
    }

    // 3. Obtain Sync Queue
    const queue = await getLocalData('sync_queue');
    if (queue.length === 0) {
        setSyncLockDisplay('idle');
        return;
    }

    // Acquire lock
    State.syncLock = true;
    setSyncLockDisplay('locked');
    showToast(`Memulai sinkronisasi ${queue.length} transaksi ke Sheets...`, 'info');

    // Run item-by-item queue drains
    const tx = State.db.transaction('sync_queue', 'readwrite');
    const store = tx.objectStore('sync_queue');

    // We fetch cursor to process FIFO
    let processedCount = 0;

    try {
        for (const item of queue) {
            // Push payload to GAS api with idempotency key
            const success = await pushDataToGAS(item.action, item.payload, item.idempotency_key || '');
            if (success) {
                // Delete from local queue store upon success
                await deleteFromQueueByTimestamp(item.timestamp);
                processedCount++;
            } else {
                // If it fails, stop execution and try again in next cycles
                throw new Error('Gagal menyambung ke server Google');
            }
        }
        if (processedCount > 0) {
            showToast(`Berhasil sinkronisasi ${processedCount} data ke Google Sheets!`, 'success');
        }
    } catch (err) {
        console.warn('Background Sync Error: ', err);
        showToast('Sinkronisasi ditunda (masalah jaringan atau API GAS).', 'warning');
    } finally {
        // Release Lock
        State.syncLock = false;
        setSyncLockDisplay('idle');
        await refreshAllData();
    }
}

// Dynamic POST request sender to Apps Script
async function pushDataToGAS(action, payload, idempotencyKey = '') {
    if (!CONFIG.GAS_API_URL) {
        // Mock Mode - if URL is empty, simulate successful sync after delay to demonstrate offline success!
        return new Promise((resolve) => {
            setTimeout(async () => {
                // If action is SAVE_REPAIR or UPDATE, mark transaction status as Synced in local store
                if (action === 'SAVE_REPAIR' || action === 'UPDATE_REPAIR_STATUS') {
                    const txs = await getLocalData('repair_transactions');
                    const match = txs.find((t) => t.repair_number === payload.repair_number);
                    if (match) {
                        match.status = 'Synced';
                        await saveLocalData('repair_transactions', match);
                    }
                }
                resolve(true);
            }, 1000);
        });
    }

    try {
        const response = await fetch(CONFIG.GAS_API_URL, {
            method: 'POST',
            mode: 'cors',
            headers: {
                'Content-Type': 'text/plain;charset=utf-8'
            },
            body: JSON.stringify({ action, payload, idempotency_key: idempotencyKey })
        });
        const result = await response.json();

        if (result && result.status === 'success') {
            // Update local transaction URLs / statuses if uploaded successfully
            if (
                (action === 'SAVE_REPAIR' || action === 'UPDATE_REPAIR' || action === 'UPDATE_REPAIR_STATUS') &&
                result.data
            ) {
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === payload.repair_number);
                if (match) {
                    match.status = 'Synced';
                    if (result.data.cowok_image_url) match.cowok_image_url = result.data.cowok_image_url;
                    if (result.data.cewek_image_url) match.cewek_image_url = result.data.cewek_image_url;
                    if (result.data.warranty_image_url) match.warranty_image_url = result.data.warranty_image_url;
                    if (result.data.dp1_receipt_url) match.dp1_receipt_url = result.data.dp1_receipt_url;
                    if (result.data.dp2_receipt_url) match.dp2_receipt_url = result.data.dp2_receipt_url;

                    if (result.data.dp_approval) match.dp_approval = result.data.dp_approval;
                    if (result.data.pelunasan_approval) match.pelunasan_approval = result.data.pelunasan_approval;
                    if (result.data.render_model_url) match.render_model_url = result.data.render_model_url;
                    if (result.data.render_approval) match.render_approval = result.data.render_approval;
                    if (result.data.realpict_url) match.realpict_url = result.data.realpict_url;
                    if (result.data.realpict_approval) match.realpict_approval = result.data.realpict_approval;
                    if (result.data.refund_receipt_url) match.refund_receipt_url = result.data.refund_receipt_url;
                    if (result.data.final_pickup_status) match.final_pickup_status = result.data.final_pickup_status;
                    if (result.data.pelunasan_receipt_url) match.dp2_receipt_url = result.data.pelunasan_receipt_url;

                    if (result.data.assigned_designer) match.assigned_designer = result.data.assigned_designer;
                    if (result.data.render_cowok_url) match.render_cowok_url = result.data.render_cowok_url;
                    if (result.data.render_cewek_url) match.render_cewek_url = result.data.render_cewek_url;
                    if (result.data.render_rejection_reason)
                        match.render_rejection_reason = result.data.render_rejection_reason;
                    if (result.data.cowok_weight_final) match.cowok_weight_final = result.data.cowok_weight_final;
                    if (result.data.cewek_weight_final) match.cewek_weight_final = result.data.cewek_weight_final;
                    if (result.data.branch_receipt_status)
                        match.branch_receipt_status = result.data.branch_receipt_status;
                    if (result.data.branch_receipt_comment)
                        match.branch_receipt_comment = result.data.branch_receipt_comment;
                    if (result.data.is_reproduct) match.is_reproduct = result.data.is_reproduct;
                    if (result.data.qa_status) match.qa_status = result.data.qa_status;
                    if (result.data.qa_notes) match.qa_notes = result.data.qa_notes;
                    if (result.data.qa_checked_by) match.qa_checked_by = result.data.qa_checked_by;
                    if (result.data.qa_checked_at) match.qa_checked_at = result.data.qa_checked_at;
                    if (result.data.qc_status) match.qc_status = result.data.qc_status;
                    if (result.data.qc_notes) match.qc_notes = result.data.qc_notes;
                    if (result.data.qc_checked_by) match.qc_checked_by = result.data.qc_checked_by;
                    if (result.data.qc_checked_at) match.qc_checked_at = result.data.qc_checked_at;

                    if (payload.assigned_workshop !== undefined) match.assigned_workshop = payload.assigned_workshop;
                    if (payload.production_status !== undefined) match.production_status = payload.production_status;
                    if (payload.logistic_status !== undefined) match.logistic_status = payload.logistic_status;
                    if (payload.logistic_receipt_no !== undefined)
                        match.logistic_receipt_no = payload.logistic_receipt_no;
                    if (payload.dp2_amount !== undefined) match.dp2_amount = payload.dp2_amount;
                    if (payload.dp2_method !== undefined) match.dp2_method = payload.dp2_method;

                    await saveLocalData('repair_transactions', match);
                }
            }
            return true;
        } else {
            console.error('Google Apps Script Backend Error: ', result ? result.message : 'Unknown error');
            if (result && result.message && result.message.includes('not found')) {
                // Drop from queue to prevent infinite loops for dummy/deleted data
                return true;
            }
            return false;
        }
    } catch (e) {
        console.error('GAS Push Fail: ', e);
        return false;
    }
}

function deleteFromQueueByTimestamp(timestamp) {
    return new Promise((resolve) => {
        const tx = State.db.transaction('sync_queue', 'readwrite');
        const store = tx.objectStore('sync_queue');
        const req = store.openCursor();
        req.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
                if (cursor.value.timestamp === timestamp) {
                    cursor.delete();
                    resolve();
                } else {
                    cursor.continue();
                }
            } else {
                resolve();
            }
        };
    });
}

function setSyncLockDisplay(status) {
    const el = document.getElementById('sync-lock-status');
    const netInd = document.getElementById('network-indicator');
    const syncBadge = document.getElementById('btn-sync-trigger');
    if (!el) return;

    if (status === 'locked') {
        el.textContent = 'Terkunci (Sedang Sinkronisasi)';
        el.className = 'locked';
        if (netInd) {
            setSafeHtml(netInd, '<span class="sync-active-indicator"><i class="fa-solid fa-rotate fa-spin"></i> Menyinkronkan...</span>');
        }
        if (syncBadge) {
            const icon = syncBadge.querySelector('i');
            if (icon) icon.className = 'fa-solid fa-rotate fa-spin';
        }
    } else if (status === 'offline') {
        el.textContent = 'Ditunda (Offline)';
        el.className = 'offline';
        if (netInd) {
            setSafeHtml(netInd, '<span class="status-dot"></span><span class="status-label" id="network-text">Offline-mode</span>');
        }
        if (syncBadge) {
            const icon = syncBadge.querySelector('i');
            if (icon) icon.className = 'fa-solid fa-rotate';
        }
    } else {
        el.textContent = 'Bebas (Idle)';
        el.className = 'unlocked';
        if (netInd) {
            setSafeHtml(netInd, '<span class="status-dot online"></span><span class="status-label" id="network-text">Online</span>');
        }
        if (syncBadge) {
            const icon = syncBadge.querySelector('i');
            if (icon) icon.className = 'fa-solid fa-rotate';
        }
    }
}

// Watch Connection State Events
window.addEventListener('online', () => {
    updateConnectionIndicator(true);
    runBackgroundSync();
});

window.addEventListener('offline', () => {
    updateConnectionIndicator(false);
});

function updateConnectionIndicator(online) {
    const ind = document.getElementById('network-indicator');
    const dot = ind.querySelector('.status-dot');
    const text = document.getElementById('network-text');
    const dbStatus = document.getElementById('sync-db-status');
    const driveStatus = document.getElementById('sync-drive-status');

    if (online) {
        dot.className = 'status-dot online';
        text.textContent = 'Online';
        if (dbStatus) {
            dbStatus.textContent = 'Tersambung (Sheets DB)';
            dbStatus.className = 'online';
        }
        if (driveStatus) {
            driveStatus.textContent = 'Tersambung (Drive API)';
            driveStatus.className = 'online';
        }
    } else {
        dot.className = 'status-dot';
        text.textContent = 'Offline-mode';
        if (dbStatus) {
            dbStatus.textContent = 'Terputus (Mode Lokal)';
            dbStatus.className = 'offline';
        }
        if (driveStatus) {
            driveStatus.textContent = 'Terputus (Mode Lokal)';
            driveStatus.className = 'offline';
        }
    }
}

// ==========================================================================
// 8. ADMINISTRATOR CONSOLE CONTROLLER
// ==========================================================================

async function renderAdminPanels() {
    // Dynamic loading of admin lists
    await loadAdminTable('users', 'master_users', ['username', 'role', 'store_code']);
    await loadAdminTable('stores', 'master_stores', ['code', 'name', 'address', 'phone']);
    await loadAdminTable('catalog', 'master_catalog', ['id', 'name', 'category', 'price', 'modal_price']);
    await loadAdminTable('metals', 'master_metals', ['id', 'name', 'price_per_gram', 'custom_fee', 'modal_per_gram']);
    await loadAdminTable('repairs', 'master_repairs', ['id', 'name', 'repair_fee']);
    await loadAdminTable('workshops', 'master_workshops', [
        'id',
        'name',
        'phone',
        'address',
        'modal_repair_cowok',
        'modal_repair_cewek'
    ]);
    await loadAdminTable('cities', 'master_cities', ['id', 'city', 'province', 'shipping_fee']);
    await loadAdminTable('payments', 'master_payments', ['id', 'name']);

    // New ERP Expansion tables
    await loadAdminTable('formulas', 'master_formulas', ['id', 'metal_id', 'raw_material_id', 'percentage']);
    await loadAdminTable('bundles', 'master_bundlingrules', ['id', 'ring_type', 'packaging_id', 'qty']);
    await loadAdminTable('packaging', 'master_packaginginventory', ['id', 'name', 'stock_qty']);
    await loadAdminTable('rawmaterials', 'master_rawmaterials', ['id', 'name', 'stock_gram', 'price_per_gram']);

    // Processed Metals (Half-finished) Inventory
    await loadAdminTable('processedmetals', 'master_processedmetals', [
        'id',
        'metal_id',
        'type',
        'stock_gram',
        'average_cost_per_gram'
    ]);
    
    // WIP Production Jobs
    await loadAdminTable('productionjobs', 'master_productionjobs', [
        'id',
        'repair_number',
        'date',
        'workshop',
        'metal_id',
        'initial_gram',
        'final_gram',
        'scrap_dust_gram',
        'loss_gram',
        'loss_percentage',
        'status'
    ]);

    // Melting History (SPK Peleburan)
    await loadAdminTable('meltingjobs', 'master_meltingjobs', [
        'id',
        'date',
        'metal_id',
        'input_gram',
        'yield_gram',
        'shrinkage_gram',
        'cost_per_gram',
        'recorded_by'
    ]);

    // Refining Jobs Table (Pemurnian Residu Dust)
    if (typeof renderRefiningJobsTable === 'function') {
        await renderRefiningJobsTable();
    }

    // Craftsman Reconciliation Table
    if (typeof renderCraftsmanReconciliationTable === 'function') {
        await renderCraftsmanReconciliationTable();
    }

    // Sprint 2: Vault Lots, Gemstones & Handmade Prep
    if (typeof renderSprint2VaultTables === 'function') {
        await renderSprint2VaultTables();
    }

    // Tahap 1: Cabang & Mitra B2B
    if (typeof renderBranchesPartnersTable === 'function') {
        await renderBranchesPartnersTable();
    }

    // Sprint 3: Casting Trees, QA/QC Inspections & Shrinkage Rules
    if (typeof renderSprint3ProductionTables === 'function') {
        await renderSprint3ProductionTables();
    }

    // Sprint 4: Dynamic Pricing, SKU Barcode, POS/B2B/Buyback, Assets & HR
    if (typeof renderSprint4Tables === 'function') {
        await renderSprint4Tables();
    }

    // Procurement History
    await loadAdminTable('procurementtransactions', 'master_procurementtransactions', [
        'id',
        'date',
        'item_category',
        'item_id',
        'qty_added',
        'unit_cost',
        'supplier',
        'recorded_by'
    ]);
}

async function loadAdminTable(panelSuffix, storeName, keys) {
    const data = await getLocalData(storeName);
    const tbody = document.querySelector(`#table-admin-${panelSuffix} tbody`);
    if (!tbody) return;

    tbody.replaceChildren();

    data.forEach((item) => {
        const tr = document.createElement('tr');
        let cellsHtml = '';
        keys.forEach((k) => {
            let val = item[k];

            // Special formatters for production jobs
            if (k === 'workshop') val = item.workshop || item.workshop_id || '-';
            if (k === 'scrap_dust_gram') {
                const s = parseFloat(item.scrap_gram) || 0;
                const d = parseFloat(item.dust_gram) || 0;
                val = `${s.toFixed(3)} / ${d.toFixed(3)} gr`;
            }
            if (k === 'loss_percentage' && val !== undefined && val !== null && !isNaN(parseFloat(val))) {
                val = parseFloat(val).toFixed(2) + '%';
            }
            if (k === 'status' && typeof val === 'string') {
                if (val === 'CLEARED') val = '<span class="badge success">Aman</span>';
                else if (val === 'PENALTY') val = '<span class="badge danger">Penalti</span>';
                else if (val.includes('REJECTED')) val = '<span class="badge danger">Reject (QA)</span>';
                else if (val === 'WIP') val = '<span class="badge warning">WIP</span>';
            }

            // Special formatters for melting jobs
            if (storeName === 'master_meltingjobs') {
                if (k === 'input_gram') {
                    const y = parseFloat(item.yield_gram) || 0;
                    const s = parseFloat(item.shrinkage_gram) || 0;
                    val = `${(y + s).toFixed(3)} gr`;
                }
                if (k === 'yield_gram' || k === 'shrinkage_gram') {
                    val = `${(parseFloat(val) || 0).toFixed(3)} gr`;
                }
                if (k === 'cost_per_gram') {
                    val = formatRupiah(val);
                }
                if (k === 'metal_id') {
                    const met = State.masterData.metals.find((m) => m.id === val);
                    val = met ? `<strong>${met.name}</strong>` : val;
                }
            }

            if (val === undefined || val === null) val = '-';
            
            // Format price variables if they are numbers (dengan RBAC HPP Masking)
            const isSensitiveHppCol = k.includes('modal') || k === 'average_cost_per_gram' || k === 'cost_per_gram' || (k === 'price_per_gram' && storeName === 'master_rawmaterials');
            if (isSensitiveHppCol && !hasHppAccess()) {
                val = '<span style="color:var(--text-muted); font-size:11px;">[HPP Terbatas]</span>';
            } else if (typeof val === 'number' && (k.includes('price') || k.includes('fee') || k.includes('cost') || k === 'average_cost_per_gram')) {
                val = formatRupiah(val);
            }
            // Format dates
            if (k === 'date' && val !== '-') {
                try {
                    val = new Date(val).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
                } catch (e) {
                    /* Pertahankan string asli jika parsing tanggal gagal */
                }
            }
            
            cellsHtml += `<td>${val}</td>`;
        });

        // Target ID for key operations
        const idVal = item[keys[0]]; // usually the primary key is first key

        if (storeName === 'master_productionjobs') {
            if (item.status === 'WIP') {
                cellsHtml += `
                    <td style="text-align:center;">
                        <button class="premium-btn btn-sm btn-return-spk" data-repair="${item.repair_number || ''}" data-job="${idVal}" style="padding: 3px 8px; font-size: 11px;">
                            <i class="fa-solid fa-scale-balanced"></i> Timbang
                        </button>
                        <button class="action-btn-circle btn-print-spk-tukang" data-repair="${item.repair_number || ''}" data-job="${idVal}" title="Cetak SPK Tukang" style="width: 26px; height: 26px; font-size: 11px; margin-left:4px;">
                            <i class="fa-solid fa-print"></i>
                        </button>
                    </td>
                `;
            } else {
                cellsHtml += `
                    <td style="text-align:center; color:var(--text-muted); font-size: 11px;">
                        <i>Tuntas</i>
                        <button class="action-btn-circle btn-print-spk-tukang" data-repair="${item.repair_number || ''}" data-job="${idVal}" title="Cetak SPK Tukang" style="width: 24px; height: 24px; font-size: 10px; margin-left:4px;">
                            <i class="fa-solid fa-print"></i>
                        </button>
                    </td>
                `;
            }
        } else if (storeName === 'master_meltingjobs') {
            cellsHtml += `
                <td style="text-align:center;">
                    <button class="action-btn-circle btn-print-melting" data-id="${idVal}" title="Cetak Lembar Kerja SPK Peleburan" style="width: 28px; height: 28px; font-size: 11px;">
                        <i class="fa-solid fa-print"></i>
                    </button>
                </td>
            `;
        } else if (!['master_processedmetals'].includes(storeName)) {
            cellsHtml += `
                <td>
                    <div class="action-buttons-flex">
                        <button class="action-btn-circle btn-admin-edit" data-store="${storeName}" data-id="${idVal}" title="Edit"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button class="action-btn-circle trash btn-admin-delete" data-store="${storeName}" data-id="${idVal}" title="Hapus"><i class="fa-regular fa-trash-can"></i></button>
                    </div>
                </td>
            `;
        } else {
            cellsHtml += `<td style="text-align:center; color:var(--text-muted); font-size: 11px;"><i>Otomatis</i></td>`;
        }
        setSafeHtml(tr, cellsHtml);
        tbody.appendChild(tr);
    });

    // Attach listener for direct return button on WIP rows
    tbody.querySelectorAll('.btn-return-spk').forEach((btn) => {
        btn.addEventListener('click', () => {
            const rep = btn.dataset.repair;
            if (rep) {
                showProductionCompleteModal(rep);
            } else {
                showToast('SPK ini adalah pengerjaan umum tanpa nomor repair spesifik.', 'info');
            }
        });
    });

    // Attach listener for melting job single print buttons
    tbody.querySelectorAll('.btn-print-melting').forEach((btn) => {
        btn.addEventListener('click', () => {
            printMeltingJobSingle(btn.dataset.id);
        });
    });

    if (data.length === 0) {
        setSafeHtml(tbody, `<tr><td colspan="${keys.length + 1}" style="text-align:center; color:var(--text-muted);">Tidak ada data master terdaftar.</td></tr>`);
    }

    // Attach CRUD listeners
    tbody.querySelectorAll('.btn-admin-edit').forEach((btn) => {
        btn.addEventListener('click', () => showCRUDModal(btn.dataset.store, btn.dataset.id, 'EDIT'));
    });
    tbody.querySelectorAll('.btn-admin-delete').forEach((btn) => {
        btn.addEventListener('click', () => executeAdminDelete(btn.dataset.store, btn.dataset.id));
    });
    tbody.querySelectorAll('.btn-print-spk-tukang').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const jobs = (await getLocalData('master_productionjobs')) || [];
            const job = jobs.find((j) => j.id === btn.dataset.job);
            const txs = (await getLocalData('repair_transactions')) || [];
            const tx = txs.find((t) => t.repair_number === btn.dataset.repair) || { repair_number: btn.dataset.repair || '-', customer_name: 'Order' };
            const wks = (State.masterData?.workshops || []).find((w) => w.id === job?.workshop_id || w.name === job?.workshop) || { name: job?.workshop || 'Workshop' };
            const rType = String(tx.cewek_active).toUpperCase() === 'TRUE' && String(tx.cowok_active).toUpperCase() !== 'TRUE' ? 'cewek' : 'cowok';
            printSPKTukang(tx, rType, wks, parseFloat(job?.initial_gram) || 0, parseFloat(tx[`${rType}_weight`]) || 0);
        });
    });
}

async function executeAdminDelete(storeName, key) {
    if (confirm(`Apakah Anda yakin ingin menghapus data master ${key} dari database?`)) {
        await deleteLocalData(storeName, key);

        // Sync database deletions to Sheet DB
        await queueSyncTask('DELETE_MASTER_RECORD', { store_name: storeName, key: key });

        showToast('Data master berhasil dihapus!', 'success');
        await refreshAllData();
    }
}

function generateNewId(storeName) {
    let rawStoreName = storeName.replace('master_', '');
    if (!State.masterData[rawStoreName]) return '';
    const records = State.masterData[rawStoreName];

    let prefix = '';
    if (storeName === 'master_catalog') prefix = 'CAT-';
    else if (storeName === 'master_metals') prefix = 'MET-';
    else if (storeName === 'master_repairs') prefix = 'REP-SRV-';
    else if (storeName === 'master_workshops') prefix = 'WKS-';
    else if (storeName === 'master_cities') prefix = 'CIT-';
    else if (storeName === 'master_payments') prefix = 'PAY-';
    else if (storeName === 'master_formulas') prefix = 'FRM-';
    else if (storeName === 'master_bundlingrules') prefix = 'BND-';
    else if (storeName === 'master_packaginginventory') prefix = 'PKG-';
    else if (storeName === 'master_rawmaterials') prefix = 'RAW-';
    else return '';

    if (!records || records.length === 0) return prefix + '001';

    let maxNum = 0;
    records.forEach((r) => {
        if (r.id && r.id.startsWith(prefix)) {
            const numPart = parseInt(r.id.replace(prefix, ''), 10);
            if (!isNaN(numPart) && numPart > maxNum) maxNum = numPart;
        }
    });

    return prefix + String(maxNum + 1).padStart(3, '0');
}

// Renders CRUD Inputs dynamically based on which table is open
async function showCRUDModal(storeName, key = null, type = 'ADD') {
    const crudForm = document.getElementById('crud-form-fields');
    let fields = '';

    let record = null;
    if (key) {
        const data = await getLocalData(storeName);
        record = data.find(
            (item) =>
                item[Object.keys(data[0])[0]] === key || item.id === key || item.username === key || item.code === key
        );
    }

    // 1. Users CRUD fields
    if (storeName === 'master_users') {
        fields = `
            <div class="form-group">
                <label for="c-user-name">Username (ID)</label>
                <input type="text" id="c-user-name" placeholder="E.g., andi_sales" value="${record ? record.username : ''}" ${record ? 'readonly class="readonly-input"' : ''} required>
            </div>
            <div class="form-group">
                <label for="c-user-pass">Password</label>
                <input type="password" id="c-user-pass" value="${record ? record.password : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-user-role">Role Akses (Blueprint v3.1 & Legacy)</label>
                <${'sel' + 'ect'} id="c-user-role" required>
                    <option value="OWNER_SUPER" ${record && (record.role === 'OWNER_SUPER' || record.role === 'Admin') ? 'selected' : ''}>OWNER_SUPER (Super Admin / Owner)</option>
                    <option value="FINANCE_ACC" ${record && (record.role === 'FINANCE_ACC' || record.role === 'Accounting') ? 'selected' : ''}>FINANCE_ACC (Accounting & Finance)</option>
                    <option value="HEAD_PROD" ${record && (record.role === 'HEAD_PROD' || record.role === 'Production') ? 'selected' : ''}>HEAD_PROD (Kepala Produksi)</option>
                    <option value="VAULT_LOGISTIC" ${record && (record.role === 'VAULT_LOGISTIC' || record.role === 'Logistic') ? 'selected' : ''}>VAULT_LOGISTIC (Brankas & Logistik)</option>
                    <option value="PROD_ADMIN" ${record && record.role === 'PROD_ADMIN' ? 'selected' : ''}>PROD_ADMIN (Admin Workshop)</option>
                    <option value="BRANCH_MGR" ${record && record.role === 'BRANCH_MGR' ? 'selected' : ''}>BRANCH_MGR (Kepala Cabang)</option>
                    <option value="POS_CASHIER" ${record && (record.role === 'POS_CASHIER' || record.role === 'Sales') ? 'selected' : ''}>POS_CASHIER (Sales / Kasir)</option>
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                <div>
                    <label for="c-user-hpp">Izin Lihat HPP (can_view_hpp)</label>
                    <${'sel' + 'ect'} id="c-user-hpp">
                        <option value="false" ${!record || !record.can_view_hpp || String(record.can_view_hpp).toUpperCase() === 'FALSE' ? 'selected' : ''}>Tidak (Masking HPP)</option>
                        <option value="true" ${record && (record.can_view_hpp === true || String(record.can_view_hpp).toUpperCase() === 'TRUE') ? 'selected' : ''}>Ya (Lihat Modal/HPP)</option>
                    </${'sel' + 'ect'}>
                </div>
                <div>
                    <label for="c-user-pin">PIN Approval (Maker-Checker)</label>
                    <input type="password" id="c-user-pin" maxlength="6" placeholder="6 digit opsional" value="${record && record.approval_pin ? record.approval_pin : ''}">
                </div>
            </div>
            <div class="form-group">
                <label for="c-user-store">Kode Store Relasi</label>
                <${'sel' + 'ect'} id="c-user-store" required>
                    <option value="" disabled selected>Pilih Store...</option>
                    <option value="ALL" ${record && record.store_code === 'ALL' ? 'selected' : ''}>ALL (Semua Store)</option>
                    ${State.masterData.stores.map((s) => `<option value="${s.code}" ${record && record.store_code === s.code ? 'selected' : ''}>${s.code} - ${s.name}</option>`).join('')}
                </${'sel' + 'ect'}>
            </div>
        `;
    }
    // 2. Stores CRUD fields
    else if (storeName === 'master_stores') {
        fields = `
            <div class="form-group">
                <label for="c-store-code">Kode Cabang Store</label>
                <input type="text" id="c-store-code" placeholder="E.g., BEK" value="${record ? record.code : ''}" ${record ? 'readonly class="readonly-input"' : ''} required>
            </div>
            <div class="form-group">
                <label for="c-store-name">Nama Toko Store</label>
                <input type="text" id="c-store-name" placeholder="E.g., Bekasi Denisa" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-store-addr">Alamat Fisik Toko</label>
                <textarea id="c-store-addr" required>${record ? record.address : ''}</textarea>
            </div>
            <div class="form-group">
                <label for="c-store-phone">No. Handphone (WA Toko)</label>
                <input type="tel" id="c-store-phone" placeholder="E.g., 6281xxxxxx" value="${record ? record.phone : ''}" required>
            </div>
            <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div>
                    <label for="c-store-type">Tipe Entitas (Blueprint v3.1)</label>
                    <${'sel' + 'ect'} id="c-store-type">
                        <option value="RETAIL_BRANCH" ${!record || record.entity_type === 'RETAIL_BRANCH' ? 'selected' : ''}>RETAIL_BRANCH (Cabang Retail)</option>
                        <option value="CENTER_VAULT" ${record && record.entity_type === 'CENTER_VAULT' ? 'selected' : ''}>CENTER_VAULT (Pusat / Brankas)</option>
                        <option value="B2B_OUTRIGHT" ${record && record.entity_type === 'B2B_OUTRIGHT' ? 'selected' : ''}>B2B_OUTRIGHT (Mitra B2B Putus)</option>
                        <option value="B2B_CONSIGN" ${record && record.entity_type === 'B2B_CONSIGN' ? 'selected' : ''}>B2B_CONSIGN (Mitra Konsinyasi)</option>
                    </${'sel' + 'ect'}>
                </div>
                <div>
                    <label for="c-store-limit">Plafon Kredit B2B (Rp)</label>
                    <input type="number" id="c-store-limit" min="0" value="${record && record.credit_limit_idr ? record.credit_limit_idr : 0}">
                </div>
            </div>
        `;
    }
    // 3. Catalog CRUD fields
    else if (storeName === 'master_catalog') {
        fields = `
            <div class="form-group">
                <label for="c-cat-id">ID Katalog</label>
                <input type="text" id="c-cat-id" placeholder="E.g., CAT-007" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-cat-name">Nama Layanan / Barang</label>
                <input type="text" id="c-cat-name" placeholder="E.g., Box Cincin Bulat" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-cat-cat">Kategori</label>
                <${'sel' + 'ect'} id="c-cat-cat" required>
                    <option value="Jasa" ${record && record.category === 'Jasa' ? 'selected' : ''}>Jasa</option>
                    <option value="Barang" ${record && record.category === 'Barang' ? 'selected' : ''}>Barang</option>
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group">
                <label for="c-cat-price">Harga Layanan (Rp)</label>
                <input type="number" id="c-cat-price" value="${record ? record.price : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-cat-modal">Harga Modal HPP (Rp)</label>
                <input type="number" id="c-cat-modal" value="${record ? record.modal_price : ''}" required>
            </div>
        `;
    }
    // 4. Metals CRUD fields
    else if (storeName === 'master_metals') {
        fields = `
            <div class="form-group">
                <label for="c-met-id">ID Bahan</label>
                <input type="text" id="c-met-id" placeholder="E.g., MET-006" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-met-name">Nama Bahan & Kadar Logam</label>
                <input type="text" id="c-met-name" placeholder="E.g., Emas Kuning 22K" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-met-price">Harga per Gram (Rp)</label>
                <input type="number" id="c-met-price" value="${record ? record.price_per_gram : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-met-fee">Biaya Pembuatan Jasa Custom (Rp)</label>
                <input type="number" id="c-met-fee" value="${record ? record.custom_fee : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-met-modal">Harga Modal per Gram (Rp)</label>
                <input type="number" id="c-met-modal" value="${record ? record.modal_per_gram : ''}" required>
                <button type="button" id="btn-calc-metal-modal" class="premium-btn btn-sec font-compact" style="margin-top: 10px; width: 100%; border-radius: 6px;">
                    <i class="fa-solid fa-calculator"></i> Hitung Modal dari Resep Formulasi
                </button>
            </div>
        `;
    }
    // 5. Repairs CRUD fields
    else if (storeName === 'master_repairs') {
        fields = `
            <div class="form-group">
                <label for="c-rep-id">ID Repair</label>
                <input type="text" id="c-rep-id" placeholder="E.g., REP-007" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-rep-name">Nama / Deskripsi Jenis Repair</label>
                <input type="text" id="c-rep-name" placeholder="E.g., Ganti Permata Tengah" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-rep-fee">Biaya Repair Jasa (Rp)</label>
                <input type="number" id="c-rep-fee" value="${record ? record.repair_fee : ''}" required>
            </div>
        `;
    }
    // 6. Workshops CRUD fields
    else if (storeName === 'master_workshops') {
        fields = `
            <div class="form-group">
                <label for="c-wks-id">ID Workshop</label>
                <input type="text" id="c-wks-id" placeholder="E.g., WKS-003" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-wks-name">Nama Workshop / Mitra Pengrajin</label>
                <input type="text" id="c-wks-name" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-wks-phone">Nomor Telepon WA</label>
                <input type="tel" id="c-wks-phone" value="${record ? record.phone : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-wks-addr">Alamat Workshop</label>
                <textarea id="c-wks-addr" required>${record ? record.address : ''}</textarea>
            </div>
            <div class="form-group">
                <label for="c-wks-modal-cwk">Modal Repair Cowok (Rp)</label>
                <input type="number" id="c-wks-modal-cwk" value="${record ? record.modal_repair_cowok : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-wks-modal-cw">Modal Repair Cewek (Rp)</label>
                <input type="number" id="c-wks-modal-cw" value="${record ? record.modal_repair_cewek : ''}" required>
            </div>
            <div class="form-group" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                <div>
                    <label for="c-wks-type">Tipe Pengrajin</label>
                    <${'sel' + 'ect'} id="c-wks-type">
                        <option value="INTERNAL_STAFF" ${!record || record.craftsman_type === 'INTERNAL_STAFF' ? 'selected' : ''}>INTERNAL_STAFF (Tukang Internal)</option>
                        <option value="EXTERNAL_SUBCON" ${record && record.craftsman_type === 'EXTERNAL_SUBCON' ? 'selected' : ''}>EXTERNAL_SUBCON (Makloon Eksternal)</option>
                    </${'sel' + 'ect'}>
                </div>
                <div>
                    <label for="c-wks-deposit">Deposit Jaminan (Rp)</label>
                    <input type="number" id="c-wks-deposit" min="0" value="${record && record.security_deposit_idr ? record.security_deposit_idr : 0}">
                </div>
            </div>
        `;
    }
    // 7. Cities CRUD fields
    else if (storeName === 'master_cities') {
        fields = `
            <div class="form-group">
                <label for="c-city-id">ID Kabupaten/Kota</label>
                <input type="text" id="c-city-id" placeholder="E.g., CIT-010" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-city-name">Kabupaten / Kota</label>
                <input type="text" id="c-city-name" value="${record ? record.city : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-city-prov">Provinsi</label>
                <input type="text" id="c-city-prov" value="${record ? record.province : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-city-fee">Tarif Ongkos Kirim (Rp)</label>
                <input type="number" id="c-city-fee" value="${record ? record.shipping_fee : ''}" required>
            </div>
        `;
    }
    // 8. Payments CRUD fields
    else if (storeName === 'master_payments') {
        fields = `
            <div class="form-group">
                <label for="c-pay-id">ID Pembayaran</label>
                <input type="text" id="c-pay-id" placeholder="E.g., PAY-005" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-pay-name">Metode Pembayaran</label>
                <input type="text" id="c-pay-name" placeholder="E.g., BRI Transfer SOVIA" value="${record ? record.name : ''}" required>
            </div>
        `;
    }
    // 9. Formulas CRUD fields
    else if (storeName === 'master_formulas') {
        fields = `
            <div class="form-group">
                <label for="c-frm-id">ID Resep Formulasi</label>
                <input type="text" id="c-frm-id" placeholder="E.g., FRM-001" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-frm-met">Pilih Logam / Kadar Utama</label>
                <${'sel' + 'ect'} id="c-frm-met" required>
                    <option value="" disabled selected>Pilih Logam...</option>
                    ${State.masterData.metals.map((m) => `<option value="${m.id}" ${record && record.metal_id === m.id ? 'selected' : ''}>${m.id} - ${m.name}</option>`).join('')}
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group">
                <label for="c-frm-raw">Pilih Bahan Mentah (Raw)</label>
                <${'sel' + 'ect'} id="c-frm-raw" required>
                    <option value="" disabled selected>Pilih Bahan Mentah...</option>
                    ${State.masterData.rawmaterials.map((r) => `<option value="${r.id}" ${record && record.raw_material_id === r.id ? 'selected' : ''}>${r.id} - ${r.name}</option>`).join('')}
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group">
                <label for="c-frm-pct">Persentase (%)</label>
                <input type="number" id="c-frm-pct" value="${record ? record.percentage : ''}" required>
            </div>
        `;
    }
    // 10. Bundling Rules CRUD fields
    else if (storeName === 'master_bundlingrules') {
        fields = `
            <div class="form-group">
                <label for="c-bnd-id">ID Aturan Bundling</label>
                <input type="text" id="c-bnd-id" placeholder="E.g., BND-001" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-bnd-type">Tipe Cincin (Single / Couple)</label>
                <${'sel' + 'ect'} id="c-bnd-type" required>
                    <option value="Single" ${record && record.ring_type === 'Single' ? 'selected' : ''}>Single</option>
                    <option value="Couple" ${record && record.ring_type === 'Couple' ? 'selected' : ''}>Couple</option>
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group">
                <label for="c-bnd-pkg">Pilih Packaging</label>
                <${'sel' + 'ect'} id="c-bnd-pkg" required>
                    <option value="" disabled selected>Pilih Packaging...</option>
                    ${State.masterData.packaginginventory.map((p) => `<option value="${p.id}" ${record && record.packaging_id === p.id ? 'selected' : ''}>${p.id} - ${p.name}</option>`).join('')}
                </${'sel' + 'ect'}>
            </div>
            <div class="form-group">
                <label for="c-bnd-qty">Kuantitas per Transaksi</label>
                <input type="number" id="c-bnd-qty" value="${record ? record.qty : ''}" required>
            </div>
        `;
    }
    // 11. Packaging Inventory CRUD fields
    else if (storeName === 'master_packaginginventory') {
        fields = `
            <div class="form-group">
                <label for="c-pkg-id">ID Packaging</label>
                <input type="text" id="c-pkg-id" placeholder="E.g., PKG-001" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-pkg-name">Nama Item Packaging</label>
                <input type="text" id="c-pkg-name" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-pkg-qty">Stok Kuantitas FIsik (Pcs)</label>
                <input type="number" id="c-pkg-qty" value="${record ? record.stock_qty : ''}" required>
            </div>
        `;
    }
    // 12. Raw Materials CRUD fields
    else if (storeName === 'master_rawmaterials') {
        fields = `
            <div class="form-group">
                <label for="c-raw-id">ID Bahan Mentah</label>
                <input type="text" id="c-raw-id" placeholder="E.g., RAW-001" value="${record ? record.id : generateNewId(storeName)}" readonly class="readonly-input" required>
            </div>
            <div class="form-group">
                <label for="c-raw-name">Nama Logam Murni / Alloy</label>
                <input type="text" id="c-raw-name" value="${record ? record.name : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-raw-stk">Stok Logam Tersedia (Gram)</label>
                <input type="number" id="c-raw-stk" step="0.01" value="${record ? record.stock_gram : ''}" required>
            </div>
            <div class="form-group">
                <label for="c-raw-prc">Harga Pasar per Gram (Rp)</label>
                <input type="number" id="c-raw-prc" step="1" value="${record ? record.price_per_gram : ''}" required>
            </div>
        `;
    }

    document.getElementById('crud-modal-title').textContent = `${type === 'EDIT' ? 'Ubah' : 'Tambah'} Data Master`;
    setSafeHtml(crudForm, fields);

    if (storeName === 'master_metals') {
        const btnCalc = document.getElementById('btn-calc-metal-modal');
        if (btnCalc) {
            btnCalc.addEventListener('click', () => {
                const metalId = document.getElementById('c-met-id').value.trim();
                if (!metalId) {
                    showToast('Harap isi ID Bahan terlebih dahulu!', 'error');
                    return;
                }
                const formulas = State.masterData.formulas || [];
                const rawMaterials = State.masterData.rawmaterials || [];
                const recipes = formulas.filter((f) => f.metal_id === metalId);

                if (recipes.length === 0) {
                    showToast(
                        'Belum ada resep formulasi untuk ID Bahan ini. Tambahkan di tab Resep Formulasi terlebih dahulu.',
                        'warning'
                    );
                    return;
                }

                let totalModal = 0;
                let calculationDetail = [];
                recipes.forEach((recipe) => {
                    const raw = rawMaterials.find((r) => r.id === recipe.raw_material_id);
                    if (raw && recipe.percentage) {
                        const cost = raw.price_per_gram * (recipe.percentage / 100);
                        totalModal += cost;
                        calculationDetail.push(`${raw.name} (${recipe.percentage}%)`);
                    }
                });

                document.getElementById('c-met-modal').value = Math.round(totalModal);
                showToast('Kalkulasi berhasil: ' + calculationDetail.join(' + '), 'success');
            });
        }
    }

    // Attach details in modal element datasets
    const modal = document.getElementById('crud-modal');
    modal.classList.remove('hidden');
    modal.dataset.crudStore = storeName;
    modal.dataset.crudAction = type;
}

// Parses CRUD inputs and commits changes locally and lists them for sync
async function executeCRUDSubmit() {
    const modal = document.getElementById('crud-modal');
    const storeName = modal.dataset.crudStore;
    const actionType = modal.dataset.crudAction;

    let payloadObj = {};

    // Retrieve input values dynamically based on active store CRUD
    if (storeName === 'master_users') {
        payloadObj = {
            username: document.getElementById('c-user-name').value.trim(),
            password: document.getElementById('c-user-pass').value,
            role: document.getElementById('c-user-role').value,
            store_code: document.getElementById('c-user-store').value.trim().toUpperCase(),
            can_view_hpp: document.getElementById('c-user-hpp')?.value === 'true',
            approval_pin: document.getElementById('c-user-pin')?.value.trim() || ''
        };
    } else if (storeName === 'master_stores') {
        payloadObj = {
            code: document.getElementById('c-store-code').value.trim().toUpperCase(),
            name: document.getElementById('c-store-name').value.trim(),
            address: document.getElementById('c-store-addr').value.trim(),
            phone: document.getElementById('c-store-phone').value.trim(),
            entity_type: document.getElementById('c-store-type')?.value || 'RETAIL_BRANCH',
            credit_limit_idr: parseFloat(document.getElementById('c-store-limit')?.value) || 0
        };
    } else if (storeName === 'master_catalog') {
        payloadObj = {
            id: document.getElementById('c-cat-id').value.trim(),
            name: document.getElementById('c-cat-name').value.trim(),
            category: document.getElementById('c-cat-cat').value,
            price: parseFloat(document.getElementById('c-cat-price').value) || 0,
            modal_price: parseFloat(document.getElementById('c-cat-modal').value) || 0
        };
    } else if (storeName === 'master_metals') {
        payloadObj = {
            id: document.getElementById('c-met-id').value.trim(),
            name: document.getElementById('c-met-name').value.trim(),
            price_per_gram: parseFloat(document.getElementById('c-met-price').value) || 0,
            custom_fee: parseFloat(document.getElementById('c-met-fee').value) || 0,
            modal_per_gram: parseFloat(document.getElementById('c-met-modal').value) || 0
        };
    } else if (storeName === 'master_repairs') {
        payloadObj = {
            id: document.getElementById('c-rep-id').value.trim(),
            name: document.getElementById('c-rep-name').value.trim(),
            repair_fee: parseFloat(document.getElementById('c-rep-fee').value) || 0
        };
    } else if (storeName === 'master_workshops') {
        payloadObj = {
            id: document.getElementById('c-wks-id').value.trim(),
            name: document.getElementById('c-wks-name').value.trim(),
            phone: document.getElementById('c-wks-phone').value.trim(),
            address: document.getElementById('c-wks-addr').value.trim(),
            modal_repair_cowok: parseFloat(document.getElementById('c-wks-modal-cwk').value) || 0,
            modal_repair_cewek: parseFloat(document.getElementById('c-wks-modal-cw').value) || 0,
            craftsman_type: document.getElementById('c-wks-type')?.value || 'INTERNAL_STAFF',
            security_deposit_idr: parseFloat(document.getElementById('c-wks-deposit')?.value) || 0
        };
    } else if (storeName === 'master_cities') {
        payloadObj = {
            id: document.getElementById('c-city-id').value.trim(),
            city: document.getElementById('c-city-name').value.trim(),
            province: document.getElementById('c-city-prov').value.trim(),
            shipping_fee: parseFloat(document.getElementById('c-city-fee').value) || 0
        };
    } else if (storeName === 'master_payments') {
        payloadObj = {
            id: document.getElementById('c-pay-id').value.trim(),
            name: document.getElementById('c-pay-name').value.trim()
        };
    } else if (storeName === 'master_formulas') {
        payloadObj = {
            id: document.getElementById('c-frm-id').value.trim(),
            metal_id: document.getElementById('c-frm-met').value.trim(),
            raw_material_id: document.getElementById('c-frm-raw').value.trim(),
            percentage: parseFloat(document.getElementById('c-frm-pct').value) || 0
        };
    } else if (storeName === 'master_bundlingrules') {
        payloadObj = {
            id: document.getElementById('c-bnd-id').value.trim(),
            ring_type: document.getElementById('c-bnd-type').value,
            packaging_id: document.getElementById('c-bnd-pkg').value.trim(),
            qty: parseFloat(document.getElementById('c-bnd-qty').value) || 0
        };
    } else if (storeName === 'master_packaginginventory') {
        payloadObj = {
            id: document.getElementById('c-pkg-id').value.trim(),
            name: document.getElementById('c-pkg-name').value.trim(),
            stock_qty: parseFloat(document.getElementById('c-pkg-qty').value) || 0
        };
    } else if (storeName === 'master_rawmaterials') {
        payloadObj = {
            id: document.getElementById('c-raw-id').value.trim(),
            name: document.getElementById('c-raw-name').value.trim(),
            stock_gram: parseFloat(document.getElementById('c-raw-stk').value) || 0,
            price_per_gram: parseFloat(document.getElementById('c-raw-prc').value) || 0
        };
    }

    // Confirm that payload values are filled
    const emptyKeys = Object.keys(payloadObj).filter((k) => payloadObj[k] === '' || payloadObj[k] === null);
    if (emptyKeys.length > 0) {
        showToast('Lengkapi seluruh formulir isian master!', 'warning');
        return;
    }

    // Save locally
    await saveLocalData(storeName, payloadObj);

    // Queue sync task
    const actionKey = actionType === 'EDIT' ? 'UPDATE_MASTER_RECORD' : 'SAVE_MASTER_RECORD';
    await queueSyncTask(actionKey, { store_name: storeName, payload: payloadObj });

    showToast('Data master disimpan!', 'success');
    modal.classList.add('hidden');

    await refreshAllData();
}

// Delegating workshop to pengerjaan repair
async function executeProductionAssignSubmit() {
    const repNum = document.getElementById('crud-p-repnum').value;
    const assignedWks = document.getElementById('crud-p-wks').value;

    const txs = await getLocalData('repair_transactions');
    const match = txs.find((t) => t.repair_number === repNum);

    if (match) {
        match.assigned_workshop = assignedWks;
        match.production_status = 'Active'; // Automatically moves status to active pengerjaan
        match.status = 'Pending Sync';

        const isQAFailed = match.qa_status && match.qa_status.includes('Failed');
        if (isQAFailed) {
            match.qa_status = 'In Revision';
        }
        await saveLocalData('repair_transactions', match);

        await queueSyncTask('UPDATE_REPAIR_STATUS', {
            repair_number: repNum,
            assigned_workshop: assignedWks,
            production_status: 'Active',
            qa_status: match.qa_status,
            revision_count: match.revision_count || 0
        });

        // ----------------------------------------------------
        // SPK PRODUKSI TERINTEGRASI (BUAT RECORD BARU JIKA REPRO / REVISI QA)
        // ----------------------------------------------------
        const processSPK = async (type) => {
            const isReproduct = String(match[`${type}_is_reproduct`]).toUpperCase() === 'TRUE';
            const needsNewMetal = isReproduct || isQAFailed;

            if (needsNewMetal) {
                const addGramInput = document.getElementById(`crud-p-${type}-add`);
                if (addGramInput) {
                    const addGram = parseFloat(addGramInput.value) || 0;
                    const oldWeight = parseFloat(match[`${type}_weight`]) || 0;
                    const targetWeight = parseFloat(match[`${type}_target_weight`]) || 0;
                    const metalId = match[`${type}_material`] || '';

                    const revSuffix = isQAFailed ? `-REV${match.revision_count || 1}` : '';
                    const jobId = 'PROD-' + new Date().getTime() + '-' + type.toUpperCase() + revSuffix;
                    // Initial weight is strictly the new materials released from warehouse
                    const initialTotal = addGram;

                    const payload = {
                        id: jobId,
                        repair_number: repNum,
                        date: new Date().toISOString(),
                        workshop_id: assignedWks,
                        metal_id: metalId,
                        initial_gram: initialTotal,
                        final_gram: 0,
                        scrap_gram: 0,
                        dust_gram: 0,
                        loss_gram: 0,
                        loss_percentage: 0,
                        status: 'WIP',
                        iteration: match.revision_count || 1,
                        penalty_applied: 'FALSE',
                        recorded_by: State.currentUser?.username || 'system'
                    };

                    await queueSyncTask('SAVE_PRODUCTION_JOB', payload);
                    await saveLocalData('master_productionjobs', payload);
                    if (!State.masterData.productionjobs) State.masterData.productionjobs = [];
                    State.masterData.productionjobs.push(payload);

                    // Potong stok Solid/Lempeng di Gudang Logam Olahan
                    if (initialTotal > 0 && metalId) {
                        const processed = (await getLocalData('master_processedmetals')) || [];
                        const pItem = processed.find((p) => p.metal_id === metalId && p.type === 'Solid/Lempeng');
                        if (pItem) {
                            pItem.stock_gram = Math.max(0, (parseFloat(pItem.stock_gram) || 0) - initialTotal);
                            await saveLocalData('master_processedmetals', pItem);
                            await queueSyncTask('UPDATE_PROCESSED_METAL', pItem);
                        }
                    }
                }
            }
        };

        await processSPK('cowok');
        await processSPK('cewek');

        showToast(`Cincin ${repNum} didelegasikan ke ${assignedWks}! SPK diproses.`, 'success');
        document.getElementById('crud-modal').classList.add('hidden');
        await refreshAllData();
        runBackgroundSync();

        // Otomatis buka form cetak SPK Pengerjaan dengan modal awal tercatat
        setTimeout(() => {
            showReceiptPrintModal(repNum, 'FORM');
        }, 350);
    }
}

// Helper: Cetak SPK Tukang Per Cincin (Tanpa Harga & Identitas Lengkap)
function printSPKTukang(tx, type, wks, initialWeight, targetWeight) {
    const isReproduct = String(tx[`${type}_is_reproduct`]).toUpperCase() === 'TRUE';
    const renderImg = tx[`${type}_render_img`] || '';
    const custName = tx.customer_name ? tx.customer_name.split(' ')[0] : 'NN';
    const repNum = tx.repair_number;
    
    // Only show render if it's reproduct and image exists
    const showRender = isReproduct && renderImg;

    const htmlContent = `
    <html>
    <head>
        <title>SPK Pengrajin - ${repNum} (${type.toUpperCase()})</title>
        <style>
            body { font-family: 'Arial', sans-serif; padding: 20px; color: #333; }
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
            .header h1 { margin: 0; font-size: 24px; text-transform: uppercase; }
            .header p { margin: 5px 0 0 0; font-size: 14px; }
            .content-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            .content-table th, .content-table td { border: 1px solid #000; padding: 10px; text-align: left; }
            .content-table th { background-color: #f5f5f5; width: 35%; }
            .render-box { width: 100%; height: 400px; border: 2px dashed #999; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; }
            .render-box img { max-width: 100%; max-height: 100%; object-fit: contain; }
            .footer { margin-top: 40px; display: flex; justify-content: space-between; text-align: center; }
            .sign-box { width: 200px; }
            .sign-box p { margin-bottom: 70px; font-weight: bold; }
        </style>
    </head>
    <body onload="window.print(); setTimeout(() => window.close(), 1000);">
        <div class="header">
            <h1>SURAT PERINTAH KERJA (SPK) - WORKSHOP</h1>
            <p><strong>No. Repair:</strong> ${repNum} | <strong>Tipe Cincin:</strong> ${type.toUpperCase()}</p>
        </div>
        
        <table class="content-table">
            <tr>
                <th>Nama Pemesan</th>
                <td>${custName} <em>(Identitas dienkripsi)</em></td>
            </tr>
            <tr>
                <th>Workshop / Pengrajin</th>
                <td><strong>${wks}</strong></td>
            </tr>
            <tr>
                <th>Status Pekerjaan</th>
                <td>${isReproduct ? 'PRODUKSI ULANG (REMAKE)' : 'REPAIR REGULER'}</td>
            </tr>
            <tr>
                <th>Berat Logam Awal (Diserahkan)</th>
                <td><strong>${initialWeight} Gram</strong></td>
            </tr>
            ${isReproduct ? `<tr>
                <th>Target Berat Jadi (Estimasi)</th>
                <td>${targetWeight || '-'} Gram</td>
            </tr>` : ''}
            <tr>
                <th>Instruksi Tambahan (Ukir Nama)</th>
                <td>${tx[`${type}_engraving`] || '-'}</td>
            </tr>
            <tr>
                <th>Keterangan Ring Size dsb</th>
                <td>${tx[`${type}_notes`] || '-'}</td>
            </tr>
        </table>

        ${showRender ? `
        <h3>Gambar Render / Referensi Model:</h3>
        <div class="render-box">
            <img src="${renderImg}" alt="Render Cincin ${type}">
        </div>
        ` : `
        ${isReproduct ? `
        <h3>Gambar Render / Referensi Model:</h3>
        <div class="render-box">
            <span style="color: #666;">(Tidak ada foto render yang diunggah)</span>
        </div>
        ` : ''}
        `}

        <div class="footer">
            <div class="sign-box">
                <p>Diserahkan Oleh,</p>
                <hr>
                <span>Bagian Produksi (Admin)</span>
            </div>
            <div class="sign-box">
                <p>Diterima Oleh,</p>
                <hr>
                <span>${wks}</span>
            </div>
        </div>
    </body>
    </html>
    `;

    const printWin = window.open('', '_blank');
    if (printWin) {
        printWin.document.open();
        printWin.document.write(htmlContent);
        printWin.document.close();
    }
}

// Logistik inputting kurir tracking numbers
async function executeLogisticShipSubmit() {
    const repNum = document.getElementById('crud-l-repnum').value;
    const trackingNo = document.getElementById('crud-l-receipt').value.trim();

    const txs = await getLocalData('repair_transactions');
    const match = txs.find((t) => t.repair_number === repNum);

    if (match && trackingNo) {
        match.logistic_receipt_no = trackingNo;
        match.logistic_status = 'Shipped';
        match.status = 'Synced'; // Simulating completed delivery
        await saveLocalData('repair_transactions', match);

        await queueSyncTask('UPDATE_REPAIR_STATUS', {
            repair_number: repNum,
            logistic_receipt_no: trackingNo,
            logistic_status: 'Shipped',
            status: 'Completed'
        });

        showToast(`Resi kurir ${trackingNo} disimpan pada transaksi ${repNum}!`, 'success');
        document.getElementById('crud-modal').classList.add('hidden');
        await refreshAllData();
    }
}

// ==========================================================================
// 9. GENERAL REFRESH & UTILITIES
// ==========================================================================

async function refreshAllData() {
    // 1. Reload RAM cache from IndexedDB
    await loadAllMasterDataToCache();

    // 2. Refresh UI tables
    if (State.currentUser) {
        await renderRepairHistory();
        await renderAccountingBoard();
        await renderProductionBoard();
        await renderDesignerBoard();
        await renderQABoard();
        await renderQCBoard();
        await renderLogisticBoard();
        await renderAdminPanels();

        // Update stats
        const allTx = await getLocalData('repair_transactions');
        document.getElementById('stat-total-repairs').textContent = allTx.length;

        const activeProd = allTx.filter((t) => t.production_status === 'Active').length;
        document.getElementById('stat-production-repairs').textContent = activeProd;

        const comp = allTx.filter((t) => t.production_status === 'Completed' || t.logistic_status === 'Shipped').length;
        document.getElementById('stat-completed-repairs').textContent = comp;
    }

    // 3. Update Sync Queue logs visualizer
    await updateSyncQueueDisplay();
}

// --- UTILITY FORMATTING HELPERS ---
function formatRupiah(amount) {
    return 'Rp ' + Number(amount).toLocaleString('id-ID');
}

function formatSimpleDate(dateString) {
    if (!dateString) return '-';
    const parts = dateString.split('-');
    if (parts.length !== 3) return dateString;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Notification Toast Visualizer
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    let icon = '<i class="fa-solid fa-circle-info"></i>';
    if (type === 'success') icon = '<i class="fa-solid fa-circle-check"></i>';
    else if (type === 'error') icon = '<i class="fa-solid fa-circle-exclamation"></i>';
    else if (type === 'warning') icon = '<i class="fa-solid fa-triangle-exclamation"></i>';

    setSafeHtml(toast, `
        <div class="toast-icon">${icon}</div>
        <div class="toast-content">
            <h4>${type.toUpperCase()}</h4>
            <p>${message}</p>
        </div>
    `);

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

// ==========================================================================
// 10. DOM EVENT HANDLERS BINDING
// ==========================================================================

document.addEventListener('DOMContentLoaded', async () => {
    // 0. Initial Boot Guard - show loading overlay
    showInitialLoading('Menyiapkan Sistem Sovia Jewelry...', 'Memuat basis data lokal & memeriksa sesi...');

    // 0. Check if opened via External Customer/B2B 2-Way Tracking Link (?track=...&token=...)
    const urlParams = new URLSearchParams(window.location.search);
    const trackDoc = urlParams.get('track');
    const trackToken = urlParams.get('token');
    if (trackDoc && trackToken) {
        await initDatabase();
        await loadAllMasterDataToCache();
        hideInitialLoading();
        await openPublicTrackingPortal(trackDoc, trackToken);
        return;
    }

    // 1. Initialize local databases
    await initDatabase();
    await loadAllMasterDataToCache();

    // 2. Check login state
    checkSession();

    // Set connection status label
    updateConnectionIndicator(navigator.onLine);

    // 3. Pull initial database from Google Sheets server if online
    if (navigator.onLine) {
        showInitialLoading('Menyinkronkan Data Cloud...', 'Mengunduh transaksi, master logam & stok gudang dari Google Sheets...');
        try {
            await pullDataFromServer();
            hideInitialLoading();
            showToast('Sistem Siap Digunakan! Data tersinkronisasi.', 'success');
        } catch (e) {
            hideInitialLoading();
            showToast('Koneksi lambat, beralih ke cache lokal.', 'warning');
        }
    } else {
        hideInitialLoading();
        showToast('Mode Offline: Menggunakan data lokal perangkat.', 'info');
    }

    // 4. Start periodic background sync pulling every 15 seconds
    setInterval(async () => {
        if (navigator.onLine && State.currentUser) {
            await pullDataFromServer();
        }
    }, 15000);

    // --- BINDING: PORTAL HUB & LOGIN ---
    document.getElementById('btn-enter-repair').addEventListener('click', () => {
        showLoginScreen();
    });

    document.getElementById('btn-login-back').addEventListener('click', () => {
        showPortalHub();
    });

    document.getElementById('btn-toggle-password').addEventListener('click', () => {
        const passInput = document.getElementById('login-password');
        const eyeIcon = document.getElementById('btn-toggle-password').querySelector('i');
        if (passInput.type === 'password') {
            passInput.type = 'text';
            eyeIcon.className = 'fa-regular fa-eye-slash';
        } else {
            passInput.type = 'password';
            eyeIcon.className = 'fa-regular fa-eye';
        }
    });

    document.getElementById('login-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        handleLogin(username, password);
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
        if (confirm('Apakah Anda yakin ingin keluar dari sistem?')) {
            handleLogout();
        }
    });

    // --- BINDING: ROUTER NAVBAR ---
    document.querySelectorAll('.menu-item').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            switchPanel(btn.dataset.target);
        });
    });

    document.getElementById('btn-sidebar-toggle').addEventListener('click', () => {
        document.getElementById('app-sidebar').classList.toggle('active');
    });

    // --- BINDING: DYNAMIC THEME SYSTEM TOGGLE ---
    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
        const b = document.body;
        const icon = document.getElementById('btn-theme-toggle').querySelector('i');
        if (b.classList.contains('light-theme')) {
            b.className = 'dark-theme';
            icon.className = 'fa-solid fa-sun';
        } else {
            b.className = 'light-theme';
            icon.className = 'fa-solid fa-moon';
        }
    });

    // --- BINDING: QUICK ACTIONS ---
    document.getElementById('btn-quick-new-repair').addEventListener('click', () => {
        switchPanel('sales-panel');
        switchSubTab('sales-panel', 'tab-sales-form');
        resetForm();
    });

    document.getElementById('btn-quick-sync').addEventListener('click', () => {
        runBackgroundSync();
    });

    document.getElementById('btn-quick-admin').addEventListener('click', () => {
        if (State.currentUser.role === 'Admin') {
            switchPanel('admin-panel');
        } else {
            showToast('Anda harus menjadi Admin untuk mengelola data master!', 'warning');
        }
    });

    document.getElementById('btn-sync-trigger').addEventListener('click', () => {
        runBackgroundSync();
    });

    // --- BINDING: SALES FORM ACTIONS ---
    document.getElementById('ring-cowok-active').addEventListener('change', (e) => {
        toggleRingCardActive('cowok', e.target.checked);
        calculateFormPricing();
    });

    document.getElementById('ring-cewek-active').addEventListener('change', (e) => {
        toggleRingCardActive('cewek', e.target.checked);
        calculateFormPricing();
    });

    const calcSelectors = [
        'cowok-material',
        'cowok-weight',
        'cowok-repair-type',
        'cowok-is-reproduct',
        'cowok-target-weight',
        'cewek-material',
        'cewek-weight',
        'cewek-repair-type',
        'cewek-is-reproduct',
        'cewek-target-weight',
        'cust-city',
        'dp1-amount',
        'dp2-amount'
    ];
    calcSelectors.forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', () => calculateFormPricing());
            el.addEventListener('change', () => calculateFormPricing());
        }
    });

    ['cowok', 'cewek'].forEach((type) => {
        const cb = document.getElementById(`${type}-is-reproduct`);
        if (cb) {
            cb.addEventListener('change', (e) => {
                const isRepro = e.target.checked;
                const oldWeightGrp = document.getElementById(`${type}-old-weight-group`);
                const repairTypeSelect = document.getElementById(`${type}-repair-type`);

                if (isRepro) {
                    oldWeightGrp.classList.remove('hidden');
                    repairTypeSelect.disabled = true;
                    repairTypeSelect.value = '';
                } else {
                    oldWeightGrp.classList.add('hidden');
                    repairTypeSelect.disabled = false;
                }
            });
        }
    });

    document.getElementById('btn-add-item-row').addEventListener('click', () => {
        addAdditionalItemRow();
    });

    // Image Upload Inputs change thumbnail visualizers
    const imgUploads = ['cowok-image', 'cewek-image', 'warranty-image', 'dp1-image', 'dp2-image'];
    imgUploads.forEach((id) => {
        const inp = document.getElementById(id);
        inp.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            const pId = `${id}-preview`;
            const previewEl = document.getElementById(pId);
            if (file) {
                const base64Str = await getImageBase64(file, pId);
                setSafeHtml(previewEl, `<img src="${base64Str}" alt="Preview"><span style="margin-top:6px; font-size:10px;">Ganti Foto</span>`);
                calculateFormPricing();
            }
        });
    });

    // Actions
    document.getElementById('btn-form-delete').addEventListener('click', () => {
        if (confirm('Hapus seluruh inputan formulir ini?')) {
            resetForm();
            showToast('Seluruh kolom isian dibersihkan!', 'info');
        }
    });

    document.getElementById('btn-form-preview').addEventListener('click', async () => {
        if (!validateRepairForm()) return;
        const tx = await getTransactionFromForm();

        // Show Preview modal
        const modal = document.getElementById('preview-modal');
        const modalBody = document.getElementById('preview-modal-body');

        // Generate html preview layout (reuses print slip engine structurally)
        await showReceiptPrintModal(tx.repair_number, 'RECEIPT', tx);

        // Move the HTML content inside the preview modal specifically
        setSafeHtml(modalBody, document.getElementById('print-receipt-body').innerHTML);
        document.getElementById('print-modal').classList.add('hidden'); // Ensure printable isn't showing
        modal.classList.remove('hidden');
    });

    document.getElementById('btn-modal-preview-close').addEventListener('click', () => {
        document.getElementById('preview-modal').classList.add('hidden');
    });

    document.getElementById('btn-close-preview-modal').addEventListener('click', () => {
        document.getElementById('preview-modal').classList.add('hidden');
    });

    document.getElementById('btn-modal-preview-confirm').addEventListener('click', async () => {
        document.getElementById('preview-modal').classList.add('hidden');
        document.getElementById('repair-entry-form').dispatchEvent(new Event('submit'));
    });

    // Save/Submit Form Handler
    document.getElementById('repair-entry-form').addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!validateRepairForm()) return;

        showToast('Memproses penyimpanan formulir repair...', 'info');

        const tx = await getTransactionFromForm();

        // Add to local database
        await saveLocalData('repair_transactions', tx);

        // Put in sync queue
        const syncAction = State.activeEditId ? 'UPDATE_REPAIR' : 'SAVE_REPAIR';
        await queueSyncTask(syncAction, tx);

        // Auto-spawn Work Order for Pre-Order / B2B orders
        if (!State.activeEditId && tx.order_category && tx.order_category !== 'REPAIR_SERVICE') {
            const isB2b = tx.order_category === 'PO_B2B';
            const prodPath = tx.order_category === 'PO_HANDMADE' ? 'HANDMADE' : 'CASTING';
            const totalWeight = (parseFloat(tx.cowok_weight) || 0) + (parseFloat(tx.cewek_weight) || 0);
            const metalSpec = tx.cowok_active ? (tx.cowok_material || 'AU750_YG') : (tx.cewek_material || 'AU750_YG');
            const ringSizes = [tx.cowok_active ? `P:${tx.cowok_size || '-'}` : '', tx.cewek_active ? `W:${tx.cewek_size || '-'}` : ''].filter(Boolean).join(' / ');
            const chosenModel = document.getElementById('rep-model-code')?.value || '';
            const woPayload = {
                spk_id: `SPK-${tx.repair_number}`,
                order_type: isB2b ? 'PRE_ORDER_B2B' : 'PRE_ORDER',
                source_order_id: tx.repair_number,
                production_path: prodPath,
                model_code: chosenModel || `CUST-${tx.customer_name ? tx.customer_name.slice(0, 6).toUpperCase().replace(/\s+/g, '') : 'ORD'}`,
                ring_size: ringSizes || '-',
                metal_type: metalSpec,
                target_weight_gr: Number(totalWeight.toFixed(3)),
                deadline: tx.deadline || '',
                status: 'QUEUED',
                created_at: new Date().toISOString()
            };
            await saveLocalData('work_orders', woPayload);
            await queueSyncTask('SAVE_WORK_ORDER', woPayload);

            const gemId = document.getElementById('rep-gemstone-id')?.value || '';
            const gemPcs = parseInt(document.getElementById('rep-gemstone-pcs')?.value, 10) || 0;
            if (gemId && gemPcs > 0) {
                const stonePayload = {
                    usage_id: `STN-${Date.now().toString().slice(-6)}`,
                    spk_id: woPayload.spk_id,
                    gemstone_id: gemId,
                    qty_pcs: gemPcs,
                    broken_pcs: 0,
                    status: 'ALLOCATED',
                    recorded_at: new Date().toISOString()
                };
                await saveLocalData('spk_stone_usages', stonePayload);
                await queueSyncTask('SAVE_STONE_USAGE', stonePayload);
            }
            showToast(`Order ${tx.repair_number} tersimpan & SPK Produksi (${prodPath}) otomatis diterbitkan!`, 'success');
        } else {
            showToast(`Order / Repair ${tx.repair_number} berhasil disimpan di sistem lokal!`, 'success');
        }

        // Reset and refresh
        resetForm();
        await refreshAllData();

        // Switch to history tab to view newly saved/updated repair
        switchSubTab('sales-panel', 'tab-sales-history');

        // Auto trigger background sync check
        runBackgroundSync();
    });

    // Recent History Table Filter events
    document.getElementById('history-search').addEventListener('input', () => renderRepairHistory());
    document.getElementById('history-status-filter').addEventListener('change', () => renderRepairHistory());

    // Accounting Board Filters
    const accSearch = document.getElementById('accounting-search');
    if (accSearch) accSearch.addEventListener('input', () => renderAccountingBoard());
    const accFilter = document.getElementById('accounting-status-filter');
    if (accFilter) accFilter.addEventListener('change', () => renderAccountingBoard());

    // Sales Sub-Tab Navigation Actions
    const btnGotoNew = document.getElementById('btn-goto-new-repair');
    if (btnGotoNew) {
        btnGotoNew.addEventListener('click', () => {
            switchSubTab('sales-panel', 'tab-sales-form');
            resetForm();
        });
    }

    const btnBackToHistory = document.getElementById('btn-back-to-history');
    if (btnBackToHistory) {
        btnBackToHistory.addEventListener('click', () => {
            if (State.activeEditId) {
                if (confirm('Kembali ke daftar histori? Perubahan edit yang belum disimpan akan hilang.')) {
                    resetForm();
                    switchSubTab('sales-panel', 'tab-sales-history');
                }
            } else {
                switchSubTab('sales-panel', 'tab-sales-history');
            }
        });
    }

    const btnCancelEdit = document.getElementById('btn-cancel-edit-mode');
    if (btnCancelEdit) {
        btnCancelEdit.addEventListener('click', () => {
            if (confirm('Batalkan mode edit?')) {
                resetForm();
                switchSubTab('sales-panel', 'tab-sales-history');
            }
        });
    }

    // --- BINDING: MODALS CONTROLS ---

    // Auth password challenge modal overrides
    document.getElementById('btn-auth-cancel').addEventListener('click', () => {
        document.getElementById('admin-auth-modal').classList.add('hidden');
    });
    document.getElementById('btn-close-auth-modal').addEventListener('click', () => {
        document.getElementById('admin-auth-modal').classList.add('hidden');
    });

    document.getElementById('btn-auth-submit').addEventListener('click', () => {
        const user = document.getElementById('auth-admin-username').value;
        const pass = document.getElementById('auth-admin-password').value;

        if (challengeAdminAccess(user, pass)) {
            const modal = document.getElementById('admin-auth-modal');
            modal.classList.add('hidden');

            const pNum = modal.dataset.pendingNum;
            const pAction = modal.dataset.pendingAction;

            executeProtectedAction(pNum, pAction);
        } else {
            document.getElementById('auth-error-msg').classList.remove('hidden');
        }
    });

    // CRUD modal
    document.getElementById('btn-crud-cancel').addEventListener('click', () => {
        document.getElementById('crud-modal').classList.add('hidden');
    });
    document.getElementById('btn-close-crud-modal').addEventListener('click', () => {
        document.getElementById('crud-modal').classList.add('hidden');
    });
    document.getElementById('btn-crud-submit').addEventListener('click', (e) => {
        e.preventDefault();
        const modal = document.getElementById('crud-modal');
        const crudType = modal.dataset.crudType;

        if (crudType === 'PRODUCTION_ASSIGN') {
            executeProductionAssignSubmit();
        } else if (crudType === 'LOGISTIC_SHIP') {
            executeLogisticShipSubmit();
        } else {
            executeCRUDSubmit();
        }
    });

    // Scoped tab triggers for any panel using admin-tab styles (Admin, Logistic, Production, Sales)
    document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const panel = btn.closest('.app-panel');
            if (panel) {
                panel.querySelectorAll('.admin-tab-btn').forEach((b) => b.classList.remove('active'));
                panel.querySelectorAll('.admin-tab-pane').forEach((p) => p.classList.remove('active'));
            } else {
                document.querySelectorAll('.admin-tab-btn').forEach((b) => b.classList.remove('active'));
                document.querySelectorAll('.admin-tab-pane').forEach((p) => p.classList.remove('active'));
            }
            btn.classList.add('active');
            const targetPane = document.getElementById(btn.dataset.tab);
            if (targetPane) targetPane.classList.add('active');

            // Update breadcrumb with sub-tab title
            const subTitle = btn.textContent.trim();
            const bcPage = document.getElementById('bc-current-page');
            const titleEl = document.getElementById('topbar-title');
            if (bcPage && titleEl) {
                bcPage.textContent = `${titleEl.textContent} / ${subTitle}`;
            }
        });
    });

    // Admin Master Data category pill filtering
    document.querySelectorAll('.admin-category-filter-bar .category-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
            const cat = pill.dataset.category;
            document.querySelectorAll('.admin-category-filter-bar .category-pill').forEach((p) => p.classList.remove('active'));
            pill.classList.add('active');

            const adminTabBar = document.getElementById('admin-sub-tab-bar') || document.querySelector('#admin-panel .admin-tab-bar');
            if (!adminTabBar) return;

            let firstVisibleBtn = null;
            adminTabBar.querySelectorAll('.admin-tab-btn').forEach((btn) => {
                const btnCat = btn.dataset.category;
                if (cat === 'all' || btnCat === cat) {
                    btn.style.display = '';
                    if (!firstVisibleBtn) firstVisibleBtn = btn;
                } else {
                    btn.style.display = 'none';
                }
            });

            // If the currently active tab is now hidden, automatically activate the first visible one
            const currentActive = adminTabBar.querySelector('.admin-tab-btn.active');
            if (currentActive && currentActive.style.display === 'none' && firstVisibleBtn) {
                firstVisibleBtn.click();
            }
        });
    });

    // Admin CRUD Addition triggers
    document.querySelectorAll('.btn-admin-add').forEach((btn) => {
        btn.addEventListener('click', () => {
            let store = 'master_users';
            const type = btn.dataset.type;
            if (type === 'store') store = 'master_stores';
            else if (type === 'catalog') store = 'master_catalog';
            else if (type === 'metal') store = 'master_metals';
            else if (type === 'repair') store = 'master_repairs';
            else if (type === 'workshop') store = 'master_workshops';
            else if (type === 'city') store = 'master_cities';
            else if (type === 'payment') store = 'master_payments';
            else if (type === 'formula') store = 'master_formulas';
            else if (type === 'bundle') store = 'master_bundlingrules';
            else if (type === 'packaging') store = 'master_packaginginventory';
            else if (type === 'rawmaterial') store = 'master_rawmaterials';

            showCRUDModal(store, null, 'ADD');
        });
    });

    // Print execution buttons
    document.getElementById('btn-print-cancel').addEventListener('click', () => {
        document.getElementById('print-modal').classList.add('hidden');
    });
    document.getElementById('btn-close-print-modal').addEventListener('click', () => {
        document.getElementById('print-modal').classList.add('hidden');
    });
    document.getElementById('btn-print-execute').addEventListener('click', () => {
        window.print();
    });

    // --- BINDING: SALES DETAIL PROGRESS MODAL ---
    const closeSalesDetail = () => {
        document.getElementById('sales-detail-modal').classList.add('hidden');
    };
    document.getElementById('btn-close-sales-detail-modal').addEventListener('click', closeSalesDetail);
    document.getElementById('btn-close-sales-detail-modal-footer').addEventListener('click', closeSalesDetail);

    // Lightbox close button
    const closeLightbox = () => {
        document.getElementById('image-lightbox-modal').classList.remove('active');
    };
    document.getElementById('btn-close-lightbox').addEventListener('click', closeLightbox);
    document.getElementById('image-lightbox-modal').addEventListener('click', (e) => {
        if (e.target.id === 'image-lightbox-modal') {
            closeLightbox();
        }
    });

    // Approval / Rejection Render Model 3D
    document.getElementById('btn-sd-approve-render').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        showToast('Menyetujui model render 3D...', 'info');
        try {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === repairNumber);
            if (match) {
                match.render_approval = 'Approved';
                match.render_rejection_reason = '';
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
            }

            await queueSyncTask('UPDATE_REPAIR_STATUS', {
                repair_number: repairNumber,
                render_approval: 'Approved',
                render_rejection_reason: ''
            });
            runBackgroundSync();

            showToast(`Render Model 3D perbaikan ${repairNumber} disetujui!`, 'success');
            await showSalesDetailModal(repairNumber);
            await refreshAllData();
        } catch (err) {
            console.error(err);
            showToast('Gagal menyetujui render model.', 'error');
        }
    });

    document.getElementById('btn-sd-reject-render').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        const comment = document.getElementById('sd-render-comment').value.trim();
        if (!comment) {
            showToast('Komentar/catatan revisi wajib diisi jika menolak render!', 'warning');
            document.getElementById('sd-render-comment').focus();
            return;
        }

        showToast('Menolak model render 3D...', 'info');
        try {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === repairNumber);
            if (match) {
                match.render_approval = 'Rejected';
                match.render_rejection_reason = comment;
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
            }

            await queueSyncTask('UPDATE_REPAIR_STATUS', {
                repair_number: repairNumber,
                render_approval: 'Rejected',
                render_rejection_reason: comment
            });
            runBackgroundSync();

            showToast(`Render Model 3D perbaikan ${repairNumber} ditolak!`, 'warning');
            await showSalesDetailModal(repairNumber);
            await refreshAllData();
        } catch (err) {
            console.error(err);
            showToast('Gagal menolak render model.', 'error');
        }
    });

    // Approval / Rejection Realpict Cincin
    document.getElementById('btn-sd-approve-realpict').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        showToast('Menyetujui realpict cincin...', 'info');
        try {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === repairNumber);
            if (match) {
                match.realpict_approval = 'Approved';
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
            }

            await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: repairNumber, realpict_approval: 'Approved' });
            runBackgroundSync();

            showToast(`Foto Realpict perbaikan ${repairNumber} disetujui!`, 'success');
            await showSalesDetailModal(repairNumber);
            await refreshAllData();
        } catch (err) {
            console.error(err);
            showToast('Gagal menyetujui realpict cincin.', 'error');
        }
    });

    document.getElementById('btn-sd-reject-realpict').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        showToast('Menolak realpict cincin...', 'info');
        try {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === repairNumber);
            if (match) {
                match.realpict_approval = 'Rejected';
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
            }

            await queueSyncTask('UPDATE_REPAIR_STATUS', { repair_number: repairNumber, realpict_approval: 'Rejected' });
            runBackgroundSync();

            showToast(`Foto Realpict perbaikan ${repairNumber} ditolak!`, 'warning');
            await showSalesDetailModal(repairNumber);
            await refreshAllData();
        } catch (err) {
            console.error(err);
            showToast('Gagal menolak realpict cincin.', 'error');
        }
    });

    // File input changes for Pelunasan
    document.getElementById('sd-pelunasan-file').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (file) {
            try {
                const base64Str = await getFileBase64(file);
                document.getElementById('sd-pelunasan-base64').value = base64Str;
            } catch (err) {
                console.error(err);
                showToast('Gagal membaca berkas gambar pelunasan.', 'error');
            }
        } else {
            document.getElementById('sd-pelunasan-base64').value = '';
        }
    });

    // Submit pelunasan payment
    document.getElementById('btn-sd-submit-pelunasan').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        const method = document.getElementById('sd-pelunasan-method').value;
        const amount = parseFloat(document.getElementById('sd-pelunasan-amount').value) || 0;
        const base64Data = document.getElementById('sd-pelunasan-base64').value;

        if (!method) {
            showToast('Harap pilih metode pembayaran pelunasan!', 'warning');
            return;
        }
        if (amount <= 0) {
            showToast('Harap masukkan nominal pelunasan yang valid!', 'warning');
            return;
        }
        if (!base64Data) {
            showToast('Harap unggah bukti transfer pelunasan!', 'warning');
            return;
        }

        showToast('Mengunggah pembayaran pelunasan...', 'info');
        try {
            const txs = await getLocalData('repair_transactions');
            const match = txs.find((t) => t.repair_number === repairNumber);
            if (match) {
                match.dp2_method = method;
                match.dp2_amount = amount;
                match.dp2_receipt_url = base64Data;
                match.pelunasan_approval = 'Pending';
                match.status = 'Pending Sync';
                await saveLocalData('repair_transactions', match);
            }

            await queueSyncTask('UPDATE_REPAIR_STATUS', {
                repair_number: repairNumber,
                dp2_method: method,
                dp2_amount: amount,
                dp2_receipt_url: base64Data,
                pelunasan_approval: 'Pending'
            });
            runBackgroundSync();

            showToast(
                `Bukti pelunasan perbaikan ${repairNumber} berhasil diunggah! Menunggu persetujuan Keuangan.`,
                'success'
            );
            await showSalesDetailModal(repairNumber);
            await refreshAllData();
        } catch (err) {
            console.error(err);
            showToast('Gagal memproses pelunasan.', 'error');
        }
    });

    // Confirm Pickup Product
    document.getElementById('btn-sd-pickup-product').addEventListener('click', async () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;

        if (
            confirm(
                `Konfirmasi bahwa perhiasan repair dengan nomor ${repairNumber} telah diserahterimakan secara sah kepada customer?`
            )
        ) {
            showToast('Memproses serah terima...', 'info');
            try {
                const txs = await getLocalData('repair_transactions');
                const match = txs.find((t) => t.repair_number === repairNumber);
                if (match) {
                    match.final_pickup_status = 'Picked Up';
                    match.status = 'Pending Sync';
                    await saveLocalData('repair_transactions', match);
                }

                await queueSyncTask('UPDATE_REPAIR_STATUS', {
                    repair_number: repairNumber,
                    final_pickup_status: 'Picked Up',
                    status: 'Completed'
                });
                runBackgroundSync();

                showToast(`Serah terima perbaikan ${repairNumber} berhasil dikonfirmasi!`, 'success');
                await showSalesDetailModal(repairNumber);
                await refreshAllData();
            } catch (err) {
                console.error(err);
                showToast('Gagal memproses serah terima.', 'error');
            }
        }
    });

    // Print Final Invoice
    document.getElementById('btn-sd-print-final-invoice').addEventListener('click', () => {
        const modal = document.getElementById('sales-detail-modal');
        const repairNumber = modal.dataset.repairNumber;
        if (!repairNumber) return;
        showReceiptPrintModal(repairNumber, 'RECEIPT');
    });

    // Initialize lightbox events globally
    initLightboxEvents();

    // Initialize chat discussion system
    initChatSystem();

    // 3. Initiate background sync loops periodically (every 15 seconds)
    setInterval(() => {
        runBackgroundSync();
    }, 15000);

    // Initial form setup
    resetForm();
});

// --- AUXILIARY HELPERS FOR ADVANCED FINANCIALS & LIGHTBOX ---

function calculateTransactionHPP(tx) {
    let cowokHpp = 0;
    if (String(tx.cowok_active).toUpperCase() === 'TRUE') {
        const metal = State.masterData.metals.find((m) => m.id === tx.cowok_material);
        if (metal) {
            cowokHpp =
                (parseFloat(tx.cowok_weight) || 0) * (parseFloat(metal.price_per_gram) || 0) +
                (parseFloat(metal.custom_fee) || 0) * 0.5;
        }
    }

    let cewekHpp = 0;
    if (String(tx.cewek_active).toUpperCase() === 'TRUE') {
        const metal = State.masterData.metals.find((m) => m.id === tx.cewek_material);
        if (metal) {
            cewekHpp =
                (parseFloat(tx.cewek_weight) || 0) * (parseFloat(metal.price_per_gram) || 0) +
                (parseFloat(metal.custom_fee) || 0) * 0.5;
        }
    }

    let cowokRepHpp = 0;
    if (String(tx.cowok_active).toUpperCase() === 'TRUE') {
        const rep = State.masterData.repairs.find((r) => r.id === tx.cowok_repair_type);
        if (rep) {
            cowokRepHpp = (parseFloat(rep.repair_fee) || 0) * 0.4;
        }
    }

    let cewekRepHpp = 0;
    if (String(tx.cewek_active).toUpperCase() === 'TRUE') {
        const rep = State.masterData.repairs.find((r) => r.id === tx.cewek_repair_type);
        if (rep) {
            cewekRepHpp = (parseFloat(rep.repair_fee) || 0) * 0.4;
        }
    }

    let additionalHpp = 0;
    try {
        const addItems = JSON.parse(tx.additional_items_json || '[]');
        addItems.forEach((item) => {
            const catItem = State.masterData.catalog.find((c) => c.name === item.name);
            const category = catItem ? catItem.category : 'Barang';
            const multiplier = category === 'Jasa' ? 0.45 : 0.6;
            additionalHpp += (parseFloat(item.price) || 0) * (parseInt(item.qty) || 0) * multiplier;
        });
    } catch (e) {
        console.error('Error parsing additional items for HPP: ', e);
    }

    return cowokHpp + cewekHpp + cowokRepHpp + cewekRepHpp + additionalHpp;
}

function getFileBase64(file) {
    return new Promise((resolve, reject) => {
        if (!file) {
            return resolve('');
        }
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
}

async function showSalesDetailModal(repairNumber) {
    const txs = await getLocalData('repair_transactions');
    const tx = txs.find((t) => t.repair_number === repairNumber);
    if (!tx) {
        showToast('Transaksi tidak ditemukan!', 'error');
        return;
    }

    const modal = document.getElementById('sales-detail-modal');
    modal.dataset.repairNumber = repairNumber;

    // Bind basic info
    document.getElementById('sd-repair-num').textContent = tx.repair_number;
    document.getElementById('sd-cust-name').textContent = tx.customer_name;
    document.getElementById('sd-cust-phone').textContent = tx.customer_phone;
    document.getElementById('sd-store-sales').textContent = tx.store_sales_name;
    document.getElementById('sd-date').textContent = formatSimpleDate(tx.date);
    document.getElementById('sd-deadline').textContent = formatSimpleDate(tx.deadline);

    // Bind ring cowok details
    const cowokBlock = document.getElementById('sd-cowok-block');
    if (String(tx.cowok_active).toUpperCase() === 'TRUE') {
        cowokBlock.classList.remove('hidden');
        const metal = State.masterData.metals.find((m) => m.id === tx.cowok_material);
        const rep = State.masterData.repairs.find((r) => r.id === tx.cowok_repair_type);
        document.getElementById('sd-cowok-mat').textContent = metal ? metal.name : tx.cowok_material;
        document.getElementById('sd-cowok-weight').textContent = tx.cowok_weight;
        document.getElementById('sd-cowok-size').textContent = tx.cowok_size;
        document.getElementById('sd-cowok-type').textContent = rep ? rep.name : tx.cowok_repair_type;
        document.getElementById('sd-cowok-engrave').textContent = tx.cowok_engraving || 'Tidak ada';
        document.getElementById('sd-cowok-notes').textContent = tx.cowok_notes || 'Tidak ada catatan';
    } else {
        cowokBlock.classList.add('hidden');
    }

    // Bind ring cewek details
    const cewekBlock = document.getElementById('sd-cewek-block');
    if (String(tx.cewek_active).toUpperCase() === 'TRUE') {
        cewekBlock.classList.remove('hidden');
        const metal = State.masterData.metals.find((m) => m.id === tx.cewek_material);
        const rep = State.masterData.repairs.find((r) => r.id === tx.cewek_repair_type);
        document.getElementById('sd-cewek-mat').textContent = metal ? metal.name : tx.cewek_material;
        document.getElementById('sd-cewek-weight').textContent = tx.cewek_weight;
        document.getElementById('sd-cewek-size').textContent = tx.cewek_size;
        document.getElementById('sd-cewek-type').textContent = rep ? rep.name : tx.cewek_repair_type;
        document.getElementById('sd-cewek-engrave').textContent = tx.cewek_engraving || 'Tidak ada';
        document.getElementById('sd-cewek-notes').textContent = tx.cewek_notes || 'Tidak ada catatan';
    } else {
        cewekBlock.classList.add('hidden');
    }

    // Bind financials
    const dpTotal = (parseFloat(tx.dp1_amount) || 0) + (parseFloat(tx.dp2_amount) || 0);
    const totalPrice = parseFloat(tx.total_price) || 0;
    const outstanding = totalPrice - dpTotal;

    document.getElementById('sd-total-price').textContent = formatRupiah(totalPrice);
    document.getElementById('sd-remaining-price').textContent = formatRupiah(Math.max(0, outstanding));

    // DP approval badge
    const dpApprovalBadge = document.getElementById('sd-dp-approval-badge');
    dpApprovalBadge.textContent = tx.dp_approval || 'Pending';
    if (tx.dp_approval === 'Approved') {
        dpApprovalBadge.className = 'badge success';
    } else {
        dpApprovalBadge.className = 'badge warning';
    }

    // Pelunasan approval badge
    const pelunasanApprovalBadge = document.getElementById('sd-pelunasan-approval-badge');
    if (tx.pelunasan_approval === 'Approved') {
        pelunasanApprovalBadge.textContent = 'Approved';
        pelunasanApprovalBadge.className = 'badge success';
    } else if (tx.pelunasan_approval === 'Pending' && (tx.dp2_amount > 0 || tx.dp2_receipt_url)) {
        pelunasanApprovalBadge.textContent = 'Pending';
        pelunasanApprovalBadge.className = 'badge warning';
    } else {
        pelunasanApprovalBadge.textContent = outstanding <= 0 ? 'Approved (Lunas DP)' : 'Belum Lunas';
        pelunasanApprovalBadge.className = outstanding <= 0 ? 'badge success' : 'badge secondary';
    }

    // Alur Bengkel (Workshop)
    document.getElementById('sd-assigned-workshop').textContent = tx.assigned_workshop || 'Belum Ditugaskan';

    // 3D Render block
    const renderBlock = document.getElementById('sd-render-block');
    const renderBadge = document.getElementById('sd-render-approval-badge');
    const renderActions = document.getElementById('sd-render-actions');
    const cowokContainer = document.getElementById('sd-render-cowok-container');
    const cewekContainer = document.getElementById('sd-render-cewek-container');
    const cowokImg = document.getElementById('sd-render-cowok-img');
    const cewekImg = document.getElementById('sd-render-cewek-img');
    const rejectionDisplay = document.getElementById('sd-render-rejection-reason-display');
    const commentGroup = document.getElementById('sd-render-comment-group');

    const hasCowokRender =
        tx.render_cowok_url && tx.render_cowok_url !== '' && tx.render_cowok_url !== '[Gagal Upload]';
    const hasCewekRender =
        tx.render_cewek_url && tx.render_cewek_url !== '' && tx.render_cewek_url !== '[Gagal Upload]';
    const hasModelRender =
        tx.render_model_url && tx.render_model_url !== '' && tx.render_model_url !== '[Gagal Upload]';

    if (hasCowokRender || hasCewekRender || hasModelRender) {
        renderBlock.classList.remove('hidden');

        // Show or hide containers
        if (hasCowokRender) {
            cowokContainer.style.display = 'block';
            cowokContainer.querySelector('div').textContent = 'Render Cowok';
            cowokImg.src = resolveImageUrl(tx.render_cowok_url);
            cowokImg.dataset.url = tx.render_cowok_url;
            cowokImg.dataset.caption = `Render 3D Cowok - ${tx.repair_number}`;
        } else if (hasModelRender && !hasCewekRender) {
            // Fallback show model render in cowok slot if cewek is empty too
            cowokContainer.style.display = 'block';
            cowokContainer.querySelector('div').textContent = 'Render Model';
            cowokImg.src = resolveImageUrl(tx.render_model_url);
            cowokImg.dataset.url = tx.render_model_url;
            cowokImg.dataset.caption = `Render 3D Model - ${tx.repair_number}`;
        } else {
            cowokContainer.style.display = 'none';
        }

        if (hasCewekRender) {
            cewekContainer.style.display = 'block';
            cewekImg.src = resolveImageUrl(tx.render_cewek_url);
            cewekImg.dataset.url = tx.render_cewek_url;
            cewekImg.dataset.caption = `Render 3D Cewek - ${tx.repair_number}`;
        } else if (hasModelRender && hasCowokRender) {
            // Show general model render in cewek container if cewek render is empty
            cewekContainer.style.display = 'block';
            cewekContainer.querySelector('div').textContent = 'Render Model';
            cewekImg.src = resolveImageUrl(tx.render_model_url);
            cewekImg.dataset.url = tx.render_model_url;
            cewekImg.dataset.caption = `Render 3D Model - ${tx.repair_number}`;
        } else {
            cewekContainer.style.display = 'none';
        }

        renderBadge.textContent = tx.render_approval || 'Pending';

        // Show/Hide comment and actions based on approval status
        if (tx.render_approval === 'Approved') {
            renderBadge.className = 'badge success';
            renderActions.classList.add('hidden');
            commentGroup.classList.add('hidden');
            rejectionDisplay.classList.add('hidden');
        } else if (tx.render_approval === 'Rejected') {
            renderBadge.className = 'badge danger';
            renderActions.classList.add('hidden');
            commentGroup.classList.add('hidden');
            rejectionDisplay.classList.remove('hidden');
            setSafeHtml(rejectionDisplay, `<i class="fa-solid fa-comment-dots"></i> <strong>Revisi:</strong> ${tx.render_rejection_reason || 'Tidak ada catatan'}`);
        } else {
            renderBadge.className = 'badge warning';
            renderActions.classList.remove('hidden');
            commentGroup.classList.remove('hidden');
            document.getElementById('sd-render-comment').value = ''; // Reset input
            if (tx.render_rejection_reason) {
                rejectionDisplay.classList.remove('hidden');
                setSafeHtml(rejectionDisplay, `<i class="fa-solid fa-comment-dots"></i> <strong>Komentar Terakhir:</strong> ${tx.render_rejection_reason}`);
            } else {
                rejectionDisplay.classList.add('hidden');
            }
        }
    } else {
        renderBlock.classList.add('hidden');
    }

    // Realpict block
    const realpictBlock = document.getElementById('sd-realpict-block');
    const realpictImg = document.getElementById('sd-realpict-img');
    const realpictBadge = document.getElementById('sd-realpict-approval-badge');
    const realpictActions = document.getElementById('sd-realpict-actions');

    if (tx.realpict_url && tx.realpict_url !== '' && tx.realpict_url !== '[Gagal Upload]') {
        realpictBlock.classList.remove('hidden');
        realpictImg.src = resolveImageUrl(tx.realpict_url);
        realpictImg.dataset.url = tx.realpict_url;
        realpictImg.dataset.caption = `Pratinjau Foto Fisik Cincin - ${tx.repair_number}`;
        realpictBadge.textContent = tx.realpict_approval || 'Pending';

        if (tx.realpict_approval === 'Approved') {
            realpictBadge.className = 'badge success';
            realpictActions.classList.add('hidden');
        } else if (tx.realpict_approval === 'Rejected') {
            realpictBadge.className = 'badge danger';
            realpictActions.classList.add('hidden');
        } else {
            realpictBadge.className = 'badge warning';
            realpictActions.classList.remove('hidden');
        }
    } else {
        realpictBlock.classList.add('hidden');
    }

    // Pelunasan Upload Area
    const pelunasanUploadArea = document.getElementById('sd-pelunasan-upload-area');
    if (outstanding > 0 && tx.pelunasan_approval !== 'Approved') {
        pelunasanUploadArea.classList.remove('hidden');
        document.getElementById('sd-pelunasan-method').value = '';
        document.getElementById('sd-pelunasan-amount').value = Math.max(0, outstanding);
        document.getElementById('sd-pelunasan-file').value = '';
        document.getElementById('sd-pelunasan-base64').value = '';
    } else {
        pelunasanUploadArea.classList.add('hidden');
    }

    // Refund Receipt Area
    const refundPreviewArea = document.getElementById('sd-refund-preview-area');
    const refundImg = document.getElementById('sd-refund-receipt-img');
    if (
        outstanding < 0 &&
        tx.refund_receipt_url &&
        tx.refund_receipt_url !== '' &&
        tx.refund_receipt_url !== '[Gagal Upload]'
    ) {
        refundPreviewArea.classList.remove('hidden');
        refundImg.src = resolveImageUrl(tx.refund_receipt_url);
        refundImg.dataset.url = tx.refund_receipt_url;
        refundImg.dataset.caption = `Bukti Refund Kelebihan DP - ${tx.repair_number}`;
    } else {
        refundPreviewArea.classList.add('hidden');
    }

    // Serah Terima & Action Buttons
    const pickupStatusEl = document.getElementById('sd-pickup-status');
    const isPickedUp = tx.final_pickup_status === 'Picked Up';
    pickupStatusEl.textContent = isPickedUp ? 'Sudah Diambil (Selesai)' : 'Menunggu Pengambilan';
    pickupStatusEl.style.color = isPickedUp ? 'var(--green)' : 'var(--red)';

    const btnPickup = document.getElementById('btn-sd-pickup-product');

    // Pickup button conditions
    const isDpApproved = tx.dp_approval === 'Approved';
    const hasAnyRender =
        (tx.render_model_url && tx.render_model_url !== '' && tx.render_model_url !== '[Gagal Upload]') ||
        (tx.render_cowok_url && tx.render_cowok_url !== '' && tx.render_cowok_url !== '[Gagal Upload]') ||
        (tx.render_cewek_url && tx.render_cewek_url !== '' && tx.render_cewek_url !== '[Gagal Upload]');
    const isRenderApproved = hasAnyRender ? tx.render_approval === 'Approved' : true;
    const isRealpictApproved = tx.realpict_url ? tx.realpict_approval === 'Approved' : true;
    const isFinancialOk =
        outstanding <= 0 &&
        (outstanding === 0 || tx.pelunasan_approval === 'Approved' || tx.dp1_amount >= tx.total_price);

    if (isDpApproved && isRenderApproved && isRealpictApproved && isFinancialOk && !isPickedUp) {
        btnPickup.removeAttribute('disabled');
        btnPickup.style.opacity = '1';
        btnPickup.style.cursor = 'pointer';
    } else {
        btnPickup.setAttribute('disabled', 'true');
        btnPickup.style.opacity = '0.5';
        btnPickup.style.cursor = 'not-allowed';
    }

    // Update stepper
    updateStepperProgress(tx);

    modal.classList.remove('hidden');
}

function updateStepperProgress(tx) {
    const steps = [
        document.getElementById('step-1'),
        document.getElementById('step-2'),
        document.getElementById('step-3'),
        document.getElementById('step-4'),
        document.getElementById('step-5'),
        document.getElementById('step-6'),
        document.getElementById('step-7')
    ];

    // Clear all previous classes
    steps.forEach((step) => {
        if (step) {
            step.classList.remove('active', 'completed');
        }
    });

    const isDpApproved = tx.dp_approval === 'Approved';
    const hasRender =
        (tx.render_model_url && tx.render_model_url !== '' && tx.render_model_url !== '[Gagal Upload]') ||
        (tx.render_cowok_url && tx.render_cowok_url !== '' && tx.render_cowok_url !== '[Gagal Upload]') ||
        (tx.render_cewek_url && tx.render_cewek_url !== '' && tx.render_cewek_url !== '[Gagal Upload]');
    const isRenderApproved = tx.render_approval === 'Approved';
    const isProdCompleted = tx.production_status === 'Completed';
    const hasRealpict = tx.realpict_url && tx.realpict_url !== '' && tx.realpict_url !== '[Gagal Upload]';
    const isRealpictApproved = tx.realpict_approval === 'Approved';

    const dpTotal = (parseFloat(tx.dp1_amount) || 0) + (parseFloat(tx.dp2_amount) || 0);
    const totalPrice = parseFloat(tx.total_price) || 0;
    const outstanding = totalPrice - dpTotal;
    const isPaid =
        outstanding <= 0 &&
        (outstanding === 0 || tx.pelunasan_approval === 'Approved' || tx.dp1_amount >= tx.total_price);
    const isPickedUp = tx.final_pickup_status === 'Picked Up';

    let currentStepIndex = 0; // 0-indexed

    // Step 1: Input Repair (Always Completed)
    steps[0].classList.add('completed');
    currentStepIndex = 1;

    // Step 2: Approval DP
    if (isDpApproved) {
        steps[1].classList.add('completed');
        currentStepIndex = 2;
    } else {
        steps[1].classList.add('active');
    }

    // Step 3: Desain 3D
    if (isDpApproved) {
        if (hasRender && isRenderApproved) {
            steps[2].classList.add('completed');
            currentStepIndex = 3;
        } else if (hasRender) {
            steps[2].classList.add('active');
        } else {
            steps[2].classList.add('active'); // active waiting for upload
        }
    }

    // Step 4: Produksi
    if (isDpApproved && isRenderApproved) {
        if (isProdCompleted) {
            steps[3].classList.add('completed');
            currentStepIndex = 4;
        } else {
            steps[3].classList.add('active');
        }
    }

    // Step 5: Realpict
    if (isDpApproved && isRenderApproved && isProdCompleted) {
        if (hasRealpict && isRealpictApproved) {
            steps[4].classList.add('completed');
            currentStepIndex = 5;
        } else {
            steps[4].classList.add('active');
        }
    }

    // Step 6: Pelunasan
    if (isDpApproved && isRenderApproved && isProdCompleted && isRealpictApproved) {
        if (isPaid) {
            steps[5].classList.add('completed');
            currentStepIndex = 6;
        } else {
            steps[5].classList.add('active');
        }
    }

    // Step 7: Selesai / Pickup
    if (isDpApproved && isRenderApproved && isProdCompleted && isRealpictApproved && isPaid) {
        if (isPickedUp) {
            steps[6].classList.add('completed');
            currentStepIndex = 7;
        } else {
            steps[6].classList.add('active');
        }
    }

    // Set stepper track width dynamically based on progress
    // There are 6 track segments between 7 steps
    const percent = Math.min(100, Math.max(0, ((currentStepIndex - 1) / 6) * 100));
    const track = document.getElementById('sales-stepper-track');
    if (track) {
        track.style.width = `${percent}%`;
    }
}

function initLightboxEvents() {
    document.body.addEventListener('click', (e) => {
        const target = e.target.closest('.img-thumbnail-link');
        if (target) {
            const url = target.dataset.url || target.src;
            const caption = target.dataset.caption || target.title || 'Pratinjau Gambar';

            const modal = document.getElementById('image-lightbox-modal');
            const img = document.getElementById('lightbox-img');
            const cap = document.getElementById('lightbox-caption');

            if (modal && img) {
                img.src = resolveImageUrl(url);
                if (cap) cap.textContent = caption;
                modal.classList.add('active');
            }
        }
    });
}

// ==========================================================================
// 11. CHAT DISCUSSION CONTROLLER & MENTIONS SYSTEM
// ==========================================================================

const ChatState = {
    activeChannel: 'general', // 'general' or repair_number
    attachedProject: null, // repair_number if attached
    mentionSearchActive: false,
    mentionQuery: '',
    mentionStartIndex: -1
};

function initChatSystem() {
    const searchInput = document.getElementById('chat-project-search');
    const form = document.getElementById('chat-message-form');
    const textarea = document.getElementById('chat-input-text');
    const attachBtn = document.getElementById('btn-chat-attach-project');
    const dropdown = document.getElementById('chat-attachment-dropdown');
    const removeAttachBtn = document.getElementById('btn-chat-remove-attachment');
    const detailBtn = document.getElementById('btn-chat-view-project');

    // Toggle attachment dropdown
    if (attachBtn && dropdown) {
        attachBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            dropdown.classList.toggle('hidden');
            if (!dropdown.classList.contains('hidden')) {
                populateAttachmentDropdown();
            }
        });
    }

    // Close dropdown on click outside
    document.addEventListener('click', () => {
        if (dropdown) dropdown.classList.add('hidden');
    });

    // Remove attached project
    if (removeAttachBtn) {
        removeAttachBtn.addEventListener('click', () => {
            ChatState.attachedProject = null;
            document.getElementById('chat-attachment-indicator').classList.add('hidden');
        });
    }

    // View project detail modal from chat header
    if (detailBtn) {
        detailBtn.addEventListener('click', () => {
            if (ChatState.activeChannel !== 'general') {
                showSalesDetailModal(ChatState.activeChannel);
            }
        });
    }

    // Channel selection logic (General or Project channels)
    const channelsContainer = document.querySelector('.chat-channels-list');
    if (channelsContainer) {
        channelsContainer.addEventListener('click', (e) => {
            const item = e.target.closest('.chat-channel-item');
            if (item) {
                document.querySelectorAll('.chat-channel-item').forEach((c) => c.classList.remove('active'));
                item.classList.add('active');

                const channel = item.dataset.channel;
                ChatState.activeChannel = channel;

                const titleEl = document.getElementById('chat-active-title');
                const subtitleEl = document.getElementById('chat-active-subtitle');
                const detailAction = document.getElementById('chat-project-action-btn');

                if (channel === 'general') {
                    titleEl.textContent = 'Semua Diskusi';
                    subtitleEl.textContent = 'Saluran koordinasi umum';
                    if (detailAction) detailAction.classList.add('hidden');
                } else {
                    titleEl.textContent = `Proyek #${channel}`;
                    subtitleEl.textContent = `Diskusi perbaikan customer: ${item.dataset.customer}`;
                    if (detailAction) detailAction.classList.remove('hidden');
                }

                renderChatMessages();
            }
        });
    }

    // Submit chat message
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!State.currentUser) {
                showToast('Silakan login terlebih dahulu untuk mengirim pesan.', 'warning');
                return;
            }

            const text = textarea.value.trim();
            if (!text) return;

            showToast('Mengirim pesan...', 'info');

            const msgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
            const msgPayload = {
                id: msgId,
                timestamp: new Date().toISOString(),
                sender: State.currentUser.username,
                message: text,
                attached_repair_number:
                    ChatState.attachedProject || (ChatState.activeChannel !== 'general' ? ChatState.activeChannel : ''),
                mentions: parseMentions(text).join(',')
            };

            // Save to local IndexedDB
            await saveLocalData('chat_messages', msgPayload);

            // Queue task to sync online
            await queueSyncTask('SAVE_CHAT_MESSAGE', msgPayload);
            runBackgroundSync();

            // Clear inputs
            textarea.value = '';
            ChatState.attachedProject = null;
            const attachBar = document.getElementById('chat-attachment-indicator');
            if (attachBar) attachBar.classList.add('hidden');

            // Render message immediately
            renderChatMessages();
            showToast('Pesan dikirim!', 'success');
        });
    }

    // Search channels
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderChatProjectsList();
        });
    }

    // Mentions auto-complete handlers
    if (textarea) {
        textarea.addEventListener('input', (e) => {
            handleMentionTyping(e);
        });

        textarea.addEventListener('keydown', (e) => {
            handleMentionKeyDown(e);
        });
    }
}

// Extract usernames mentioned in text (e.g. "@admin" -> "admin")
function parseMentions(text) {
    const matches = text.match(/@(\w+)/g);
    if (!matches) return [];
    return matches.map((m) => m.substring(1).toLowerCase());
}

// Convert @username to formatted bold gold pill in messages
function formatMessageText(text) {
    if (!text) return '';
    // Escape HTML to prevent injection
    let clean = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    // Replace @username with span pill
    return clean.replace(/@(\w+)/g, (match, username) => {
        // Validate if username exists in master users database
        const userExists = State.masterData.users.some((u) => u.username.toLowerCase() === username.toLowerCase());
        if (userExists) {
            return `<span class="mention-pill">@${username}</span>`;
        }
        return match; // return original if user does not exist
    });
}

// Populate the attach project drop-down list
async function populateAttachmentDropdown() {
    const list = document.getElementById('chat-attachment-dropdown-list');
    if (!list) return;

    const txs = await getLocalData('repair_transactions');
    list.replaceChildren();

    if (txs.length === 0) {
        setSafeHtml(list, '<div class="dropdown-item-empty">Tidak ada proyek perbaikan aktif.</div>');
        return;
    }

    txs.forEach((tx) => {
        const item = document.createElement('div');
        item.className = 'dropdown-item';
        setSafeHtml(item, `
            <strong>${tx.repair_number}</strong>
            <span>Cust: ${tx.customer_name}</span>
        `);
        item.addEventListener('click', () => {
            ChatState.attachedProject = tx.repair_number;
            document.getElementById('attached-project-id').textContent = tx.repair_number;
            document.getElementById('chat-attachment-indicator').classList.remove('hidden');
            document.getElementById('chat-attachment-dropdown').classList.add('hidden');
        });
        list.appendChild(item);
    });
}

// Render the list of projects in the left pane of Chat View
async function renderChatProjectsList() {
    const listContainer = document.getElementById('chat-projects-list-container');
    if (!listContainer) return;

    const searchVal = document.getElementById('chat-project-search').value.toLowerCase();
    const txs = await getLocalData('repair_transactions');

    // Sort by newest created_at
    txs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    listContainer.replaceChildren();
    let matches = 0;

    txs.forEach((tx) => {
        const matchText =
            tx.repair_number.toLowerCase().includes(searchVal) || tx.customer_name.toLowerCase().includes(searchVal);
        if (matchText) {
            matches++;
            const item = document.createElement('div');
            item.className = `chat-channel-item ${ChatState.activeChannel === tx.repair_number ? 'active' : ''}`;
            item.dataset.channel = tx.repair_number;
            item.dataset.customer = tx.customer_name;

            const iconClass = 'fa-solid fa-gem';

            setSafeHtml(item, `
                <div class="channel-icon">
                    <i class="${iconClass}"></i>
                </div>
                <div class="channel-info">
                    <h4>${tx.repair_number}</h4>
                    <p>${tx.customer_name} - sz Co: ${tx.cowok_size || '-'} / sz Ce: ${tx.cewek_size || '-'}</p>
                </div>
            `);
            listContainer.appendChild(item);
        }
    });

    if (matches === 0) {
        setSafeHtml(listContainer, '<div class="chat-channel-empty">Tidak ada proyek yang sesuai filter.</div>');
    }
}

// Render Chat Messages in Main Chat Area
async function renderChatMessages() {
    const container = document.getElementById('chat-messages-container');
    if (!container) return;

    const messages = await getLocalData('chat_messages');

    // Sort chronologically (oldest first)
    messages.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    container.replaceChildren();

    const activeChan = ChatState.activeChannel;
    let count = 0;

    for (const msg of messages) {
        // Filter rules:
        // - If channel is general: show all messages.
        // - If channel is a specific project: show general messages that reference it OR messages sent directly in this channel.
        const isAttachedToActiveProject = msg.attached_repair_number === activeChan;
        const matchesChannel = activeChan === 'general' || isAttachedToActiveProject;

        if (matchesChannel) {
            count++;
            const bubble = document.createElement('div');
            const isMe = State.currentUser && msg.sender === State.currentUser.username;
            bubble.className = `chat-message-bubble ${isMe ? 'me' : ''}`;

            // Resolve role badge
            const senderUser = State.masterData.users.find((u) => u.username === msg.sender);
            const roleLabel = senderUser ? senderUser.role : 'Sales';
            const roleClass = roleLabel.toLowerCase();

            // Format timestamp
            let timeStr = '';
            try {
                timeStr = new Date(msg.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            } catch (e) {
                timeStr = msg.timestamp;
            }

            // Attached project card markup inside chat bubbles
            let cardHtml = '';
            if (activeChan === 'general' && msg.attached_repair_number) {
                cardHtml = `
                    <div class="attached-project-card" data-id="${msg.attached_repair_number}">
                        <div class="attached-card-left">
                            <strong>${msg.attached_repair_number}</strong>
                            <span>Lihat lampiran proyek produk cincin</span>
                        </div>
                        <div class="attached-card-right">
                            <i class="fa-solid fa-arrow-up-right-from-square" style="color:var(--gold);"></i>
                        </div>
                    </div>
                `;
            }

            setSafeHtml(bubble, `
                <div class="msg-meta-info">
                    <span class="msg-sender-name">${isMe ? 'Anda' : msg.sender}</span>
                    <span class="msg-sender-role ${roleClass}">${roleLabel}</span>
                </div>
                <div class="msg-body-content">
                    <div>${formatMessageText(msg.message)}</div>
                    ${cardHtml}
                    <span class="msg-timestamp">${timeStr}</span>
                </div>
            `);

            // Bind click event to attached project card
            const projectCard = bubble.querySelector('.attached-project-card');
            if (projectCard) {
                projectCard.addEventListener('click', () => {
                    showSalesDetailModal(projectCard.dataset.id);
                });
            }

            container.appendChild(bubble);
        }
    }

    if (count === 0) {
        setSafeHtml(container, `
            <div class="chat-channel-empty" style="margin-top:40px;">
                <i class="fa-regular fa-comments" style="font-size:36px; color:var(--border-color); display:block; margin-bottom:12px;"></i>
                Belum ada diskusi dalam percakapan ini.<br>Mulai obrolan Anda untuk berkoordinasi.
            </div>
        `);
    }

    // Scroll chat window to bottom
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
}

// Master Render controller for the Chat Tab
async function renderChatPanel() {
    await renderChatProjectsList();
    await renderChatMessages();
}

// Autocomplete list triggers for @ mentions typing detection
function handleMentionTyping(e) {
    const textEl = e.target;
    const value = textEl.value;
    const index = textEl.selectionStart;

    const beforeCursor = value.substring(0, index);
    const lastAt = beforeCursor.lastIndexOf('@');

    if (lastAt !== -1 && !beforeCursor.substring(lastAt).includes(' ')) {
        ChatState.mentionSearchActive = true;
        ChatState.mentionStartIndex = lastAt;
        ChatState.mentionQuery = beforeCursor.substring(lastAt + 1).toLowerCase();

        showMentionDropdown();
    } else {
        closeMentionDropdown();
    }
}

// Keyboard shortcuts inside textarea during active mention search
function handleMentionKeyDown(e) {
    const autocomplete = document.getElementById('chat-mentions-autocomplete');
    if (!ChatState.mentionSearchActive || autocomplete.classList.contains('hidden')) return;

    const items = autocomplete.querySelectorAll('.mention-item');
    if (items.length === 0) return;

    let activeIndex = -1;
    items.forEach((item, idx) => {
        if (item.classList.contains('active')) activeIndex = idx;
    });

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        items.forEach((i) => i.classList.remove('active'));
        const next = (activeIndex + 1) % items.length;
        items[next].classList.add('active');
        items[next].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items.forEach((i) => i.classList.remove('active'));
        const prev = (activeIndex - 1 + items.length) % items.length;
        items[prev].classList.add('active');
        items[prev].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
        e.preventDefault();
        const activeItem = autocomplete.querySelector('.mention-item.active') || items[0];
        if (activeItem) {
            insertMention(activeItem.dataset.username);
        }
    } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMentionDropdown();
    }
}

// Display autocomplete choices above input field
function showMentionDropdown() {
    const autocomplete = document.getElementById('chat-mentions-autocomplete');
    if (!autocomplete) return;

    // Fetch valid users excluding current user
    const users = State.masterData.users;
    const query = ChatState.mentionQuery;

    const filtered = users.filter((u) => {
        const matchesQuery = u.username.toLowerCase().includes(query);
        const isCurrent = State.currentUser && u.username.toLowerCase() === State.currentUser.username.toLowerCase();
        return matchesQuery && !isCurrent;
    });

    if (filtered.length === 0) {
        closeMentionDropdown();
        return;
    }

    autocomplete.replaceChildren();
    filtered.forEach((user, idx) => {
        const item = document.createElement('div');
        item.className = `mention-item ${idx === 0 ? 'active' : ''}`;
        item.dataset.username = user.username;
        setSafeHtml(item, `
            <div class="mention-item-avatar">
                <i class="fa-solid fa-user"></i>
            </div>
            <div>
                <strong>${user.username}</strong> (${user.role})
            </div>
        `);
        item.addEventListener('click', () => {
            insertMention(user.username);
        });
        autocomplete.appendChild(item);
    });

    autocomplete.classList.remove('hidden');
}

// Close autocomplete suggestions
function closeMentionDropdown() {
    ChatState.mentionSearchActive = false;
    ChatState.mentionStartIndex = -1;
    ChatState.mentionQuery = '';
    const autocomplete = document.getElementById('chat-mentions-autocomplete');
    if (autocomplete) autocomplete.classList.add('hidden');
}

// Auto-fill selected tag username into textarea
function insertMention(username) {
    const textarea = document.getElementById('chat-input-text');
    const currentText = textarea.value;
    const cursor = textarea.selectionStart;

    const before = currentText.substring(0, ChatState.mentionStartIndex);
    const after = currentText.substring(cursor);

    textarea.value = before + '@' + username + ' ' + after;
    textarea.focus();

    // Reposition cursor after the mention
    const newCursorPos = ChatState.mentionStartIndex + username.length + 2;
    textarea.setSelectionRange(newCursorPos, newCursorPos);

    closeMentionDropdown();
}

// ==========================================================================
// 12. MELTING JOB (SPK PELEBURAN) CONTROLLER
// ==========================================================================

async function showMeltingJobModal() {
    const modal = document.getElementById('melting-job-modal');
    const select = document.getElementById('melt-metal-id');
    const display = document.getElementById('melt-formula-display');
    const inputGroup = document.getElementById('melt-input-group');
    const calcBreakdown = document.getElementById('melt-calc-breakdown');

    // Reset Form
    setSafeHtml(select, '<option value="">Pilih Logam...</option>');
    document.getElementById('melt-target-weight').value = '';
    document.getElementById('melt-yield-weight').value = '';
    display.classList.add('hidden');
    inputGroup.classList.add('hidden');
    calcBreakdown.classList.add('hidden');

    // Populate active Vault Lots checklist
    const lotsBox = document.getElementById('melt-vault-lots-list');
    if (lotsBox) {
        const lots = ((await getLocalData('vault_inventory_lots')) || []).filter(
            (l) => l.status !== 'DEPLETED' && (parseFloat(l.remaining_weight_gr) || 0) > 0
        );
        if (lots.length === 0) {
            lotsBox.replaceChildren(
                createDomEl('span', { text: 'Belum ada lot brankas aktif.', style: { fontSize: '11.5px', color: 'var(--text-muted)' } })
            );
        } else {
            const frag = document.createDocumentFragment();
            lots.forEach((l) => {
                const rem = (parseFloat(l.remaining_weight_gr) || 0).toFixed(3);
                const row = createDomEl('div', {
                    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '12px' },
                    children: [
                        createDomEl('label', {
                            style: { display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', margin: '0' },
                            children: [
                                createDomEl('input', { type: 'checkbox', className: 'melt-lot-cb', dataset: { lotId: l.lot_id } }),
                                createDomEl('span', { text: `${l.lot_id} (${l.metal_or_gem_id} — Sisa ${rem} gr)` })
                            ]
                        }),
                        createDomEl('input', {
                            type: 'number',
                            className: 'melt-lot-qty',
                            dataset: { lotId: l.lot_id },
                            placeholder: 'gr',
                            step: '0.001',
                            min: '0',
                            max: rem,
                            style: { width: '78px', padding: '3px 6px', fontSize: '11.5px' }
                        })
                    ]
                });
                frag.appendChild(row);
            });
            lotsBox.replaceChildren(frag);
        }
    }

    // Populate Select based on available Formulas
    if (!State.masterData.formulas || !State.masterData.metals) {
        showToast('Data master belum siap. Pastikan Anda online.', 'warning');
        return;
    }

    // Get unique metal IDs from formulas
    const metalIdsWithFormula = [...new Set(State.masterData.formulas.map((f) => f.metal_id))];

    metalIdsWithFormula.forEach((mId) => {
        const metal = State.masterData.metals.find((m) => m.id === mId);
        if (metal) {
            const option = document.createElement('option');
            option.value = mId;
            option.textContent = `${metal.name} (${mId})`;
            select.appendChild(option);
        }
    });

    modal.classList.remove('hidden');
}

document.getElementById('btn-modal-melting-close')?.addEventListener('click', () => {
    document.getElementById('melting-job-modal').classList.add('hidden');
});
document.getElementById('btn-cancel-melting')?.addEventListener('click', () => {
    document.getElementById('melting-job-modal').classList.add('hidden');
});

// Handle Metal Selection
document.getElementById('melt-metal-id')?.addEventListener('change', (e) => {
    const mId = e.target.value;
    const display = document.getElementById('melt-formula-display');
    const list = document.getElementById('melt-recipe-list');
    const inputGroup = document.getElementById('melt-input-group');
    const calcBreakdown = document.getElementById('melt-calc-breakdown');

    if (!mId) {
        display.classList.add('hidden');
        inputGroup.classList.add('hidden');
        calcBreakdown.classList.add('hidden');
        return;
    }

    const recipes = State.masterData.formulas.filter((f) => f.metal_id === mId);
    list.replaceChildren();
    recipes.forEach((r) => {
        const raw = State.masterData.rawmaterials.find((rw) => rw.id === r.raw_material_id);
        const li = document.createElement('li');
        li.textContent = `${raw ? raw.name : r.raw_material_id} - ${r.percentage}%`;
        list.appendChild(li);
    });

    display.classList.remove('hidden');
    inputGroup.classList.remove('hidden');

    // Trigger calc if weight already filled
    calculateMeltingCost();
});

// Handle Weight Input
document.getElementById('melt-target-weight')?.addEventListener('input', calculateMeltingCost);
document.getElementById('melt-yield-weight')?.addEventListener('input', calculateMeltingCost);

function calculateMeltingCost() {
    const mId = document.getElementById('melt-metal-id').value;
    const targetWeight = parseFloat(document.getElementById('melt-target-weight').value) || 0;
    const yieldWeight = parseFloat(document.getElementById('melt-yield-weight').value) || 0;

    const calcBreakdown = document.getElementById('melt-calc-breakdown');
    const reqList = document.getElementById('melt-req-list');

    if (!mId || targetWeight <= 0) {
        calcBreakdown.classList.add('hidden');
        return;
    }

    const recipes = State.masterData.formulas.filter((f) => f.metal_id === mId);
    let totalCost = 0;
    let reqHtml = '';

    recipes.forEach((r) => {
        const raw = State.masterData.rawmaterials.find((rw) => rw.id === r.raw_material_id);
        if (raw) {
            const neededGram = targetWeight * (r.percentage / 100);
            const cost = neededGram * raw.price_per_gram;
            totalCost += cost;

            const warn =
                neededGram > raw.stock_gram ? `<span style="color:red; font-size:11px;">(Stok Kurang!)</span>` : '';
            reqHtml += `<div style="display:flex; justify-content:space-between; border-bottom:1px solid rgba(0,0,0,0.05); padding: 4px 0;">
                <span>${raw.name} <strong style="color:var(--primary-color)">${neededGram.toFixed(3)} gr</strong> ${warn}</span>
                <span>Rp ${Math.round(cost).toLocaleString('id-ID')}</span>
            </div>`;
        }
    });

    setSafeHtml(reqList, reqHtml);
    document.getElementById('melt-total-cost').textContent = `Rp ${Math.round(totalCost).toLocaleString('id-ID')}`;

    if (yieldWeight > 0) {
        const shrinkage = targetWeight - yieldWeight;
        const hpp = totalCost / yieldWeight;

        document.getElementById('melt-shrinkage').textContent = `${shrinkage.toFixed(3)} gr`;
        document.getElementById('melt-final-hpp').textContent = `Rp ${Math.round(hpp).toLocaleString('id-ID')} / gr`;
    } else {
        document.getElementById('melt-shrinkage').textContent = '0 gr';
        document.getElementById('melt-final-hpp').textContent = 'Rp 0 / gr';
    }

    calcBreakdown.classList.remove('hidden');
}

// Handle Save Melting Job
document.getElementById('btn-save-melting')?.addEventListener('click', async () => {
    const mId = document.getElementById('melt-metal-id').value;
    const targetWeight = parseFloat(document.getElementById('melt-target-weight').value) || 0;
    const yieldWeight = parseFloat(document.getElementById('melt-yield-weight').value) || 0;

    if (!mId || targetWeight <= 0 || yieldWeight <= 0) {
        showToast('Harap lengkapi semua data formulir peleburan!', 'warning');
        return;
    }

    if (yieldWeight > targetWeight) {
        showToast('Hasil timbangan tidak mungkin lebih besar dari total bahan masuk!', 'error');
        return;
    }

    const recipes = State.masterData.formulas.filter((f) => f.metal_id === mId);
    let totalCost = 0;
    let inputRawJson = [];
    let hasShortage = false;

    recipes.forEach((r) => {
        const raw = State.masterData.rawmaterials.find((rw) => rw.id === r.raw_material_id);
        if (raw) {
            const neededGram = targetWeight * (r.percentage / 100);
            if (neededGram > raw.stock_gram) hasShortage = true;

            const cost = neededGram * raw.price_per_gram;
            totalCost += cost;
            inputRawJson.push({
                raw_id: raw.id,
                name: raw.name,
                gram: neededGram,
                cost: cost
            });
        }
    });

    if (hasShortage) {
        showToast('Gagal! Stok salah satu bahan murni tidak mencukupi untuk SPK ini.', 'error');
        return;
    }

    const selectedLots = [];
    document.querySelectorAll('.melt-lot-cb:checked').forEach((cb) => {
        const lid = cb.dataset.lotId;
        const qtyInput = document.querySelector(`.melt-lot-qty[data-lot-id="${lid}"]`);
        const usedGr = parseFloat(qtyInput?.value) || 0;
        if (lid && usedGr > 0) selectedLots.push({ lot_id: lid, gram: usedGr });
    });

    const jobId = 'MLT-' + new Date().getTime(); // Temporary ID, backend can overwrite or keep
    const costPerGram = totalCost / yieldWeight;

    const payload = {
        id: jobId,
        date: new Date().toISOString(),
        metal_id: mId,
        input_raw_json: JSON.stringify(inputRawJson),
        selected_vault_lots_json: JSON.stringify(selectedLots),
        total_input_cost: totalCost,
        yield_gram: yieldWeight,
        shrinkage_gram: targetWeight - yieldWeight,
        cost_per_gram: costPerGram,
        recorded_by: State.currentUser.username
    };

    // Deduct selected VaultInventoryLots locally
    if (selectedLots.length > 0) {
        const vaultLots = (await getLocalData('vault_inventory_lots')) || [];
        for (const sl of selectedLots) {
            const vl = vaultLots.find((x) => x.lot_id === sl.lot_id);
            if (vl) {
                vl.remaining_weight_gr = Math.max(0, Math.round(((parseFloat(vl.remaining_weight_gr) || 0) - sl.gram) * 1000) / 1000);
                if (vl.remaining_weight_gr <= 0) vl.status = 'DEPLETED';
                await saveLocalData('vault_inventory_lots', vl);
            }
        }
    }

    // 1. Simpan ke master_meltingjobs
    await saveLocalData('master_meltingjobs', payload);
    if (!State.masterData.meltingjobs) State.masterData.meltingjobs = [];
    State.masterData.meltingjobs.push(payload);

    // 2. Potong stok bahan mentah lokal (master_rawmaterials) - sinkronisasi backend ditangani atomik oleh SAVE_MELTING_JOB
    const rawMaterials = (await getLocalData('master_rawmaterials')) || [];
    for (let item of inputRawJson) {
        const rm = rawMaterials.find((r) => r.id === item.raw_id);
        if (rm) {
            rm.stock_gram = Math.max(0, (parseFloat(rm.stock_gram) || 0) - item.gram);
            await saveLocalData('master_rawmaterials', rm);
        }
    }

    // 3. Tambah stok Solid/Lempeng lokal di master_processedmetals & rekalkulasi HPP
    const processed = (await getLocalData('master_processedmetals')) || [];
    let pm = processed.find((p) => p.metal_id === mId && p.type === 'Solid/Lempeng');
    if (pm) {
        const prevStock = parseFloat(pm.stock_gram) || 0;
        const prevCost = parseFloat(pm.average_cost_per_gram) || 0;
        const newStock = prevStock + yieldWeight;
        const newAvgCost = newStock > 0 ? (prevStock * prevCost + totalCost) / newStock : costPerGram;

        pm.stock_gram = newStock;
        pm.average_cost_per_gram = Math.round(newAvgCost);
        await saveLocalData('master_processedmetals', pm);
    }

    // 4. Push to Sync Queue (tunggal & idempoten, mencegah double deduction di GAS)
    await queueSyncTask('SAVE_MELTING_JOB', payload);
    document.getElementById('melting-job-modal').classList.add('hidden');

    showToast(`SPK Peleburan berhasil! ${yieldWeight} gr Lempeng ditambahkan ke Gudang Logam Olahan.`, 'success');
    runBackgroundSync();
    await refreshAllData();

    if (confirm(`SPK Peleburan ${jobId} berhasil diproses.\nApakah Anda ingin langsung mencetak Lembar Kerja SPK Peleburan ini?`)) {
        printMeltingJobSingle(jobId);
    }
});

// ==========================================================================
// 13. PRODUCTION JOB (SPK TUKANG) CONTROLLER
// ==========================================================================

async function showProductionJobModal() {
    const modal = document.getElementById('production-job-modal');
    const wsSelect = document.getElementById('prod-workshop-id');
    const metalSelect = document.getElementById('prod-metal-id');
    const repSelect = document.getElementById('prod-select-repair');
    const repInfo = document.getElementById('prod-repair-project-info');
    const instantCheck = document.getElementById('prod-check-instant-return');
    const instantSection = document.getElementById('prod-instant-return-section');

    // Reset Form
    setSafeHtml(wsSelect, '<option value="">Pilih Workshop...</option>');
    setSafeHtml(metalSelect, '<option value="">Pilih Logam...</option>');
    document.getElementById('prod-initial-weight').value = '';
    document.getElementById('prod-final-weight').value = '';
    document.getElementById('prod-scrap-weight').value = '';
    document.getElementById('prod-dust-weight').value = '';
    if (instantCheck) instantCheck.checked = false;
    if (instantSection) instantSection.classList.add('hidden');
    document.getElementById('prod-loss-breakdown').classList.add('hidden');
    document.getElementById('btn-save-prod').disabled = true;

    if (repSelect) {
        setSafeHtml(repSelect, '<option value="">-- Pengerjaan Umum (Tanpa Nomor Repair) --</option>');
        if (repInfo) {
            repInfo.classList.add('hidden');
            repInfo.replaceChildren();
        }
        const txs = (await getLocalData('repair_transactions')) || [];
        const activeRepairs = txs.filter((t) => 
            t.production_status === 'Active' || 
            (t.qa_status && t.qa_status.includes('Failed')) || 
            t.qa_status === 'In Revision' ||
            (t.dp_approval === 'Approved' && t.production_status !== 'Completed')
        );

        activeRepairs.forEach((tx) => {
            const opt = document.createElement('option');
            opt.value = tx.repair_number;
            const revTag = (tx.qa_status && tx.qa_status.includes('Failed')) || tx.qa_status === 'In Revision' ? ' [REVISI QA]' : '';
            opt.textContent = `${tx.repair_number} - ${tx.customer_name} (${tx.assigned_workshop || 'Workshop Belum Ditetapkan'})${revTag}`;
            repSelect.appendChild(opt);
        });
    }

    if (!State.masterData.workshops || !State.masterData.metals) {
        showToast('Data master belum siap. Pastikan Anda online.', 'warning');
        return;
    }

    // Populate Workshops
    State.masterData.workshops.forEach((ws) => {
        const option = document.createElement('option');
        option.value = ws.name || ws.id;
        option.textContent = ws.name;
        wsSelect.appendChild(option);
    });

    // Populate Metals that have Solid/Lempeng stock or master metals
    State.masterData.metals.forEach((metal) => {
        const option = document.createElement('option');
        option.value = metal.id;
        option.textContent = metal.name;
        metalSelect.appendChild(option);
    });

    modal.classList.remove('hidden');
}

// Listener pemilihan nomor repair di modal SPK manual
document.getElementById('prod-select-repair')?.addEventListener('change', async (e) => {
    const repNum = e.target.value;
    const repInfo = document.getElementById('prod-repair-project-info');
    const wsSelect = document.getElementById('prod-workshop-id');
    const metalSelect = document.getElementById('prod-metal-id');

    if (!repNum) {
        if (repInfo) {
            repInfo.classList.add('hidden');
            repInfo.replaceChildren();
        }
        return;
    }

    const txs = (await getLocalData('repair_transactions')) || [];
    const tx = txs.find((t) => t.repair_number === repNum);
    if (!tx || !repInfo) return;

    const isQAFailed = (tx.qa_status && tx.qa_status.includes('Failed')) || tx.qa_status === 'In Revision';
    repInfo.classList.remove('hidden');
    setSafeHtml(repInfo, `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="color:var(--text-primary); font-size:12.5px;"><i class="fa-solid fa-gem"></i> ${tx.repair_number} - ${tx.customer_name}</strong>
            <span class="badge ${isQAFailed ? 'danger' : 'warning'}">${isQAFailed ? 'SPK REVISI PASCA QA' : (tx.production_status || 'Aktif')}</span>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:11px; color:var(--text-secondary);">
            <div>Deadline: <strong>${formatSimpleDate(tx.deadline)}</strong></div>
            <div>Workshop Ditugaskan: <strong>${tx.assigned_workshop || '-'}</strong></div>
            <div>Cincin Pria: <strong>${tx.cowok_material || '-'} (${tx.cowok_weight || 0}g &rarr; Target: ${tx.cowok_target_weight || '-'}g)</strong></div>
            <div>Cincin Wanita: <strong>${tx.cewek_material || '-'} (${tx.cewek_weight || 0}g &rarr; Target: ${tx.cewek_target_weight || '-'}g)</strong></div>
        </div>
        ${isQAFailed ? `<div style="margin-top:6px; color:var(--red); font-size:11px;"><i class="fa-solid fa-triangle-exclamation"></i> <strong>Catatan QA:</strong> ${tx.qa_notes || 'Cacat produksi fisik'}</div>` : ''}
    `);

    // Auto-select workshop if matching
    if (tx.assigned_workshop && wsSelect) {
        for (let opt of wsSelect.options) {
            if (opt.value === tx.assigned_workshop || opt.textContent.trim() === tx.assigned_workshop.trim()) {
                wsSelect.value = opt.value;
                break;
            }
        }
    }

    // Auto-select metal if matching
    const prefMetal = tx.cowok_material || tx.cewek_material;
    if (prefMetal && metalSelect) {
        for (let opt of metalSelect.options) {
            if (opt.value === prefMetal || opt.textContent.includes(prefMetal)) {
                metalSelect.value = opt.value;
                break;
            }
        }
    }

    calculateProductionLoss();
});

document.getElementById('btn-modal-prod-close')?.addEventListener('click', () => {
    document.getElementById('production-job-modal').classList.add('hidden');
});
document.getElementById('btn-cancel-prod')?.addEventListener('click', () => {
    document.getElementById('production-job-modal').classList.add('hidden');
});

// Toggle instant return checkbox
document.getElementById('prod-check-instant-return')?.addEventListener('change', (e) => {
    const instantSection = document.getElementById('prod-instant-return-section');
    if (e.target.checked) {
        instantSection?.classList.remove('hidden');
    } else {
        instantSection?.classList.add('hidden');
    }
    calculateProductionLoss();
});

// Real-time calculation listener
const prodInputs = ['prod-initial-weight', 'prod-final-weight', 'prod-scrap-weight', 'prod-dust-weight'];
prodInputs.forEach((id) => {
    document.getElementById(id)?.addEventListener('input', calculateProductionLoss);
});
document.getElementById('prod-workshop-id')?.addEventListener('change', calculateProductionLoss);
document.getElementById('prod-metal-id')?.addEventListener('change', calculateProductionLoss);

function calculateProductionLoss() {
    const isInstant = document.getElementById('prod-check-instant-return')?.checked || false;
    const initial = parseFloat(document.getElementById('prod-initial-weight')?.value) || 0;
    const wsId = document.getElementById('prod-workshop-id')?.value;
    const mId = document.getElementById('prod-metal-id')?.value;
    const breakdown = document.getElementById('prod-loss-breakdown');
    const btnSave = document.getElementById('btn-save-prod');
    if (!btnSave) return;

    if (!isInstant) {
        // Tahap 1: Serah terima modal awal lempeng saja
        if (breakdown) breakdown.classList.add('hidden');
        btnSave.disabled = !(initial > 0 && wsId && mId);
        btnSave.dataset.penalty = 'false';
        return;
    }

    // Instant Return Mode
    const final = parseFloat(document.getElementById('prod-final-weight')?.value) || 0;
    const scrap = parseFloat(document.getElementById('prod-scrap-weight')?.value) || 0;
    const dust = parseFloat(document.getElementById('prod-dust-weight')?.value) || 0;

    if (initial <= 0 || (final === 0 && scrap === 0 && dust === 0)) {
        if (breakdown) breakdown.classList.add('hidden');
        btnSave.disabled = true;
        return;
    }

    const totalReturned = final + scrap + dust;
    const loss = initial - totalReturned;
    const lossPercentage = (loss / initial) * 100;

    const totalRetEl = document.getElementById('prod-total-returned');
    if (totalRetEl) totalRetEl.textContent = `${totalReturned.toFixed(3)} gr`;

    const lossEl = document.getElementById('prod-loss-weight');
    const alertFraud = document.getElementById('prod-fraud-alert');
    const alertSafe = document.getElementById('prod-safe-alert');

    if (loss < 0) {
        if (lossEl) {
            lossEl.style.color = 'var(--red)';
            lossEl.textContent = `Error: Hasil pengembalian lebih besar dari modal awal!`;
        }
        if (alertFraud) alertFraud.classList.add('hidden');
        if (alertSafe) alertSafe.classList.add('hidden');
        btnSave.disabled = true;
    } else {
        if (breakdown) breakdown.classList.remove('hidden');
        btnSave.disabled = !(wsId && mId);

        if (lossEl) lossEl.textContent = `${loss.toFixed(3)} gr (${lossPercentage.toFixed(2)}%)`;

        // DYNAMIC TOLERANCE FROM master_shrinkage_rules (default 4.0%)
        const maxTolPct = getMaxShrinkageTolerancePct('REPAIR', document.getElementById('prod-metal-id')?.value || 'ALL');
        if (lossPercentage > maxTolPct) {
            if (lossEl) lossEl.style.color = 'var(--red)';
            if (alertFraud) alertFraud.classList.remove('hidden');
            if (alertSafe) alertSafe.classList.add('hidden');
            btnSave.dataset.penalty = 'true';
        } else {
            if (lossEl) lossEl.style.color = 'var(--green)';
            if (alertFraud) alertFraud.classList.add('hidden');
            if (alertSafe) alertSafe.classList.remove('hidden');
            btnSave.dataset.penalty = 'false';
        }
    }
}

document.getElementById('btn-save-prod')?.addEventListener('click', async () => {
    const wsId = document.getElementById('prod-workshop-id').value;
    const mId = document.getElementById('prod-metal-id').value;
    const repNum = document.getElementById('prod-select-repair')?.value || '';
    const initial = parseFloat(document.getElementById('prod-initial-weight').value) || 0;
    const isInstant = document.getElementById('prod-check-instant-return')?.checked || false;
    const final = isInstant ? (parseFloat(document.getElementById('prod-final-weight').value) || 0) : 0;
    const scrap = isInstant ? (parseFloat(document.getElementById('prod-scrap-weight').value) || 0) : 0;
    const dust = isInstant ? (parseFloat(document.getElementById('prod-dust-weight').value) || 0) : 0;
    const penaltyApplied = isInstant && (document.getElementById('btn-save-prod').dataset.penalty === 'true');

    if (!wsId || !mId || initial <= 0) {
        showToast('Mohon lengkapi Workshop, Logam, dan Berat Awal!', 'warning');
        return;
    }

    // Check if initial stock in master_processedmetals is sufficient
    const processedMetals = (await getLocalData('master_processedmetals')) || [];
    let pmSolid = processedMetals.find((p) => p.metal_id === mId && p.type === 'Solid/Lempeng');
    let currentStock = pmSolid ? (parseFloat(pmSolid.stock_gram) || 0) : 0;

    if (initial > currentStock && currentStock > 0) {
        showToast(`Stok Lempeng tidak cukup! Tersedia: ${currentStock} gr`, 'error');
        return;
    }

    // Deduct initial weight locally (sinkronisasi backend ditangani atomik oleh SAVE_PRODUCTION_JOB)
    if (pmSolid) {
        pmSolid.stock_gram = Math.max(0, currentStock - initial);
        await saveLocalData('master_processedmetals', pmSolid);
    }

    // If instant and there is scrap, add scrap locally to master_processedmetals (Scrap/Leburan)
    if (isInstant && scrap > 0) {
        let pmScrap = processedMetals.find((p) => p.metal_id === mId && p.type === 'Scrap/Leburan');
        if (pmScrap) {
            pmScrap.stock_gram = (parseFloat(pmScrap.stock_gram) || 0) + scrap;
            await saveLocalData('master_processedmetals', pmScrap);
        }
    }

    const loss = isInstant ? (initial - (final + scrap + dust)) : 0;
    const lossPct = (isInstant && initial > 0) ? (loss / initial) * 100 : 0;
    const jobId = 'PRD-' + new Date().getTime();

    // Check iteration if linked to repair
    let iteration = 1;
    if (repNum) {
        const existingJobs = State.masterData.productionjobs ? State.masterData.productionjobs.filter((j) => j.repair_number === repNum) : [];
        if (existingJobs.length > 0) iteration = existingJobs.length + 1;
    }

    const payload = {
        id: jobId,
        repair_number: repNum,
        date: new Date().toISOString(),
        workshop_id: wsId,
        metal_id: mId,
        initial_gram: initial,
        final_gram: final,
        scrap_gram: scrap,
        dust_gram: dust,
        loss_gram: loss,
        loss_percentage: lossPct,
        status: isInstant ? (penaltyApplied ? 'PENALTY' : 'CLEARED') : 'WIP',
        iteration: iteration,
        penalty_applied: penaltyApplied,
        recorded_by: State.currentUser ? State.currentUser.username : 'system'
    };

    await queueSyncTask('SAVE_PRODUCTION_JOB', payload);
    await saveLocalData('master_productionjobs', payload);
    if (!State.masterData.productionjobs) State.masterData.productionjobs = [];
    State.masterData.productionjobs.push(payload);

    document.getElementById('production-job-modal').classList.add('hidden');

    if (isInstant) {
        if (penaltyApplied) {
            showToast('SPK Selesai dicatat dengan peringatan! Penalti pemotongan susut dicatat.', 'warning');
        } else {
            showToast('SPK Produksi selesai dicatat dengan aman.', 'success');
        }
    } else {
        showToast(`SPK Produksi diterbitkan. Modal Awal ${initial} gr diserahkan (Lempeng terpotong).`, 'success');
    }

    runBackgroundSync();
    await refreshAllData();

    // Cetak Lembar Form SPK jika terhubung ke Nomor Repair
    if (repNum) {
        if (confirm(`SPK Produksi untuk ${repNum} berhasil disimpan. Apakah Anda ingin langsung mencetak Lembar SPK Pengerjaan untuk Workshop?`)) {
            showReceiptPrintModal(repNum, 'FORM');
        }
    }
});

// ==========================================================================
// 14. PRODUCTION COMPLETE CONTROLLER
// ==========================================================================
async function showProductionCompleteModal(repairNum) {
    const txs = await getLocalData('repair_transactions');
    const tx = txs.find((t) => t.repair_number === repairNum);
    if (!tx) return;

    document.getElementById('prod-complete-id').value = repairNum;

    // We need to fetch the SPKs created for this repair (strictly active WIP iteration!)
    let totalInitial = 0;
    let hasRepro = false;

    if (State.masterData.productionjobs) {
        const jobs = State.masterData.productionjobs.filter((j) => j.repair_number === repairNum && j.status === 'WIP');
        jobs.forEach((j) => {
            totalInitial += parseFloat(j.initial_gram) || 0;
            hasRepro = true;
        });
    }

    if (!hasRepro) {
        // If no SPK exists, it means it's just a normal repair, just complete it directly
        if (confirm(`Repair biasa (tanpa peleburan ulang). Tandai selesai produksi untuk ${repairNum}?`)) {
            executeProductionCompleteSubmit(repairNum, 0, 0, 0, 0, false);
        }
        return;
    }

    document.getElementById('prod-complete-initial-total').textContent = totalInitial.toFixed(3) + ' gr';
    document.getElementById('prod-complete-initial-total').dataset.initial = totalInitial;

    const cowokGroup = document.getElementById('prod-complete-cowok-group');
    const cewekGroup = document.getElementById('prod-complete-cewek-group');

    document.getElementById('prod-complete-cowok-weight').value = '';
    document.getElementById('prod-complete-cewek-weight').value = '';
    document.getElementById('prod-complete-scrap').value = '0';
    document.getElementById('prod-complete-dust').value = '0';

    // Reset scrap mode to direct by default
    const scrapDirectRadio = document.getElementById('scrap-mode-direct');
    if (scrapDirectRadio) scrapDirectRadio.checked = true;
    document.getElementById('prod-scrap-direct-group')?.classList.remove('hidden');
    document.getElementById('prod-scrap-collective-note')?.classList.add('hidden');

    if (String(tx.cowok_is_reproduct).toUpperCase() === 'TRUE') {
        cowokGroup.classList.remove('hidden');
    } else {
        cowokGroup.classList.add('hidden');
    }

    if (String(tx.cewek_is_reproduct).toUpperCase() === 'TRUE') {
        cewekGroup.classList.remove('hidden');
    } else {
        cewekGroup.classList.add('hidden');
    }

    document.getElementById('prod-complete-loss-breakdown').classList.add('hidden');
    document.getElementById('btn-save-prod-complete').disabled = true;

    document.getElementById('production-complete-modal').classList.remove('hidden');
}

// Scrap mode radio listener
document.querySelectorAll('input[name="prod-scrap-mode"]').forEach((radio) => {
    radio.addEventListener('change', (e) => {
        const isCollective = e.target.value === 'collective';
        const directGroup = document.getElementById('prod-scrap-direct-group');
        const collectiveNote = document.getElementById('prod-scrap-collective-note');
        const scrapInput = document.getElementById('prod-complete-scrap');

        if (isCollective) {
            directGroup?.classList.add('hidden');
            collectiveNote?.classList.remove('hidden');
            if (scrapInput) scrapInput.value = '0';
        } else {
            directGroup?.classList.remove('hidden');
            collectiveNote?.classList.add('hidden');
        }
        calculateCompleteLoss();
    });
});

const completeInputs = [
    'prod-complete-cowok-weight',
    'prod-complete-cewek-weight',
    'prod-complete-scrap',
    'prod-complete-dust'
];
completeInputs.forEach((id) => {
    document.getElementById(id)?.addEventListener('input', calculateCompleteLoss);
});

function calculateCompleteLoss() {
    const isCollective = document.getElementById('scrap-mode-collective')?.checked || false;
    const cowokW = parseFloat(document.getElementById('prod-complete-cowok-weight')?.value) || 0;
    const cewekW = parseFloat(document.getElementById('prod-complete-cewek-weight')?.value) || 0;
    const scrap = isCollective ? 0 : (parseFloat(document.getElementById('prod-complete-scrap')?.value) || 0);
    const dust = parseFloat(document.getElementById('prod-complete-dust')?.value) || 0;

    const initialTotal = parseFloat(document.getElementById('prod-complete-initial-total')?.dataset.initial) || 0;
    const totalReturned = cowokW + cewekW + scrap + dust;
    const breakdown = document.getElementById('prod-complete-loss-breakdown');
    const btnSave = document.getElementById('btn-save-prod-complete');

    if (!btnSave) return;

    if (totalReturned <= 0 && cowokW <= 0 && cewekW <= 0) {
        if (breakdown) breakdown.classList.add('hidden');
        btnSave.disabled = true;
        return;
    }

    const loss = initialTotal - totalReturned;
    const lossPercentage = initialTotal > 0 ? (loss / initialTotal) * 100 : 0;

    const retDisp = document.getElementById('prod-complete-returned-total');
    if (retDisp) retDisp.textContent = totalReturned.toFixed(3) + ' gr';

    const lossEl = document.getElementById('prod-complete-loss-weight');
    const alertFraud = document.getElementById('prod-complete-fraud-alert');
    const alertSafe = document.getElementById('prod-complete-safe-alert');

    if (breakdown) breakdown.classList.remove('hidden');

    if (loss < 0) {
        if (lossEl) {
            lossEl.style.color = 'var(--red)';
            lossEl.textContent = `Error: Pengembalian melebihi modal awal!`;
        }
        if (alertFraud) alertFraud.classList.add('hidden');
        if (alertSafe) alertSafe.classList.add('hidden');
        btnSave.disabled = true;
    } else {
        btnSave.disabled = false;
        if (isCollective) {
            if (lossEl) {
                lossEl.style.color = 'var(--gold)';
                lossEl.textContent = `${loss.toFixed(3)} gr (Sisa Potongan & Serbuk Ditampung Meja Pengrajin)`;
            }
            if (alertFraud) alertFraud.classList.add('hidden');
            if (alertSafe) alertSafe.classList.remove('hidden');
            btnSave.dataset.penalty = 'false';
        } else {
            if (lossEl) lossEl.textContent = `${loss.toFixed(3)} gr (${lossPercentage.toFixed(2)}%)`;
            if (lossPercentage > 4.0) {
                if (lossEl) lossEl.style.color = 'var(--red)';
                if (alertFraud) alertFraud.classList.remove('hidden');
                if (alertSafe) alertSafe.classList.add('hidden');
                btnSave.dataset.penalty = 'true';
            } else {
                if (lossEl) lossEl.style.color = 'var(--green)';
                if (alertFraud) alertFraud.classList.add('hidden');
                if (alertSafe) alertSafe.classList.remove('hidden');
                btnSave.dataset.penalty = 'false';
            }
        }
    }
}

document.getElementById('btn-close-prod-complete-modal')?.addEventListener('click', () => {
    document.getElementById('production-complete-modal').classList.add('hidden');
});
document.getElementById('btn-cancel-prod-complete')?.addEventListener('click', () => {
    document.getElementById('production-complete-modal').classList.add('hidden');
});

document.getElementById('btn-save-prod-complete')?.addEventListener('click', async () => {
    const repNum = document.getElementById('prod-complete-id').value;
    const isCollective = document.getElementById('scrap-mode-collective')?.checked || false;
    const cowokW = parseFloat(document.getElementById('prod-complete-cowok-weight').value) || 0;
    const cewekW = parseFloat(document.getElementById('prod-complete-cewek-weight').value) || 0;
    const scrap = isCollective ? 0 : (parseFloat(document.getElementById('prod-complete-scrap').value) || 0);
    const dust = parseFloat(document.getElementById('prod-complete-dust').value) || 0;

    // Check if required inputs are filled based on visibility
    const cowokVisible = !document.getElementById('prod-complete-cowok-group').classList.contains('hidden');
    const cewekVisible = !document.getElementById('prod-complete-cewek-group').classList.contains('hidden');

    if (cowokVisible && cowokW <= 0) {
        showToast('Berat final cincin cowok harus diisi', 'warning');
        return;
    }
    if (cewekVisible && cewekW <= 0) {
        showToast('Berat final cincin cewek harus diisi', 'warning');
        return;
    }

    const penaltyApplied = document.getElementById('btn-save-prod-complete').dataset.penalty === 'true';

    await executeProductionCompleteSubmit(repNum, cowokW, cewekW, scrap, dust, penaltyApplied);
    document.getElementById('production-complete-modal').classList.add('hidden');
});

async function executeProductionCompleteSubmit(repNum, cowokW, cewekW, scrap, dust, penaltyApplied) {
    const txs = await getLocalData('repair_transactions');
    const match = txs.find((t) => t.repair_number === repNum);
    if (!match) return;

    match.production_status = 'Completed';
    match.qa_status = 'Pending';
    match.status = 'Pending Sync';
    if (cowokW > 0) match.cowok_weight_final = cowokW;
    if (cewekW > 0) match.cewek_weight_final = cewekW;

    await saveLocalData('repair_transactions', match);

    // Update Repair Status
    await queueSyncTask('UPDATE_REPAIR_STATUS', {
        repair_number: repNum,
        production_status: 'Completed',
        qa_status: 'Pending',
        cowok_weight_final: cowokW > 0 ? cowokW : '',
        cewek_weight_final: cewekW > 0 ? cewekW : ''
    });

    // Update specific ProductionJobs related to this repair
    if (State.masterData.productionjobs) {
        const jobs = State.masterData.productionjobs.filter((j) => j.repair_number === repNum && j.status === 'WIP');
        let totalInitial = jobs.reduce((sum, j) => sum + (parseFloat(j.initial_gram) || 0), 0);

        // If direct scrap > 0, credit back to master_processedmetals (Scrap/Leburan)
        if (scrap > 0 && jobs.length > 0) {
            const processed = (await getLocalData('master_processedmetals')) || [];
            const mId = jobs[0].metal_id;
            let pmScrap = processed.find((p) => p.metal_id === mId && p.type === 'Scrap/Leburan');
            if (pmScrap) {
                pmScrap.stock_gram = (parseFloat(pmScrap.stock_gram) || 0) + scrap;
                await saveLocalData('master_processedmetals', pmScrap);
                await queueSyncTask('UPDATE_PROCESSED_METAL', pmScrap);
            }
        }

        for (let j of jobs) {
            const isCowokJob = j.id && j.id.includes('COWOK');
            const finalW = isCowokJob ? cowokW : (cewekW > 0 ? cewekW : (cowokW > 0 ? cowokW : 0));
            const initG = parseFloat(j.initial_gram) || 0;
            const portion = totalInitial > 0 ? initG / totalInitial : 1;

            const jScrap = scrap * portion;
            const jDust = dust * portion;

            const totalRet = finalW + jScrap + jDust;
            const jLoss = initG - totalRet;
            const jLossPct = initG > 0 ? (jLoss / initG) * 100 : 0;

            j.final_gram = finalW;
            j.scrap_gram = jScrap;
            j.dust_gram = jDust;
            j.loss_gram = jLoss;
            j.loss_percentage = jLossPct;
            j.status = penaltyApplied ? 'PENALTY' : 'CLEARED';
            j.penalty_applied = penaltyApplied;

            await saveLocalData('master_productionjobs', j);
            await queueSyncTask('UPDATE_PRODUCTION_JOB', j);
        }
    }

    if (penaltyApplied) {
        showToast(`SPK Produksi ${repNum} selesai dengan Penalti Susut! Diteruskan ke QA.`, 'warning');
    } else {
        showToast(`SPK Produksi ${repNum} selesai aman! Cincin diteruskan ke QA.`, 'success');
    }

    runBackgroundSync();
    await refreshAllData();
}

// ==========================================================================
// 10. CETAK SURAT JALAN & SPK PELEBURAN
// ==========================================================================
async function printCollectiveSuratJalan(type) {
    let title = '';
    let filteredTxs = [];
    let tableHeadersHtml = '';
    let tableRows = '';
    const todayStr = new Date().toLocaleDateString('id-ID');
    
    if (type === 'logistic') {
        const txs = await getLocalData('repair_transactions');
        title = 'SURAT JALAN KOLEKTIF - PENGIRIMAN LOGISTIK';
        filteredTxs = txs.filter(t => String(t.logistic_ready).toUpperCase() === 'TRUE' && String(t.logistic_shipped).toUpperCase() !== 'TRUE');
        if (filteredTxs.length === 0) {
            showToast('Tidak ada data aktif untuk dicetak', 'warning');
            return;
        }
        tableHeadersHtml = `
            <tr>
                <th style="width: 5%">No</th>
                <th style="width: 18%">No. Repair</th>
                <th style="width: 22%">Nama Pelanggan</th>
                <th style="width: 20%">Kurir / Ekspedisi</th>
                <th style="width: 25%">Alamat Tujuan</th>
                <th style="width: 10%; text-align: center;">Ceklis</th>
            </tr>
        `;
        filteredTxs.forEach((tx, idx) => {
            const custName = tx.customer_name ? tx.customer_name.split(' ')[0] : 'NN';
            tableRows += `
                <tr>
                    <td style="text-align: center;">${idx + 1}</td>
                    <td><strong>${tx.repair_number}</strong></td>
                    <td>${custName} (Dienkripsi)</td>
                    <td>${tx.logistic_courier || '-'}</td>
                    <td>${tx.logistic_address || '-'}</td>
                    <td style="text-align: center;">[ &nbsp; ]</td>
                </tr>
            `;
        });
    } else if (type === 'workshop') {
        const txs = await getLocalData('repair_transactions');
        title = 'SURAT JALAN KOLEKTIF - DELEGASI WORKSHOP';
        filteredTxs = txs.filter(t => (t.cowok_wks && String(t.production_status) !== 'Completed') || (t.cewek_wks && String(t.production_status) !== 'Completed'));
        if (filteredTxs.length === 0) {
            showToast('Tidak ada data aktif untuk dicetak', 'warning');
            return;
        }
        tableHeadersHtml = `
            <tr>
                <th style="width: 5%">No</th>
                <th style="width: 18%">No. Repair</th>
                <th style="width: 22%">Nama Pelanggan</th>
                <th style="width: 20%">Tujuan Workshop</th>
                <th style="width: 25%">Rincian Cincin</th>
                <th style="width: 10%; text-align: center;">Ceklis</th>
            </tr>
        `;
        filteredTxs.forEach((tx, idx) => {
            const custName = tx.customer_name ? tx.customer_name.split(' ')[0] : 'NN';
            tableRows += `
                <tr>
                    <td style="text-align: center;">${idx + 1}</td>
                    <td><strong>${tx.repair_number}</strong></td>
                    <td>${custName} (Dienkripsi)</td>
                    <td>${(tx.cowok_wks || '') + ' ' + (tx.cewek_wks || '')}</td>
                    <td>${tx.cowok_material || tx.cewek_material || 'Tunggu Produksi'}</td>
                    <td style="text-align: center;">[ &nbsp; ]</td>
                </tr>
            `;
        });
    } else if (type === 'melting') {
        title = 'REKAPITULASI BUKU BESAR SPK PELEBURAN LOGAM';
        const meltingJobs = (await getLocalData('master_meltingjobs')) || [];
        if (meltingJobs.length === 0) {
            showToast('Belum ada riwayat SPK peleburan yang tersimpan untuk direkap.', 'warning');
            return;
        }
        tableHeadersHtml = `
            <tr>
                <th style="width: 4%; text-align: center;">No</th>
                <th style="width: 16%">ID SPK Lebur</th>
                <th style="width: 12%">Tanggal</th>
                <th style="width: 18%">Resep Paduan</th>
                <th style="width: 11%; text-align: right;">Bahan Masuk</th>
                <th style="width: 11%; text-align: right;">Hasil Lempeng</th>
                <th style="width: 10%; text-align: right;">Susut Lebur</th>
                <th style="width: 12%; text-align: right;">HPP / Gram</th>
                <th style="width: 6%; text-align: center;">Operator</th>
            </tr>
        `;
        const metals = State.masterData.metals || [];
        meltingJobs.forEach((job, idx) => {
            const metal = metals.find((m) => m.id === job.metal_id);
            const metalName = metal ? metal.name : job.metal_id;
            const yieldG = parseFloat(job.yield_gram) || 0;
            const shrinkG = parseFloat(job.shrinkage_gram) || 0;
            const inputG = yieldG + shrinkG;
            const costG = parseFloat(job.cost_per_gram) || 0;
            const dateStr = formatSimpleDate(job.date);

            tableRows += `
                <tr>
                    <td style="text-align: center;">${idx + 1}</td>
                    <td><strong>${job.id}</strong></td>
                    <td>${dateStr}</td>
                    <td><strong>${metalName}</strong></td>
                    <td style="text-align: right;">${inputG.toFixed(3)} gr</td>
                    <td style="text-align: right; font-weight: bold; color: #276749;">${yieldG.toFixed(3)} gr</td>
                    <td style="text-align: right; color: #c53030;">${shrinkG.toFixed(3)} gr</td>
                    <td style="text-align: right;">${formatRupiah(costG)}</td>
                    <td style="text-align: center;">${job.recorded_by || 'Admin'}</td>
                </tr>
            `;
        });
    }

    const htmlContent = `
    <html>
    <head>
        <title>${title}</title>
        <style>
            body { font-family: 'Helvetica Neue', Arial, sans-serif; padding: 20px; color: #2d3748; font-size: 12.5px; }
            .header { text-align: center; border-bottom: 2px solid #c5a85c; padding-bottom: 10px; margin-bottom: 20px; }
            .header h1 { margin: 0; font-size: 18px; text-transform: uppercase; color: #1a202c; letter-spacing: 0.5px; }
            .header p { margin: 5px 0 0 0; font-size: 12px; color: #718096; }
            .content-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
            .content-table th, .content-table td { border: 1px solid #cbd5e0; padding: 7px 10px; text-align: left; }
            .content-table th { background-color: #edf2f7; text-transform: uppercase; font-size: 11px; font-weight: 600; }
            .footer { margin-top: 40px; display: flex; justify-content: space-between; text-align: center; }
            .sign-box { width: 220px; }
            .sign-box p { margin-bottom: 60px; font-weight: bold; font-size: 12px; }
        </style>
    </head>
    <body onload="window.print(); setTimeout(() => window.close(), 1000);">
        <div class="header" style="display:flex; justify-content:space-between; align-items:center; text-align:left;">
            <div>
                <h1>SOVIA JEWELRY — ${title}</h1>
                <p><strong>Tanggal Cetak:</strong> ${todayStr} | <strong>Operator:</strong> ${State.currentUser ? State.currentUser.username : 'Admin'}</p>
            </div>
            ${generateQrDataUrl(`${type.toUpperCase()}-${todayStr}`) ? `<img src="${generateQrDataUrl(`${type.toUpperCase()}-${todayStr}`)}" alt="QR" style="width:56px; height:56px;" />` : ''}
        </div>
        
        <table class="content-table">
            <thead>
                ${tableHeadersHtml}
            </thead>
            <tbody>
                ${tableRows}
            </tbody>
        </table>

        <div class="footer">
            <div class="sign-box">
                <p>Diserahkan Oleh,</p>
                <hr style="border: 0.5px dashed #718096;">
                <span>( Pengawas Gudang / Logistik )</span>
            </div>
            <div class="sign-box">
                <p>Diterima Oleh,</p>
                <hr style="border: 0.5px dashed #718096;">
                <span>( Teknisi / Penerima )</span>
            </div>
        </div>
    </body>
    </html>
    `;

    const printWin = window.open('', '_blank');
    if (printWin) {
        printWin.document.open();
        printWin.document.write(htmlContent);
        printWin.document.close();
    }
}

// Cetak Lembar Kerja SPK Peleburan Tunggal (Melting Batch Card)
async function printMeltingJobSingle(jobId) {
    const meltingJobs = (await getLocalData('master_meltingjobs')) || [];
    const job = meltingJobs.find((j) => j.id === jobId);
    if (!job) {
        showToast('Data SPK Peleburan tidak ditemukan.', 'error');
        return;
    }

    const metals = State.masterData.metals || [];
    const metal = metals.find((m) => m.id === job.metal_id);
    const metalName = metal ? metal.name : job.metal_id;

    let inputRaw = [];
    try {
        inputRaw = typeof job.input_raw_json === 'string' ? JSON.parse(job.input_raw_json) : (job.input_raw_json || []);
    } catch (e) {
        inputRaw = [];
    }

    let rawRowsHtml = '';
    let totalInputGram = 0;
    inputRaw.forEach((r, idx) => {
        const g = parseFloat(r.gram) || 0;
        const c = parseFloat(r.cost) || 0;
        totalInputGram += g;
        rawRowsHtml += `
            <tr>
                <td style="text-align: center;">${idx + 1}</td>
                <td><strong>${r.name || r.raw_id}</strong></td>
                <td style="text-align: right;">${g.toFixed(3)} gr</td>
                <td style="text-align: right;">${formatRupiah(c)}</td>
            </tr>
        `;
    });

    const yieldGram = parseFloat(job.yield_gram) || 0;
    const shrinkage = parseFloat(job.shrinkage_gram) || 0;
    const shrinkPct = totalInputGram > 0 ? (shrinkage / totalInputGram) * 100 : 0;
    const totalCost = parseFloat(job.total_input_cost) || 0;
    const costPerGram = parseFloat(job.cost_per_gram) || (yieldGram > 0 ? totalCost / yieldGram : 0);
    const dateFormatted = new Date(job.date).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' });

    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>SPK Peleburan Logam - ${job.id}</title>
        <style>
            @page { size: A4 portrait; margin: 15mm; }
            body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #1a202c; margin: 0; padding: 20px; font-size: 13px; line-height: 1.4; }
            .header-wrap { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #c5a85c; padding-bottom: 12px; margin-bottom: 20px; }
            .brand h1 { margin: 0; font-size: 20px; text-transform: uppercase; color: #1a202c; letter-spacing: 1px; }
            .brand p { margin: 3px 0 0; font-size: 11px; color: #718096; }
            .doc-tag { text-align: right; }
            .doc-tag .badge { background: #c5a85c; color: #fff; padding: 4px 10px; font-size: 11px; font-weight: bold; border-radius: 4px; display: inline-block; }
            .doc-tag .id { font-size: 14px; font-weight: bold; margin-top: 4px; color: #2d3748; }

            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f7fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 16px; margin-bottom: 20px; }
            .meta-item { font-size: 12px; }
            .meta-item strong { color: #2d3748; }

            h3 { font-size: 13px; text-transform: uppercase; margin: 18px 0 8px; color: #2d3748; border-left: 3px solid #c5a85c; padding-left: 8px; }

            table { width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 12px; }
            th, td { border: 1px solid #cbd5e0; padding: 7px 10px; }
            th { background-color: #edf2f7; font-weight: 600; text-transform: uppercase; font-size: 11px; }
            tfoot tr td { font-weight: bold; background-color: #f7fafc; }

            .summary-box { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 20px 0; }
            .summary-card { border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; text-align: center; background: #fff; }
            .summary-card .lbl { font-size: 10px; text-transform: uppercase; color: #718096; display: block; margin-bottom: 4px; }
            .summary-card .val { font-size: 14px; font-weight: bold; color: #2d3748; }

            .footer-sign { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 40px; text-align: center; }
            .sign-col { border-top: 1px dashed #a0aec0; padding-top: 8px; }
            .sign-col .space { height: 60px; }
            .sign-col .role { font-size: 11px; font-weight: bold; color: #4a5568; }
            .sign-col .name { font-size: 12px; color: #2d3748; margin-top: 4px; }
        </style>
    </head>
    <body onload="window.print(); setTimeout(() => window.close(), 1000);">
        <div class="header-wrap">
            <div class="brand">
                <h1>SOVIA JEWELRY</h1>
                <p>DIVISI GUDANG LOGAM & PELEBURAN (FURNACE DEPT.)</p>
            </div>
            <div class="doc-tag">
                <span class="badge">LEMBAR KERJA RESMI</span>
                <div class="id">${job.id}</div>
                ${generateQrDataUrl(job.id) ? `<img src="${generateQrDataUrl(job.id)}" alt="QR ${job.id}" style="width:68px; height:68px; margin-top:6px;" />` : ''}
            </div>
        </div>

        <div class="meta-grid">
            <div class="meta-item">Tanggal Peleburan: <strong>${dateFormatted}</strong></div>
            <div class="meta-item">Operator / Petugas: <strong>${job.recorded_by || 'Admin'}</strong></div>
            <div class="meta-item">Formula Paduan: <strong style="color: #b7791f; font-size: 13px;">${metalName}</strong></div>
            <div class="meta-item">Tujuan Output: <strong>Solid / Lempeng Siap Pakai</strong></div>
        </div>

        <h3>1. Rincian Bahan Mentah Murni Masuk Kowi (Raw Materials Input)</h3>
        <table>
            <thead>
                <tr>
                    <th style="width: 40px; text-align: center;">No</th>
                    <th>Nama Komponen Bahan Mentah</th>
                    <th style="width: 130px; text-align: right;">Berat Ditimbang</th>
                    <th style="width: 140px; text-align: right;">Estimasi Biaya Bahan</th>
                </tr>
            </thead>
            <tbody>
                ${rawRowsHtml || '<tr><td colspan="4" style="text-align: center;">- Tidak ada rincian bahan mentah tercatat -</td></tr>'}
            </tbody>
            <tfoot>
                <tr>
                    <td colspan="2" style="text-align: right;">TOTAL BAHAN MURNI MASUK:</td>
                    <td style="text-align: right;">${totalInputGram.toFixed(3)} gr</td>
                    <td style="text-align: right;">${formatRupiah(totalCost)}</td>
                </tr>
            </tfoot>
        </table>

        <h3>2. Hasil Timbangan Akhir & Akuntansi Biaya (Yield & Shrinkage)</h3>
        <div class="summary-box">
            <div class="summary-card">
                <span class="lbl">Bahan Masuk</span>
                <span class="val">${totalInputGram.toFixed(3)} gr</span>
            </div>
            <div class="summary-card" style="border-color: #38a169;">
                <span class="lbl" style="color: #276749;">Hasil Lempeng Jadi</span>
                <span class="val" style="color: #276749;">${yieldGram.toFixed(3)} gr</span>
            </div>
            <div class="summary-card" style="border-color: #e53e3e;">
                <span class="lbl" style="color: #9b2c2c;">Susut Lebur (Loss/Slag)</span>
                <span class="val" style="color: #9b2c2c;">${shrinkage.toFixed(3)} gr (${shrinkPct.toFixed(2)}%)</span>
            </div>
            <div class="summary-card" style="border-color: #c5a85c;">
                <span class="lbl" style="color: #b7791f;">HPP Aktual / Gram</span>
                <span class="val" style="color: #b7791f;">${formatRupiah(costPerGram)}</span>
            </div>
        </div>

        <div style="font-size: 11px; color: #718096; margin-top: 10px; font-style: italic;">
            * Lembar SPK ini adalah dokumen sah pemotongan stok bahan mentah murni dan penambahan stok lempeng paduan di Gudang Logam Olahan Sovia Jewelry.
        </div>

        <div class="footer-sign">
            <div class="sign-col">
                <div class="role">Petugas Timbang Bahan (Gudang)</div>
                <div class="space"></div>
                <div class="name">( ............................................ )</div>
            </div>
            <div class="sign-col">
                <div class="role">Teknisi Peleburan (Furnace)</div>
                <div class="space"></div>
                <div class="name">( ............................................ )</div>
            </div>
            <div class="sign-col">
                <div class="role">Pengawas Produksi / QC</div>
                <div class="space"></div>
                <div class="name">( ............................................ )</div>
            </div>
        </div>
    </body>
    </html>
    `;

    const printWin = window.open('', '_blank');
    if (printWin) {
        printWin.document.open();
        printWin.document.write(htmlContent);
        printWin.document.close();
    }
}
window.printMeltingJobSingle = printMeltingJobSingle;
window.printCollectiveSuratJalan = printCollectiveSuratJalan;
window.showMeltingJobModal = showMeltingJobModal;
window.showProductionJobModal = showProductionJobModal;

// ==========================================================================
// 11. PROCUREMENT / RESTOCK LOGIC
// ==========================================================================
function showProcurementModal() {
    if (!State.currentUser || !['Admin', 'Logistic'].includes(State.currentUser.role)) {
        showToast('Akses ditolak. Fitur ini hanya untuk Admin / Logistic.', 'error');
        return;
    }
    
    document.getElementById('proc-qty').value = '';
    document.getElementById('proc-unit-cost').value = '';
    document.getElementById('proc-supplier').value = '';
    document.getElementById('proc-notes').value = '';
    document.getElementById('proc-category').value = 'rawmaterial';
    
    populateProcurementItems().then(() => {
        document.getElementById('procurement-modal').classList.remove('hidden');
    });
}

async function populateProcurementItems() {
    const category = document.getElementById('proc-category').value;
    const select = document.getElementById('proc-item-id');
    setSafeHtml(select, '<option value="">-- Pilih Item --</option>');
    
    let storeName = category === 'rawmaterial' ? 'master_rawmaterials' : 'master_packaginginventory';
    const items = await getLocalData(storeName);
    
    items.forEach(i => {
        const option = document.createElement('option');
        option.value = i.id;
        option.textContent = `[${i.id}] ${i.name}`;
        select.appendChild(option);
    });
}

async function executeProcurementSubmit() {
    const category = document.getElementById('proc-category').value;
    const itemId = document.getElementById('proc-item-id').value;
    const qty = parseFloat(document.getElementById('proc-qty').value);
    const unitCost = parseFloat(document.getElementById('proc-unit-cost').value);
    const supplier = document.getElementById('proc-supplier').value;
    const notes = document.getElementById('proc-notes').value;

    if (!itemId || isNaN(qty) || qty <= 0 || isNaN(unitCost) || unitCost < 0) {
        showToast('Mohon lengkapi item, kuantitas (minimal > 0), dan harga satuan yang valid!', 'error');
        return;
    }

    const txId = 'PO-' + new Date().getTime();
    
    const payload = {
        id: txId,
        date: new Date().toISOString(),
        item_category: category,
        item_id: itemId,
        qty_added: qty,
        unit_cost: unitCost,
        total_cost: qty * unitCost,
        supplier: supplier,
        notes: notes,
        recorded_by: State.currentUser.username
    };

    // Save history
    await queueSyncTask('SAVE_PROCUREMENT', payload);
    await saveLocalData('master_procurementtransactions', payload);
    
    // Update local stock directly so UI reflects immediately
    const storeName = category === 'rawmaterial' ? 'master_rawmaterials' : 'master_packaginginventory';
    const item = await getLocalDataById(storeName, itemId);
    if (item) {
        const stockKey = category === 'rawmaterial' ? 'stock_gram' : 'stock_qty';
        const oldStock = parseFloat(item[stockKey]) || 0;
        item[stockKey] = oldStock + qty;
        
        if (category === 'rawmaterial') {
            const oldCost = parseFloat(item.price_per_gram) || 0;
            const totalOldVal = oldStock * oldCost;
            const totalNewVal = qty * unitCost;
            item.price_per_gram = (totalOldVal + totalNewVal) / item[stockKey];
        }
        await saveLocalData(storeName, item);
    }

    showToast('Pembelian berhasil dicatat dan stok gudang ter-update!', 'success');
    document.getElementById('procurement-modal').classList.add('hidden');
    
    await refreshAllData();
    runBackgroundSync();
}

// ==========================================================================
// 15. COLLECTIVE RESIDUE CONTROLLER
// ==========================================================================

function showCollectiveResidueModal() {
    const modal = document.getElementById('collective-residue-modal');
    if (!modal) return;

    const wsSelect = document.getElementById('col-res-workshop');
    const metalSelect = document.getElementById('col-res-metal');
    const scrapInput = document.getElementById('col-res-scrap');
    const dustInput = document.getElementById('col-res-dust');
    const notesInput = document.getElementById('col-res-notes');
    const scrapDisp = document.getElementById('col-res-scrap-display');
    const dustDisp = document.getElementById('col-res-dust-display');

    if (wsSelect) {
        setSafeHtml(wsSelect, '<option value="">Pilih Workshop...</option>');
        if (State.masterData.workshops) {
            State.masterData.workshops.forEach((ws) => {
                const opt = document.createElement('option');
                opt.value = ws.name || ws.id;
                opt.textContent = ws.name;
                wsSelect.appendChild(opt);
            });
        }
    }

    if (metalSelect) {
        setSafeHtml(metalSelect, '<option value="">Pilih Logam...</option>');
        if (State.masterData.metals) {
            State.masterData.metals.forEach((m) => {
                const opt = document.createElement('option');
                opt.value = m.id;
                opt.textContent = m.name;
                metalSelect.appendChild(opt);
            });
        }
    }

    if (scrapInput) scrapInput.value = '0';
    if (dustInput) dustInput.value = '0';
    if (notesInput) notesInput.value = '';
    if (scrapDisp) scrapDisp.textContent = '0.00 gr';
    if (dustDisp) dustDisp.textContent = '0.00 gr';

    modal.classList.remove('hidden');
}
window.showCollectiveResidueModal = showCollectiveResidueModal;

function calculateCollectiveTotal() {
    const scrap = parseFloat(document.getElementById('col-res-scrap')?.value) || 0;
    const dust = parseFloat(document.getElementById('col-res-dust')?.value) || 0;
    const scrapDisp = document.getElementById('col-res-scrap-display');
    const dustDisp = document.getElementById('col-res-dust-display');
    if (scrapDisp) scrapDisp.textContent = `${scrap.toFixed(3)} gr`;
    if (dustDisp) dustDisp.textContent = `${dust.toFixed(3)} gr`;
}

document.getElementById('col-res-scrap')?.addEventListener('input', calculateCollectiveTotal);
document.getElementById('col-res-dust')?.addEventListener('input', calculateCollectiveTotal);
document.getElementById('btn-modal-collective-close')?.addEventListener('click', () => {
    document.getElementById('collective-residue-modal')?.classList.add('hidden');
});
document.getElementById('btn-cancel-collective')?.addEventListener('click', () => {
    document.getElementById('collective-residue-modal')?.classList.add('hidden');
});

document.getElementById('btn-save-collective')?.addEventListener('click', async () => {
    const ws = document.getElementById('col-res-workshop')?.value;
    const metalId = document.getElementById('col-res-metal')?.value;
    const scrap = parseFloat(document.getElementById('col-res-scrap')?.value) || 0;
    const dust = parseFloat(document.getElementById('col-res-dust')?.value) || 0;
    const notes = document.getElementById('col-res-notes')?.value || '';
    const total = scrap + dust;

    if (!ws || !metalId || total <= 0) {
        showToast('Mohon lengkapi Workshop, Logam, dan Total Residu (> 0)!', 'warning');
        return;
    }

    const resId = 'CR-' + new Date().getTime();
    const payload = {
        id: resId,
        date: new Date().toISOString(),
        workshop_id: ws,
        metal_id: metalId,
        scrap_gram: scrap,
        dust_gram: dust,
        total_gram: total,
        dust_status: dust > 0 ? 'Pending Refining' : 'N/A',
        refined_yield_json: '',
        total_recovered_gram: 0,
        slag_waste_gram: 0,
        recovery_yield_pct: 0,
        refining_cost: 0,
        refined_at: '',
        refined_by: '',
        notes: notes,
        recorded_by: State.currentUser ? State.currentUser.username : 'system'
    };

    // 1. Simpan ke master_collective_residues di IndexedDB
    await saveLocalData('master_collective_residues', payload);
    if (!State.masterData.collective_residues) State.masterData.collective_residues = [];
    State.masterData.collective_residues.push(payload);

    // 2. Tambah stok Scrap/Leburan di master_processedmetals HANYA untuk scrap padat bersih
    if (scrap > 0) {
        const processed = (await getLocalData('master_processedmetals')) || [];
        let pm = processed.find((p) => p.metal_id === metalId && p.type === 'Scrap/Leburan');
        if (pm) {
            pm.stock_gram = (parseFloat(pm.stock_gram) || 0) + scrap;
            await saveLocalData('master_processedmetals', pm);
            await queueSyncTask('UPDATE_PROCESSED_METAL', pm);
        }
    }

    // 3. Queue sync task
    await queueSyncTask('SAVE_COLLECTIVE_RESIDUE', payload);

    document.getElementById('collective-residue-modal')?.classList.add('hidden');
    let msg = `Setoran residu dicatat.`;
    if (scrap > 0) msg += ` ${scrap.toFixed(3)} gr Scrap masuk Gudang Logam Olahan.`;
    if (dust > 0) msg += ` ${dust.toFixed(3)} gr Dust kotor masuk Antrean Pemurnian.`;
    showToast(msg, 'success');

    runBackgroundSync();
    await refreshAllData();
});

// ==========================================================================
// 16. DUST REFINING (PEMURNIAN RESIDU DUST) CONTROLLER
// ==========================================================================

async function showRefiningJobModal(resId = '') {
    const modal = document.getElementById('refining-job-modal');
    if (!modal) return;

    const residues = (await getLocalData('master_collective_residues')) || [];
    let target = null;

    if (resId) {
        target = residues.find((r) => r.id === resId);
    } else {
        target = residues.find((r) => (parseFloat(r.dust_gram) || 0) > 0 && r.dust_status !== 'Refined');
    }

    if (!target) {
        showToast('Tidak ada antrean serbuk dust kotor yang menunggu pemurnian.', 'info');
        return;
    }

    // Populate info
    document.getElementById('refining-residue-id').value = target.id;
    document.getElementById('refining-workshop-display').textContent = target.workshop_id || '-';

    const metals = State.masterData.metals || [];
    const metalMatch = metals.find((m) => m.id === target.metal_id);
    document.getElementById('refining-metal-display').textContent = metalMatch ? metalMatch.name : (target.metal_id || '-');

    document.getElementById('refining-date-display').textContent = formatSimpleDate(target.date);
    const grossDust = parseFloat(target.dust_gram) || 0;
    const grossEl = document.getElementById('refining-gross-dust-display');
    if (grossEl) {
        grossEl.textContent = `${grossDust.toFixed(3)} gr`;
        grossEl.dataset.gross = grossDust;
    }

    document.getElementById('refining-cost').value = '';
    document.getElementById('refining-notes').value = target.notes || '';

    // Clear and build initial rows
    const container = document.getElementById('refining-yield-rows');
    if (container) {
        container.replaceChildren();
        // If already refined, repopulate existing yield, else add 1 blank row
        if (target.refined_yield_json) {
            try {
                const existing = JSON.parse(target.refined_yield_json);
                existing.forEach((item) => addRefiningYieldRow(item.raw_id, item.gram));
            } catch (e) {
                addRefiningYieldRow();
            }
        } else {
            addRefiningYieldRow();
        }
    }

    calculateRefiningSummary();
    modal.classList.remove('hidden');
}
window.showRefiningJobModal = showRefiningJobModal;

function addRefiningYieldRow(defaultRawId = '', defaultGram = '') {
    const container = document.getElementById('refining-yield-rows');
    if (!container) return;

    const row = document.createElement('div');
    row.className = 'refining-yield-row';

    const rawMaterials = State.masterData.rawmaterials || [];
    const selEl = createDomEl('select', {
        className: 'refining-raw-select',
        style: { width: '100%', padding: '7px 10px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--border-color)' }
    });
    const defOpt = createDomEl('option', { text: '-- Pilih Logam Murni --' });
    defOpt.value = '';
    selEl.appendChild(defOpt);
    rawMaterials.forEach((rm) => {
        const opt = createDomEl('option', { text: `[${rm.id}] ${rm.name} (Stok: ${(parseFloat(rm.stock_gram) || 0).toFixed(3)}g)` });
        opt.value = rm.id;
        if (rm.id === defaultRawId) opt.selected = true;
        selEl.appendChild(opt);
    });

    const gramInp = createDomEl('input', {
        className: 'refining-gram-input',
        style: { width: '100%', padding: '7px 10px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--border-color)' }
    });
    gramInp.type = 'number';
    gramInp.step = '0.001';
    gramInp.min = '0';
    gramInp.placeholder = 'Berat Murni (gr)';
    gramInp.value = defaultGram;

    const rmBtn = createDomEl('button', {
        className: 'action-btn-circle trash btn-remove-yield-row',
        style: { width: '30px', height: '30px' },
        children: [createDomEl('i', { className: 'fa-regular fa-trash-can' })]
    });
    rmBtn.type = 'button';
    rmBtn.title = 'Hapus Baris';

    row.replaceChildren(
        createDomEl('div', { children: [selEl] }),
        createDomEl('div', { children: [gramInp] }),
        createDomEl('div', { children: [rmBtn] })
    );

    // Event listeners
    row.querySelector('.refining-raw-select')?.addEventListener('change', calculateRefiningSummary);
    row.querySelector('.refining-gram-input')?.addEventListener('input', calculateRefiningSummary);
    row.querySelector('.btn-remove-yield-row')?.addEventListener('click', () => {
        row.remove();
        calculateRefiningSummary();
    });

    container.appendChild(row);
}

function calculateRefiningSummary() {
    const grossDust = parseFloat(document.getElementById('refining-gross-dust-display')?.dataset.gross) || 0;
    const gramInputs = document.querySelectorAll('#refining-yield-rows .refining-gram-input');

    let totalRecovered = 0;
    gramInputs.forEach((inp) => {
        totalRecovered += parseFloat(inp.value) || 0;
    });

    const slagWaste = grossDust - totalRecovered;
    const recoveryYield = grossDust > 0 ? (totalRecovered / grossDust) * 100 : 0;

    const totEl = document.getElementById('refining-total-recovered');
    const slagEl = document.getElementById('refining-slag-waste');
    const yieldEl = document.getElementById('refining-recovery-yield');
    const btnSave = document.getElementById('btn-save-refining');

    if (totEl) totEl.textContent = `${totalRecovered.toFixed(3)} gr`;
    if (yieldEl) yieldEl.textContent = `${recoveryYield.toFixed(2)}%`;

    if (slagEl) {
        slagEl.textContent = `${slagWaste.toFixed(3)} gr`;
        if (slagWaste < -0.01) {
            slagEl.style.color = 'var(--red)';
            slagEl.textContent = `Error: Hasil murni > debu kotor!`;
            if (btnSave) btnSave.disabled = true;
        } else {
            slagEl.style.color = 'var(--text-muted)';
            if (btnSave) btnSave.disabled = (totalRecovered <= 0);
        }
    }
}

document.getElementById('btn-add-yield-row')?.addEventListener('click', () => addRefiningYieldRow());
document.getElementById('btn-modal-refining-close')?.addEventListener('click', () => {
    document.getElementById('refining-job-modal')?.classList.add('hidden');
});
document.getElementById('btn-cancel-refining')?.addEventListener('click', () => {
    document.getElementById('refining-job-modal')?.classList.add('hidden');
});

document.getElementById('btn-save-refining')?.addEventListener('click', async () => {
    const resId = document.getElementById('refining-residue-id')?.value;
    const grossDust = parseFloat(document.getElementById('refining-gross-dust-display')?.dataset.gross) || 0;
    const cost = parseFloat(document.getElementById('refining-cost')?.value) || 0;
    const refiningNotes = document.getElementById('refining-notes')?.value || '';

    const rows = document.querySelectorAll('#refining-yield-rows .refining-yield-row');
    const yieldList = [];
    let totalRecovered = 0;

    rows.forEach((r) => {
        const rawId = r.querySelector('.refining-raw-select')?.value;
        const gram = parseFloat(r.querySelector('.refining-gram-input')?.value) || 0;
        if (rawId && gram > 0) {
            const rawItem = (State.masterData.rawmaterials || []).find((rm) => rm.id === rawId);
            yieldList.push({
                raw_id: rawId,
                metal_name: rawItem ? rawItem.name : rawId,
                gram: gram
            });
            totalRecovered += gram;
        }
    });

    if (yieldList.length === 0 || totalRecovered <= 0) {
        showToast('Mohon masukkan minimal satu logam murni hasil pemurnian (> 0 gr)!', 'warning');
        return;
    }

    if (totalRecovered > grossDust + 0.01) {
        showToast('Hasil logam murni tidak boleh melebihi berat serbuk kotor awal!', 'error');
        return;
    }

    const residues = (await getLocalData('master_collective_residues')) || [];
    const target = residues.find((r) => r.id === resId);
    if (!target) {
        showToast('Data setoran serbuk kotor tidak ditemukan.', 'error');
        return;
    }

    // 1. Tambah stok pada masing-masing logam murni di master_rawmaterials
    const rawMaterials = (await getLocalData('master_rawmaterials')) || [];
    for (let item of yieldList) {
        const rm = rawMaterials.find((r) => r.id === item.raw_id);
        if (rm) {
            rm.stock_gram = (parseFloat(rm.stock_gram) || 0) + item.gram;
            await saveLocalData('master_rawmaterials', rm);
            await queueSyncTask('UPDATE_RAW_MATERIAL', rm);
        }
    }

    // 2. Update record di master_collective_residues
    const slagWaste = Math.max(0, grossDust - totalRecovered);
    const recoveryYield = grossDust > 0 ? (totalRecovered / grossDust) * 100 : 0;

    target.dust_status = 'Refined';
    target.refined_yield_json = JSON.stringify(yieldList);
    target.total_recovered_gram = totalRecovered;
    target.slag_waste_gram = slagWaste;
    target.recovery_yield_pct = recoveryYield;
    target.refining_cost = cost;
    target.refined_at = new Date().toISOString();
    target.refined_by = State.currentUser ? State.currentUser.username : 'system';
    if (refiningNotes) target.notes = (target.notes ? target.notes + ' | ' : '') + refiningNotes;

    await saveLocalData('master_collective_residues', target);
    await queueSyncTask('UPDATE_COLLECTIVE_RESIDUE', target);
    await queueSyncTask('SAVE_REFINING_BATCH', {
        batch_id: `REF-${resId}`,
        dust_collection_id: resId,
        chemical_cost_idr: cost,
        service_fee_idr: 0,
        outputs: yieldList.map((y) => ({ metal_id: y.raw_id, recovered_gram: y.gram })),
        recorded_by: target.refined_by
    });

    document.getElementById('refining-job-modal')?.classList.add('hidden');
    showToast(`Pemurnian berhasil! ${totalRecovered.toFixed(3)} gr logam murni ditambahkan ke Gudang Bahan Mentah.`, 'success');

    runBackgroundSync();
    await refreshAllData();
});

// Render Antrean & Riwayat Pemurnian Residu Dust
async function renderRefiningJobsTable() {
    const tbody = document.querySelector('#table-admin-refiningjobs tbody');
    if (!tbody) return;

    const residues = (await getLocalData('master_collective_residues')) || [];
    const dustResidues = residues.filter((r) => (parseFloat(r.dust_gram) || 0) > 0);
    const metals = State.masterData.metals || [];

    tbody.replaceChildren();

    if (dustResidues.length === 0) {
        setSafeHtml(tbody, `<tr><td colspan="10" style="text-align: center; color: var(--text-muted); padding: 25px;">Belum ada antrean atau riwayat serbuk dust kotor yang disetorkan.</td></tr>`);
        return;
    }

    dustResidues.forEach((r) => {
        const metalMatch = metals.find((m) => m.id === r.metal_id);
        const metalName = metalMatch ? metalMatch.name : (r.metal_id || '-');
        const grossDust = (parseFloat(r.dust_gram) || 0).toFixed(3);
        const isRefined = r.dust_status === 'Refined';

        let statusBadge = isRefined
            ? `<span class="badge refined"><i class="fa-solid fa-circle-check"></i> Tuntas Dimurnikan</span>`
            : `<span class="badge pending-refining"><i class="fa-solid fa-clock"></i> Pending Refining</span>`;

        let recoveredHtml = '-';
        if (isRefined && r.refined_yield_json) {
            try {
                const yieldArr = JSON.parse(r.refined_yield_json);
                recoveredHtml = yieldArr.map((y) => `<span class="badge" style="font-size: 11px; margin-right: 4px; background: rgba(197, 168, 92, 0.15); color: var(--gold);">${y.metal_name}: ${y.gram.toFixed(3)}g</span>`).join('');
            } catch (e) {
                recoveredHtml = `${(parseFloat(r.total_recovered_gram) || 0).toFixed(3)} gr`;
            }
        }

        const slag = isRefined ? `${(parseFloat(r.slag_waste_gram) || 0).toFixed(3)} gr` : '-';
        const yieldPct = isRefined ? `${(parseFloat(r.recovery_yield_pct) || 0).toFixed(2)}%` : '-';

        let actionBtn = '';
        if (isRefined) {
            actionBtn = `<span style="font-size: 11px; color: var(--green);"><i class="fa-solid fa-check"></i> Masuk Raw Material</span>`;
        } else {
            actionBtn = `
                <button class="premium-btn btn-sm btn-action-refine" data-id="${r.id}" style="padding: 3px 8px; font-size: 11px;">
                    <i class="fa-solid fa-fire-burner"></i> Proses Pemurnian
                </button>
            `;
        }

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${r.id}</strong></td>
            <td>${formatSimpleDate(r.date)}</td>
            <td><strong>${r.workshop_id || '-'}</strong></td>
            <td><span class="badge secondary">${metalName}</span></td>
            <td><strong>${grossDust} gr</strong></td>
            <td>${statusBadge}</td>
            <td>${recoveredHtml}</td>
            <td>${slag}</td>
            <td style="font-weight: 600; color: ${isRefined ? 'var(--gold)' : 'var(--text-muted)'}">${yieldPct}</td>
            <td style="text-align: center;">${actionBtn}</td>
        `);
        tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.btn-action-refine').forEach((btn) => {
        btn.addEventListener('click', () => showRefiningJobModal(btn.dataset.id));
    });
}
window.renderRefiningJobsTable = renderRefiningJobsTable;

// ==========================================================================
// 17. CRAFTSMAN RECONCILIATION CONTROLLER (MODEL A)
// ==========================================================================

// View switcher listeners for SPK List vs Craftsman Reconciliation
document.getElementById('btn-view-spk-list')?.addEventListener('click', () => {
    document.getElementById('btn-view-spk-list')?.classList.add('active');
    document.getElementById('btn-view-reconciliation')?.classList.remove('active');
    document.getElementById('pane-spk-list')?.classList.remove('hidden');
    document.getElementById('pane-craftsman-reconciliation')?.classList.add('hidden');
});

document.getElementById('btn-view-reconciliation')?.addEventListener('click', () => {
    document.getElementById('btn-view-reconciliation')?.classList.add('active');
    document.getElementById('btn-view-spk-list')?.classList.remove('active');
    document.getElementById('pane-craftsman-reconciliation')?.classList.remove('hidden');
    document.getElementById('pane-spk-list')?.classList.add('hidden');
    renderCraftsmanReconciliationTable();
});

async function renderCraftsmanReconciliationTable() {
    const tableBody = document.querySelector('#table-craftsman-reconciliation tbody');
    if (!tableBody) return;

    const prodJobs = (await getLocalData('master_productionjobs')) || [];
    const residues = (await getLocalData('master_collective_residues')) || [];
    const metals = State.masterData.metals || [];

    // Map metal names
    const metalNameMap = {};
    metals.forEach((m) => { metalNameMap[m.id] = m.name; });

    // Ledger aggregation key: `${workshop_id}__${metal_id}`
    const ledger = {};

    prodJobs.forEach((job) => {
        const ws = job.workshop_id || 'Unknown Workshop';
        const m = job.metal_id || 'Unknown Metal';
        const key = `${ws}__${m}`;

        if (!ledger[key]) {
            ledger[key] = {
                workshop: ws,
                metal_id: m,
                initial_debit: 0,
                final_credit: 0,
                scrap_credit: 0,
                dust_gross_info: 0,
                dust_recovered_credit: 0,
                dust_slag_info: 0,
                pending_refining_count: 0,
                job_count: 0
            };
        }

        ledger[key].initial_debit += parseFloat(job.initial_gram) || 0;
        ledger[key].final_credit += parseFloat(job.final_gram) || 0;
        ledger[key].scrap_credit += parseFloat(job.scrap_gram) || 0;
        ledger[key].job_count++;
    });

    // Add collective residues & refining results (Model A)
    residues.forEach((res) => {
        const ws = res.workshop_id || 'Unknown Workshop';
        const m = res.metal_id || 'Unknown Metal';
        const key = `${ws}__${m}`;

        if (!ledger[key]) {
            ledger[key] = {
                workshop: ws,
                metal_id: m,
                initial_debit: 0,
                final_credit: 0,
                scrap_credit: 0,
                dust_gross_info: 0,
                dust_recovered_credit: 0,
                dust_slag_info: 0,
                pending_refining_count: 0,
                job_count: 0
            };
        }

        ledger[key].scrap_credit += parseFloat(res.scrap_gram) || 0;
        const dGross = parseFloat(res.dust_gram) || 0;
        ledger[key].dust_gross_info += dGross;

        if (dGross > 0) {
            if (res.dust_status === 'Refined') {
                ledger[key].dust_recovered_credit += parseFloat(res.total_recovered_gram) || 0;
                ledger[key].dust_slag_info += parseFloat(res.slag_waste_gram) || 0;
            } else {
                ledger[key].pending_refining_count++;
            }
        }
    });

    tableBody.replaceChildren();
    const keys = Object.keys(ledger);

    if (keys.length === 0) {
        setSafeHtml(tableBody, `<tr><td colspan="11" style="text-align: center; color: var(--text-muted); padding: 25px;">Belum ada riwayat pengerjaan logam tukang untuk direkonsiliasi.</td></tr>`);
        return;
    }

    keys.sort().forEach((k) => {
        const rowData = ledger[k];
        const metalLabel = metalNameMap[rowData.metal_id] || rowData.metal_id;
        // Total credit Model A: Cincin Jadi + Scrap Bersih + Logam Murni Hasil Pemurnian
        const totalCredit = rowData.final_credit + rowData.scrap_credit + rowData.dust_recovered_credit;
        const netLoss = rowData.initial_debit - totalCredit;
        const pctLoss = rowData.initial_debit > 0 ? (netLoss / rowData.initial_debit) * 100 : 0;

        let statusBadge = '';
        if (rowData.initial_debit === 0) {
            statusBadge = '<span class="badge info">N/A (Tanpa Modal)</span>';
        } else if (netLoss < 0) {
            statusBadge = `<span class="badge warning" title="Total pengembalian melebihi modal awal lempeng"><i class="fa-solid fa-scale-unbalanced"></i> Surplus (${Math.abs(netLoss).toFixed(3)} gr)</span>`;
        } else if (pctLoss <= 4.0) {
            statusBadge = `<span class="badge success"><i class="fa-solid fa-circle-check"></i> Aman (&le; 4.0%)</span>`;
        } else {
            statusBadge = `<span class="badge danger"><i class="fa-solid fa-triangle-exclamation"></i> Selisih Melebihi Toleransi (${pctLoss.toFixed(2)}%)</span>`;
        }

        if (rowData.pending_refining_count > 0) {
            statusBadge += `<div style="font-size: 10.5px; color: var(--orange); margin-top: 4px;"><i class="fa-solid fa-clock"></i> ${rowData.pending_refining_count} Kantong Dust Pending Pemurnian</div>`;
        }

        const tr = document.createElement('tr');
        setSafeHtml(tr, `
            <td><strong>${rowData.workshop}</strong></td>
            <td><span class="badge secondary">${metalLabel}</span></td>
            <td><strong>${rowData.initial_debit.toFixed(3)} gr</strong></td>
            <td>${rowData.final_credit.toFixed(3)} gr</td>
            <td>${rowData.scrap_credit.toFixed(3)} gr</td>
            <td style="color: var(--text-muted);">${rowData.dust_gross_info.toFixed(3)} gr</td>
            <td style="font-weight: 600; color: var(--green);">${rowData.dust_recovered_credit.toFixed(3)} gr</td>
            <td style="color: var(--text-muted);">${rowData.dust_slag_info.toFixed(3)} gr</td>
            <td style="font-weight: 600; color: ${netLoss > 0 && pctLoss > 4.0 ? 'var(--red)' : 'var(--text-primary)'}">${netLoss.toFixed(3)} gr</td>
            <td style="font-weight: 600; color: ${netLoss > 0 && pctLoss > 4.0 ? 'var(--red)' : 'var(--green)'}">${pctLoss.toFixed(2)}%</td>
            <td>${statusBadge}</td>
        `);
        tableBody.appendChild(tr);
    });
}
window.renderCraftsmanReconciliationTable = renderCraftsmanReconciliationTable;

// ==========================================================================
// 18. SPRINT 1: DUAL-UNIT LEDGER, MAKER-CHECKER & PERIOD LOCK, SHA-256 AUDIT
// ==========================================================================

function createDomEl(tag, opts = {}) {
    const el = document.createElement(tag);
    if (opts.className) el.className = opts.className;
    if (opts.text !== undefined) el.textContent = opts.text;
    if (opts.style) Object.assign(el.style, opts.style);
    if (opts.children) opts.children.forEach((c) => { if (c) el.appendChild(c); });
    return el;
}

function renderEmptyTableRow(tbody, colspan, message) {
    const td = createDomEl('td', {
        text: message,
        style: { textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }
    });
    td.colSpan = colspan;
    tbody.replaceChildren(createDomEl('tr', { children: [td] }));
}

function switchAccountingSubTab(tabName) {
    const map = {
        repairs: { btn: 'btn-acc-tab-repairs', pane: 'pane-acc-repairs' },
        ledger: { btn: 'btn-acc-tab-ledger', pane: 'pane-acc-ledger' },
        periods: { btn: 'btn-acc-tab-periods', pane: 'pane-acc-periods' },
        audit: { btn: 'btn-acc-tab-audit', pane: 'pane-acc-audit' },
        reports: { btn: 'btn-acc-tab-reports', pane: 'pane-acc-reports' }
    };
    Object.keys(map).forEach((k) => {
        const b = document.getElementById(map[k].btn);
        const p = document.getElementById(map[k].pane);
        if (b) b.classList.toggle('active', k === tabName);
        if (p) p.classList.toggle('hidden', k !== tabName);
    });
    if (tabName === 'ledger') renderAccountingLedgerTab();
    if (tabName === 'periods') renderAccountingPeriodsTab();
    if (tabName === 'audit') renderAccountingAuditTab();
    if (tabName === 'reports') renderAccountingReportsTab();
}
window.switchAccountingSubTab = switchAccountingSubTab;

async function renderAccountingReportsTab() {
    const tbody = document.querySelector('#table-acc-trial-balance tbody');
    if (!tbody) return;
    const lines = (await getLocalData('master_journal_lines')) || [];
    const canSeeHpp = hasHppAccess();
    const map = {};
    lines.forEach((ln) => {
        const code = String(ln.account_code || '0-0000').trim();
        if (!map[code]) {
            map[code] = {
                code,
                name: ln.account_name || code,
                debitIdr: 0,
                creditIdr: 0,
                debitGr: 0,
                creditGr: 0
            };
        }
        map[code].debitIdr += parseFloat(ln.debit_idr) || 0;
        map[code].creditIdr += parseFloat(ln.credit_idr) || 0;
        map[code].debitGr += parseFloat(ln.debit_weight_gr) || 0;
        map[code].creditGr += parseFloat(ln.credit_weight_gr) || 0;
    });

    const accounts = Object.values(map).sort((a, b) => a.code.localeCompare(b.code));
    let totalAssets = 0;
    let totalLiabEq = 0;
    let totalRev = 0;
    let totalExp = 0;

    accounts.forEach((a) => {
        const netDr = a.debitIdr - a.creditIdr;
        const netCr = a.creditIdr - a.debitIdr;
        if (a.code.startsWith('1-')) totalAssets += netDr;
        else if (a.code.startsWith('2-') || a.code.startsWith('3-')) totalLiabEq += netCr;
        else if (a.code.startsWith('4-') || a.code.startsWith('7-')) totalRev += netCr;
        else if (a.code.startsWith('5-') || a.code.startsWith('6-')) totalExp += netDr;
    });

    const netProfit = totalRev - totalExp;
    const setKpi = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = canSeeHpp ? formatRupiah(Math.round(val)) : 'Rp •••';
    };
    setKpi('rep-kpi-assets', totalAssets);
    setKpi('rep-kpi-liab', totalLiabEq);
    setKpi('rep-kpi-rev', totalRev);
    setKpi('rep-kpi-net', netProfit);
    const netEl = document.getElementById('rep-kpi-net');
    if (netEl) netEl.style.color = netProfit >= 0 ? 'var(--green)' : 'var(--red)';

    if (accounts.length === 0) {
        renderEmptyTableRow(tbody, 6, 'Belum ada data jurnal untuk menyusun Neraca Saldo.');
        return;
    }

    const frag = document.createDocumentFragment();
    accounts.forEach((a) => {
        const netIdr = a.code.startsWith('1-') || a.code.startsWith('5-') || a.code.startsWith('6-')
            ? a.debitIdr - a.creditIdr
            : a.creditIdr - a.debitIdr;
        const netGr = a.debitGr - a.creditGr;
        frag.appendChild(
            createDomEl('tr', {
                children: [
                    createDomEl('td', { children: [createDomEl('strong', { text: a.code })] }),
                    createDomEl('td', { text: a.name }),
                    createDomEl('td', { text: canSeeHpp ? formatRupiah(Math.round(a.debitIdr)) : 'Rp •••' }),
                    createDomEl('td', { text: canSeeHpp ? formatRupiah(Math.round(a.creditIdr)) : 'Rp •••' }),
                    createDomEl('td', { children: [createDomEl('strong', { text: canSeeHpp ? formatRupiah(Math.round(netIdr)) : 'Rp •••' })] }),
                    createDomEl('td', { text: `${netGr.toFixed(3)} gr` })
                ]
            })
        );
    });
    tbody.replaceChildren(frag);
}
window.renderAccountingReportsTab = renderAccountingReportsTab;

async function renderAccountingLedgerTab() {
    const tbody = document.querySelector('#table-acc-journal-lines tbody');
    if (!tbody) return;

    const headers = (await getLocalData('master_journal_headers')) || [];
    const lines = (await getLocalData('master_journal_lines')) || [];
    const filterEvt = document.getElementById('filter-ledger-event')?.value || 'ALL';

    const hdrMap = {};
    headers.forEach((h) => {
        hdrMap[h.journal_id] = h;
    });

    const filtered = lines.filter((ln) => {
        const h = hdrMap[ln.journal_id];
        if (!h) return filterEvt === 'ALL';
        return filterEvt === 'ALL' || h.event_type === filterEvt;
    });

    if (filtered.length === 0) {
        renderEmptyTableRow(tbody, 8, 'Belum ada baris jurnal tercatat.');
        return;
    }

    const canSeeHpp = hasHppAccess();
    const frag = document.createDocumentFragment();
    filtered.slice().reverse().slice(0, 200).forEach((ln) => {
        const h = hdrMap[ln.journal_id] || {};
        const dateStr = h.date ? new Date(h.date).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-';
        const dIdr = canSeeHpp ? formatRupiah(ln.debit_idr || 0) : 'Rp •••';
        const cIdr = canSeeHpp ? formatRupiah(ln.credit_idr || 0) : 'Rp •••';
        const dGr = (parseFloat(ln.debit_weight_gr) || 0).toFixed(3);
        const cGr = (parseFloat(ln.credit_weight_gr) || 0).toFixed(3);

        const tr = createDomEl('tr', {
            children: [
                createDomEl('td', { children: [createDomEl('strong', { text: ln.journal_id })] }),
                createDomEl('td', {
                    children: [
                        createDomEl('div', { text: dateStr, style: { fontSize: '11.5px' } }),
                        createDomEl('span', { className: 'badge secondary', text: h.event_type || '-', style: { fontSize: '10px' } })
                    ]
                }),
                createDomEl('td', {
                    children: [
                        createDomEl('strong', { text: ln.account_code }),
                        createDomEl('div', { text: ln.account_name || '', style: { fontSize: '11px', color: 'var(--text-muted)' } })
                    ]
                }),
                createDomEl('td', { text: dIdr, style: { textAlign: 'right', color: 'var(--green)' } }),
                createDomEl('td', { text: cIdr, style: { textAlign: 'right', color: 'var(--red)' } }),
                createDomEl('td', { text: `${dGr} gr`, style: { textAlign: 'right', fontWeight: '600' } }),
                createDomEl('td', { text: `${cGr} gr`, style: { textAlign: 'right', fontWeight: '600' } }),
                createDomEl('td', { text: ln.memo || h.description || '-', style: { fontSize: '11.5px' } })
            ]
        });
        frag.appendChild(tr);
    });
    tbody.replaceChildren(frag);
}
window.renderAccountingLedgerTab = renderAccountingLedgerTab;

async function renderAccountingPeriodsTab() {
    const tbody = document.querySelector('#table-acc-periods tbody');
    if (!tbody) return;

    const monthInput = document.getElementById('period-lock-month-input');
    if (monthInput && !monthInput.value) {
        const now = new Date();
        monthInput.value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }

    const records = (await getLocalData('master_approval_periods')) || [];
    if (records.length === 0) {
        renderEmptyTableRow(tbody, 7, 'Belum ada catatan periode atau antrean approval.');
        return;
    }

    const frag = document.createDocumentFragment();
    records.slice().reverse().forEach((rec) => {
        let badgeClass = 'badge warning';
        let badgeText = rec.status || 'PENDING';
        if (rec.status === 'LOCKED_CLOSED') badgeClass = 'badge danger';
        else if (rec.status === 'OPEN' || rec.status === 'APPROVED') badgeClass = 'badge success';
        else if (rec.status === 'REJECTED') badgeClass = 'badge secondary';

        const actionCell = createDomEl('td', { style: { textAlign: 'center' } });
        if (rec.record_type === 'MAKER_CHECKER' && rec.status === 'PENDING' && isAdminOrOwner()) {
            const btnOk = createDomEl('button', {
                className: 'premium-btn btn-sm',
                text: 'Setujui',
                style: { padding: '3px 8px', fontSize: '11px', marginRight: '4px' }
            });
            btnOk.addEventListener('click', () => handleResolveApproval(rec.id, 'APPROVED'));
            const btnNo = createDomEl('button', {
                className: 'premium-btn btn-sm btn-sec',
                text: 'Tolak',
                style: { padding: '3px 8px', fontSize: '11px' }
            });
            btnNo.addEventListener('click', () => handleResolveApproval(rec.id, 'REJECTED'));
            actionCell.appendChild(btnOk);
            actionCell.appendChild(btnNo);
        } else {
            actionCell.appendChild(createDomEl('span', { text: '-', style: { color: 'var(--text-muted)', fontSize: '11px' } }));
        }

        const tr = createDomEl('tr', {
            children: [
                createDomEl('td', { children: [createDomEl('strong', { text: rec.id })] }),
                createDomEl('td', { text: rec.record_type || '-' }),
                createDomEl('td', { children: [createDomEl('strong', { text: rec.period_code || '-' })] }),
                createDomEl('td', { text: `${rec.target_table || '-'} (${rec.target_id || '-'})` }),
                createDomEl('td', {
                    style: { fontSize: '11.5px' },
                    children: [
                        createDomEl('div', { text: `Req: ${rec.requested_by || '-'}` }),
                        createDomEl('div', { text: `App: ${rec.approved_by || '-'}` })
                    ]
                }),
                createDomEl('td', { children: [createDomEl('span', { className: badgeClass, text: badgeText })] }),
                actionCell
            ]
        });
        frag.appendChild(tr);
    });
    tbody.replaceChildren(frag);
}

async function handleTogglePeriodLock(targetStatus) {
    if (!hasHppAccess()) {
        showToast('Akses ditolak. Hanya Finance / Owner yang dapat mengunci periode.', 'error');
        return;
    }
    const periodCode = document.getElementById('period-lock-month-input')?.value;
    if (!periodCode) {
        showToast('Pilih bulan periode terlebih dahulu.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const rec = {
        id: 'PER-' + periodCode,
        record_type: 'PERIOD_LOCK',
        period_code: periodCode,
        status: targetStatus,
        target_table: 'JournalHeaders',
        target_id: periodCode,
        action_type: 'PERIOD_CLOSING',
        requested_by: actor,
        approved_by: actor,
        resolved_at: new Date().toISOString()
    };
    await saveLocalData('master_approval_periods', rec);
    await queueSyncTask('TOGGLE_PERIOD_LOCK', { period_code: periodCode, status: targetStatus, actor });
    showToast(`Periode ${periodCode} diubah menjadi ${targetStatus}.`, 'success');
    await renderAccountingPeriodsTab();
    runBackgroundSync();
}
window.handleTogglePeriodLock = handleTogglePeriodLock;

async function handleResolveApproval(id, status) {
    const records = (await getLocalData('master_approval_periods')) || [];
    const target = records.find((r) => r.id === id);
    if (!target) return;

    const actor = State.currentUser ? State.currentUser.username : 'admin';
    if (target.requested_by === actor) {
        showToast('Pelanggaran Maker-Checker: Pembuat tidak boleh menyetujui permintaannya sendiri!', 'error');
        return;
    }
    target.status = status;
    target.approved_by = actor;
    target.resolved_at = new Date().toISOString();
    await saveLocalData('master_approval_periods', target);
    await queueSyncTask('RESOLVE_APPROVAL_REQUEST', { id, status, approved_by: actor });
    showToast(`Permintaan ${id} -> ${status}`, 'success');
    await renderAccountingPeriodsTab();
    runBackgroundSync();
}
window.handleResolveApproval = handleResolveApproval;

async function renderAccountingAuditTab() {
    const tbody = document.querySelector('#table-acc-audit-logs tbody');
    const badgeEl = document.getElementById('audit-chain-integrity-badge');
    if (!tbody) return;

    const logs = (await getLocalData('master_audit_logs')) || [];
    if (logs.length === 0) {
        renderEmptyTableRow(tbody, 7, 'Belum ada jejak audit tercatat.');
        return;
    }

    // Verify hash chain continuity (prev_row_hash === previous row_hash)
    let chainValid = true;
    for (let i = 1; i < logs.length; i++) {
        if (logs[i].prev_row_hash && logs[i - 1].row_hash && logs[i].prev_row_hash !== logs[i - 1].row_hash) {
            chainValid = false;
            break;
        }
    }
    if (badgeEl) {
        badgeEl.className = chainValid ? 'badge success' : 'badge danger';
        const icon = createDomEl('i', { className: chainValid ? 'fa-solid fa-link' : 'fa-solid fa-triangle-exclamation' });
        const label = document.createTextNode(chainValid ? ' Rantai Hash Terverifikasi' : ' Peringatan: Putus Rantai Hash!');
        badgeEl.replaceChildren(icon, label);
    }

    const frag = document.createDocumentFragment();
    logs.slice().reverse().slice(0, 150).forEach((lg) => {
        const tsStr = lg.timestamp ? new Date(lg.timestamp).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'medium' }) : '-';
        const hashShort = lg.row_hash ? String(lg.row_hash).substring(0, 14) + '...' : '-';
        const tr = createDomEl('tr', {
            children: [
                createDomEl('td', { children: [createDomEl('strong', { text: lg.log_id })] }),
                createDomEl('td', { text: tsStr, style: { fontSize: '11.5px' } }),
                createDomEl('td', {
                    children: [
                        createDomEl('strong', { text: lg.actor_username || '-' }),
                        createDomEl('span', { text: ` (${lg.actor_role || '-'})`, style: { fontSize: '10.5px', color: 'var(--text-muted)' } })
                    ]
                }),
                createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: lg.action || '-', style: { fontSize: '10.5px' } })] }),
                createDomEl('td', { text: `${lg.target_table || '-'}: ${lg.target_id || '-'}`, style: { fontSize: '11.5px' } }),
                createDomEl('td', { text: lg.summary || '-', style: { fontSize: '11.5px' } }),
                createDomEl('td', { children: [createDomEl('code', { text: hashShort, style: { fontSize: '11px' } })] })
            ]
        });
        frag.appendChild(tr);
    });
    tbody.replaceChildren(frag);
}
window.renderAccountingAuditTab = renderAccountingAuditTab;

// ==========================================================================
// 19. SPRINT 2: HULU, BRANKAS PUSAT, BATU PERMATA & HANDMADE PREP (DOM SAFE)
// ==========================================================================

async function renderSprint2VaultTables() {
    const canSeeHpp = hasHppAccess();

    // 1. Vault Inventory Lots
    const vaultBody = document.querySelector('#table-vault-lots tbody');
    if (vaultBody) {
        const lots = (await getLocalData('vault_inventory_lots')) || [];
        if (lots.length === 0) {
            renderEmptyTableRow(vaultBody, 7, 'Belum ada lot brankas tercatat.');
        } else {
            const frag = document.createDocumentFragment();
            lots.slice().reverse().forEach((lot) => {
                const hppText = canSeeHpp ? formatRupiah(lot.hpp_per_gram || 0) : 'Rp •••';
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: lot.lot_id })] }),
                        createDomEl('td', { text: lot.metal_or_gem_id || '-' }),
                        createDomEl('td', { text: lot.item_kind || '-' }),
                        createDomEl('td', { text: `${((parseFloat(lot.purity_ratio) || 0) * 100).toFixed(1)}%` }),
                        createDomEl('td', { children: [createDomEl('strong', { text: `${(parseFloat(lot.remaining_weight_gr) || 0).toFixed(3)} gr` })] }),
                        createDomEl('td', { text: hppText }),
                        createDomEl('td', { children: [createDomEl('span', { className: lot.status === 'ACTIVE' ? 'badge success' : 'badge secondary', text: lot.status || 'ACTIVE' })] })
                    ]
                });
                frag.appendChild(tr);
            });
            vaultBody.replaceChildren(frag);
        }
    }

    // 2. Master Gemstones
    const gemBody = document.querySelector('#table-master-gemstones tbody');
    if (gemBody) {
        const gems = (await getLocalData('master_gemstones')) || [];
        if (gems.length === 0) {
            renderEmptyTableRow(gemBody, 7, 'Belum ada data batu permata.');
        } else {
            const frag = document.createDocumentFragment();
            gems.forEach((g) => {
                const hppText = canSeeHpp ? formatRupiah(g.hpp_per_carat || 0) : 'Rp •••';
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: g.id })] }),
                        createDomEl('td', { text: g.name || '-' }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: g.gem_type || '-' })] }),
                        createDomEl('td', { text: `${g.shape || '-'} (${g.size_mm || '-'} mm)` }),
                        createDomEl('td', { children: [createDomEl('strong', { text: `${(parseFloat(g.stock_carat) || 0).toFixed(3)} ct` })] }),
                        createDomEl('td', { text: `${g.stock_pcs || 0} pcs` }),
                        createDomEl('td', { text: hppText })
                    ]
                });
                frag.appendChild(tr);
            });
            gemBody.replaceChildren(frag);
        }
    }

    // 3. Handmade Prep Batches (1-2111)
    const hpBody = document.querySelector('#table-handmade-prep tbody');
    if (hpBody) {
        const batches = (await getLocalData('handmade_prep_batches')) || [];
        if (batches.length === 0) {
            renderEmptyTableRow(hpBody, 8, 'Belum ada batch giling handmade.');
        } else {
            const metals = State.masterData.metals || [];
            const frag = document.createDocumentFragment();
            batches.slice().reverse().forEach((b) => {
                const m = metals.find((x) => x.id === b.metal_id);
                const dateStr = b.date ? new Date(b.date).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-';
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: b.batch_id })] }),
                        createDomEl('td', { text: dateStr }),
                        createDomEl('td', { text: m ? m.name : b.metal_id }),
                        createDomEl('td', { text: `${(parseFloat(b.input_gram) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { children: [createDomEl('strong', { text: `${(parseFloat(b.plate_wire_output_gram) || 0).toFixed(3)} gr`, style: { color: 'var(--green)' } })] }),
                        createDomEl('td', { text: `${(parseFloat(b.scrap_gram) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: `${(parseFloat(b.loss_gram) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: b.recorded_by || '-' })
                    ]
                });
                frag.appendChild(tr);
            });
            hpBody.replaceChildren(frag);
        }
    }

    if (typeof renderPendingVaultApprovals === 'function') {
        await renderPendingVaultApprovals();
    }
}
window.renderSprint2VaultTables = renderSprint2VaultTables;

async function showVaultMutationModal() {
    const sel = document.getElementById('vm-item-id');
    if (sel) {
        const raws = State.masterData.rawmaterials || [];
        const frag = document.createDocumentFragment();
        raws.forEach((r) => {
            const opt = createDomEl('option', { text: `[${r.id}] ${r.name}` });
            opt.value = r.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    const lotDl = document.getElementById('dl-active-vault-lots');
    const lots = (await getLocalData('vault_inventory_lots')) || [];
    if (lotDl) {
        const dlFrag = document.createDocumentFragment();
        lots.filter((l) => l.status === 'ACTIVE' && (parseFloat(l.remaining_weight_gr) || 0) > 0).forEach((l) => {
            const opt = createDomEl('option', { text: `${l.metal_or_gem_id} | Sisa ${(parseFloat(l.remaining_weight_gr) || 0).toFixed(3)}gr` });
            opt.value = l.lot_id;
            dlFrag.appendChild(opt);
        });
        lotDl.replaceChildren(dlFrag);
    }
    const lotInput = document.getElementById('vm-lot-id');
    if (lotInput && !lotInput.dataset.boundAutoFill) {
        lotInput.dataset.boundAutoFill = '1';
        lotInput.addEventListener('change', async () => {
            const allLots = (await getLocalData('vault_inventory_lots')) || [];
            const match = allLots.find((x) => x.lot_id === lotInput.value.trim());
            if (match) {
                const itemSel = document.getElementById('vm-item-id');
                if (itemSel && match.metal_or_gem_id) itemSel.value = match.metal_or_gem_id;
                const hppInp = document.getElementById('vm-hpp');
                if (hppInp && match.hpp_per_gram) hppInp.value = match.hpp_per_gram;
            }
        });
    }
    document.getElementById('vm-lot-id').value = '';
    document.getElementById('vm-weight').value = '';
    document.getElementById('vm-hpp').value = '';
    document.getElementById('vm-purpose').value = '';
    document.getElementById('vault-mutation-modal')?.classList.remove('hidden');
}
window.showVaultMutationModal = showVaultMutationModal;

async function submitVaultMutation() {
    const direction = document.getElementById('vm-direction')?.value || 'IN';
    const lotIdInput = document.getElementById('vm-lot-id')?.value.trim();
    const itemId = document.getElementById('vm-item-id')?.value || '';
    const weight = parseFloat(document.getElementById('vm-weight')?.value) || 0;
    const hpp = parseFloat(document.getElementById('vm-hpp')?.value) || 0;
    const purpose = document.getElementById('vm-purpose')?.value.trim() || '';
    const reqApproval = Boolean(document.getElementById('vm-requires-approval')?.checked);

    if (weight <= 0) {
        showToast('Berat mutasi brankas harus > 0 gram.', 'warning');
        return;
    }

    const lotId = lotIdInput || `LOT-${Date.now()}`;
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        mutation_id: `VMUT-${Date.now()}`,
        lot_id: lotId,
        direction,
        metal_or_gem_id: itemId,
        item_kind: 'METAL_PURE',
        purity_ratio: 0.999,
        weight_gr: Math.round(weight * 1000) / 1000,
        hpp_per_gram: Math.round(hpp),
        purpose,
        requires_approval: reqApproval,
        requested_by: actor,
        date: new Date().toISOString()
    };

    const lots = (await getLocalData('vault_inventory_lots')) || [];
    const existing = lots.find((l) => l.lot_id === lotId);
    if (direction === 'IN') {
        if (existing) {
            existing.remaining_weight_gr = Math.round(((parseFloat(existing.remaining_weight_gr) || 0) + payload.weight_gr) * 1000) / 1000;
            await saveLocalData('vault_inventory_lots', existing);
        } else {
            await saveLocalData('vault_inventory_lots', {
                lot_id: lotId,
                metal_or_gem_id: itemId,
                item_kind: 'METAL_PURE',
                purity_ratio: 0.999,
                initial_weight_gr: payload.weight_gr,
                remaining_weight_gr: payload.weight_gr,
                hpp_per_gram: payload.hpp_per_gram,
                location: 'BRANKAS_PUSAT',
                status: 'ACTIVE',
                created_at: payload.date
            });
        }
    } else if (existing) {
        existing.remaining_weight_gr = Math.max(0, Math.round(((parseFloat(existing.remaining_weight_gr) || 0) - payload.weight_gr) * 1000) / 1000);
        if (existing.remaining_weight_gr <= 0) existing.status = 'DEPLETED';
        await saveLocalData('vault_inventory_lots', existing);
    }

    await saveLocalData('vault_ledger_mutations', payload);
    await queueSyncTask('SAVE_VAULT_MUTATION', payload);
    if (direction === 'OUT') {
        const appr = {
            id: `APPR-${payload.mutation_id}`,
            record_type: 'MAKER_CHECKER',
            period_code: new Date().toISOString().slice(0, 7),
            target_table: 'VaultLedgerMutations',
            target_id: `${payload.mutation_id} (${payload.weight_gr.toFixed(3)} gr)`,
            requested_by: payload.recorded_by || 'staff',
            approved_by: '',
            status: 'PENDING'
        };
        await saveLocalData('master_approval_periods', appr);
        await queueSyncTask('CREATE_APPROVAL_REQUEST', appr);
    }
    document.getElementById('vault-mutation-modal')?.classList.add('hidden');
    showToast(`Mutasi brankas ${direction} ${payload.weight_gr.toFixed(3)} gr dicatat.`, 'success');
    await renderSprint2VaultTables();
    runBackgroundSync();
}
window.submitVaultMutation = submitVaultMutation;

function showHandmadePrepModal() {
    const sel = document.getElementById('hp-metal-id');
    if (sel) {
        const metals = State.masterData.metals || [];
        const frag = document.createDocumentFragment();
        metals.forEach((m) => {
            frag.appendChild(createDomEl('option', { text: `${m.name} (${m.id})` })).value = m.id;
        });
        sel.replaceChildren(frag);
    }
    document.getElementById('hp-input-gram').value = '';
    document.getElementById('hp-output-gram').value = '';
    document.getElementById('hp-scrap-gram').value = '0';
    document.getElementById('handmade-prep-modal')?.classList.remove('hidden');
}
window.showHandmadePrepModal = showHandmadePrepModal;

async function submitHandmadePrep() {
    const metalId = document.getElementById('hp-metal-id')?.value || '';
    const inputGr = parseFloat(document.getElementById('hp-input-gram')?.value) || 0;
    const outputGr = parseFloat(document.getElementById('hp-output-gram')?.value) || 0;
    const scrapGr = parseFloat(document.getElementById('hp-scrap-gram')?.value) || 0;

    if (!metalId || inputGr <= 0 || outputGr <= 0) {
        showToast('Mohon isi logam dan berat masuk/keluar (> 0 gr).', 'warning');
        return;
    }
    if (outputGr + scrapGr > inputGr + 0.001) {
        showToast('Output plat/kawat + scrap melebihi berat masuk!', 'error');
        return;
    }

    const lossGr = Math.round(Math.max(0, inputGr - outputGr - scrapGr) * 1000) / 1000;
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        batch_id: `HMP-${Date.now()}`,
        date: new Date().toISOString(),
        metal_id: metalId,
        input_gram: Math.round(inputGr * 1000) / 1000,
        plate_wire_output_gram: Math.round(outputGr * 1000) / 1000,
        scrap_gram: Math.round(scrapGr * 1000) / 1000,
        loss_gram: lossGr,
        prep_type: 'ROLLING_DRAWING',
        coa_account_code: '1-2111',
        recorded_by: actor
    };

    await saveLocalData('handmade_prep_batches', payload);
    await queueSyncTask('SAVE_HANDMADE_PREP', payload);
    document.getElementById('handmade-prep-modal')?.classList.add('hidden');
    showToast(`Giling plat/kawat ${payload.plate_wire_output_gram.toFixed(3)} gr dicatat (Akun 1-2111).`, 'success');
    await renderSprint2VaultTables();
    runBackgroundSync();
}
window.submitHandmadePrep = submitHandmadePrep;

// ==========================================================================
// 20. SPRINT 3: PRODUKSI ENTERPRISE, CASTING TREES & QA/QC (DOM SAFE)
// ==========================================================================

function getMaxShrinkageTolerancePct(processType = 'REPAIR', metalId = 'ALL') {
    const rules = State.masterData.master_shrinkage_rules || [];
    const match =
        rules.find((r) => r.is_active !== false && r.process_type === processType && r.metal_id === metalId) ||
        rules.find((r) => r.is_active !== false && r.process_type === processType && r.metal_id === 'ALL');
    return match ? (parseFloat(match.max_loss_pct) || 4.0) : 4.0;
}
window.getMaxShrinkageTolerancePct = getMaxShrinkageTolerancePct;

async function renderSprint3ProductionTables() {
    const metals = State.masterData.metals || [];

    // 0. Work Orders Table (PO Handmade, PO Casting, PO B2B, Restock Ready Stock)
    const woBody = document.querySelector('#table-work-orders tbody');
    if (woBody) {
        const wos = (await getLocalData('work_orders')) || [];
        if (wos.length === 0) {
            renderEmptyTableRow(woBody, 7, 'Belum ada Work Order baru tercatat.');
        } else {
            const frag = document.createDocumentFragment();
            wos.slice().reverse().forEach((w) => {
                const m = metals.find((x) => x.id === w.metal_id);
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: w.wo_id })] }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: w.order_type || '-' })] }),
                        createDomEl('td', { text: w.source_order_id || '-' }),
                        createDomEl('td', { children: [createDomEl('span', { className: w.production_path === 'HANDMADE' ? 'badge warning' : 'badge info', text: w.production_path || 'CASTING' })] }),
                        createDomEl('td', { text: `${m ? m.name : w.metal_id || '-'} (Sz ${w.ring_size || '-'})` }),
                        createDomEl('td', { text: `${(parseFloat(w.target_weight_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge success', text: w.status || 'OPEN' })] })
                    ]
                });
                frag.appendChild(tr);
            });
            woBody.replaceChildren(frag);
        }
    }

    // 1. Casting Trees
    const treeBody = document.querySelector('#table-casting-trees tbody');
    if (treeBody) {
        const trees = (await getLocalData('casting_trees')) || [];
        if (trees.length === 0) {
            renderEmptyTableRow(treeBody, 8, 'Belum ada pohon cor tercatat.');
        } else {
            const frag = document.createDocumentFragment();
            trees.slice().reverse().forEach((t) => {
                const m = metals.find((x) => x.id === t.metal_id);
                const dateStr = t.date ? new Date(t.date).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-';
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: t.tree_id })] }),
                        createDomEl('td', { text: dateStr }),
                        createDomEl('td', { text: m ? m.name : t.metal_id || '-' }),
                        createDomEl('td', { text: `${(parseFloat(t.wax_weight_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { children: [createDomEl('strong', { text: `${(parseFloat(t.metal_poured_gr) || 0).toFixed(3)} gr` })] }),
                        createDomEl('td', { text: `${(parseFloat(t.sprue_recovered_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: `${(parseFloat(t.loss_gr) || 0).toFixed(3)} gr`, style: { color: 'var(--red)' } }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge success', text: t.status || 'CASTED' })] })
                    ]
                });
                frag.appendChild(tr);
            });
            treeBody.replaceChildren(frag);
        }
    }

    // 2. QA/QC Inspections
    const qcBody = document.querySelector('#table-qa-qc-inspections tbody');
    if (qcBody) {
        const insps = (await getLocalData('qa_qc_inspections')) || [];
        if (insps.length === 0) {
            renderEmptyTableRow(qcBody, 7, 'Belum ada log inspeksi QA/QC.');
        } else {
            const frag = document.createDocumentFragment();
            insps.slice().reverse().forEach((q) => {
                let badgeClass = 'badge success';
                if (q.result === 'FAIL_MICRO') badgeClass = 'badge warning';
                else if (q.result === 'FAIL_MACRO') badgeClass = 'badge danger';
                const actCell = createDomEl('td', { style: { textAlign: 'center' } });
                if (q.result === 'PASSED' && q.wo_id) {
                    const btnSku = createDomEl('button', {
                        className: 'premium-btn btn-sm',
                        text: '+ Ready SKU',
                        style: { padding: '3px 8px', fontSize: '11px' }
                    });
                    btnSku.addEventListener('click', () => registerSkuFromQa(q.wo_id));
                    actCell.appendChild(btnSku);
                } else {
                    actCell.appendChild(createDomEl('span', { text: '-', style: { color: 'var(--text-muted)', fontSize: '11px' } }));
                }
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: q.inspection_id })] }),
                        createDomEl('td', { children: [createDomEl('strong', { text: q.wo_id || '-' })] }),
                        createDomEl('td', { text: q.stage || '-' }),
                        createDomEl('td', { children: [createDomEl('span', { className: badgeClass, text: q.result || 'PASSED' })] }),
                        createDomEl('td', { text: q.rework_wo_id || '-' }),
                        createDomEl('td', { text: q.notes || '-' }),
                        createDomEl('td', { text: q.inspected_by || '-' }),
                        actCell
                    ]
                });
                frag.appendChild(tr);
            });
            qcBody.replaceChildren(frag);
        }
    }

    // 2B. Spk Routing Logs
    const rtBody = document.querySelector('#table-spk-routing tbody');
    if (rtBody) {
        const routes = (await getLocalData('spk_routing_logs')) || [];
        if (routes.length === 0) {
            renderEmptyTableRow(rtBody, 8, 'Belum ada log perpindahan stasiun.');
        } else {
            const frag = document.createDocumentFragment();
            routes.slice().reverse().forEach((r) => {
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: r.route_id })] }),
                        createDomEl('td', { children: [createDomEl('strong', { text: r.wo_id || '-' })] }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: r.station_name || '-' })] }),
                        createDomEl('td', { text: r.craftsman_id || '-' }),
                        createDomEl('td', { text: `${(parseFloat(r.weight_in_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: `${(parseFloat(r.weight_out_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: `${(parseFloat(r.scrap_returned_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { children: [createDomEl('span', { className: r.is_rework ? 'badge warning' : 'badge success', text: r.is_rework ? 'REWORK' : 'NORMAL' })] })
                    ]
                });
                frag.appendChild(tr);
            });
            rtBody.replaceChildren(frag);
        }
    }

    // 2C. Spk Stone Usages
    const stnBody = document.querySelector('#table-spk-stones tbody');
    if (stnBody) {
        const usages = (await getLocalData('spk_stone_usages')) || [];
        if (usages.length === 0) {
            renderEmptyTableRow(stnBody, 7, 'Belum ada catatan pemakaian batu permata.');
        } else {
            const gems = State.masterData.master_gemstones || [];
            const frag = document.createDocumentFragment();
            usages.slice().reverse().forEach((u) => {
                const g = gems.find((x) => x.id === u.gemstone_id);
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: u.usage_id })] }),
                        createDomEl('td', { children: [createDomEl('strong', { text: u.wo_id || '-' })] }),
                        createDomEl('td', { text: g ? g.name : u.gemstone_id || '-' }),
                        createDomEl('td', { text: `${u.qty_issued || 0} pcs / ${(parseFloat(u.carat_issued) || 0).toFixed(3)} ct` }),
                        createDomEl('td', { text: `${u.qty_set || 0} pcs`, style: { color: 'var(--green)', fontWeight: '600' } }),
                        createDomEl('td', { text: `${u.qty_broken || 0} pcs`, style: { color: (u.qty_broken || 0) > 0 ? 'var(--red)' : 'var(--text-muted)' } }),
                        createDomEl('td', { text: u.notes || '-' })
                    ]
                });
                frag.appendChild(tr);
            });
            stnBody.replaceChildren(frag);
        }
    }

    // 3. Master Shrinkage Rules
    const shrBody = document.querySelector('#table-shrinkage-rules tbody');
    if (shrBody) {
        const rules = (await getLocalData('master_shrinkage_rules')) || [];
        if (rules.length === 0) {
            renderEmptyTableRow(shrBody, 6, 'Menggunakan aturan susut default 4.0%.');
        } else {
            const frag = document.createDocumentFragment();
            rules.forEach((r) => {
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: r.rule_id })] }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: r.process_type || '-' })] }),
                        createDomEl('td', { text: r.metal_id || 'ALL' }),
                        createDomEl('td', { children: [createDomEl('strong', { text: `${(parseFloat(r.max_loss_pct) || 4.0).toFixed(2)}%` })] }),
                        createDomEl('td', { text: `${(parseFloat(r.scale_calibration_tol_gr) || 0.02).toFixed(3)} gr` }),
                        createDomEl('td', { children: [createDomEl('span', { className: r.is_active !== false ? 'badge success' : 'badge secondary', text: r.is_active !== false ? 'AKTIF' : 'NONAKTIF' })] })
                    ]
                });
                frag.appendChild(tr);
            });
            shrBody.replaceChildren(frag);
        }
    }

    if (typeof renderShrinkageAuditsTable === 'function') {
        await renderShrinkageAuditsTable();
    }
}
window.renderSprint3ProductionTables = renderSprint3ProductionTables;

async function populateActiveWoDatalist() {
    const dl = document.getElementById('dl-active-wo-list');
    if (!dl) return;
    const txs = (await getLocalData('repair_transactions')) || [];
    const wos = (await getLocalData('work_orders')) || [];
    const frag = document.createDocumentFragment();
    txs.slice(-100).reverse().forEach((t) => {
        const opt = createDomEl('option', { text: `${t.customer_name || '-'} (${t.production_status || t.status || 'Aktif'})` });
        opt.value = t.repair_number;
        frag.appendChild(opt);
    });
    wos.slice(-50).reverse().forEach((w) => {
        const opt = createDomEl('option', { text: `WO: ${w.model_id || '-'} (${w.status || 'OPEN'})` });
        opt.value = w.wo_id;
        frag.appendChild(opt);
    });
    dl.replaceChildren(frag);
}

async function showCastingTreeModal() {
    const sel = document.getElementById('ct-metal-id');
    if (sel) {
        const metals = State.masterData.metals || [];
        const frag = document.createDocumentFragment();
        metals.forEach((m) => {
            const opt = createDomEl('option', { text: `${m.name} (${m.id})` });
            opt.value = m.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    const chkBox = document.getElementById('ct-wo-checklist');
    if (chkBox) {
        const txs = (await getLocalData('repair_transactions')) || [];
        const wos = (await getLocalData('work_orders')) || [];
        const queuedWos = wos.filter((w) => ['QUEUED', 'OPEN'].includes(w.status || 'QUEUED') && (w.production_path || 'CASTING') === 'CASTING');
        const activeList = txs.filter((t) => String(t.production_status) !== 'Completed').slice(-30).reverse();
        if (queuedWos.length === 0 && activeList.length === 0) {
            chkBox.replaceChildren(createDomEl('div', { text: 'Tidak ada SPK aktif.', style: { color: 'var(--text-muted)' } }));
        } else {
            const frag = document.createDocumentFragment();
            queuedWos.forEach((w) => {
                const wKey = w.spk_id || w.wo_id;
                const cb = createDomEl('input', { className: 'ct-wo-cb' });
                cb.type = 'checkbox';
                cb.value = wKey;
                cb.style.width = 'auto';
                cb.style.marginRight = '6px';
                const lbl = createDomEl('label', {
                    style: { display: 'flex', alignItems: 'center', marginBottom: '4px', fontWeight: '600', cursor: 'pointer', color: 'var(--primary-color)' },
                    children: [cb, document.createTextNode(`[SPK ${w.order_type || 'PO'}] ${wKey} — ${w.model_code || w.model_id || '-'} (${w.target_weight_gr || 0} gr)`)]
                });
                frag.appendChild(lbl);
            });
            activeList.forEach((t) => {
                const cb = createDomEl('input', { className: 'ct-wo-cb' });
                cb.type = 'checkbox';
                cb.value = t.repair_number;
                cb.style.width = 'auto';
                cb.style.marginRight = '6px';
                const lbl = createDomEl('label', {
                    style: { display: 'flex', alignItems: 'center', marginBottom: '4px', fontWeight: 'normal', cursor: 'pointer' },
                    children: [cb, document.createTextNode(`[Repair] ${t.repair_number} — ${t.customer_name || '-'}`)]
                });
                frag.appendChild(lbl);
            });
            chkBox.replaceChildren(frag);
        }
    }
    document.getElementById('ct-wax-gram').value = '';
    document.getElementById('ct-poured-gram').value = '';
    document.getElementById('ct-sprue-gram').value = '0';
    document.getElementById('casting-tree-modal')?.classList.remove('hidden');
}
window.showCastingTreeModal = showCastingTreeModal;

async function submitCastingTree() {
    const metalId = document.getElementById('ct-metal-id')?.value || '';
    const waxGr = parseFloat(document.getElementById('ct-wax-gram')?.value) || 0;
    const pouredGr = parseFloat(document.getElementById('ct-poured-gram')?.value) || 0;
    const sprueGr = parseFloat(document.getElementById('ct-sprue-gram')?.value) || 0;

    if (!metalId || pouredGr <= 0) {
        showToast('Mohon pilih logam dan isi berat logam dituang (> 0 gr).', 'warning');
        return;
    }

    const selectedItems = Array.from(document.querySelectorAll('.ct-wo-cb:checked')).map((cb) => ({
        wo_id: cb.value,
        allocated_weight_gr: 0,
        cut_weight_gr: 0,
        status: 'CASTED'
    }));

    const lossGr = Math.round(Math.max(0, pouredGr - sprueGr) * 1000) / 1000;
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        tree_id: `TREE-${Date.now()}`,
        date: new Date().toISOString(),
        metal_id: metalId,
        wax_weight_gr: Math.round(waxGr * 1000) / 1000,
        metal_poured_gr: Math.round(pouredGr * 1000) / 1000,
        sprue_recovered_gr: Math.round(sprueGr * 1000) / 1000,
        loss_gr: lossGr,
        status: 'CASTED',
        recorded_by: actor,
        items: selectedItems
    };

    await saveLocalData('casting_trees', payload);
    if (selectedItems.length > 0) {
        const wos = (await getLocalData('work_orders')) || [];
        for (const item of selectedItems) {
            const wo = wos.find((w) => (w.spk_id || w.wo_id) === item.wo_id);
            if (wo) {
                wo.status = 'IN_CASTING';
                await saveLocalData('work_orders', wo);
            }
        }
    }
    await queueSyncTask('SAVE_CASTING_TREE', payload);
    document.getElementById('casting-tree-modal')?.classList.add('hidden');
    showToast(`Pohon cor ${payload.tree_id} berhasil dicatat.`, 'success');
    await renderSprint3ProductionTables();
    runBackgroundSync();
}
window.submitCastingTree = submitCastingTree;

async function showQaQcModal() {
    await populateActiveWoDatalist();
    document.getElementById('qq-wo-id').value = '';
    document.getElementById('qq-notes').value = '';
    document.getElementById('qa-qc-inspection-modal')?.classList.remove('hidden');
}
window.showQaQcModal = showQaQcModal;

async function submitQaQcInspection() {
    const woId = document.getElementById('qq-wo-id')?.value.trim();
    const stage = document.getElementById('qq-stage')?.value || 'FINAL_QA';
    const result = document.getElementById('qq-result')?.value || 'PASSED';
    const inspNotes = document.getElementById('qq-notes')?.value.trim() || '';

    if (!woId) {
        showToast('Nomor Work Order / Repair wajib diisi.', 'warning');
        return;
    }

    const reworkWoId = result === 'FAIL_MACRO' ? `${woId}-R1` : '';
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        inspection_id: `QC-${Date.now()}`,
        wo_id: woId,
        stage,
        result,
        rework_wo_id: reworkWoId,
        notes: inspNotes,
        inspected_by: actor,
        inspected_at: new Date().toISOString()
    };

    await saveLocalData('qa_qc_inspections', payload);
    await queueSyncTask('SAVE_QA_QC_INSPECTION', payload);
    document.getElementById('qa-qc-inspection-modal')?.classList.add('hidden');
    showToast(`Inspeksi QA/QC ${woId}: ${result}${reworkWoId ? ' (Terbit ' + reworkWoId + ')' : ''}`, 'success');
    await renderSprint3ProductionTables();
    runBackgroundSync();
}
window.submitQaQcInspection = submitQaQcInspection;

// ==========================================================================
// 21. SPRINT 4: PRICING, SKU BARCODE, POS, B2B, BUYBACK, ASSETS & HR
// ==========================================================================

async function renderSprint4Tables() {
    const metals = State.masterData.metals || [];
    const canSeeHpp = hasHppAccess();

    // 1. Daily Metal Rates
    const rateBody = document.querySelector('#table-daily-rates tbody');
    if (rateBody) {
        const rates = (await getLocalData('daily_metal_rates')) || [];
        if (rates.length === 0) {
            renderEmptyTableRow(rateBody, 6, 'Belum ada kurs harian logam tercatat.');
        } else {
            const frag = document.createDocumentFragment();
            rates.slice().reverse().forEach((r) => {
                const m = metals.find((x) => x.id === r.metal_id);
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: r.rate_id })] }),
                        createDomEl('td', { text: formatSimpleDate(r.date) }),
                        createDomEl('td', { text: m ? m.name : r.metal_id || '-' }),
                        createDomEl('td', { text: formatRupiah(r.buy_rate_idr || 0) }),
                        createDomEl('td', { children: [createDomEl('strong', { text: formatRupiah(r.sell_rate_idr || 0), style: { color: 'var(--gold)' } })] }),
                        createDomEl('td', { text: r.updated_by || '-' })
                    ]
                });
                frag.appendChild(tr);
            });
            rateBody.replaceChildren(frag);
        }
    }

    // 2. Finished Goods SKUs
    const skuBody = document.querySelector('#table-finished-skus tbody');
    if (skuBody) {
        const skus = (await getLocalData('finished_goods_skus')) || [];
        if (skus.length === 0) {
            renderEmptyTableRow(skuBody, 8, 'Belum ada barcode barang jadi terdaftar.');
        } else {
            const frag = document.createDocumentFragment();
            skus.slice().reverse().forEach((s) => {
                const lblBtn = createDomEl('button', {
                    className: 'premium-btn btn-sec btn-sm',
                    style: { padding: '3px 8px', fontSize: '11px' },
                    children: [createDomEl('i', { className: 'fa-solid fa-qrcode' }), document.createTextNode(' Label')]
                });
                lblBtn.addEventListener('click', () => printLabelSku(s.sku_barcode));
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: s.sku_barcode })] }),
                        createDomEl('td', { text: `${s.model_id || '-'} / ${s.metal_id || '-'}` }),
                        createDomEl('td', { text: s.branch_id || 'CENTER' }),
                        createDomEl('td', { text: `${(parseFloat(s.weight_gr) || 0).toFixed(3)} gr` }),
                        createDomEl('td', { text: canSeeHpp ? formatRupiah(s.hpp_final_idr || 0) : 'Rp •••' }),
                        createDomEl('td', { children: [createDomEl('strong', { text: formatRupiah(s.locked_price_idr || 0) })] }),
                        createDomEl('td', { children: [createDomEl('span', { className: s.status === 'AVAILABLE' ? 'badge success' : 'badge secondary', text: s.status || 'AVAILABLE' })] }),
                        createDomEl('td', { style: { textAlign: 'center' }, children: [lblBtn] })
                    ]
                });
                frag.appendChild(tr);
            });
            skuBody.replaceChildren(frag);
        }
    }

    // 3. Combined POS, B2B & Buyback Ledger
    const docBody = document.querySelector('#table-pos-b2b-buyback tbody');
    if (docBody) {
        const posList = (await getLocalData('sales_orders_pos')) || [];
        const b2bList = (await getLocalData('b2b_invoices')) || [];
        const bbList = (await getLocalData('buyback_returns')) || [];
        const combined = [
            ...posList.map((p) => ({ id: p.order_id, date: p.date, kind: `POS: ${p.order_type}`, party: p.customer_name || '-', amount: p.total_idr || 0, status: p.status || 'PAID' })),
            ...b2bList.map((b) => ({ id: b.invoice_id, date: b.date, kind: `B2B: ${b.invoice_type}`, party: b.partner_id || '-', amount: b.total_idr || 0, status: b.status || 'OPEN' })),
            ...bbList.map((r) => ({ id: r.buyback_id, date: r.date, kind: `BUYBACK: ${r.disposition_path}`, party: r.customer_name || '-', amount: r.buyback_price_idr || 0, status: r.disposition_path || 'REPOLISH_RESELL' }))
        ];
        if (combined.length === 0) {
            renderEmptyTableRow(docBody, 6, 'Belum ada transaksi POS, B2B, atau Buyback.');
        } else {
            const frag = document.createDocumentFragment();
            combined.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).forEach((d) => {
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: d.id })] }),
                        createDomEl('td', { text: d.date ? new Date(d.date).toLocaleDateString('id-ID') : '-' }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: d.kind })] }),
                        createDomEl('td', { text: d.party }),
                        createDomEl('td', { children: [createDomEl('strong', { text: formatRupiah(d.amount) })] }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge success', text: d.status })] })
                    ]
                });
                frag.appendChild(tr);
            });
            docBody.replaceChildren(frag);
        }
    }

    // 4. HR Payroll & Assets
    const hrBody = document.querySelector('#table-hr-payroll tbody');
    if (hrBody) {
        const pays = (await getLocalData('hr_employees_and_payroll')) || [];
        if (pays.length === 0) {
            renderEmptyTableRow(hrBody, 8, 'Belum ada catatan payroll / borongan SDM.');
        } else {
            const frag = document.createDocumentFragment();
            pays.slice().reverse().forEach((p) => {
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: p.payroll_id })] }),
                        createDomEl('td', { text: p.period_code || '-' }),
                        createDomEl('td', { text: `${p.employee_name || '-'} (${p.role_or_craftsman || '-'})` }),
                        createDomEl('td', { text: formatRupiah(p.base_salary_idr || 0) }),
                        createDomEl('td', { text: formatRupiah(p.piece_rate_idr || 0) }),
                        createDomEl('td', { text: formatRupiah(p.sales_commission_idr || 0) }),
                        createDomEl('td', { text: formatRupiah(p.shrinkage_deduction_idr || 0), style: { color: 'var(--red)' } }),
                        createDomEl('td', { children: [createDomEl('strong', { text: formatRupiah(p.net_pay_idr || 0), style: { color: 'var(--green)' } })] })
                    ]
                });
                frag.appendChild(tr);
            });
            hrBody.replaceChildren(frag);
        }
    }

    const astBody = document.querySelector('#table-assets-consumables tbody');
    if (astBody) {
        const assets = (await getLocalData('assets_and_consumables')) || [];
        if (assets.length === 0) {
            renderEmptyTableRow(astBody, 6, 'Belum ada data aset tetap / consumables tercatat.');
        } else {
            const frag = document.createDocumentFragment();
            assets.forEach((a) => {
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: a.asset_id })] }),
                        createDomEl('td', { text: a.category || '-' }),
                        createDomEl('td', { text: a.name || '-' }),
                        createDomEl('td', { text: String(a.qty || 0) }),
                        createDomEl('td', { text: canSeeHpp ? formatRupiah(a.acquisition_cost_idr || 0) : 'Rp •••' }),
                        createDomEl('td', { text: a.coa_account_code || '-' })
                    ]
                });
                frag.appendChild(tr);
            });
            astBody.replaceChildren(frag);
        }
    }

    // 5. Stock Transfers (Antar-Cabang & Konsinyasi)
    const trfBody = document.querySelector('#table-stock-transfers tbody');
    if (trfBody) {
        const transfers = (await getLocalData('stock_transfers')) || [];
        if (transfers.length === 0) {
            renderEmptyTableRow(trfBody, 7, 'Belum ada surat transfer stok antar-cabang.');
        } else {
            const frag = document.createDocumentFragment();
            transfers.slice().reverse().forEach((t) => {
                const actTd = createDomEl('td', { style: { textAlign: 'center' } });
                if (t.status === 'IN_TRANSIT') {
                    const btnRec = createDomEl('button', {
                        className: 'premium-btn btn-sm',
                        text: 'Terima Cabang',
                        style: { padding: '3px 8px', fontSize: '11px' }
                    });
                    btnRec.addEventListener('click', () => confirmTransferReceipt(t.transfer_id));
                    actTd.appendChild(btnRec);
                } else {
                    actTd.appendChild(createDomEl('span', { text: 'Diterima', style: { color: 'var(--green)', fontSize: '11px' } }));
                }
                const tr = createDomEl('tr', {
                    children: [
                        createDomEl('td', { children: [createDomEl('strong', { text: t.transfer_id })] }),
                        createDomEl('td', { text: t.date ? new Date(t.date).toLocaleDateString('id-ID') : '-' }),
                        createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: t.transfer_type || '-' })] }),
                        createDomEl('td', { text: `${t.from_branch || 'CENTER'} -> ${t.to_branch || '-'}` }),
                        createDomEl('td', { text: formatRupiah(t.shipping_insurance_idr || 0) }),
                        createDomEl('td', { children: [createDomEl('span', { className: t.status === 'RECEIVED' ? 'badge success' : 'badge warning', text: t.status || 'IN_TRANSIT' })] }),
                        actTd
                    ]
                });
                frag.appendChild(tr);
            });
            trfBody.replaceChildren(frag);
        }
    }
}
window.renderSprint4Tables = renderSprint4Tables;

function showDailyRateModal() {
    const sel = document.getElementById('dr-metal-id');
    if (sel) {
        const frag = document.createDocumentFragment();
        (State.masterData.metals || []).forEach((m) => {
            const opt = createDomEl('option', { text: `${m.name} (${m.id})` });
            opt.value = m.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    document.getElementById('dr-buy').value = '';
    document.getElementById('dr-sell').value = '';
    document.getElementById('daily-rate-modal')?.classList.remove('hidden');
}
window.showDailyRateModal = showDailyRateModal;

async function submitDailyRate() {
    const metalId = document.getElementById('dr-metal-id')?.value || '';
    const buyRate = parseFloat(document.getElementById('dr-buy')?.value) || 0;
    const sellRate = parseFloat(document.getElementById('dr-sell')?.value) || 0;
    if (!metalId || sellRate <= 0) {
        showToast('Mohon isi kurs jual logam (> 0).', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = { rate_id: `RATE-${Date.now()}`, date: new Date().toISOString(), metal_id: metalId, buy_rate_idr: Math.round(buyRate), sell_rate_idr: Math.round(sellRate), updated_by: actor };
    await saveLocalData('daily_metal_rates', payload);
    await queueSyncTask('SAVE_DAILY_METAL_RATE', payload);
    document.getElementById('daily-rate-modal')?.classList.add('hidden');
    showToast(`Kurs harian ${metalId} diperbarui.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitDailyRate = submitDailyRate;

let PosCartState = [];
let B2bCartState = [];

async function showPosOrderModal() {
    PosCartState = [];
    const skus = (await getLocalData('finished_goods_skus')) || [];
    const dl = document.getElementById('dl-sku-available');
    if (dl) {
        const frag = document.createDocumentFragment();
        skus.filter((s) => s.status === 'AVAILABLE').forEach((s) => {
            const opt = createDomEl('option', { text: `${s.model_id || ''} | ${s.weight_gr}gr | ${formatRupiah(s.locked_price_idr || 0)}` });
            opt.value = s.sku_barcode;
            frag.appendChild(opt);
        });
        dl.replaceChildren(frag);
    }
    const refSel = document.getElementById('pos-ref-order');
    if (refSel) {
        const txs = (await getLocalData('repair_transactions')) || [];
        const fragRef = document.createDocumentFragment();
        fragRef.appendChild(createDomEl('option', { value: '', text: '-- Tidak Terkait Order Lama / Transaksi Baru --' }));
        txs.filter((t) => (parseFloat(t.remaining_payment) || 0) > 0 || (t.order_category && t.order_category !== 'REPAIR_SERVICE'))
            .slice(-40)
            .reverse()
            .forEach((t) => {
                fragRef.appendChild(
                    createDomEl('option', {
                        value: t.repair_number,
                        text: `${t.repair_number} — ${t.customer_name || '-'} (Sisa: ${formatRupiah(t.remaining_payment || 0)})`
                    })
                );
            });
        refSel.replaceChildren(fragRef);
        refSel.value = '';
    }
    const skuInp = document.getElementById('pos-sku');
    if (skuInp && !skuInp.dataset.boundAutoFill) {
        skuInp.dataset.boundAutoFill = '1';
        skuInp.addEventListener('change', async () => {
            if (PosCartState.length > 0) return;
            const allSkus = (await getLocalData('finished_goods_skus')) || [];
            const match = allSkus.find((x) => x.sku_barcode === skuInp.value.trim());
            if (match && match.locked_price_idr) {
                const addon = parseFloat(document.getElementById('pos-addon')?.value) || 0;
                document.getElementById('pos-total').value = Math.round(parseFloat(match.locked_price_idr) + addon);
            }
        });
    }
    document.getElementById('pos-customer').value = '';
    document.getElementById('pos-sku').value = '';
    document.getElementById('pos-total').value = '';
    document.getElementById('pos-addon').value = '0';
    document.getElementById('pos-affiliator').value = '';
    if (document.getElementById('pos-email')) document.getElementById('pos-email').value = '';
    renderPosCartList();
    document.getElementById('pos-order-modal')?.classList.remove('hidden');
}
window.showPosOrderModal = showPosOrderModal;

async function onPosRefOrderChange() {
    const refNo = document.getElementById('pos-ref-order')?.value || '';
    if (!refNo) return;
    const txs = (await getLocalData('repair_transactions')) || [];
    const tx = txs.find((t) => t.repair_number === refNo);
    if (!tx) return;
    const orderType = document.getElementById('pos-type')?.value || 'PRE_ORDER_SETTLEMENT';
    document.getElementById('pos-customer').value = tx.customer_name || '';
    if (document.getElementById('pos-email')) document.getElementById('pos-email').value = tx.customer_email || '';
    const amount = orderType === 'FORFEIT_PO' ? (parseFloat(tx.total_dp) || 0) : (parseFloat(tx.remaining_payment) || parseFloat(tx.total_cost) || 0);
    document.getElementById('pos-total').value = Math.round(amount);
}
window.onPosRefOrderChange = onPosRefOrderChange;

async function addPosCartItem() {
    const skuCode = document.getElementById('pos-sku')?.value.trim();
    if (!skuCode) {
        showToast('Scan atau pilih barcode SKU terlebih dahulu.', 'warning');
        return;
    }
    if (PosCartState.some((x) => x.sku_barcode === skuCode)) {
        showToast(`SKU ${skuCode} sudah ada di keranjang.`, 'warning');
        return;
    }
    const allSkus = (await getLocalData('finished_goods_skus')) || [];
    const match = allSkus.find((x) => x.sku_barcode === skuCode);
    const price = match ? Math.round(parseFloat(match.locked_price_idr) || 0) : (parseFloat(document.getElementById('pos-total')?.value) || 0);
    PosCartState.push({
        sku_barcode: skuCode,
        item_name: match ? `${match.model_id || skuCode} (${match.weight_gr || 0} gr)` : skuCode,
        qty: 1,
        unit_price_idr: price,
        addon_packaging_idr: 0,
        subtotal_idr: price
    });
    document.getElementById('pos-sku').value = '';
    renderPosCartList();
}
window.addPosCartItem = addPosCartItem;

function renderPosCartList() {
    const box = document.getElementById('pos-cart-list');
    if (!box) return;
    if (PosCartState.length === 0) {
        box.replaceChildren();
        return;
    }
    const frag = document.createDocumentFragment();
    let sum = 0;
    PosCartState.forEach((item, idx) => {
        sum += item.subtotal_idr;
        const rmBtn = createDomEl('button', { type: 'button', className: 'premium-btn btn-sec btn-sm', text: '×', style: { padding: '1px 6px', fontSize: '11px' } });
        rmBtn.addEventListener('click', () => {
            PosCartState.splice(idx, 1);
            renderPosCartList();
        });
        frag.appendChild(
            createDomEl('div', {
                style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', border: '1px solid var(--border-color)', borderRadius: '6px', marginBottom: '4px' },
                children: [
                    createDomEl('span', { text: `${item.sku_barcode} — ${item.item_name}` }),
                    createDomEl('div', {
                        style: { display: 'flex', alignItems: 'center', gap: '8px' },
                        children: [createDomEl('strong', { text: formatRupiah(item.subtotal_idr) }), rmBtn]
                    })
                ]
            })
        );
    });
    box.replaceChildren(frag);
    const addon = parseFloat(document.getElementById('pos-addon')?.value) || 0;
    document.getElementById('pos-total').value = Math.round(sum + addon);
}

async function submitPosOrder() {
    const orderType = document.getElementById('pos-type')?.value || 'READY_STOCK_SALE';
    const custName = document.getElementById('pos-customer')?.value.trim() || 'Walk-in';
    const sku = document.getElementById('pos-sku')?.value.trim() || '';
    const totalIdr = parseFloat(document.getElementById('pos-total')?.value) || 0;
    const addonIdr = parseFloat(document.getElementById('pos-addon')?.value) || 0;
    const affCode = document.getElementById('pos-affiliator')?.value.trim() || '';
    const custEmail = document.getElementById('pos-email')?.value.trim() || '';
    const refOrder = document.getElementById('pos-ref-order')?.value || '';

    if (totalIdr <= 0) {
        showToast('Total tagihan POS harus > 0.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'kasir';
    const branchId = State.currentUser ? State.currentUser.store_code : 'CENTER';
    const orderId = `POS-${Date.now()}`;
    const items =
        PosCartState.length > 0
            ? PosCartState.map((it, idx) => ({
                  ...it,
                  addon_packaging_idr: idx === 0 ? Math.round(addonIdr) : 0,
                  subtotal_idr: idx === 0 ? Math.round(it.unit_price_idr + addonIdr) : it.subtotal_idr
              }))
            : [{ sku_barcode: sku || refOrder, item_name: sku || refOrder || orderType, qty: 1, unit_price_idr: Math.round(totalIdr - addonIdr), addon_packaging_idr: Math.round(addonIdr), subtotal_idr: Math.round(totalIdr) }];

    const payload = {
        order_id: orderId,
        date: new Date().toISOString(),
        order_type: orderType,
        branch_id: branchId,
        customer_name: custName,
        affiliator_code: affCode,
        total_idr: Math.round(totalIdr),
        paid_idr: Math.round(totalIdr),
        status: 'PAID',
        cashier_username: actor,
        customer_email: custEmail,
        tracking_token: 'TRK-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
        portal_base_url: window.location.origin + window.location.pathname,
        items
    };
    await saveLocalData('sales_orders_pos', payload);

    // Mark sold SKUs locally
    const allSkus = (await getLocalData('finished_goods_skus')) || [];
    for (const it of items) {
        if (!it.sku_barcode) continue;
        const m = allSkus.find((x) => x.sku_barcode === it.sku_barcode);
        if (m) {
            m.status = 'SOLD';
            await saveLocalData('finished_goods_skus', m);
        }
    }

    // Update referenced PO payment/status if selected
    if (refOrder) {
        const txs = (await getLocalData('repair_transactions')) || [];
        const refTx = txs.find((t) => t.repair_number === refOrder);
        if (refTx) {
            if (orderType === 'PRE_ORDER_SETTLEMENT') {
                refTx.remaining_payment = 0;
                refTx.status = 'Completed';
            } else if (orderType === 'FORFEIT_PO') {
                refTx.status = 'Forfeited';
            }
            await saveLocalData('repair_transactions', refTx);
            await queueSyncTask('UPDATE_REPAIR', refTx);
        }
    }

    await queueSyncTask('SAVE_POS_ORDER', payload);
    document.getElementById('pos-order-modal')?.classList.add('hidden');
    showToast(`Transaksi POS ${orderId} tersimpan & terjurnal.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitPosOrder = submitPosOrder;

async function showB2bInvoiceModal() {
    B2bCartState = [];
    const dl = document.getElementById('dl-b2b-partners');
    if (dl) {
        const partners = ((await getLocalData('branches_and_partners')) || []).filter((p) => String(p.partner_type).startsWith('B2B'));
        const frag = document.createDocumentFragment();
        partners.forEach((p) => {
            const opt = createDomEl('option', { text: `${p.partner_name} (${p.partner_type})` });
            opt.value = p.partner_id;
            frag.appendChild(opt);
        });
        dl.replaceChildren(frag);
    }
    document.getElementById('b2b-partner').value = '';
    if (document.getElementById('b2b-sku')) document.getElementById('b2b-sku').value = '';
    document.getElementById('b2b-total').value = '';
    if (document.getElementById('b2b-email')) document.getElementById('b2b-email').value = '';
    renderB2bCartList();
    document.getElementById('b2b-invoice-modal')?.classList.remove('hidden');
}
window.showB2bInvoiceModal = showB2bInvoiceModal;

async function addB2bCartItem() {
    const skuCode = document.getElementById('b2b-sku')?.value.trim();
    if (!skuCode) {
        showToast('Scan atau pilih barcode SKU terlebih dahulu.', 'warning');
        return;
    }
    const allSkus = (await getLocalData('finished_goods_skus')) || [];
    const match = allSkus.find((x) => x.sku_barcode === skuCode);
    const invType = document.getElementById('b2b-type')?.value || 'OUTRIGHT_SALE';
    const basePrice = match ? Math.round(parseFloat(match.locked_price_idr) || 0) : 0;
    B2bCartState.push({
        sku_barcode: skuCode,
        tier_code: invType === 'CONSIGNMENT_SETTLE' ? 'B2B_CONSIGN' : 'B2B_OUTRIGHT',
        qty: 1,
        unit_price_idr: basePrice,
        subtotal_idr: basePrice
    });
    document.getElementById('b2b-sku').value = '';
    renderB2bCartList();
}
window.addB2bCartItem = addB2bCartItem;

function renderB2bCartList() {
    const box = document.getElementById('b2b-cart-list');
    if (!box) return;
    if (B2bCartState.length === 0) {
        box.replaceChildren();
        return;
    }
    const frag = document.createDocumentFragment();
    let sum = 0;
    B2bCartState.forEach((item, idx) => {
        sum += item.subtotal_idr;
        const rmBtn = createDomEl('button', { type: 'button', className: 'premium-btn btn-sec btn-sm', text: '×', style: { padding: '1px 6px', fontSize: '11px' } });
        rmBtn.addEventListener('click', () => {
            B2bCartState.splice(idx, 1);
            renderB2bCartList();
        });
        frag.appendChild(
            createDomEl('div', {
                style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 8px', border: '1px solid var(--border-color)', borderRadius: '6px', marginBottom: '4px' },
                children: [
                    createDomEl('span', { text: `${item.sku_barcode} (${item.tier_code})` }),
                    createDomEl('div', {
                        style: { display: 'flex', alignItems: 'center', gap: '8px' },
                        children: [createDomEl('strong', { text: formatRupiah(item.subtotal_idr) }), rmBtn]
                    })
                ]
            })
        );
    });
    box.replaceChildren(frag);
    if (sum > 0) document.getElementById('b2b-total').value = Math.round(sum);
}

async function submitB2bInvoice() {
    const invType = document.getElementById('b2b-type')?.value || 'OUTRIGHT_SALE';
    const partner = document.getElementById('b2b-partner')?.value.trim();
    const total = parseFloat(document.getElementById('b2b-total')?.value) || 0;
    const due = document.getElementById('b2b-due')?.value || '';
    const partnerEmail = document.getElementById('b2b-email')?.value.trim() || '';
    if (!partner || total <= 0) {
        showToast('Mitra B2B dan total faktur wajib diisi.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = { invoice_id: `B2B-${Date.now()}`, date: new Date().toISOString(), partner_id: partner, invoice_type: invType, due_date: due, total_idr: Math.round(total), paid_idr: 0, status: 'OPEN', partner_email: partnerEmail, tracking_token: 'TRK-' + Math.random().toString(36).slice(2, 10).toUpperCase(), portal_base_url: window.location.origin + window.location.pathname, created_by: actor, items: B2bCartState.slice() };
    await saveLocalData('b2b_invoices', payload);
    await queueSyncTask('SAVE_B2B_INVOICE', payload);
    document.getElementById('b2b-invoice-modal')?.classList.add('hidden');
    showToast(`Faktur B2B ${payload.invoice_id} diterbitkan.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitB2bInvoice = submitB2bInvoice;

async function showBuybackModal() {
    const skus = (await getLocalData('finished_goods_skus')) || [];
    const dl = document.getElementById('dl-sku-sold');
    if (dl) {
        const frag = document.createDocumentFragment();
        skus.filter((s) => s.status === 'SOLD' || s.status === 'AVAILABLE').forEach((s) => {
            const opt = createDomEl('option', { text: `${s.model_id || ''} | ${s.weight_gr}gr | ${s.status}` });
            opt.value = s.sku_barcode;
            frag.appendChild(opt);
        });
        dl.replaceChildren(frag);
    }
    const skuInp = document.getElementById('bb-sku');
    if (skuInp && !skuInp.dataset.boundAutoFill) {
        skuInp.dataset.boundAutoFill = '1';
        skuInp.addEventListener('change', async () => {
            const allSkus = (await getLocalData('finished_goods_skus')) || [];
            const match = allSkus.find((x) => x.sku_barcode === skuInp.value.trim());
            if (match) {
                document.getElementById('bb-weight').value = match.weight_gr || '';
                const rates = (await getLocalData('daily_metal_rates')) || [];
                const rMatch = rates.slice().reverse().find((r) => r.metal_id === match.metal_id);
                if (rMatch && rMatch.buy_rate_idr && match.weight_gr) {
                    document.getElementById('bb-price').value = Math.round(parseFloat(rMatch.buy_rate_idr) * parseFloat(match.weight_gr));
                } else if (match.locked_price_idr) {
                    document.getElementById('bb-price').value = Math.round(parseFloat(match.locked_price_idr) * 0.8);
                }
            }
        });
    }
    document.getElementById('bb-customer').value = '';
    document.getElementById('bb-sku').value = '';
    document.getElementById('bb-price').value = '';
    document.getElementById('bb-admin').value = '0';
    document.getElementById('bb-weight').value = '';
    document.getElementById('buyback-modal')?.classList.remove('hidden');
}
window.showBuybackModal = showBuybackModal;

async function submitBuybackReturn() {
    const cust = document.getElementById('bb-customer')?.value.trim() || '';
    const sku = document.getElementById('bb-sku')?.value.trim() || '';
    const price = parseFloat(document.getElementById('bb-price')?.value) || 0;
    const adminFee = parseFloat(document.getElementById('bb-admin')?.value) || 0;
    const weight = parseFloat(document.getElementById('bb-weight')?.value) || 0;
    const path = document.getElementById('bb-path')?.value || 'REPOLISH_RESELL';
    if (!cust || price <= 0) {
        showToast('Nama customer dan nilai buyback wajib diisi.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = { buyback_id: `BB-${Date.now()}`, date: new Date().toISOString(), sku_barcode: sku, customer_name: cust, buyback_price_idr: Math.round(price), admin_fee_idr: Math.round(adminFee), disposition_path: path, weight_gr: Math.round(weight * 1000) / 1000, processed_by: actor };
    await saveLocalData('buyback_returns', payload);
    await queueSyncTask('SAVE_BUYBACK_RETURN', payload);

    if (path === 'REPOLISH_RESELL') {
        const rpWo = {
            spk_id: `SPK-RP-${Date.now().toString().slice(-6)}`,
            order_type: 'REPOLISH_RESELL',
            source_order_id: payload.buyback_id,
            production_path: 'REPAIR',
            model_code: sku || 'REPOLISH',
            ring_size: '-',
            metal_type: 'AU750_YG',
            target_weight_gr: payload.weight_gr,
            deadline: '',
            status: 'QUEUED',
            created_at: new Date().toISOString()
        };
        await saveLocalData('work_orders', rpWo);
        await queueSyncTask('SAVE_WORK_ORDER', rpWo);
        if (sku) {
            const skus = (await getLocalData('finished_goods_skus')) || [];
            const m = skus.find((x) => x.sku_barcode === sku);
            if (m) {
                m.status = 'REPOLISH_WIP';
                await saveLocalData('finished_goods_skus', m);
            }
        }
    }

    document.getElementById('buyback-modal')?.classList.add('hidden');
    showToast(`Buyback ${payload.buyback_id} (${path}) dicatat.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitBuybackReturn = submitBuybackReturn;

async function showHrPayrollModal() {
    const dl = document.getElementById('dl-hr-craftsmen');
    if (dl) {
        const gs = (await getLocalData('master_goldsmiths')) || [];
        const us = (await getLocalData('master_users')) || [];
        const frag = document.createDocumentFragment();
        gs.forEach((g) => {
            const opt = createDomEl('option', { text: `Pengrajin (${g.id})` });
            opt.value = g.name || g.id;
            frag.appendChild(opt);
        });
        us.forEach((u) => {
            const opt = createDomEl('option', { text: `${u.role || 'Staff'} (${u.store_code || 'HQ'})` });
            opt.value = u.username;
            frag.appendChild(opt);
        });
        dl.replaceChildren(frag);
    }
    document.getElementById('hr-name').value = '';
    document.getElementById('hr-role').value = '';
    document.getElementById('hr-base').value = '0';
    document.getElementById('hr-piece').value = '0';
    document.getElementById('hr-comm').value = '0';
    document.getElementById('hr-ded').value = '0';
    document.getElementById('hr-payroll-modal')?.classList.remove('hidden');
}
window.showHrPayrollModal = showHrPayrollModal;

async function autoCalcPayrollForPerson() {
    const name = document.getElementById('hr-name')?.value.trim();
    if (!name) {
        showToast('Pilih atau ketik nama pengrajin/karyawan terlebih dahulu.', 'warning');
        return;
    }
    const gs = (await getLocalData('master_goldsmiths')) || [];
    const matchGs = gs.find((g) => (g.name || '').toLowerCase() === name.toLowerCase() || g.id === name);
    const jobs = (await getLocalData('master_productionjobs')) || [];
    const personJobs = jobs.filter((j) => {
        const jName = String(j.goldsmith_name || j.goldsmith_id || '').toLowerCase();
        return jName === name.toLowerCase() || (matchGs && j.goldsmith_id === matchGs.id);
    });
    const completedCount = personJobs.filter((j) => j.status === 'CLEARED' || j.status === 'CLEARED_PAID').length;
    const unpaidPenalty = personJobs
        .filter((j) => j.status === 'PENALTY' && (parseFloat(j.penalty_amount) || 0) > 0)
        .reduce((acc, j) => acc + (parseFloat(j.penalty_amount) || 0), 0);

    const estPieceRate = completedCount * 150000;
    if (matchGs && !document.getElementById('hr-role').value) {
        document.getElementById('hr-role').value = 'Pengrajin / Tukang';
    }
    document.getElementById('hr-piece').value = Math.round(estPieceRate);
    document.getElementById('hr-ded').value = Math.round(unpaidPenalty);
    showToast(`Dihitung: ${completedCount} SPK selesai (${formatRupiah(estPieceRate)}) & potongan susut ${formatRupiah(unpaidPenalty)}.`, 'info');
}
window.autoCalcPayrollForPerson = autoCalcPayrollForPerson;

// ============================================================================
// SECTION 25: TAHAP 6 — KONFIRMASI PENERIMAAN CABANG & UPGRADE SHEET ADMIN
// ============================================================================

async function handleBranchReceiptConfirm(status) {
    const modal = document.getElementById('sales-detail-modal');
    const repairNum = modal?.dataset.repairNumber;
    if (!repairNum) return;
    const comment = document.getElementById('sd-branch-comment')?.value.trim() || '';
    if (status === 'Problem' && !comment) {
        showToast('Mohon tulis catatan kendala penerimaan cabang terlebih dahulu.', 'warning');
        return;
    }
    const txs = (await getLocalData('repair_transactions')) || [];
    const tx = txs.find((t) => t.repair_number === repairNum);
    if (!tx) return;
    tx.branch_receipt_status = status;
    tx.branch_receipt_comment = comment;
    await saveLocalData('repair_transactions', tx);
    await queueSyncTask('UPDATE_REPAIR_STATUS', {
        repair_number: repairNum,
        branch_receipt_status: status,
        branch_receipt_comment: comment
    });
    const disp = document.getElementById('sd-branch-receipt-status-display');
    const badge = document.getElementById('sd-branch-status-badge');
    const cDisp = document.getElementById('sd-branch-comment-display');
    if (disp) disp.classList.remove('hidden');
    if (badge) {
        badge.textContent = status === 'OK' ? 'Diterima Baik (OK)' : 'Terima Bermasalah';
        badge.className = status === 'OK' ? 'badge success' : 'badge danger';
    }
    if (cDisp) cDisp.textContent = comment ? `Catatan: ${comment}` : '';
    showToast(`Konfirmasi penerimaan cabang (${status}) untuk ${repairNum} disimpan.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}

document.getElementById('btn-sd-branch-approve')?.addEventListener('click', () => handleBranchReceiptConfirm('OK'));
document.getElementById('btn-sd-branch-reject')?.addEventListener('click', () => handleBranchReceiptConfirm('Problem'));

async function triggerInitializeDatabase() {
    if (!isAdminOrOwner()) {
        showToast('Hanya Admin / Owner yang dapat menjalankan upgrade struktur sheet.', 'error');
        return;
    }
    if (!confirm('Sinkronkan & upgrade seluruh struktur tab Google Sheets sesuai skema ERP terbaru?')) return;
    showToast('Mengirim permintaan sinkronisasi struktur Google Sheets...', 'info');
    const ok = await pushDataToGAS('INITIALIZE_DATABASE', {});
    if (ok) {
        showToast('Struktur Google Sheets berhasil disinkronkan / di-upgrade!', 'success');
        await pullDataFromServer();
        await refreshAllData();
    } else {
        showToast('Gagal menghubungi server Google Apps Script. Cek koneksi internet.', 'error');
    }
}
window.triggerInitializeDatabase = triggerInitializeDatabase;

async function submitHrPayroll() {
    const name = document.getElementById('hr-name')?.value.trim();
    const role = document.getElementById('hr-role')?.value.trim() || '-';
    const baseSal = parseFloat(document.getElementById('hr-base')?.value) || 0;
    const pieceRate = parseFloat(document.getElementById('hr-piece')?.value) || 0;
    const comm = parseFloat(document.getElementById('hr-comm')?.value) || 0;
    const ded = parseFloat(document.getElementById('hr-ded')?.value) || 0;
    if (!name) {
        showToast('Nama karyawan/tukang wajib diisi.', 'warning');
        return;
    }
    const now = new Date();
    const periodCode = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const netPay = Math.max(0, Math.round(baseSal + pieceRate + comm - ded));
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = { payroll_id: `PAY-${Date.now()}`, period_code: periodCode, employee_id: `EMP-${Date.now()}`, employee_name: name, role_or_craftsman: role, base_salary_idr: Math.round(baseSal), piece_rate_idr: Math.round(pieceRate), sales_commission_idr: Math.round(comm), shrinkage_deduction_idr: Math.round(ded), net_pay_idr: netPay, status: 'POSTED', recorded_by: actor };
    await saveLocalData('hr_employees_and_payroll', payload);
    await queueSyncTask('SAVE_HR_PAYROLL', payload);
    document.getElementById('hr-payroll-modal')?.classList.add('hidden');
    showToast(`Payroll ${name} (${formatRupiah(netPay)}) dicatat & terjurnal.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitHrPayroll = submitHrPayroll;

async function showSpkRoutingModal() {
    await populateActiveWoDatalist();
    const sel = document.getElementById('rt-craftsman');
    if (sel) {
        const frag = document.createDocumentFragment();
        (State.masterData.workshops || []).forEach((w) => {
            const opt = createDomEl('option', { text: `${w.name} (${w.id})` });
            opt.value = w.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    document.getElementById('rt-wo-id').value = '';
    document.getElementById('rt-in').value = '';
    document.getElementById('rt-out').value = '';
    document.getElementById('rt-scrap').value = '0';
    const chk = document.getElementById('rt-is-rework');
    if (chk) chk.checked = false;
    document.getElementById('spk-routing-modal')?.classList.remove('hidden');
}
window.showSpkRoutingModal = showSpkRoutingModal;

async function submitSpkRouting() {
    const woId = document.getElementById('rt-wo-id')?.value.trim();
    const station = document.getElementById('rt-station')?.value || 'BENCH_FILING';
    const craftsman = document.getElementById('rt-craftsman')?.value || '';
    const wIn = parseFloat(document.getElementById('rt-in')?.value) || 0;
    const wOut = parseFloat(document.getElementById('rt-out')?.value) || 0;
    const wScrap = parseFloat(document.getElementById('rt-scrap')?.value) || 0;
    const isRework = Boolean(document.getElementById('rt-is-rework')?.checked);

    if (!woId || wIn <= 0) {
        showToast('Nomor Work Order dan berat masuk (> 0) wajib diisi.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        route_id: `RTE-${Date.now()}`,
        wo_id: woId,
        station_name: station,
        craftsman_id: craftsman,
        weight_in_gr: Math.round(wIn * 1000) / 1000,
        weight_out_gr: Math.round(wOut * 1000) / 1000,
        scrap_returned_gr: Math.round(wScrap * 1000) / 1000,
        is_rework: isRework,
        logged_at: new Date().toISOString(),
        logged_by: actor
    };
    await saveLocalData('spk_routing_logs', payload);
    await queueSyncTask('SAVE_SPK_ROUTING', payload);
    document.getElementById('spk-routing-modal')?.classList.add('hidden');
    showToast(`Routing ${woId} @ ${station} dicatat.`, 'success');
    await renderSprint3ProductionTables();
    runBackgroundSync();
}
window.submitSpkRouting = submitSpkRouting;

async function calculateDynamicSkuPrice() {
    const metalId = document.getElementById('fsku-metal')?.value || '';
    const weightGr = parseFloat(document.getElementById('fsku-weight')?.value) || 0;
    const tierCode = document.getElementById('fsku-tier')?.value || 'RETAIL_STD';
    if (!metalId || weightGr <= 0) return;

    const rates = (await getLocalData('daily_metal_rates')) || [];
    const tiers = (await getLocalData('pricing_tiers')) || [];
    const metals = State.masterData.metals || [];

    const rateMatch = rates.slice().reverse().find((r) => r.metal_id === metalId);
    const metalMatch = metals.find((m) => m.id === metalId);
    const baseRate = rateMatch ? (parseFloat(rateMatch.sell_rate_idr) || 0) : (metalMatch ? (parseFloat(metalMatch.price_per_gram) || 0) : 0);

    const tierMatch = tiers.find((t) => t.tier_code === tierCode);
    const markupPct = tierMatch ? (parseFloat(tierMatch.metal_markup_pct) || 0) : (tierCode === 'RETAIL_STD' ? 25 : tierCode === 'B2B_OUTRIGHT' ? 10 : 15);
    const step = tierMatch ? (parseFloat(tierMatch.rounding_step_idr) || 5000) : 5000;

    const rawPrice = weightGr * baseRate * (1 + markupPct / 100);
    const rounded = step > 0 ? Math.ceil(rawPrice / step) * step : Math.round(rawPrice);
    const priceEl = document.getElementById('fsku-price');
    if (priceEl && rounded > 0) priceEl.value = rounded;
}

function showFinishedSkuModal() {
    const sel = document.getElementById('fsku-metal');
    if (sel) {
        const frag = document.createDocumentFragment();
        (State.masterData.metals || []).forEach((m) => {
            const opt = createDomEl('option', { text: `${m.name} (${m.id})` });
            opt.value = m.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    ['fsku-metal', 'fsku-weight', 'fsku-tier'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && !el.dataset.boundDynPrice) {
            el.dataset.boundDynPrice = '1';
            el.addEventListener('change', calculateDynamicSkuPrice);
            el.addEventListener('input', calculateDynamicSkuPrice);
        }
    });
    document.getElementById('fsku-barcode').value = '';
    document.getElementById('fsku-model').value = '';
    document.getElementById('fsku-weight').value = '';
    document.getElementById('fsku-hpp').value = '0';
    document.getElementById('fsku-price').value = '';
    document.getElementById('finished-sku-modal')?.classList.remove('hidden');
}
window.showFinishedSkuModal = showFinishedSkuModal;

async function submitFinishedSku() {
    const skuInput = document.getElementById('fsku-barcode')?.value.trim();
    const metalId = document.getElementById('fsku-metal')?.value || '';
    const modelId = document.getElementById('fsku-model')?.value.trim() || '-';
    const weightGr = parseFloat(document.getElementById('fsku-weight')?.value) || 0;
    const hppFinal = parseFloat(document.getElementById('fsku-hpp')?.value) || 0;
    const lockedPrice = parseFloat(document.getElementById('fsku-price')?.value) || 0;

    if (!metalId || weightGr <= 0 || lockedPrice <= 0) {
        showToast('Logam, berat jadi (> 0), dan harga jual wajib diisi.', 'warning');
        return;
    }
    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const branchId = State.currentUser ? State.currentUser.store_code : 'CENTER';
    const payload = {
        sku_barcode: skuInput || `SKU-${Date.now()}`,
        model_id: modelId,
        metal_id: metalId,
        branch_id: branchId,
        status: 'AVAILABLE',
        weight_gr: Math.round(weightGr * 1000) / 1000,
        hpp_final_idr: Math.round(hppFinal),
        locked_price_idr: Math.round(lockedPrice),
        created_by: actor,
        created_at: new Date().toISOString()
    };
    await saveLocalData('finished_goods_skus', payload);
    await queueSyncTask('SAVE_FINISHED_SKU', payload);
    document.getElementById('finished-sku-modal')?.classList.add('hidden');
    showToast(`Barcode SKU ${payload.sku_barcode} terdaftar (AVAILABLE).`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitFinishedSku = submitFinishedSku;

async function showSpkStoneModal() {
    await populateActiveWoDatalist();
    const sel = document.getElementById('stn-gem-id');
    if (sel) {
        const gems = (await getLocalData('master_gemstones')) || [];
        const frag = document.createDocumentFragment();
        gems.forEach((g) => {
            const opt = createDomEl('option', { text: `${g.name} (Stok: ${g.stock_pcs || 0} pcs / ${(parseFloat(g.stock_carat) || 0).toFixed(3)} ct)` });
            opt.value = g.id;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    }
    document.getElementById('stn-wo-id').value = '';
    document.getElementById('stn-qty-issued').value = '1';
    document.getElementById('stn-carat-issued').value = '';
    document.getElementById('stn-qty-set').value = '1';
    document.getElementById('stn-qty-broken').value = '0';
    document.getElementById('stn-notes').value = '';
    document.getElementById('spk-stone-modal')?.classList.remove('hidden');
}
window.showSpkStoneModal = showSpkStoneModal;

async function submitSpkStone() {
    const woId = document.getElementById('stn-wo-id')?.value.trim();
    const gemId = document.getElementById('stn-gem-id')?.value || '';
    const qtyIssued = parseInt(document.getElementById('stn-qty-issued')?.value, 10) || 0;
    const caratIssued = parseFloat(document.getElementById('stn-carat-issued')?.value) || 0;
    const qtySet = parseInt(document.getElementById('stn-qty-set')?.value, 10) || 0;
    const qtyBroken = parseInt(document.getElementById('stn-qty-broken')?.value, 10) || 0;
    const stnNotes = document.getElementById('stn-notes')?.value.trim() || '';

    if (!woId || !gemId || qtyIssued <= 0) {
        showToast('Nomor Work Order, jenis batu, dan jumlah keluar (> 0) wajib diisi.', 'warning');
        return;
    }

    const gems = (await getLocalData('master_gemstones')) || [];
    const gemMatch = gems.find((g) => g.id === gemId);
    if (gemMatch) {
        gemMatch.stock_pcs = Math.max(0, (parseInt(gemMatch.stock_pcs, 10) || 0) - qtyIssued);
        gemMatch.stock_carat = Math.max(0, Math.round(((parseFloat(gemMatch.stock_carat) || 0) - caratIssued) * 1000) / 1000);
        await saveLocalData('master_gemstones', gemMatch);
    }

    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        usage_id: `STN-${Date.now()}`,
        wo_id: woId,
        gemstone_id: gemId,
        qty_issued: qtyIssued,
        carat_issued: Math.round(caratIssued * 1000) / 1000,
        qty_set: qtySet,
        qty_broken: qtyBroken,
        notes: stnNotes,
        logged_by: actor,
        logged_at: new Date().toISOString()
    };

    await saveLocalData('spk_stone_usages', payload);
    await queueSyncTask('SAVE_STONE_USAGE', payload);
    document.getElementById('spk-stone-modal')?.classList.add('hidden');
    showToast(`Pemakaian batu ${gemId} pada ${woId} dicatat.`, 'success');
    await renderSprint3ProductionTables();
    await renderSprint2VaultTables();
    runBackgroundSync();
}
window.submitSpkStone = submitSpkStone;

function showAssetModal() {
    document.getElementById('ast-name').value = '';
    document.getElementById('ast-qty').value = '1';
    document.getElementById('ast-cost').value = '';
    document.getElementById('asset-consumable-modal')?.classList.remove('hidden');
}
window.showAssetModal = showAssetModal;

async function submitAssetConsumable() {
    const category = document.getElementById('ast-category')?.value || 'CONSUMABLE_12141';
    const name = document.getElementById('ast-name')?.value.trim();
    const qty = parseInt(document.getElementById('ast-qty')?.value, 10) || 1;
    const cost = parseFloat(document.getElementById('ast-cost')?.value) || 0;

    if (!name || cost < 0) {
        showToast('Nama aset/consumable wajib diisi.', 'warning');
        return;
    }

    let coa = '1-2141';
    if (category === 'ATK_12142') coa = '1-2142';
    else if (category === 'FIXED_ASSET_14101') coa = '1-4101';

    const payload = {
        asset_id: `AST-${Date.now()}`,
        category,
        name,
        qty,
        acquisition_cost_idr: Math.round(cost),
        monthly_depreciation_idr: category === 'FIXED_ASSET_14101' ? Math.round(cost / 48) : 0,
        coa_account_code: coa
    };

    await saveLocalData('assets_and_consumables', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { store_name: 'assets_and_consumables', payload });
    document.getElementById('asset-consumable-modal')?.classList.add('hidden');
    showToast(`Aset / Consumable ${name} (${coa}) disimpan.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitAssetConsumable = submitAssetConsumable;

async function showStockTransferModal() {
    const stores = State.masterData.stores || [];
    ['trf-from', 'trf-to'].forEach((id) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const frag = document.createDocumentFragment();
        const centerOpt = createDomEl('option', { text: 'CENTER (Brankas / Gudang Pusat)' });
        centerOpt.value = 'CENTER';
        frag.appendChild(centerOpt);
        stores.forEach((s) => {
            const opt = createDomEl('option', { text: `${s.code} - ${s.name}` });
            opt.value = s.code;
            frag.appendChild(opt);
        });
        sel.replaceChildren(frag);
    });
    const skus = (await getLocalData('finished_goods_skus')) || [];
    const dl = document.getElementById('dl-sku-available');
    if (dl) {
        const frag = document.createDocumentFragment();
        skus.filter((s) => s.status === 'AVAILABLE').forEach((s) => {
            const opt = createDomEl('option', { text: `${s.model_id || ''} | ${s.weight_gr}gr | ${formatRupiah(s.locked_price_idr || 0)}` });
            opt.value = s.sku_barcode;
            frag.appendChild(opt);
        });
        dl.replaceChildren(frag);
    }
    document.getElementById('trf-sku').value = '';
    document.getElementById('trf-ins').value = '0';
    document.getElementById('stock-transfer-modal')?.classList.remove('hidden');
}
window.showStockTransferModal = showStockTransferModal;

async function submitStockTransfer() {
    const trfType = document.getElementById('trf-type')?.value || 'CENTER_TO_BRANCH';
    const fromBr = document.getElementById('trf-from')?.value || 'CENTER';
    const toBr = document.getElementById('trf-to')?.value || '';
    const skuCode = document.getElementById('trf-sku')?.value.trim();
    const insIdr = parseFloat(document.getElementById('trf-ins')?.value) || 0;

    if (!skuCode || !toBr || fromBr === toBr) {
        showToast('SKU wajib diisi dan lokasi asal/tujuan tidak boleh sama.', 'warning');
        return;
    }

    const skus = (await getLocalData('finished_goods_skus')) || [];
    const match = skus.find((s) => s.sku_barcode === skuCode);
    const weightGr = match ? (parseFloat(match.weight_gr) || 0) : 0;
    if (match) {
        match.status = 'IN_TRANSIT';
        await saveLocalData('finished_goods_skus', match);
    }

    const actor = State.currentUser ? State.currentUser.username : 'logistic';
    const payload = {
        transfer_id: `TRF-${Date.now()}`,
        date: new Date().toISOString(),
        transfer_type: trfType,
        from_branch: fromBr,
        to_branch: toBr,
        shipping_insurance_idr: Math.round(insIdr),
        status: 'IN_TRANSIT',
        created_by: actor,
        items: [{ sku_barcode: skuCode, weight_gr: weightGr, scan_received: false, received_at: '' }]
    };

    await saveLocalData('stock_transfers', payload);
    await queueSyncTask('SAVE_STOCK_TRANSFER', payload);
    document.getElementById('stock-transfer-modal')?.classList.add('hidden');
    showToast(`Transfer stok ${payload.transfer_id} (${fromBr} -> ${toBr}) diterbitkan.`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.submitStockTransfer = submitStockTransfer;

function bindQuickTableFilter(inputId, tableSelectors) {
    const inp = document.getElementById(inputId);
    if (!inp || inp.dataset.boundQuickFilter) return;
    inp.dataset.boundQuickFilter = '1';
    inp.addEventListener('input', () => {
        const q = inp.value.trim().toLowerCase();
        tableSelectors.forEach((sel) => {
            document.querySelectorAll(`${sel} tbody tr`).forEach((tr) => {
                const txt = (tr.textContent || '').toLowerCase();
                tr.style.display = !q || txt.includes(q) ? '' : 'none';
            });
        });
    });
}

function bindAllQuickTableFilters() {
    bindQuickTableFilter('search-acc-ledger', ['#table-acc-journal-lines']);
    bindQuickTableFilter('search-pos-b2b', ['#table-finished-skus', '#table-pos-b2b-buyback']);
    bindQuickTableFilter('search-prod-enterprise', ['#table-work-orders', '#table-casting-trees', '#table-qa-qc-inspections', '#table-spk-routing', '#table-spk-stones']);
    bindQuickTableFilter('search-stock-transfers', ['#table-stock-transfers']);
}

// ==========================================================================
// 22. SPRINT 5: WORK ORDERS, QR SCANNER, LABEL TAG QR & 2-WAY PORTAL TRACKING
// ==========================================================================

function generateQrDataUrl(text) {
    if (!text || typeof qrcode !== 'function') return '';
    try {
        const qr = qrcode(0, 'M');
        qr.addData(String(text));
        qr.make();
        return qr.createDataURL(4, 2);
    } catch (e) {
        return '';
    }
}
window.generateQrDataUrl = generateQrDataUrl;

function showWorkOrderModal() {
    const modelSel = document.getElementById('wo-model-id');
    if (modelSel) {
        const models = State.masterData.master_product_models || [];
        const frag = document.createDocumentFragment();
        const customOpt = createDomEl('option', { text: '-- Desain Custom / Non-Katalog --' });
        customOpt.value = 'CUSTOM';
        frag.appendChild(customOpt);
        models.forEach((m) => {
            const opt = createDomEl('option', { text: `${m.model_code || m.id} - ${m.name}` });
            opt.value = m.id;
            frag.appendChild(opt);
        });
        modelSel.replaceChildren(frag);
    }
    const metSel = document.getElementById('wo-metal-id');
    if (metSel) {
        const frag = document.createDocumentFragment();
        (State.masterData.metals || []).forEach((m) => {
            const opt = createDomEl('option', { text: `${m.name} (${m.id})` });
            opt.value = m.id;
            frag.appendChild(opt);
        });
        metSel.replaceChildren(frag);
    }
    document.getElementById('wo-source-id').value = '';
    document.getElementById('wo-size').value = '';
    document.getElementById('wo-weight').value = '';
    document.getElementById('work-order-modal')?.classList.remove('hidden');
}
window.showWorkOrderModal = showWorkOrderModal;

async function submitWorkOrder() {
    const orderType = document.getElementById('wo-order-type')?.value || 'PRE_ORDER';
    const path = document.getElementById('wo-path')?.value || 'CASTING';
    const sourceId = document.getElementById('wo-source-id')?.value.trim() || '';
    const modelId = document.getElementById('wo-model-id')?.value || 'CUSTOM';
    const metalId = document.getElementById('wo-metal-id')?.value || '';
    const ringSize = document.getElementById('wo-size')?.value.trim() || '-';
    const targetWeight = parseFloat(document.getElementById('wo-weight')?.value) || 0;

    if (!metalId || targetWeight <= 0) {
        showToast('Logam dan target berat (> 0 gr) wajib diisi.', 'warning');
        return;
    }

    const actor = State.currentUser ? State.currentUser.username : 'admin';
    const payload = {
        wo_id: `WO-${Date.now()}`,
        order_type: orderType,
        source_order_id: sourceId,
        model_id: modelId,
        metal_id: metalId,
        ring_size: ringSize,
        production_path: path,
        target_weight_gr: Math.round(targetWeight * 1000) / 1000,
        status: 'OPEN',
        created_by: actor,
        created_at: new Date().toISOString()
    };

    await saveLocalData('work_orders', payload);
    await queueSyncTask('SAVE_WORK_ORDER', payload);
    document.getElementById('work-order-modal')?.classList.add('hidden');
    showToast(`Work Order ${payload.wo_id} (${orderType} / ${path}) diterbitkan.`, 'success');
    await renderSprint3ProductionTables();
    runBackgroundSync();
}
window.submitWorkOrder = submitWorkOrder;

async function registerSkuFromQa(woId) {
    const wos = (await getLocalData('work_orders')) || [];
    const wo = wos.find((w) => w.wo_id === woId);
    showFinishedSkuModal();
    if (wo) {
        document.getElementById('fsku-model').value = wo.model_id || woId;
        if (wo.metal_id) document.getElementById('fsku-metal').value = wo.metal_id;
        if (wo.target_weight_gr) document.getElementById('fsku-weight').value = wo.target_weight_gr;
        await calculateDynamicSkuPrice();
    } else {
        document.getElementById('fsku-model').value = woId;
    }
}
window.registerSkuFromQa = registerSkuFromQa;

async function confirmTransferReceipt(transferId) {
    const transfers = (await getLocalData('stock_transfers')) || [];
    const trf = transfers.find((t) => t.transfer_id === transferId);
    if (!trf) return;

    trf.status = 'RECEIVED';
    await saveLocalData('stock_transfers', trf);

    const skus = (await getLocalData('finished_goods_skus')) || [];
    for (const it of (trf.items || [])) {
        const match = skus.find((s) => s.sku_barcode === it.sku_barcode);
        if (match) {
            match.status = 'AVAILABLE';
            if (trf.to_branch) match.branch_id = trf.to_branch;
            await saveLocalData('finished_goods_skus', match);
        }
    }

    const actor = State.currentUser ? State.currentUser.username : 'branch';
    await queueSyncTask('CONFIRM_TRANSFER_RECEIPT', { transfer_id: transferId, to_branch: trf.to_branch, received_by: actor });
    showToast(`Transfer ${transferId} dikonfirmasi diterima di ${trf.to_branch}!`, 'success');
    await renderSprint4Tables();
    runBackgroundSync();
}
window.confirmTransferReceipt = confirmTransferReceipt;

async function printLabelSku(skuBarcode) {
    const skus = (await getLocalData('finished_goods_skus')) || [];
    const sku = skus.find((s) => s.sku_barcode === skuBarcode);
    if (!sku) {
        showToast('Data SKU tidak ditemukan.', 'error');
        return;
    }
    const qrUrl = generateQrDataUrl(sku.sku_barcode);
    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
        <title>Label Produk - ${sku.sku_barcode}</title>
        <style>
            @page { size: 60mm 30mm; margin: 2mm; }
            body { font-family: Arial, sans-serif; margin: 0; padding: 4px; font-size: 10px; color: #1a202c; }
            .tag { display: flex; align-items: center; gap: 8px; border: 1px solid #cbd5e0; border-radius: 4px; padding: 4px 6px; }
            .qr img { width: 54px; height: 54px; display: block; }
            .info .brand { font-weight: bold; font-size: 9px; color: #b7791f; letter-spacing: 0.5px; }
            .info .code { font-weight: bold; font-size: 11px; margin: 2px 0; }
            .info .meta { font-size: 9.5px; color: #4a5568; }
            .info .price { font-weight: bold; font-size: 11px; margin-top: 2px; color: #1a202c; }
        </style>
    </head>
    <body onload="window.print(); setTimeout(() => window.close(), 800);">
        <div class="tag">
            <div class="qr">${qrUrl ? `<img src="${qrUrl}" alt="QR">` : ''}</div>
            <div class="info">
                <div class="brand">SOVIA JEWELRY</div>
                <div class="code">${sku.sku_barcode}</div>
                <div class="meta">${sku.model_id || '-'} | ${(parseFloat(sku.weight_gr) || 0).toFixed(3)} gr</div>
                <div class="price">${formatRupiah(sku.locked_price_idr || 0)}</div>
            </div>
        </div>
    </body>
    </html>
    `;
    const win = window.open('', '_blank', 'width=320,height=200');
    if (win) {
        win.document.open();
        win.document.write(htmlContent);
        win.document.close();
    }
}
window.printLabelSku = printLabelSku;

let activeHtml5QrScanner = null;
async function openQrScannerForInput(targetInputId) {
    const modal = document.getElementById('qr-scanner-modal');
    const statusEl = document.getElementById('qr-scanner-status');
    if (!modal) return;
    modal.classList.remove('hidden');

    if (typeof Html5Qrcode === 'undefined') {
        if (statusEl) statusEl.textContent = 'Library kamera QR tidak tersedia saat offline tanpa cache. Silakan ketik atau gunakan USB scanner.';
        return;
    }

    try {
        if (activeHtml5QrScanner) {
            await activeHtml5QrScanner.stop().catch(() => { /* ignore stop error */ });
        }
        activeHtml5QrScanner = new Html5Qrcode('qr-reader-container');
        if (statusEl) statusEl.textContent = 'Membuka kamera perangkat...';
        await activeHtml5QrScanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            (decodedText) => {
                const inp = document.getElementById(targetInputId);
                if (inp) {
                    inp.value = decodedText.trim();
                    inp.dispatchEvent(new Event('change', { bubbles: true }));
                }
                showToast(`QR Terbaca: ${decodedText}`, 'success');
                closeQrScannerModal();
            },
            () => { /* scan frame miss */ }
        );
        if (statusEl) statusEl.textContent = 'Kamera aktif — arahkan ke QR Code.';
    } catch (err) {
        if (statusEl) statusEl.textContent = 'Kamera tidak dapat diakses (' + (err.message || err) + ').';
    }
}
window.openQrScannerForInput = openQrScannerForInput;

async function closeQrScannerModal() {
    if (activeHtml5QrScanner) {
        await activeHtml5QrScanner.stop().catch(() => { /* ignore */ });
        activeHtml5QrScanner = null;
    }
    document.getElementById('qr-scanner-modal')?.classList.add('hidden');
}
window.closeQrScannerModal = closeQrScannerModal;

function buildTrackingUrlForTx(tx) {
    if (!tx) return '';
    const base = window.location.origin + window.location.pathname;
    const tok = tx.tracking_token || '';
    return `${base}?track=${encodeURIComponent(tx.repair_number)}&token=${encodeURIComponent(tok)}`;
}

async function sendTrackingViaWa() {
    const repNum = document.getElementById('sales-detail-modal')?.dataset.repairNumber;
    if (!repNum) return;
    const txs = (await getLocalData('repair_transactions')) || [];
    const tx = txs.find((t) => t.repair_number === repNum);
    if (!tx) return;

    const url = buildTrackingUrlForTx(tx);
    const cleanPhone = String(tx.customer_phone || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
    const msg = `Halo Kak ${tx.customer_name || ''},\nBerikut tautan Portal Tracking 2-Arah Sovia Jewelry untuk pesanan *${tx.repair_number}*:\n${url}\n\nKakak dapat memantau progres produksi, memvalidasi desain Render 3D / foto produk jadi, dan cek resi pengiriman melalui link di atas.`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
}
window.sendTrackingViaWa = sendTrackingViaWa;

async function copyTrackingLink() {
    const repNum = document.getElementById('sales-detail-modal')?.dataset.repairNumber;
    if (!repNum) return;
    const txs = (await getLocalData('repair_transactions')) || [];
    const tx = txs.find((t) => t.repair_number === repNum);
    if (!tx) return;
    const url = buildTrackingUrlForTx(tx);
    if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        showToast('Link Tracking 2-Arah berhasil disalin!', 'success');
    } else {
        prompt('Salin link tracking berikut:', url);
    }
}
window.copyTrackingLink = copyTrackingLink;

const PublicTrackState = { docId: '', token: '' };

async function openPublicTrackingPortal(docId, token) {
    PublicTrackState.docId = docId;
    PublicTrackState.token = token;
    document.querySelectorAll('.view-section').forEach((el) => el.classList.add('hidden'));
    document.getElementById('public-tracking-view')?.classList.remove('hidden');
    document.getElementById('pub-doc-id-badge').textContent = docId;

    let data = null;
    if (navigator.onLine && CONFIG.GAS_API_URL) {
        try {
            const url = `${CONFIG.GAS_API_URL}?action=PUBLIC_TRACK&doc=${encodeURIComponent(docId)}&token=${encodeURIComponent(token)}&t=${Date.now()}`;
            const resp = await fetch(url);
            const res = await resp.json();
            if (res && res.status === 'success') data = res.data;
        } catch (e) {
            /* fallback ke cache lokal */
        }
    }

    if (!data) {
        const repairs = (await getLocalData('repair_transactions')) || [];
        const localMatch = repairs.find((r) => r.repair_number === docId && (!r.tracking_token || r.tracking_token === token));
        if (localMatch) data = { ...localMatch, doc_type: 'REPAIR_CUSTOM', doc_id: localMatch.repair_number };
    }

    const loadEl = document.getElementById('pub-track-loading');
    const contentEl = document.getElementById('pub-track-content');
    if (!data) {
        if (loadEl) loadEl.textContent = 'Data tracking tidak ditemukan atau token tidak valid.';
        return;
    }

    if (loadEl) loadEl.classList.add('hidden');
    if (contentEl) contentEl.classList.remove('hidden');

    document.getElementById('pub-cust-name').textContent = data.customer_name || '-';
    document.getElementById('pub-order-date').textContent = formatSimpleDate(data.date);
    document.getElementById('pub-deadline').textContent = formatSimpleDate(data.deadline || '-');
    document.getElementById('pub-prod-status').textContent = data.production_status || 'Active';

    const specsEl = document.getElementById('pub-ring-specs');
    if (specsEl) {
        const parts = [];
        if (data.cowok_active) parts.push(`Cincin 1: ${data.cowok_material || '-'} (Size ${data.cowok_size || '-'})`);
        if (data.cewek_active) parts.push(`Cincin 2: ${data.cewek_material || '-'} (Size ${data.cewek_size || '-'})`);
        specsEl.textContent = parts.length ? parts.join(' | ') : `Tipe Order: ${data.order_type || data.doc_type}`;
    }

    const stepsEl = document.getElementById('pub-timeline-steps');
    if (stepsEl) {
        const steps = [
            { lbl: '1. Order Masuk', done: true },
            { lbl: '2. Render 3D', done: Boolean(data.render_cowok_url || data.render_cewek_url || data.render_model_url) },
            { lbl: '3. Produksi & QA', done: data.qa_status === 'Passed' || data.production_status === 'Completed' },
            { lbl: '4. Realpict Jadi', done: Boolean(data.realpict_url) },
            { lbl: '5. Pengiriman', done: Boolean(data.logistic_receipt_no || data.logistic_status === 'Shipped') }
        ];
        const frag = document.createDocumentFragment();
        steps.forEach((st) => {
            const box = createDomEl('div', {
                style: {
                    padding: '8px',
                    borderRadius: '6px',
                    textAlign: 'center',
                    fontSize: '11.5px',
                    fontWeight: '600',
                    border: st.done ? '1px solid var(--green)' : '1px solid var(--border-color)',
                    background: st.done ? 'rgba(40,167,69,0.08)' : 'transparent',
                    color: st.done ? 'var(--green)' : 'var(--text-muted)'
                },
                text: st.lbl
            });
            frag.appendChild(box);
        });
        stepsEl.replaceChildren(frag);
    }

    const rUrls = [data.render_cowok_url, data.render_cewek_url, data.render_model_url].filter(Boolean);
    const renderSec = document.getElementById('pub-render-section');
    if (renderSec && rUrls.length > 0) {
        renderSec.classList.remove('hidden');
        document.getElementById('pub-render-status').textContent = data.render_approval || 'Menunggu Validasi';
        const imgBox = document.getElementById('pub-render-images');
        const frag = document.createDocumentFragment();
        rUrls.forEach((u) => {
            const img = createDomEl('img', { style: { width: '130px', height: '130px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' } });
            img.src = resolveImageUrl(u);
            frag.appendChild(img);
        });
        imgBox.replaceChildren(frag);
    }

    const rpSec = document.getElementById('pub-realpict-section');
    if (rpSec && data.realpict_url) {
        rpSec.classList.remove('hidden');
        document.getElementById('pub-realpict-status').textContent = data.realpict_approval || 'Menunggu Konfirmasi';
        const img = createDomEl('img', { style: { width: '160px', height: '160px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)' } });
        img.src = resolveImageUrl(data.realpict_url);
        document.getElementById('pub-realpict-images').replaceChildren(img);
    }

    const shipInfo = document.getElementById('pub-shipping-info');
    if (shipInfo) {
        shipInfo.textContent = data.logistic_receipt_no
            ? `Dikirim — No. Resi: ${data.logistic_receipt_no} (${data.logistic_status || 'Shipped'})`
            : (data.logistic_status || 'Menunggu penyelesaian produksi.');
    }
}
window.openPublicTrackingPortal = openPublicTrackingPortal;

async function submitPublicAction(actionType) {
    const comment = document.getElementById('pub-render-comment')?.value.trim() || '';
    if (actionType === 'REJECT_RENDER' && !comment) {
        showToast('Mohon tulis catatan revisi untuk desainer terlebih dahulu.', 'warning');
        return;
    }
    const ok = await pushDataToGAS('PUBLIC_TRACK_ACTION', {
        doc_id: PublicTrackState.docId,
        token: PublicTrackState.token,
        action_type: actionType,
        comment
    });
    if (ok) {
        showToast('Respons validasi Anda berhasil dikirim ke tim Sovia Jewelry!', 'success');
        await openPublicTrackingPortal(PublicTrackState.docId, PublicTrackState.token);
    } else {
        showToast('Gagal mengirim respons ke server. Pastikan koneksi internet aktif.', 'error');
    }
}
window.submitPublicAction = submitPublicAction;

// ============================================================================
// SECTION 23: MODAL CRUD MASTER DATA SEKUNDER (MODEL, BATU, SUSUT, PRICING TIER)
// ============================================================================

function showProductModelModal() {
    const modal = document.getElementById('product-model-modal');
    if (modal) modal.classList.remove('hidden');
}
window.showProductModelModal = showProductModelModal;

async function submitProductModel(e) {
    if (e) e.preventDefault();
    const modelCode = document.getElementById('mdl-code')?.value.trim().toUpperCase();
    const modelName = document.getElementById('mdl-name')?.value.trim();
    const metalType = document.getElementById('mdl-metal')?.value.trim() || 'AU750_YG';
    const estWeight = parseFloat(document.getElementById('mdl-weight')?.value) || 0;
    const rhinoUrl = document.getElementById('mdl-rhino')?.value.trim() || '';
    if (!modelCode || !modelName) {
        showToast('Kode model dan nama desain wajib diisi.', 'warning');
        return;
    }
    const payload = {
        model_code: modelCode,
        model_name: modelName,
        default_metal_id: metalType,
        est_weight_gr: Number(estWeight.toFixed(3)),
        rhino_file_url: rhinoUrl,
        updated_at: new Date().toISOString()
    };
    await saveLocalData('master_product_models', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'master_product_models', record: payload });
    document.getElementById('product-model-modal')?.classList.add('hidden');
    showToast(`Model ${modelCode} berhasil disimpan ke Katalog BOM.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitProductModel = submitProductModel;

function showGemstoneModal() {
    const modal = document.getElementById('gemstone-modal');
    if (modal) modal.classList.remove('hidden');
}
window.showGemstoneModal = showGemstoneModal;

async function submitGemstone(e) {
    if (e) e.preventDefault();
    const gemName = document.getElementById('gem-name')?.value.trim();
    const gemType = document.getElementById('gem-type')?.value || 'DIAMOND';
    const sizeSpec = document.getElementById('gem-size')?.value.trim() || '';
    const carat = parseFloat(document.getElementById('gem-carat')?.value) || 0;
    const pcs = parseInt(document.getElementById('gem-pcs')?.value, 10) || 0;
    const avgHpp = Math.round(parseFloat(document.getElementById('gem-hpp')?.value) || 0);
    if (!gemName) {
        showToast('Nama batu permata wajib diisi.', 'warning');
        return;
    }
    const gemId = `GEM-${Date.now().toString().slice(-6)}`;
    const payload = {
        gemstone_id: gemId,
        gemstone_name: gemName,
        gem_type: gemType,
        size_mm: sizeSpec,
        carat_total: Number(carat.toFixed(3)),
        stock_pcs: pcs,
        avg_hpp_idr: avgHpp,
        updated_at: new Date().toISOString()
    };
    await saveLocalData('master_gemstones', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'master_gemstones', record: payload });
    document.getElementById('gemstone-modal')?.classList.add('hidden');
    showToast(`Master Batu ${gemName} berhasil disimpan.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitGemstone = submitGemstone;

function showShrinkageRuleModal() {
    const modal = document.getElementById('shrinkage-rule-modal');
    if (modal) modal.classList.remove('hidden');
}
window.showShrinkageRuleModal = showShrinkageRuleModal;

async function submitShrinkageRule(e) {
    if (e) e.preventDefault();
    const processPath = document.getElementById('shr-process')?.value || 'CASTING';
    const maxLoss = parseFloat(document.getElementById('shr-loss')?.value) || 0;
    const scaleTol = parseFloat(document.getElementById('shr-tol')?.value) || 0;
    const ruleId = `RULE-${processPath}-${Date.now().toString().slice(-4)}`;
    const payload = {
        rule_id: ruleId,
        process_path: processPath,
        max_loss_pct: Number(maxLoss.toFixed(2)),
        scale_tolerance_gr: Number(scaleTol.toFixed(3)),
        updated_at: new Date().toISOString()
    };
    await saveLocalData('master_shrinkage_rules', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'master_shrinkage_rules', record: payload });
    document.getElementById('shrinkage-rule-modal')?.classList.add('hidden');
    showToast(`Aturan susut ${processPath} berhasil disimpan.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitShrinkageRule = submitShrinkageRule;

function showPricingTierModal() {
    const modal = document.getElementById('pricing-tier-modal');
    if (modal) modal.classList.remove('hidden');
}
window.showPricingTierModal = showPricingTierModal;

async function submitPricingTier(e) {
    if (e) e.preventDefault();
    const tierCode = document.getElementById('pt-code')?.value || 'RETAIL_STD';
    const markupPct = parseFloat(document.getElementById('pt-markup')?.value) || 0;
    const roundUnit = parseInt(document.getElementById('pt-round')?.value, 10) || 1000;
    const payload = {
        tier_code: tierCode,
        metal_markup_pct: Number(markupPct.toFixed(2)),
        rounding_unit_idr: roundUnit,
        updated_at: new Date().toISOString()
    };
    await saveLocalData('pricing_tiers', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'pricing_tiers', record: payload });
    document.getElementById('pricing-tier-modal')?.classList.add('hidden');
    showToast(`Pricing Tier ${tierCode} berhasil diperbarui.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitPricingTier = submitPricingTier;

// Expose procurement handlers explicitly on window
window.showProcurementModal = showProcurementModal;
window.populateProcurementItems = populateProcurementItems;
window.executeProcurementSubmit = executeProcurementSubmit;

function populateOrderCatalogDropdowns() {
    const modelSel = document.getElementById('rep-model-code');
    if (modelSel) {
        const prev = modelSel.value;
        const models = State.masterData?.master_product_models || [];
        const frag = document.createDocumentFragment();
        frag.appendChild(createDomEl('option', { value: '', text: '-- Desain Custom / Tidak dari Katalog --' }));
        models.forEach((m) => {
            frag.appendChild(
                createDomEl('option', {
                    value: m.model_code,
                    text: `${m.model_code} — ${m.model_name || '-'} (~${m.est_weight_gr || 0} gr)`
                })
            );
        });
        modelSel.replaceChildren(frag);
        if (prev) modelSel.value = prev;
    }

    const gemSel = document.getElementById('rep-gemstone-id');
    if (gemSel) {
        const prevGem = gemSel.value;
        const gems = State.masterData?.master_gemstones || [];
        const fragG = document.createDocumentFragment();
        fragG.appendChild(createDomEl('option', { value: '', text: '-- Tanpa Batu / Bawaan --' }));
        gems.forEach((g) => {
            fragG.appendChild(
                createDomEl('option', {
                    value: g.gemstone_id || g.gemstone_name,
                    text: `${g.gemstone_name} (${g.gem_type || 'GEM'}, Stok: ${g.stock_pcs || 0} pcs)`
                })
            );
        });
        gemSel.replaceChildren(fragG);
        if (prevGem) gemSel.value = prevGem;
    }
}
window.populateOrderCatalogDropdowns = populateOrderCatalogDropdowns;

function onOrderCategoryChange() {
    const cat = document.getElementById('rep-order-category')?.value || 'REPAIR_SERVICE';
    const hint = document.getElementById('rep-order-category-hint');
    if (!hint) return;
    const hints = {
        REPAIR_SERVICE: 'Mode Repair / Servis: untuk resize, poles, atau ubah model cincin yang sudah ada.',
        PO_CASTING: 'Order Baru Casting: sistem otomatis membuatkan SPK Produksi jalur Cetak Cor di Workshop.',
        PO_HANDMADE: 'Order Baru Handmade: sistem otomatis membuatkan SPK Produksi jalur Tempa Manual di Workshop.',
        PO_B2B: 'Order Baru B2B: pesanan grosir / toko mitra, otomatis membuatkan SPK Produksi jalur B2B.'
    };
    hint.textContent = hints[cat] || hints.REPAIR_SERVICE;
}
window.onOrderCategoryChange = onOrderCategoryChange;

function onOrderModelSelect() {
    const code = document.getElementById('rep-model-code')?.value;
    if (!code) return;
    const models = State.masterData?.master_product_models || [];
    const found = models.find((m) => m.model_code === code);
    if (!found) return;
    const estW = parseFloat(found.est_weight_gr) || 0;
    const cowokActive = document.getElementById('ring-cowok-active')?.checked;
    const cewekActive = document.getElementById('ring-cewek-active')?.checked;
    if (estW > 0) {
        if (cowokActive && document.getElementById('cowok-weight') && !document.getElementById('cowok-weight').value) {
            document.getElementById('cowok-weight').value = estW;
        } else if (cewekActive && document.getElementById('cewek-weight') && !document.getElementById('cewek-weight').value) {
            document.getElementById('cewek-weight').value = estW;
        }
    }
    showToast(`Model ${found.model_code} dipilih (Estimasi ${estW} gr, logam ${found.default_metal_id || '-'}).`, 'info');
}
window.onOrderModelSelect = onOrderModelSelect;

function showBranchPartnerModal() {
    document.getElementById('branch-partner-modal')?.classList.remove('hidden');
}
window.showBranchPartnerModal = showBranchPartnerModal;

async function submitBranchPartner(e) {
    if (e) e.preventDefault();
    const partnerId = document.getElementById('bp-id')?.value.trim().toUpperCase();
    const partnerType = document.getElementById('bp-type')?.value || 'RETAIL_BRANCH';
    const partnerName = document.getElementById('bp-name')?.value.trim();
    const creditLimit = Math.round(parseFloat(document.getElementById('bp-limit')?.value) || 0);
    const email = document.getElementById('bp-email')?.value.trim() || '';
    if (!partnerId || !partnerName) {
        showToast('Kode dan nama cabang/mitra wajib diisi.', 'warning');
        return;
    }
    const payload = {
        partner_id: partnerId,
        partner_type: partnerType,
        partner_name: partnerName,
        credit_limit_idr: creditLimit,
        contact_email: email
    };
    await saveLocalData('branches_and_partners', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'branches_and_partners', record: payload });
    document.getElementById('branch-partner-modal')?.classList.add('hidden');
    showToast(`Cabang / Mitra ${partnerName} berhasil disimpan.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitBranchPartner = submitBranchPartner;

async function renderBranchesPartnersTable() {
    const tbody = document.querySelector('#table-admin-branches tbody');
    if (!tbody) return;
    const rows = (await getLocalData('branches_and_partners')) || [];
    if (rows.length === 0) {
        renderEmptyTableRow(tbody, 6, 'Belum ada data cabang atau mitra B2B.');
        return;
    }
    const frag = document.createDocumentFragment();
    rows.forEach((bp) => {
        const delBtn = createDomEl('button', {
            className: 'action-btn-circle trash',
            title: 'Hapus Cabang/Mitra',
            children: [createDomEl('i', { className: 'fa-regular fa-trash-can' })]
        });
        delBtn.addEventListener('click', async () => {
            if (!confirm(`Hapus cabang/mitra ${bp.partner_name}?`)) return;
            await deleteLocalData('branches_and_partners', bp.partner_id);
            await queueSyncTask('DELETE_MASTER_RECORD', { table: 'branches_and_partners', id: bp.partner_id });
            await refreshAllData();
            runBackgroundSync();
        });
        const tr = createDomEl('tr', {
            children: [
                createDomEl('td', { children: [createDomEl('strong', { text: bp.partner_id })] }),
                createDomEl('td', { children: [createDomEl('span', { className: 'badge secondary', text: bp.partner_type || '-' })] }),
                createDomEl('td', { text: bp.partner_name || '-' }),
                createDomEl('td', { text: formatRupiah(bp.credit_limit_idr || 0) }),
                createDomEl('td', { text: bp.contact_email || '-' }),
                createDomEl('td', { style: { textAlign: 'center' }, children: [delBtn] })
            ]
        });
        frag.appendChild(tr);
    });
    tbody.replaceChildren(frag);
}
window.renderBranchesPartnersTable = renderBranchesPartnersTable;

async function renderPendingVaultApprovals() {
    const tbody = document.querySelector('#table-vault-mutations-pending tbody');
    if (!tbody) return;
    const all = (await getLocalData('master_approval_periods')) || [];
    const pending = all.filter((r) => r.record_type === 'MAKER_CHECKER' && r.target_table === 'VaultLedgerMutations' && r.status === 'PENDING');
    if (pending.length === 0) {
        renderEmptyTableRow(tbody, 5, 'Tidak ada mutasi brankas menunggu persetujuan.');
        return;
    }
    const frag = document.createDocumentFragment();
    pending.forEach((rec) => {
        const actionCell = createDomEl('td', { style: { textAlign: 'center' } });
        if (isAdminOrOwner()) {
            const btnOk = createDomEl('button', {
                className: 'premium-btn btn-sm',
                text: 'Setujui',
                style: { padding: '3px 8px', fontSize: '11px', marginRight: '4px' }
            });
            btnOk.addEventListener('click', async () => {
                await handleResolveApproval(rec.id, 'APPROVED');
                await renderPendingVaultApprovals();
            });
            const btnNo = createDomEl('button', {
                className: 'premium-btn btn-sm btn-sec',
                text: 'Tolak',
                style: { padding: '3px 8px', fontSize: '11px' }
            });
            btnNo.addEventListener('click', async () => {
                await handleResolveApproval(rec.id, 'REJECTED');
                await renderPendingVaultApprovals();
            });
            actionCell.appendChild(btnOk);
            actionCell.appendChild(btnNo);
        } else {
            actionCell.appendChild(createDomEl('span', { text: 'Menunggu Owner', style: { fontSize: '11px', color: 'var(--text-muted)' } }));
        }
        frag.appendChild(
            createDomEl('tr', {
                children: [
                    createDomEl('td', { children: [createDomEl('strong', { text: rec.id })] }),
                    createDomEl('td', { text: rec.target_id || '-' }),
                    createDomEl('td', { text: rec.requested_by || '-' }),
                    createDomEl('td', { children: [createDomEl('span', { className: 'badge warning', text: rec.status })] }),
                    actionCell
                ]
            })
        );
    });
    tbody.replaceChildren(frag);
}
window.renderPendingVaultApprovals = renderPendingVaultApprovals;

function showSkuSpecModal() {
    document.getElementById('sku-spec-modal')?.classList.remove('hidden');
}
window.showSkuSpecModal = showSkuSpecModal;

async function submitSkuSpec(e) {
    if (e) e.preventDefault();
    const skuCode = document.getElementById('spec-sku')?.value.trim().toUpperCase();
    const tierCode = document.getElementById('spec-tier')?.value || 'RETAIL_STD';
    const laborIdr = Math.round(parseFloat(document.getElementById('spec-labor')?.value) || 0);
    const labIdr = Math.round(parseFloat(document.getElementById('spec-lab')?.value) || 0);
    if (!skuCode) {
        showToast('Kode SKU / Model wajib diisi.', 'warning');
        return;
    }
    const payload = {
        spec_id: `SPEC-${skuCode}`,
        sku_code: skuCode,
        metal_id: tierCode,
        net_weight_gr: 0,
        stone_cost_idr: 0,
        labor_cost_idr: laborIdr,
        lab_cert_fee_idr: labIdr
    };
    await saveLocalData('sku_specifications', payload);
    await queueSyncTask('SAVE_MASTER_RECORD', { table: 'sku_specifications', record: payload });
    document.getElementById('sku-spec-modal')?.classList.add('hidden');
    showToast(`Spesifikasi harga SKU ${skuCode} berhasil disimpan.`, 'success');
    await refreshAllData();
    runBackgroundSync();
}
window.submitSkuSpec = submitSkuSpec;

function showManualJournalModal() {
    document.getElementById('manual-journal-modal')?.classList.remove('hidden');
}
window.showManualJournalModal = showManualJournalModal;

async function submitManualJournal(e) {
    if (e) e.preventDefault();
    const memo = document.getElementById('mj-memo')?.value.trim();
    const dRaw = document.getElementById('mj-debit-coa')?.value.trim();
    const cRaw = document.getElementById('mj-credit-coa')?.value.trim();
    const amount = Math.round(parseFloat(document.getElementById('mj-amount')?.value) || 0);
    const weight = parseFloat(document.getElementById('mj-weight')?.value) || 0;
    if (!memo || !dRaw || !cRaw || amount <= 0) {
        showToast('Mohon lengkapi memo, akun Debit, akun Kredit, dan nominal (> 0).', 'warning');
        return;
    }
    const [dCode, ...dNameParts] = dRaw.split(' ');
    const [cCode, ...cNameParts] = cRaw.split(' ');
    const docId = `MJ-${Date.now().toString().slice(-6)}`;
    const payload = {
        header: {
            date: new Date().toISOString(),
            event_type: 'MANUAL_ADJUSTMENT',
            source_doc_id: docId,
            description: memo,
            created_by: State.currentUser?.username || 'finance'
        },
        lines: [
            {
                account_code: dCode,
                account_name: dNameParts.join(' ') || dCode,
                debit_idr: amount,
                credit_idr: 0,
                debit_weight_gr: weight,
                credit_weight_gr: 0,
                memo
            },
            {
                account_code: cCode,
                account_name: cNameParts.join(' ') || cCode,
                debit_idr: 0,
                credit_idr: amount,
                debit_weight_gr: 0,
                credit_weight_gr: weight,
                memo
            }
        ]
    };
    await queueSyncTask('POST_MANUAL_JOURNAL', payload);
    document.getElementById('manual-journal-modal')?.classList.add('hidden');
    showToast(`Jurnal Penyesuaian ${docId} (${formatRupiah(amount)}) dikirim ke Buku Besar.`, 'success');
    runBackgroundSync();
}
window.submitManualJournal = submitManualJournal;

// ============================================================================
// SECTION 24: TAHAP 3 — RESTOCK READY STOCK & PELUNASAN PIUTANG SUSUT TUKANG
// ============================================================================

function openReadyStockRestockModal() {
    showWorkOrderModal();
    const typeSel = document.getElementById('wo-order-type');
    if (typeSel) typeSel.value = 'READY_STOCK';
    const pathSel = document.getElementById('wo-path');
    if (pathSel) pathSel.value = 'CASTING';
    showToast('Mode Restock Ready Stock aktif — isi model & target berat untuk masuk ke Pohon Cor.', 'info');
}
window.openReadyStockRestockModal = openReadyStockRestockModal;

async function renderShrinkageAuditsTable() {
    const tbody = document.querySelector('#table-shrinkage-audits tbody');
    if (!tbody) return;
    const jobs = (await getLocalData('master_productionjobs')) || [];
    const auditRows = jobs.filter((j) => (parseFloat(j.penalty_amount) || 0) > 0 || j.status === 'PENALTY' || j.status === 'CLEARED_PAID');
    if (auditRows.length === 0) {
        renderEmptyTableRow(tbody, 7, 'Tidak ada piutang susut pengrajin yang tercatat.');
        return;
    }
    const frag = document.createDocumentFragment();
    auditRows.slice().reverse().forEach((j) => {
        const isPaid = j.status === 'CLEARED_PAID';
        const actCell = createDomEl('td', { style: { textAlign: 'center' } });
        if (!isPaid && isAdminOrOwner()) {
            const btn = createDomEl('button', {
                className: 'premium-btn btn-sm',
                text: 'Lunasi / Potong',
                style: { padding: '3px 8px', fontSize: '11px' }
            });
            btn.addEventListener('click', () => settleCraftsmanShrinkageDebt(j.id));
            actCell.appendChild(btn);
        } else {
            actCell.appendChild(createDomEl('span', { text: isPaid ? 'Lunas' : '-', style: { fontSize: '11px', color: 'var(--text-muted)' } }));
        }
        frag.appendChild(
            createDomEl('tr', {
                children: [
                    createDomEl('td', { children: [createDomEl('strong', { text: j.id })] }),
                    createDomEl('td', { text: j.repair_number || '-' }),
                    createDomEl('td', { text: j.goldsmith_id || j.goldsmith_name || '-' }),
                    createDomEl('td', { text: `${(parseFloat(j.loss_percentage) || 0).toFixed(2)}%` }),
                    createDomEl('td', { children: [createDomEl('strong', { text: formatRupiah(j.penalty_amount || 0), style: { color: isPaid ? 'var(--green)' : 'var(--red)' } })] }),
                    createDomEl('td', { children: [createDomEl('span', { className: isPaid ? 'badge success' : 'badge danger', text: isPaid ? 'LUNAS' : 'PIUTANG' })] }),
                    actCell
                ]
            })
        );
    });
    tbody.replaceChildren(frag);
}
window.renderShrinkageAuditsTable = renderShrinkageAuditsTable;

async function settleCraftsmanShrinkageDebt(jobId) {
    const jobs = (await getLocalData('master_productionjobs')) || [];
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return;
    const amt = Math.round(parseFloat(job.penalty_amount) || 0);
    if (amt <= 0) return;
    if (!confirm(`Lunasi / potong gaji piutang susut SPK ${jobId} sebesar ${formatRupiah(amt)}?`)) return;

    job.status = 'CLEARED_PAID';
    await saveLocalData('master_productionjobs', job);
    await queueSyncTask('UPDATE_PRODUCTION_JOB', job);
    await queueSyncTask('POST_MANUAL_JOURNAL', {
        header: {
            date: new Date().toISOString(),
            event_type: 'SHRINKAGE_DEBT_SETTLEMENT',
            source_doc_id: `SETTLE-${jobId}`,
            description: `Pelunasan Piutang Susut Pengrajin SPK ${jobId}`,
            created_by: State.currentUser?.username || 'finance'
        },
        lines: [
            { account_code: '1-1101', account_name: 'Kas / Potong Upah Pengrajin', debit_idr: amt, credit_idr: 0, debit_weight_gr: 0, credit_weight_gr: 0, memo: `Pelunasan susut ${jobId}` },
            { account_code: '1-3102', account_name: 'Piutang Susut Pengrajin', debit_idr: 0, credit_idr: amt, debit_weight_gr: 0, credit_weight_gr: 0, memo: `Pelunasan susut ${jobId}` }
        ]
    });
    showToast(`Piutang susut ${jobId} (${formatRupiah(amt)}) berhasil dilunasi.`, 'success');
    await renderShrinkageAuditsTable();
    runBackgroundSync();
}
window.settleCraftsmanShrinkageDebt = settleCraftsmanShrinkageDebt;
