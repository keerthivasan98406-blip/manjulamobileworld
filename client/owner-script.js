// Owner Portal - Manjula Mobile World
class OwnerPortalApp {
  constructor() {
    this.currentPage = "admin-login"
    this.isAdminLoggedIn = localStorage.getItem('manjula_admin_logged_in') === 'true'
    this.editingProductId = null
    this.previousPage = "admin-products"
    this.otpSent = false
    this.loginPhoneSaved = ""
    this.loginPasswordSaved = ""
    this.adminSearch = ""
    this.trackingFilter = "all"
    this.trackingSearch = ""
    this.mobileMenuOpen = false

    // Log admin login state on app start
    if (this.isAdminLoggedIn) {
      console.log('✅ Admin login state restored from localStorage')
      this.currentPage = "admin"
    }

    // MongoDB API URL - Auto-detect local vs production
    const isLocalhost = window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname.startsWith('192.168.') ||
      window.location.hostname.startsWith('10.') ||
      window.location.hostname.endsWith('.local') ||
      window.location.port === '3001';
    const isRender = window.location.hostname.includes('onrender.com');
    const LIVE_BACKEND_URL = 'https://manjulamobilesworld-whwt.onrender.com';

    // Express serves frontend and backend from the same origin on both localhost & Render
    const baseURL = (isLocalhost || isRender)
      ? (window.location.port ? `${window.location.protocol}//${window.location.hostname}:${window.location.port}` : window.location.origin)
      : LIVE_BACKEND_URL;
    this.API_URL = `${baseURL}/api`;

    // Socket.IO connection for real-time updates with reconnection
    if (typeof io !== 'undefined') {
      this.socket = io(baseURL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: 10
      })
      this.setupSocketListeners()
    } else {
      console.warn('⚠️ Socket.IO not loaded, real-time updates disabled');
      this.socket = null;
    }

    this.products = [];
    this.trackingData = [];
    this.orders = [];
    this.salesRecords = [];
    this.salesSearch = "";
    this.serviceRecords = [];
    this.serviceSearch = "";
    this.displayStock = [];
    this.stockSearch = "";
    this.sparePartsStock = [];
    this.spareParts = this.sparePartsStock;
    this.sparePartsSearch = "";
    this.customCategories = JSON.parse(localStorage.getItem('manjula_custom_categories') || '[]');
    this.stockTotalValueUnlocked = false;
    this.spareTotalValueUnlocked = false;
    this.trackingAmountUnlocked = false;
    this.newTrackingSpares = []; // spare parts used in current tracking entry
    this.editTrackingSpares = []; // spare parts used when editing an existing tracking entry
    this._fullProductSearch = '';
    this._fullProductHighlight = null;
    this._fullProductNotFound = null;
    this.shopProducts = [];

    // Distributor System State
    this.distributors = [];
    this.distributorSearch = "";
    this.selectedDistributorId = null;
    this.distributorPurchases = [];
    this.distributorPurchaseSearch = "";
    this.distributorPurchaseFilterMonth = "all";
    this.distributorPurchaseFilterYear = "all";
    this.distributorProducts = [];
    this.distributorProductsSearch = "";
    this.distributorProductsFilterDistributor = "all";
    this.purchaseBills = [];
    this.purchaseBillsSearch = "";
    this.purchaseBillsFilterMonth = "all";
    this.purchaseBillsFilterYear = "all";
    this.viewingBillNumber = null;
    this.purchaseDraftRows = [];
    this.purchaseEntryDate = null;

    // Owner Products Page State
    this.ownerProductsSearch = "";
    this.ownerProductsCatFilter = "all";
    this.ownerProductsDistFilter = "all";

    // Display Page Distributor Section State
    this.showDisplayDistributorSection = false;
    this.displayDistributorTab = "history";
    this.displayDistributorSearch = "";
    this.displayDistributorFilterMonth = "all";
    this.displayDistributorFilterYear = "all";

    // POS System State & Edit Bill State
    this.editingBillNumber = null;
    this.posCart = [];
    this.posSearch = "";
    this.posTabFilter = "all";
    this.posDiscount = 0;
    this.posPaymentMethod = "Cash";
    this.posCustomerName = "";
    this.posCustomerPhone = "";
    this.posReceipt = null;

    this.init()
  }

  // Socket.IO Real-time Listeners
  setupSocketListeners() {
    if (!this.socket) {
      console.warn('⚠️ No socket connection, skipping listeners');
      return;
    }

    this.socket.on('connect', () => {
      console.log('✅ Connected to server for real-time updates');
      console.log('Socket ID:', this.socket.id);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('❌ Disconnected from server:', reason);
    });

    this.socket.on('reconnect', (attemptNumber) => {
      console.log('🔄 Reconnected to server after', attemptNumber, 'attempts');
      // Reload data after reconnection
      this.loadProductsFromStorage();
      this.loadTrackingFromStorage();
      this.loadOrdersFromStorage();
    });

    this.socket.on('connect_error', (error) => {
      console.error('❌ Connection error:', error.message);
    });

    this.socket.on('product-added', (product) => {
      console.log('📦 [OWNER PORTAL] New product added via socket:', product);
      const exists = this.products.find(p =>
        String(p.id) === String(product.id) ||
        String(p._id) === String(product._id) ||
        String(p.id) === String(product._id) ||
        String(p._id) === String(product.id)
      );
      if (!exists) {
        this.products.push(product);
        localStorage.setItem('manjula_products', JSON.stringify(this.products));
        console.log('✅ [OWNER PORTAL] Product added to local array, total products:', this.products.length);
        if (this.currentPage === 'admin' || this.currentPage === 'admin-products') {
          console.log('🔄 [OWNER PORTAL] Re-rendering admin page');
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('product-updated', (product) => {
      console.log('🔄 Product updated:', product);
      const index = this.products.findIndex(p => p.id === product.id || p._id === product._id);
      if (index !== -1) {
        this.products[index] = product;
        localStorage.setItem('manjula_products', JSON.stringify(this.products));
        if (this.currentPage === 'admin' || this.currentPage === 'admin-products') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('product-deleted', (data) => {
      console.log('🗑️ Product deleted:', data.id);
      this.products = this.products.filter(p => p.id !== data.id && p._id !== data.id);
      localStorage.setItem('manjula_products', JSON.stringify(this.products));
      if (this.currentPage === 'admin' || this.currentPage === 'admin-products') {
        this.renderPage(this.currentPage);
      }
    });

    this.socket.on('tracking-added', (tracking) => {
      console.log('📍 New tracking added:', tracking);
      const exists = this.trackingData.find(t => t.qrId === tracking.qrId);
      if (!exists) {
        this.trackingData.push(tracking);
        if (this.currentPage === 'admin' || this.currentPage === 'admin-tracking') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('tracking-updated', (tracking) => {
      console.log('🔄 Tracking updated:', tracking);
      const index = this.trackingData.findIndex(t => t.qrId === tracking.qrId);
      if (index !== -1) {
        this.trackingData[index] = tracking;
        if (this.currentPage === 'admin' || this.currentPage === 'admin-tracking') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('tracking-deleted', (data) => {
      console.log('🗑️ Tracking deleted:', data.qrId);
      this.trackingData = this.trackingData.filter(t => t.qrId !== data.qrId);
      if (this.currentPage === 'admin' || this.currentPage === 'admin-tracking') {
        this.renderPage(this.currentPage);
      }
    });

    this.socket.on('order-added', (order) => {
      console.log('🛒 New order received:', order);
      const exists = this.orders.find(o => o.orderId === order.orderId);
      if (!exists) {
        this.orders.push(order);
        if (this.currentPage === 'admin' || this.currentPage === 'admin-orders') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('order-updated', (order) => {
      console.log('🔄 Order updated:', order);
      const index = this.orders.findIndex(o => o.orderId === order.orderId);
      if (index !== -1) {
        this.orders[index] = order;
        if (this.currentPage === 'admin' || this.currentPage === 'admin-orders') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('order-deleted', (data) => {
      console.log('🗑️ Order deleted:', data.orderId);
      this.orders = this.orders.filter(o => o.orderId !== data.orderId);
      if (this.currentPage === 'admin' || this.currentPage === 'admin-orders') {
        this.renderPage(this.currentPage);
      }
    });

    this.socket.on('purchase-bill-added', (bill) => {
      console.log('🧾 [OWNER PORTAL] New purchase bill added via socket:', bill);
      const exists = (this.purchaseBills || []).find(b => String(b.billNumber) === String(bill.billNumber));
      if (!exists) {
        if (!this.purchaseBills) this.purchaseBills = [];
        this.purchaseBills.unshift(bill);
        localStorage.setItem('manjula_purchase_bills', JSON.stringify(this.purchaseBills));
        if (this.currentPage === 'admin-display-stock' || this.currentPage === 'admin-purchase-bills' || this.currentPage === 'admin-distributor-profile') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('purchase-bill-updated', (bill) => {
      console.log('🔄 [OWNER PORTAL] Purchase bill updated via socket:', bill);
      if (!this.purchaseBills) return;
      const index = this.purchaseBills.findIndex(b => String(b.billNumber) === String(bill.billNumber));
      if (index !== -1) {
        this.purchaseBills[index] = bill;
        localStorage.setItem('manjula_purchase_bills', JSON.stringify(this.purchaseBills));
        if (this.currentPage === 'admin-display-stock' || this.currentPage === 'admin-purchase-bills' || this.currentPage === 'admin-distributor-profile') {
          this.renderPage(this.currentPage);
        }
      }
    });

    this.socket.on('purchase-bill-deleted', (data) => {
      console.log('🗑️ [OWNER PORTAL] Purchase bill deleted via socket:', data.billNumber);
      if (!this.purchaseBills) return;
      this.purchaseBills = this.purchaseBills.filter(b => String(b.billNumber) !== String(data.billNumber));
      localStorage.setItem('manjula_purchase_bills', JSON.stringify(this.purchaseBills));
      if (this.currentPage === 'admin-display-stock' || this.currentPage === 'admin-purchase-bills' || this.currentPage === 'admin-distributor-profile') {
        this.renderPage(this.currentPage);
      }
    });

    this.socket.on('distributor-updated', (distributor) => {
      console.log('🏢 [OWNER PORTAL] Distributor updated via socket:', distributor);
      if (!this.distributors) this.distributors = [];
      const index = this.distributors.findIndex(d => String(d.distributorId) === String(distributor.distributorId));
      if (index !== -1) {
        this.distributors[index] = distributor;
      } else {
        this.distributors.push(distributor);
      }
      localStorage.setItem('manjula_distributors', JSON.stringify(this.distributors));
      if (this.currentPage === 'admin-display-stock' || this.currentPage === 'admin-distributors' || this.currentPage === 'admin-distributor-profile') {
        this.renderPage(this.currentPage);
      }
    });
  }

  async init() {
    try {
      console.log('🚀 Initializing Manjula Mobile World App...');

      // Setup event listeners first
      this.setupEventListeners();

      // Render login page immediately (don't wait for server)
      await this.renderPage(this.currentPage);

      // Load data in background without blocking UI
      this.loadDataInBackground();

      // Check for ?scan= URL parameter (from barcode scan on any device)
      const urlParams = new URLSearchParams(window.location.search);
      const scanId = urlParams.get('scan');
      if (scanId) {
        // Remove the param from URL without reload
        window.history.replaceState({}, '', window.location.pathname);
        // Wait for data to load then show the tracking record
        const tryLookup = async (attempts = 0) => {
          const t = this.trackingData.find(tr => tr.qrId === scanId);
          if (t) {
            // Navigate to tracking page and show the detail modal
            this.currentPage = 'admin-tracking';
            await this.renderPage('admin-tracking');
            setTimeout(() => this.showTrackingLookupResult(t), 300);
          } else if (attempts < 8) {
            setTimeout(() => tryLookup(attempts + 1), 600);
          }
        };
        setTimeout(() => tryLookup(), 800);
      }

    } catch (error) {
      console.error('❌ Error during initialization:', error);
      this.showErrorMessage('Failed to load application. Please refresh the page.');
    }
  }

  async loadDataInBackground() {
    try {
      console.log('📡 Loading data in background...');

      // Try to load data, but don't block the UI
      await Promise.all([
        this.loadProductsFromStorage().catch(err => {
          console.log('⚠️ Products load failed:', err.message);
          this.products = [];
        }),
        this.loadTrackingFromStorage().catch(err => {
          console.log('⚠️ Tracking load failed:', err.message);
          this.trackingData = [];
        }),
        this.loadOrdersFromStorage().catch(err => {
          console.log('⚠️ Orders load failed:', err.message);
          this.orders = [];
        }),
        this.loadSalesFromStorage().catch(err => {
          console.log('⚠️ Sales load failed:', err.message);
          this.salesRecords = [];
        }),
        this.loadServicesFromStorage().catch(err => {
          console.log('⚠️ Services load failed:', err.message);
          this.serviceRecords = [];
        }),
        this.loadDisplayStockFromStorage().catch(err => {
          console.log('⚠️ Display stock load failed:', err.message);
          this.displayStock = [];
        }),
        this.loadSparePartsFromStorage().catch(err => {
          console.log('⚠️ Spare parts load failed:', err.message);
          this.sparePartsStock = [];
        }),
        this.loadDistributorsFromStorage().catch(err => {
          console.log('⚠️ Distributors load failed:', err.message);
          this.distributors = [];
        }),
        this.loadDistributorProductsFromStorage().catch(err => {
          console.log('⚠️ Distributor products load failed:', err.message);
          this.distributorProducts = [];
        }),
        this.loadPurchaseBillsFromStorage().catch(err => {
          console.log('⚠️ Purchase bills load failed:', err.message);
          this.purchaseBills = [];
        }),
        this.loadShopProductsFromStorage().catch(err => {
          console.log('⚠️ Shop products load failed:', err.message);
          this.shopProducts = [];
        })
      ]);

      console.log('✅ Background data load complete');

      // Refresh the page if user is logged in to show loaded data
      if (this.isAdminLoggedIn && this.currentPage !== 'admin-login') {
        await this.renderPage(this.currentPage);
      }
    } catch (error) {
      console.error('❌ Background data load error:', error);
    }
  }

  async checkServerStatus() {
    try {
      const response = await fetch(`${this.API_URL}/health`, {
        method: 'GET',
        timeout: 5000
      });

      if (response.ok) {
        const health = await response.json();
        console.log('✅ Server is awake:', health.uptime, 'seconds uptime');
      }
    } catch (error) {
      console.log('⏰ Server might be waking up from sleep, but continuing...');
      // Don't block the UI - just log the issue
    }
  }

  showWakeUpMessage() {
    const app = document.getElementById("app");
    if (app) {
      app.innerHTML = `
        <div class="loading-screen">
          <div class="loading-container">
            <div class="loading-logo-wrapper">
              <div class="loading-logo-glow"></div>
              <div class="loading-logo-ring"></div>
              <img src="./public/assets/images/logo.png" 
                   onerror="this.src='/public/assets/images/logo.png'" 
                   alt="Manjula Mobile World Logo" 
                   class="loading-logo-img">
            </div>
            
            <div class="loading-text">
              <h2>Waking Up Server</h2>
              <p class="loading-subtitle">Please wait while we start the server...</p>
              <div class="loading-progress">
                <div class="progress-bar"></div>
              </div>
              <p class="loading-status">This may take 30-60 seconds on first visit</p>
              <p class="loading-time">Thank you for your patience! 🙏</p>
            </div>
          </div>
        </div>
      `;
    }
  }

  async loadDataWithRetry() {
    const maxRetries = 3;
    let retryCount = 0;

    while (retryCount < maxRetries) {
      try {
        await Promise.all([
          this.loadProductsFromStorage(),
          this.loadTrackingFromStorage(),
          this.loadOrdersFromStorage()
        ]);
        return; // Success, exit retry loop
      } catch (error) {
        retryCount++;
        console.log(`⚠️ Load attempt ${retryCount} failed:`, error.message);

        if (retryCount < maxRetries) {
          console.log(`🔄 Retrying in ${retryCount * 2} seconds...`);
          await new Promise(resolve => setTimeout(resolve, retryCount * 2000));
        } else {
          console.error('❌ All retry attempts failed');
          throw error;
        }
      }
    }
  }

  showLoadingScreen() {
    const app = document.getElementById("app");
    if (app) {
      app.innerHTML = `
        <div class="loading-screen">
          <div class="loading-container">
            <div class="loading-logo-wrapper">
              <div class="loading-logo-glow"></div>
              <div class="loading-logo-ring"></div>
              <img src="./public/assets/images/logo.png" 
                   onerror="this.src='/public/assets/images/logo.png'" 
                   alt="Manjula Mobile World Logo" 
                   class="loading-logo-img">
            </div>
            
            <div class="loading-text">
              <h2>Owner Portal</h2>
              <p class="loading-subtitle">Manjula Mobile World Management</p>
              <div class="loading-progress">
                <div class="progress-bar"></div>
              </div>
              <p class="loading-status">Loading admin data...</p>
            </div>
          </div>
        </div>
      `;
    }
  }

  setupEventListeners() {
    const app = document.getElementById("app")

    if (!app) {
      console.error('❌ App container not found!');
      return;
    }

    // Event delegation for all click events
    app.addEventListener("click", async (e) => {
      // Navigation and page routing
      const pageElement = e.target.closest('[data-page]');
      if (pageElement && pageElement.dataset.page) {
        e.preventDefault()
        console.log('📄 Navigating to page:', pageElement.dataset.page);
        this.closeMobileMenu();
        await this.renderPage(pageElement.dataset.page)
      }

      // Filter buttons
      const filterElement = e.target.closest('[data-filter]');
      if (filterElement && filterElement.dataset.filter) {
        e.preventDefault();
        this.filterTracking(filterElement.dataset.filter);
      }

      // Admin actions
      const actionElement = e.target.closest('[data-action]');
      if (actionElement && actionElement.dataset.action === "toggle-mobile-menu") {
        e.preventDefault();
        this.toggleMobileMenu();
      }
      if (actionElement && actionElement.dataset.action === "close-mobile-menu") {
        e.preventDefault();
        this.closeMobileMenu();
      }
      if (actionElement && actionElement.dataset.action === "admin-login") {
        this.handleAdminLogin()
      }
      if (actionElement && actionElement.dataset.action === "admin-request-otp") {
        this.requestAdminOtp()
      }
      if (actionElement && actionElement.dataset.action === "admin-logout") {
        this.closeMobileMenu();
        this.handleAdminLogout()
      }
      if (actionElement && actionElement.dataset.action === "add-product-form") {
        this.previousPage = this.currentPage
        this.renderPage("admin-add-product")
      }
      if (actionElement && actionElement.dataset.action === "edit-product") {
        const productId = actionElement.dataset.productId
        this.editingProductId = productId
        this.previousPage = this.currentPage
        this.renderPage("admin-edit-product")
      }
      if (actionElement && actionElement.dataset.action === "delete-product") {
        const productId = actionElement.dataset.productId
        this.deleteProduct(productId)
      }
      if (actionElement && actionElement.dataset.action === "save-product") {
        this.saveProduct()
      }

      // Tracking actions
      if (actionElement && actionElement.dataset.action === "save-new-tracking") {
        this.saveNewTracking()
      }
      if (actionElement && actionElement.dataset.action === "toggle-tracking-form") {
        this.toggleTrackingForm()
      }
      if (actionElement && actionElement.dataset.action === "edit-tracking") {
        const qrId = actionElement.dataset.qrId
        this.editTracking(qrId)
      }
      if (actionElement && actionElement.dataset.action === "delete-tracking") {
        const qrId = actionElement.dataset.qrId
        this.deleteTracking(qrId)
      }

      // Distributor actions
      if (actionElement && actionElement.dataset.action === "open-add-distributor-modal") {
        this.showAddDistributorModal();
      }
      if (actionElement && actionElement.dataset.action === "close-distributor-modal") {
        this.closeAddDistributorModal();
      }
      if (actionElement && actionElement.dataset.action === "submit-add-distributor") {
        this.submitAddDistributor();
      }
      if (actionElement && actionElement.dataset.action === "view-distributor-history") {
        this.selectedDistributorId = actionElement.dataset.id;
        this.renderPage("admin-distributor-profile");
      }
      if (actionElement && actionElement.dataset.action === "open-add-purchase") {
        if (!this.selectedDistributorId && this.distributors && this.distributors.length > 0) {
          const lastDraftDistId = localStorage.getItem('manjula_purchase_last_distributor_id');
          const matchedLast = lastDraftDistId && this.distributors.find(d => String(d.distributorId) === String(lastDraftDistId));
          this.selectedDistributorId = matchedLast ? matchedLast.distributorId : this.distributors[0].distributorId;
        }
        if (!this.selectedDistributorId) {
          this.showAddDistributorModal();
          return;
        }
        if (!this.loadPurchaseDraftFromStorage(this.selectedDistributorId)) {
          this.purchaseEntryDate = null;
          this.initPurchaseForm();
        }
        this.renderPage("admin-add-distributor-purchase");
      }
      if (actionElement && actionElement.dataset.action === "add-purchase-row") {
        this.addPurchaseRow();
      }
      if (actionElement && actionElement.dataset.action === "delete-purchase-row") {
        this.deletePurchaseRow(parseInt(actionElement.dataset.index));
      }
      if (actionElement && actionElement.dataset.action === "save-distributor-purchase") {
        this.saveDistributorPurchase();
      }
      if (actionElement && actionElement.dataset.action === "view-purchase-bill") {
        this.viewingBillNumber = actionElement.dataset.bill;
        this.renderPage("admin-view-bill");
      }
      if (actionElement && actionElement.dataset.action === "edit-purchase-bill") {
        this.editingBillNumber = actionElement.dataset.bill;
        this.initEditPurchaseForm();
        this.renderPage("admin-edit-distributor-purchase");
      }
      if (actionElement && actionElement.dataset.action === "delete-purchase-bill") {
        this.confirmDeletePurchaseBill(actionElement.dataset.bill);
      }
      if (actionElement && actionElement.dataset.action === "add-edit-purchase-row") {
        this.addEditPurchaseRow();
      }
      if (actionElement && actionElement.dataset.action === "delete-edit-purchase-row") {
        this.deleteEditPurchaseRow(parseInt(actionElement.dataset.index));
      }
      if (actionElement && actionElement.dataset.action === "save-edit-distributor-purchase") {
        this.saveEditDistributorPurchase();
      }
      if (actionElement && actionElement.dataset.action === "print-purchase-bill") {
        this.printPurchaseBill();
      }
      if (actionElement && actionElement.dataset.action === "download-purchase-bill-pdf") {
        this.downloadPurchaseBillPdf();
      }
      // POS Actions
      if (actionElement && actionElement.dataset.action === "add-to-pos-cart") {
        this.addToPOSCart(actionElement.dataset.type, actionElement.dataset.id);
      }
      if (actionElement && actionElement.dataset.action === "bill-owner-in-pos") {
        this.billItemInPOS('owner', actionElement.dataset.id);
      }
      if (actionElement && actionElement.dataset.action === "update-pos-cart-qty") {
        this.updatePOSCartQty(parseInt(actionElement.dataset.index), parseInt(actionElement.dataset.delta));
      }
      if (actionElement && actionElement.dataset.action === "remove-from-pos-cart") {
        this.removeFromPOSCart(parseInt(actionElement.dataset.index));
      }
      if (actionElement && actionElement.dataset.action === "clear-pos-cart") {
        this.clearPOSCart();
      }
      if (actionElement && actionElement.dataset.action === "submit-pos-checkout") {
        this.submitPOSCheckout();
      }
      if (actionElement && actionElement.dataset.action === "print-pos-receipt") {
        this.printPOSReceipt();
      }
      if (actionElement && actionElement.dataset.action === "close-pos-receipt-modal") {
        this.closePOSReceiptModal();
      }
      if (actionElement && actionElement.dataset.action === "print-display-barcode") {
        this.printDisplayStockLabel(actionElement.dataset.id);
      }
    })

    // Handle input events for search
    app.addEventListener('input', (e) => {
      if (e.target.id === 'posSearchInput') {
        this.posSearch = e.target.value;
        this.renderPage('admin-pos');
      }
      if (e.target.id === 'distributorSearchInput') {
        this.distributorSearch = e.target.value;
        this.renderPage('admin-distributors');
      }
      if (e.target.id === 'distPurchaseSearchInput') {
        this.distributorPurchaseSearch = e.target.value;
        this.renderPage('admin-distributor-profile');
      }
      if (e.target.id === 'distProductSearchInput') {
        this.distributorProductsSearch = e.target.value;
        this.renderPage('admin-distributor-products');
      }
      if (e.target.id === 'purchaseBillsSearchInput') {
        this.purchaseBillsSearch = e.target.value;
        this.renderPage('admin-purchase-bills');
      }
      if (e.target.id === 'displayDistributorSearchInput') {
        this.displayDistributorSearch = e.target.value;
        this.renderPage('admin-display-stock');
      }
      if (e.target.classList.contains('pur-row-input')) {
        this.handlePurchaseRowInput(e.target);
      }
      if (e.target.classList.contains('edit-pur-row-input')) {
        this.handleEditPurchaseRowInput(e.target);
      }
      if (e.target.id === 'trackingSearchInput') {
        // Just update the search value, debouncing will handle the rest
        this.handleTrackingSearch(e.target.value);
      }
      if (e.target.id === 'adminSearch') {
        this.adminSearch = e.target.value;
      }
      if (e.target.id === 'newTrackingContact') {
        this.showContactSuggestions(e.target, 'newTrackingCustomer', 'newTrackingAddress');
        this.handleContactAutofill(e.target.value, 'newTrackingCustomer', 'newTrackingAddress');
      }
      if (e.target.id === 'et_contact') {
        this.showContactSuggestions(e.target, 'et_customerName', 'et_address');
        this.handleContactAutofill(e.target.value, 'et_customerName', 'et_address');
      }
    })

    // Close suggestions dropdown on focus loss
    app.addEventListener('focusout', (e) => {
      if (e.target.id === 'newTrackingContact' || e.target.id === 'et_contact') {
        setTimeout(() => {
          const dropdown = document.getElementById('contactSuggestionsDropdown');
          if (dropdown) dropdown.style.display = 'none';
        }, 200);
      }
      if (
        e.target.id === 'stk_displayName' ||
        e.target.id === 'sp_partName' ||
        (e.target.classList && (e.target.classList.contains('pur-row-input') || e.target.classList.contains('edit-pur-row-input')))
      ) {
        setTimeout(() => {
          if (typeof this._hideGlobalFullProductSuggestMenu === 'function') {
            this._hideGlobalFullProductSuggestMenu();
          }
        }, 160);
      }
    })

    // Handle Enter key in purchase entry rows (advance columns, jump to next row on Customer Price)
    app.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && typeof this._hideGlobalFullProductSuggestMenu === 'function') {
        this._hideGlobalFullProductSuggestMenu();
      }
      if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('pur-row-input')) {
        const field = e.target.dataset.field;
        if (field === 'name' && typeof this._hideGlobalFullProductSuggestMenu === 'function') {
          this._hideGlobalFullProductSuggestMenu();
        }
        if (field === 'barcode') return; // handled by barcode scan lookup
        e.preventDefault();
        const idx = parseInt(e.target.dataset.index, 10);
        if (isNaN(idx)) return;

        const fieldOrder = ['name', 'qty', 'emptyQty', 'dPrice', 'cPrice'];
        const curPos = fieldOrder.indexOf(field);

        if (field === 'cPrice') {
          // Ensure next row exists (create if currently on the last row)
          const nextIdx = idx + 1;
          if (nextIdx >= this.purchaseDraftRows.length) {
            const newRow = this._createEmptyPurchaseRow();
            this.purchaseDraftRows.push(newRow);
            const tbody = document.getElementById('distributorPurchaseTableBody');
            if (tbody) {
              const tr = document.createElement('tr');
              tr.setAttribute('data-row-id', newRow.id);
              tr.style.borderBottom = '1px solid #334155';
              tr.style.background = this._getPurchaseRowBackground(newRow.category);
              tr.innerHTML = this._buildPurchaseRowCellsHTML(newRow, nextIdx);
              tbody.appendChild(tr);
            }
            this.savePurchaseDraftToStorage();
          }
          const nextRowName = document.querySelector(`.pur-row-input[data-index="${nextIdx}"][data-field="name"]`);
          if (nextRowName) {
            nextRowName.focus();
            nextRowName.select();
          }
        } else if (curPos !== -1 && curPos + 1 < fieldOrder.length) {
          const nextField = fieldOrder[curPos + 1];
          const nextInput = document.querySelector(`.pur-row-input[data-index="${idx}"][data-field="${nextField}"]`);
          if (nextInput) {
            nextInput.focus();
            if (typeof nextInput.select === 'function') nextInput.select();
          }
        }
      }
    });

    // Handle Enter key in search inputs
    app.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        // Prevent Enter from navigating away on any search input
        if (e.target.id === 'adminSearch' ||
          e.target.id === 'trackingSearchInput' ||
          e.target.classList.contains('input')) {
          e.preventDefault();
        }
        // USB barcode scanner: when Enter fired on a purchase row barcode field, auto-lookup
        if (e.target.classList.contains('pur-row-input') && e.target.dataset.field === 'barcode') {
          e.preventDefault();
          const idx = parseInt(e.target.dataset.index);
          const code = e.target.value.trim();
          if (code && !isNaN(idx)) {
            this._applyPurchaseRowScan(idx, code);
          }
        }
        // USB scanner on Full Products page scan input
        if (e.target.id === 'fullProductScanInput') {
          e.preventDefault();
          this._fullProductScanEnter();
        }
      }
    })

    // Global barcode scanner listener
    // When scanner fires on tracking page with nothing focused, route to globalScanInput
    this._scannerBuffer = '';
    this._scannerLastKey = 0;
    document.addEventListener('keydown', (e) => {
      if (this.currentPage !== 'admin-tracking') return;

      const activeId = document.activeElement?.id;
      const tag = document.activeElement?.tagName;
      const inInput = (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT');

      // If already in globalScanInput, let the input's own onkeydown handle it
      if (activeId === 'globalScanInput') return;

      // If in any other input, don't interfere
      if (inInput) return;

      // Nothing focused — capture scanner chars and route to globalScanInput
      const now = Date.now();
      const gap = now - this._scannerLastKey;
      this._scannerLastKey = now;

      if (e.key === 'Enter') {
        // Fire lookup with whatever is in the scan input
        const scanInput = document.getElementById('globalScanInput');
        const code = (scanInput?.value || this._scannerBuffer).trim();
        this._scannerBuffer = '';
        if (scanInput) scanInput.value = '';
        if (code.length >= 3) {
          this.lookupBarcode(code);
        }
      } else if (e.key.length === 1) {
        if (gap > 1200) this._scannerBuffer = ''; // generous reset for slow scanner guns
        this._scannerBuffer += e.key;

        // Route to scan input and focus it so user can see what's being scanned
        const scanInput = document.getElementById('globalScanInput');
        if (scanInput) {
          scanInput.value = this._scannerBuffer;
          scanInput.focus();
        }
      }
    });

    // Close mobile menu on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.mobileMenuOpen) {
        this.closeMobileMenu();
      }
    });

    // Close mobile menu when clicking outside
    document.addEventListener('click', (e) => {
      if (this.mobileMenuOpen) {
        const mobileMenu = document.querySelector('.mobile-nav-menu');
        const toggleBtn = document.querySelector('.mobile-menu-toggle');
        if (mobileMenu && !mobileMenu.contains(e.target) && (!toggleBtn || !toggleBtn.contains(e.target))) {
          this.closeMobileMenu();
        }
      }
    });
  }

  toggleMobileMenu() {
    this.mobileMenuOpen = !this.mobileMenuOpen;
    const mobileMenu = document.querySelector('.mobile-nav-menu');
    const menuToggle = document.querySelector('.mobile-menu-toggle');
    if (mobileMenu) {
      if (this.mobileMenuOpen) {
        mobileMenu.classList.add('active');
        if (menuToggle) menuToggle.classList.add('active');
      } else {
        mobileMenu.classList.remove('active');
        if (menuToggle) menuToggle.classList.remove('active');
      }
    }
  }

  closeMobileMenu() {
    this.mobileMenuOpen = false;
    const mobileMenu = document.querySelector('.mobile-nav-menu');
    const menuToggle = document.querySelector('.mobile-menu-toggle');
    if (mobileMenu) {
      mobileMenu.classList.remove('active');
    }
    if (menuToggle) {
      menuToggle.classList.remove('active');
    }
  }

  async requestAdminOtp() {
    const phone = document.getElementById("adminPhone")?.value || ""
    const password = document.getElementById("adminPassword")?.value || ""

    if (!phone || !password) {
      alert("Please enter both Phone Number and Password.");
      return;
    }

    try {
      const response = await fetch(`${this.API_URL}/admin/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password })
      });

      const result = await response.json();

      if (response.ok && result.success) {
        this.otpSent = true;
        this.loginPhoneSaved = phone;
        this.loginPasswordSaved = password;
        if (result.warning) {
          alert(`⚠️ OTP Generated!\n\n${result.message}`);
        } else {
          alert("✅ OTP sent to your registered email address (manjulamobiles125@gmail.com)");
        }
        await this.renderPage("admin-login");
      } else {
        alert(result.message || "Invalid phone number or password. Please try again.");
      }
    } catch (error) {
      console.error('❌ OTP request failed:', error);
      alert("Request failed. Please check your connection and try again.");
    }
  }

  resetLoginFlow(e) {
    if (e) e.preventDefault();
    this.otpSent = false;
    this.loginPhoneSaved = "";
    this.loginPasswordSaved = "";
    this.renderPage("admin-login");
  }

  async handleAdminLogin() {
    const phone = this.loginPhoneSaved || document.getElementById("adminPhone")?.value || ""
    const password = this.loginPasswordSaved || document.getElementById("adminPassword")?.value || ""
    const otp = document.getElementById("adminOtp")?.value || ""

    if (!otp) {
      alert("Please enter the 6-digit OTP code.");
      return;
    }

    try {
      const response = await fetch(`${this.API_URL}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password, otp })
      });

      const result = await response.json();

      if (response.ok && result.success) {
        this.isAdminLoggedIn = true;
        localStorage.setItem('manjula_admin_logged_in', 'true');
        this.otpSent = false;
        this.loginPhoneSaved = "";
        this.loginPasswordSaved = "";
        console.log('✅ Admin logged in via server auth with OTP');
        await this.renderPage("admin");
      } else {
        alert(result.message || "Invalid OTP code. Please check and try again.");
      }
    } catch (error) {
      console.error('❌ Login request failed:', error);
      alert("Login failed. Please check your connection and try again.");
    }
  }

  async handleAdminLogout() {
    this.isAdminLoggedIn = false
    localStorage.removeItem('manjula_admin_logged_in')
    console.log('✅ Admin logged out - state removed from localStorage')
    await this.renderPage("admin-login")
  }

  // Product Management Methods - Database ONLY
  async loadProductsFromStorage() {
    try {
      console.log('📡 [OWNER PORTAL] Loading products from database...');

      const response = await fetch(`${this.API_URL}/products`);
      if (response.ok) {
        this.products = await response.json();
        console.log('✅ [OWNER PORTAL] Loaded products from database:', this.products.length);
      } else {
        console.log('⚠️ [OWNER PORTAL] Failed to load from database');
        this.products = [];
      }
    } catch (error) {
      console.error('❌ [OWNER PORTAL] Error loading products:', error);
      this.products = [];
    }
  }

  // Tracking Management Methods
  async loadTrackingFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/tracking`);
      if (response.ok) {
        this.trackingData = await response.json();
        console.log('✅ Loaded tracking from database:', this.trackingData.length);
      } else {
        this.trackingData = [];
      }
    } catch (error) {
      console.error('❌ Error loading tracking:', error);
      this.trackingData = [];
    }
  }

  // Orders Management Methods
  async loadOrdersFromStorage() {
    try {
      console.log('📡 [OWNER] Loading orders from database...');
      const response = await fetch(`${this.API_URL}/orders`);
      if (response.ok) {
        this.orders = await response.json();
        console.log('✅ [OWNER] Loaded orders from database:', this.orders.length);
        this.orders.forEach((order, index) => {
          console.log(`📋 [OWNER] Order ${index + 1}:`, {
            orderId: order.orderId,
            hasScreenshot: !!order.paymentScreenshot,
            screenshotDataLength: order.paymentScreenshot?.data?.length,
            paymentMethod: order.paymentMethod
          });
        });
      } else {
        console.log('⚠️ [OWNER] Failed to load orders from database');
        this.orders = [];
      }
    } catch (error) {
      console.error('❌ [OWNER] Error loading orders:', error);
      this.orders = [];
    }
  }

  async loadSalesFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/sales`);
      if (response.ok) {
        this.salesRecords = await response.json();
        console.log('✅ Loaded sales from database:', this.salesRecords.length);
      } else {
        this.salesRecords = [];
      }
    } catch (error) {
      console.error('❌ Error loading sales:', error);
      this.salesRecords = [];
    }
  }

  async loadServicesFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/services`);
      if (response.ok) {
        this.serviceRecords = await response.json();
        console.log('✅ Loaded services from database:', this.serviceRecords.length);
      } else {
        this.serviceRecords = [];
      }
    } catch (error) {
      console.error('❌ Error loading services:', error);
      this.serviceRecords = [];
    }
  }

  async loadDisplayStockFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/display-stock`);
      if (response.ok) {
        this.displayStock = await response.json();
        this.displayStock.sort((a, b) => {
          const nameA = (a.displayName || '').trim().toLowerCase();
          const nameB = (b.displayName || '').trim().toLowerCase();
          return nameA.localeCompare(nameB);
        });
        console.log('✅ Loaded display stock from database:', this.displayStock.length);
      } else {
        this.displayStock = [];
      }
    } catch (error) {
      console.error('❌ Error loading display stock:', error);
      this.displayStock = [];
    }
  }

  async loadSparePartsFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/spare-parts`);
      if (response.ok) {
        this.sparePartsStock = await response.json();
        this.spareParts = this.sparePartsStock;
        console.log('✅ Loaded spare parts from database:', this.sparePartsStock.length);
      } else {
        this.sparePartsStock = [];
        this.spareParts = [];
      }
    } catch (error) {
      console.error('❌ Error loading spare parts:', error);
      this.sparePartsStock = [];
      this.spareParts = [];
    }
  }

  async loadShopProductsFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/shop-products`);
      if (response.ok) {
        this.shopProducts = await response.json();
        console.log('✅ Loaded shop products from database:', this.shopProducts.length);
      } else {
        this.shopProducts = [];
      }
    } catch (error) {
      console.error('❌ Error loading shop products:', error);
      this.shopProducts = [];
    }
  }

  async loadDistributorsFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/distributors`);
      if (response.ok) {
        this.distributors = await response.json();
        console.log('✅ Loaded distributors from database:', this.distributors.length);
      } else {
        this.distributors = JSON.parse(localStorage.getItem('manjula_distributors') || '[]');
      }
    } catch (error) {
      console.error('❌ Error loading distributors:', error);
      this.distributors = JSON.parse(localStorage.getItem('manjula_distributors') || '[]');
    }
  }

  async loadDistributorProductsFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/distributor-products`);
      if (response.ok) {
        this.distributorProducts = await response.json();
        console.log('✅ Loaded distributor products from database:', this.distributorProducts.length);
      } else {
        this.distributorProducts = JSON.parse(localStorage.getItem('manjula_distributor_products') || '[]');
      }
    } catch (error) {
      console.error('❌ Error loading distributor products:', error);
      this.distributorProducts = JSON.parse(localStorage.getItem('manjula_distributor_products') || '[]');
    }
  }

  async deleteDistributor(distributorId, name) {
    if (!confirm(`Delete distributor "${name}"?\n\nThis will remove the distributor record but will NOT delete their purchase history or bills.`)) return;
    try {
      const response = await fetch(`${this.API_URL}/distributors/${distributorId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        this.distributors = this.distributors.filter(d => d.distributorId !== distributorId);
        this.renderPage('admin-distributors');
        alert('✅ Distributor deleted.');
      } else {
        const err = await response.json().catch(() => ({}));
        alert('❌ Failed to delete: ' + (err.error || 'Unknown error'));
      }
    } catch (error) {
      console.error('❌ Error deleting distributor:', error);
      alert('❌ Network error. Could not delete distributor.');
    }
  }

  async deleteDistributorProduct(distributorProductId) {
    if (!confirm('Delete this product from inventory? This cannot be undone.')) return;
    try {
      const response = await fetch(`${this.API_URL}/distributor-products/${distributorProductId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        this.distributorProducts = this.distributorProducts.filter(p => p.distributorProductId !== distributorProductId);
        this.renderPage('admin-distributor-products');
        alert('✅ Product deleted from inventory.');
      } else {
        alert('❌ Failed to delete product.');
      }
    } catch (error) {
      console.error('❌ Error deleting distributor product:', error);
      alert('❌ Network error. Could not delete product.');
    }
  }

  async loadPurchaseBillsFromStorage() {
    try {
      const response = await fetch(`${this.API_URL}/purchase-bills`);
      if (response.ok) {
        this.purchaseBills = await response.json();
        console.log('✅ Loaded purchase bills from database:', this.purchaseBills.length);
      } else {
        this.purchaseBills = JSON.parse(localStorage.getItem('manjula_purchase_bills') || '[]');
      }
    } catch (error) {
      console.error('❌ Error loading purchase bills:', error);
      this.purchaseBills = JSON.parse(localStorage.getItem('manjula_purchase_bills') || '[]');
    }
  }

  async renderPage(page) {
    const activeEl = document.activeElement;
    const activeId = activeEl && activeEl.id ? activeEl.id : null;
    const activeName = activeEl && activeEl.name ? activeEl.name : null;
    const activeStart = (activeEl && typeof activeEl.selectionStart === 'number') ? activeEl.selectionStart : null;
    const activeEnd = (activeEl && typeof activeEl.selectionEnd === 'number') ? activeEl.selectionEnd : null;

    const app = document.getElementById("app")
    this.currentPage = page
    this.mobileMenuOpen = false

    if (page.startsWith("admin") && !this.isAdminLoggedIn) {
      page = "admin-login"
    }

    let html = this.renderNavigation()

    if (page === "admin-login") {
      html += this.renderAdminLogin()
    } else if (page === "admin") {
      html += this.renderAdmin()
    } else if (page === "admin-products") {
      html += this.renderAdminProducts()
    } else if (page === "admin-tracking") {
      html += this.renderAdminTracking()
    } else if (page === "admin-tracking-daily") {
      html += this.renderTrackingDailyIncome()
    } else if (page === "admin-tracking-monthly") {
      html += this.renderTrackingMonthlyIncome()
    } else if (page === "admin-orders") {
      html += this.renderAdminOrders()
    } else if (page === "admin-sales") {
      html += this.renderAdminSales()
    } else if (page === "admin-sales-monthly") {
      html += this.renderMonthlySales()
    } else if (page === "admin-services") {
      html += this.renderAdminServices()
    } else if (page === "admin-services-daily") {
      html += this.renderDailyServices()
    } else if (page === "admin-services-monthly") {
      html += this.renderMonthlyServices()
    } else if (page === "admin-display-stock") {
      html += this.renderDisplayStock()
    } else if (page === "admin-display-distributors") {
      html += this.renderDisplayDistributorsPage()
    } else if (page === "admin-spare-parts") {
      html += this.renderSpareParts()
    } else if (page === "admin-distributors") {
      html += this.renderDistributorsPage()
    } else if (page === "admin-distributor-profile") {
      html += this.renderDistributorProfilePage()
    } else if (page === "admin-add-distributor-purchase") {
      html += this.renderAddDistributorPurchasePage()
    } else if (page === "admin-distributor-products") {
      html += this.renderDistributorProductsPage()
    } else if (page === "admin-purchase-bills") {
      html += this.renderPurchaseBillsPage()
    } else if (page === "admin-view-bill") {
      html += this.renderViewBillPage()
    } else if (page === "admin-edit-distributor-purchase") {
      html += this.renderEditDistributorPurchasePage()
    } else if (page === "admin-pos") {
      html += this.renderPOSPage()
    } else if (page === "admin-add-product") {
      html += this.renderAddProductForm()
    } else if (page === "admin-edit-product") {
      html += this.renderEditProductForm()
    } else if (page === "admin-owner-products") {
      html += this.renderOwnerProductsPage()
    } else if (page === "admin-full-products") {
      html += this.renderFullProductPage()
    }

    html += this.renderFooter()

    app.innerHTML = html

    // Strip any browser credential autofill injected into search bars
    const searchStateMap = {
      posSearchInput: this.posSearch || '',
      adminSearch: this.adminSearch || '',
      stockSearchInput: this.stockSearch || '',
      sparePartsSearchInput: this.sparePartsSearch || '',
      ownerProductsSearch: this.ownerProductsSearch || '',
      distProductSearchInput: this.distributorProductsSearch || '',
      purchaseBillsSearchInput: this.purchaseBillsSearch || '',
      distributorSearchInput: this.distributorSearch || '',
      distPurchaseSearchInput: this.distributorPurchaseSearch || '',
      displayDistributorSearchInput: this.displayDistributorSearch || '',
      trackingSearchInput: this.trackingSearch || '',
      salesSearchInput: this.salesSearch || '',
      serviceSearchInput: this.serviceSearch || '',
      fullProductScanInput: this._fullProductSearch || ''
    };
    const clearAutofilledSearchInputs = () => {
      Object.entries(searchStateMap).forEach(([id, expected]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const isAutofilled = typeof el.matches === 'function' && el.matches(':-webkit-autofill');
        if (isAutofilled || (/^\+?\d{7,15}$/.test(el.value.trim()) && document.activeElement !== el)) {
          el.value = expected;
        }
      });
    };
    clearAutofilledSearchInputs();
    setTimeout(clearAutofilledSearchInputs, 80);

    if (activeId || activeName) {
      const restored = activeId ? document.getElementById(activeId) : document.querySelector(`input[name="${activeName}"], textarea[name="${activeName}"]`);
      if (restored && typeof restored.focus === 'function') {
        restored.focus();
        if (activeStart !== null && activeEnd !== null && typeof restored.setSelectionRange === 'function') {
          try {
            restored.setSelectionRange(activeStart, activeEnd);
          } catch (e) { }
        }
      }
    }
  }

  renderNavigation() {
    return `
      <nav>
        <div class="nav-content">
          <div class="nav-brand" style="cursor: pointer; display: flex; align-items: center; gap: 8px; margin-right: 12px;" data-page="admin">
            <div class="nav-logo" style="width: 40px; height: 40px; flex-shrink: 0; border-radius: 50% !important; overflow: hidden; background: #ffffff; border: 2px solid #dc2626; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px rgba(220, 38, 38, 0.2);">
              <img src="/public/assets/images/logo.png" alt="Manjula Mobile World Logo" 
                style="width: 100%; height: 100%; object-fit: cover; border-radius: 50% !important; display: block;"
                onerror="this.src='./public/assets/images/logo.png'">
            </div>
            <div class="nav-title" data-page="admin">
              <div style="font-size: 16px; font-weight: 900; white-space: nowrap; color: #dc2626; font-family: 'Georgia', 'Times New Roman', serif; font-style: italic; line-height: 1.1;">MANJULA MOBILE WORLD</div>
              <div style="font-size: 9.5px; font-weight: 800; color: #000000 !important; font-family: 'Georgia', 'Times New Roman', serif; font-style: italic; line-height: 1.2; text-align: left;">The Final Word of Mobile Solution</div>
            </div>
          </div>
          
          <ul class="nav nav-pills">
            ${this.isAdminLoggedIn ? `
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin' ? 'active' : ''}" data-page="admin">Dashboard</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-pos' ? 'active' : ''}" data-page="admin-pos">POS</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-products' ? 'active' : ''}" data-page="admin-products">Products</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-tracking' ? 'active' : ''}" data-page="admin-tracking">Tracking</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-orders' ? 'active' : ''}" data-page="admin-orders">Orders</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-sales' || this.currentPage === 'admin-sales-monthly' ? 'active' : ''}" data-page="admin-sales">Sales</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-display-stock' ? 'active' : ''}" data-page="admin-display-stock">Display</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-spare-parts' ? 'active' : ''}" data-page="admin-spare-parts">Spares</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-distributors' || this.currentPage === 'admin-distributor-profile' || this.currentPage === 'admin-add-distributor-purchase' || this.currentPage === 'admin-edit-distributor-purchase' ? 'active' : ''}" data-page="admin-distributors">Distributors</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-distributor-products' ? 'active' : ''}" data-page="admin-distributor-products">Dist. Items</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-owner-products' ? 'active' : ''}" data-page="admin-owner-products">Owner Prods</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-full-products' ? 'active' : ''}" data-page="admin-full-products">All Products</a>
              </li>
              <li class="nav-item">
                <a class="nav-link ${this.currentPage === 'admin-purchase-bills' || this.currentPage === 'admin-view-bill' ? 'active' : ''}" data-page="admin-purchase-bills">Bills</a>
              </li>
              <li class="nav-item">
                <a class="nav-link" href="index.html">Site</a>
              </li>
              <li class="nav-item">
                <a class="nav-link admin-pill" data-action="admin-logout">Logout</a>
              </li>
            ` : `
              <li class="nav-item">
                <a class="nav-link" href="index.html">← Back to Main Site</a>
              </li>
            `}
          </ul>

          ${this.isAdminLoggedIn ? `
            <button class="mobile-menu-toggle" data-action="toggle-mobile-menu" aria-label="Toggle navigation menu">
              <span>Menu</span> ☰
            </button>
          ` : `
            <a href="index.html" class="mobile-menu-toggle" style="text-decoration: none; padding: 6px 12px; font-size: 12px;">← Site</a>
          `}
        </div>
      </nav>

      ${this.isAdminLoggedIn ? `
        <div class="mobile-nav-menu">
          <div style="width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 6px 10px 14px 10px; border-bottom: 2px solid #fee2e2; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <div style="width: 32px; height: 32px; border-radius: 50% !important; overflow: hidden; border: 2px solid #dc2626; background: #fff; display: flex; align-items: center; justify-content: center;">
                <img src="/public/assets/images/logo.png" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50% !important;" onerror="this.src='./public/assets/images/logo.png'">
              </div>
              <div>
                <div style="font-weight: 900; font-size: 13px; color: #dc2626; font-family: 'Georgia', serif; font-style: italic; line-height: 1.1;">MANJULA MOBILE WORLD</div>
                <div style="font-size: 8.5px; font-weight: 800; color: #000000 !important; font-family: 'Georgia', serif; font-style: italic; line-height: 1.1;">The Final Word of Mobile Solution</div>
              </div>
            </div>
            <button data-action="close-mobile-menu" aria-label="Close menu" style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; font-size: 18px; color: #475569; cursor: pointer; line-height: 1;">✕</button>
          </div>
          <ul class="mobile-nav-pills" style="width: 100%; gap: 6px; padding: 0 4px 60px 4px; overflow-y: auto; max-height: calc(100vh - 120px); list-style: none;">
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin' ? 'active' : ''}" data-page="admin" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📊 Dashboard</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-pos' ? 'active' : ''}" data-page="admin-pos" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🛒 POS Billing</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-products' ? 'active' : ''}" data-page="admin-products" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📦 Products</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-tracking' ? 'active' : ''}" data-page="admin-tracking" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🔧 Tracking</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-orders' ? 'active' : ''}" data-page="admin-orders" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📋 Orders</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-sales' || this.currentPage === 'admin-sales-monthly' ? 'active' : ''}" data-page="admin-sales" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🛍️ Sales Records</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-display-stock' ? 'active' : ''}" data-page="admin-display-stock" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📱 Display Stock</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-spare-parts' ? 'active' : ''}" data-page="admin-spare-parts" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🔩 Spare Parts</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-distributors' || this.currentPage === 'admin-distributor-profile' || this.currentPage === 'admin-add-distributor-purchase' || this.currentPage === 'admin-edit-distributor-purchase' ? 'active' : ''}" data-page="admin-distributors" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🏢 Distributors</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-distributor-products' ? 'active' : ''}" data-page="admin-distributor-products" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🏷️ Dist. Items</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-owner-products' ? 'active' : ''}" data-page="admin-owner-products" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📋 Owner Products</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-full-products' ? 'active' : ''}" data-page="admin-full-products" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">📑 All Products</a></li>
            <li class="nav-item"><a class="nav-link ${this.currentPage === 'admin-purchase-bills' || this.currentPage === 'admin-view-bill' ? 'active' : ''}" data-page="admin-purchase-bills" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px;">🧾 Purchase Bills</a></li>
            <li class="nav-item"><a class="nav-link" href="index.html" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px; background-color: #f1f5f9; color: #0f172a; border: 1px solid #cbd5e1;">🌐 View Main Site</a></li>
            <li class="nav-item"><a class="nav-link admin-pill" data-action="admin-logout" style="padding: 11px 14px; font-size: 14px; font-weight: 700; text-align: left; justify-content: flex-start; display: flex; align-items: center; gap: 10px; border-radius: 10px; background: linear-gradient(135deg, #ef4444, #b91c1c); color: white; border-color: #dc2626;">🚪 Logout</a></li>
          </ul>
        </div>
      ` : ''}
    `
  }

  renderAdminLogin() {
    return `
      <div style="min-height: 100vh; background: radial-gradient(circle at 50% 20%, rgba(244, 63, 94, 0.12) 0%, #020617 70%); padding-top: 80px; padding-bottom: 60px; display: flex; align-items: center; justify-content: center;">
        <div style="background-color: rgba(15, 23, 42, 0.85); backdrop-filter: blur(16px); border: 1px solid rgba(51, 65, 85, 0.8); border-radius: 20px; padding: 40px 32px; max-width: 500px; width: 100%; margin: 0 16px; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6), 0 0 30px rgba(244, 63, 94, 0.15);">
          
          <!-- Shop Logo Header -->
          <div style="text-align: center; margin-bottom: 28px;">
            <div style="position: relative; width: 180px; height: 180px; margin: 0 auto 14px; border-radius: 50%; padding: 4px; background: linear-gradient(135deg, #f43f5e, #3b82f6, #06b6d4); box-shadow: 0 0 40px rgba(244, 63, 94, 0.5);">
              <img src="./public/assets/images/logo.png" 
                   onerror="this.src='/public/assets/images/logo.png'" 
                   alt="Manjula Mobile World Logo" 
                   style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; background: #ffffff; display: block;">
            </div>
            <div style="font-size: 26px; font-weight: 900; letter-spacing: 1.5px; color: #f43f5e; text-transform: uppercase; margin-bottom: 6px; font-family: 'Georgia', serif; font-style: italic;">MANJULA MOBILE WORLD</div>
            <h1 style="font-size: 22px; font-weight: 900; margin-bottom: 0; color: #ffffff; letter-spacing: -0.5px; font-family: 'Georgia', serif; font-style: italic;">The Final Word of Mobile Solution</h1>
          </div>
          
          <form autocomplete="on" onsubmit="return false">
          <div class="form-field">
            <label class="form-label" style="font-size: 13px; font-weight: 600; color: #cbd5e1;">Phone Number</label>
            <input type="tel" name="username" autocomplete="username" class="input" placeholder="Enter phone number" id="adminPhone" 
              value="${this.loginPhoneSaved || ''}" 
              ${this.otpSent ? 'disabled style="background: rgba(255,255,255,0.05); color: #64748b;"' : ''}
              onkeydown="if(event.key === 'Enter') app.requestAdminOtp()">
          </div>
          
          <div class="form-field">
            <label class="form-label" style="font-size: 13px; font-weight: 600; color: #cbd5e1;">Password</label>
            <input type="password" name="password" autocomplete="current-password" class="input" placeholder="Enter password" id="adminPassword" 
              value="${this.loginPasswordSaved || ''}" 
              ${this.otpSent ? 'disabled style="background: rgba(255,255,255,0.05); color: #64748b;"' : ''}
              onkeydown="if(event.key === 'Enter') app.requestAdminOtp()">
          </div>
          </form>

          ${this.otpSent ? `
            <div class="form-field">
              <label class="form-label" style="color: #f43f5e; font-weight: 700; font-size: 13px;">Enter OTP (Sent to Email)</label>
              <input type="text" class="input" placeholder="Enter 6-digit OTP" id="adminOtp" maxlength="6" 
                style="border-color: #f43f5e; text-align: center; font-size: 20px; letter-spacing: 6px; font-weight: 900; background: #fff; color: #000;"
                onkeydown="if(event.key === 'Enter') app.handleAdminLogin()"
                autofocus>
            </div>
            
            <button class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 16px; background-color: #f43f5e; border-color: #f43f5e; font-weight: 700; border-radius: 8px; box-shadow: 0 4px 14px rgba(244, 63, 94, 0.4);" data-action="admin-login">Verify &amp; Login</button>
            <div style="margin-top: 16px; text-align: center;">
              <a href="#" onclick="app.resetLoginFlow(event)" style="color: #94a3b8; text-decoration: none; font-size: 13px; font-weight: 600;">← Change Credentials</a>
            </div>
          ` : `
            <button class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 16px; font-weight: 700; border-radius: 8px; box-shadow: 0 4px 14px rgba(220, 38, 38, 0.4);" data-action="admin-request-otp">Get OTP</button>
          `}
          
          <div style="margin-top: 24px; text-align: center;">
            <a href="index.html" style="color: #94a3b8; text-decoration: none; font-size: 13px; font-weight: 500; transition: color 0.2s;" onmouseover="this.style.color='#f43f5e'" onmouseout="this.style.color='#94a3b8'">← Back to Main Site</a>
          </div>
        </div>
      </div>
    `
  }

  renderAdmin() {
    const totalPurchaseItems = (this.purchaseBills || []).reduce((s, b) => s + (b.totalQuantity || 0), 0);
    return `
      <div style="min-height: 100vh; background: #f0f4ff; color: #0f172a; padding-top: 80px; padding-bottom: 60px;">
        <div style="max-width: 1300px; margin: 0 auto; padding: 0 20px;">

          <!-- Header -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 28px; flex-wrap: wrap; gap: 14px;">
            <div>
              <h1 style="font-size: clamp(22px, 5vw, 42px); font-weight: 900; margin: 0; letter-spacing: -0.5px; line-height: 1.1; color: #be185d; font-family: 'Georgia', 'Times New Roman', serif; font-style: italic; white-space: nowrap;">
                MANJULA MOBILE WORLD
              </h1>
              <p style="color: #000000; font-size: clamp(11px, 2.5vw, 14px); font-weight: 700; margin-top: 4px; font-family: 'Georgia', 'Times New Roman', serif; font-style: italic; letter-spacing: 0.3px; text-align: center;">The Final Word of Mobile Solution</p>
            </div>
            <button data-page="admin-pos" style="background: linear-gradient(135deg, #2563eb, #1d4ed8); color: white; border: none; padding: 13px 26px; font-size: 15px; font-weight: 700; border-radius: 10px; box-shadow: 0 6px 18px rgba(37,99,235,0.35); cursor: pointer; display: flex; align-items: center; gap: 8px;">
              🛒 Open POS Billing
            </button>
          </div>

          <!-- Stats Row -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 14px; margin-bottom: 30px;">
            <div data-page="admin-products" style="background: linear-gradient(135deg, #3b82f6, #2563eb); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(37,99,235,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${this.products.length}</div>
              <div style="color: #bfdbfe; font-size: 12px; font-weight: 600; margin-top: 3px;">📦 Products</div>
            </div>
            <div data-page="admin-display-stock" style="background: linear-gradient(135deg, #10b981, #059669); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(16,185,129,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${this.displayStock.length}</div>
              <div style="color: #a7f3d0; font-size: 12px; font-weight: 600; margin-top: 3px;">📱 Display Stock</div>
            </div>
            <div data-page="admin-spare-parts" style="background: linear-gradient(135deg, #f59e0b, #d97706); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(245,158,11,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${this.sparePartsStock.length}</div>
              <div style="color: #fde68a; font-size: 12px; font-weight: 600; margin-top: 3px;">🔩 Spare Parts</div>
            </div>
            <div data-page="admin-distributors" style="background: linear-gradient(135deg, #8b5cf6, #6d28d9); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(139,92,246,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${this.distributors.length}</div>
              <div style="color: #ddd6fe; font-size: 12px; font-weight: 600; margin-top: 3px;">🏢 Distributors</div>
            </div>
            <div data-page="admin-purchase-bills" style="background: linear-gradient(135deg, #ef4444, #dc2626); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(239,68,68,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${this.purchaseBills.length}</div>
              <div style="color: #fecaca; font-size: 12px; font-weight: 600; margin-top: 3px;">🧾 Purchase Bills</div>
            </div>
            <div data-page="admin-owner-products" style="background: linear-gradient(135deg, #06b6d4, #0891b2); border-radius: 14px; padding: 20px 16px; text-align: center; cursor: pointer; box-shadow: 0 4px 14px rgba(6,182,212,0.25); transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-3px)'" onmouseout="this.style.transform='none'">
              <div style="font-size: 30px; font-weight: 900; color: #fff;">${totalPurchaseItems}</div>
              <div style="color: #a5f3fc; font-size: 12px; font-weight: 600; margin-top: 3px;">📋 Owner Products</div>
            </div>
          </div>

          <!-- Quick Access Grid — 3 columns × 4 rows = 12 buttons, all ordered -->
          <div style="margin-bottom: 10px;">
            <h2 style="font-size: 16px; font-weight: 700; color: #475569; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 14px;">⚡ Quick Access</h2>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; margin-bottom: 20px;">

            <!-- Row 1: Sales & Billing -->
            <button data-page="admin-pos" style="background: linear-gradient(135deg, #dbeafe, #bfdbfe); color: #1e40af; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(59,130,246,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(59,130,246,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(59,130,246,0.2)'">
              <span style="font-size: 34px;">🛒</span>
              <span>POS Billing</span>
            </button>

            <button data-page="admin-sales" style="background: linear-gradient(135deg, #dcfce7, #bbf7d0); color: #166534; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(16,185,129,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(16,185,129,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(16,185,129,0.2)'">
              <span style="font-size: 34px;">🛍️</span>
              <span>Sales Records</span>
            </button>

            <button data-page="admin-orders" style="background: linear-gradient(135deg, #ffedd5, #fed7aa); color: #9a3412; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(245,158,11,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(245,158,11,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(245,158,11,0.2)'">
              <span style="font-size: 34px;">📋</span>
              <span>Orders</span>
            </button>

            <button data-page="admin-tracking" style="background: linear-gradient(135deg, #fee2e2, #fecaca); color: #991b1b; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(239,68,68,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(239,68,68,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(239,68,68,0.2)'">
              <span style="font-size: 34px;">🔧</span>
              <span>Tracking</span>
            </button>

            <!-- Row 2: Inventory -->
            <button data-page="admin-products" style="background: linear-gradient(135deg, #e0e7ff, #c7d2fe); color: #3730a3; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(99,102,241,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(99,102,241,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(99,102,241,0.2)'">
              <span style="font-size: 34px;">📦</span>
              <span>Products</span>
            </button>

            <button data-page="admin-display-stock" style="background: linear-gradient(135deg, #d1fae5, #a7f3d0); color: #065f46; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(5,150,105,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(5,150,105,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(5,150,105,0.2)'">
              <span style="font-size: 34px;">📱</span>
              <span>Display Stock</span>
            </button>

            <button data-page="admin-spare-parts" style="background: linear-gradient(135deg, #fef9c3, #fef08a); color: #713f12; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(234,179,8,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(234,179,8,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(234,179,8,0.2)'">
              <span style="font-size: 34px;">🔩</span>
              <span>Spare Parts</span>
            </button>

            <button data-page="admin-owner-products" style="background: linear-gradient(135deg, #cffafe, #a5f3fc); color: #164e63; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(6,182,212,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(6,182,212,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(6,182,212,0.2)'">
              <span style="font-size: 34px;">📋</span>
              <span>Owner Products</span>
            </button>

            <!-- Row 3: Distributors & Bills -->
            <button data-page="admin-distributors" style="background: linear-gradient(135deg, #ede9fe, #ddd6fe); color: #4c1d95; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(139,92,246,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(139,92,246,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(139,92,246,0.2)'">
              <span style="font-size: 34px;">🏢</span>
              <span>Distributors</span>
            </button>

            <button data-page="admin-distributor-products" style="background: linear-gradient(135deg, #fce7f3, #fbcfe8); color: #831843; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(236,72,153,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(236,72,153,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(236,72,153,0.2)'">
              <span style="font-size: 34px;">🏬</span>
              <span>Dist. Items</span>
            </button>

            <button data-page="admin-purchase-bills" style="background: linear-gradient(135deg, #ffe4e6, #fecdd3); color: #881337; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(244,63,94,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(244,63,94,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(244,63,94,0.2)'">
              <span style="font-size: 34px;">🧾</span>
              <span>Purchase Bills</span>
            </button>

            <button data-page="admin-services" style="background: linear-gradient(135deg, #ecfeff, #cffafe); color: #155e75; border: none; border-radius: 14px; padding: 20px 12px; font-size: 14px; font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 8px; box-shadow: 0 3px 12px rgba(14,165,233,0.2); cursor: pointer; transition: all 0.2s;" onmouseover="this.style.transform='translateY(-4px)';this.style.boxShadow='0 8px 20px rgba(14,165,233,0.35)'" onmouseout="this.style.transform='none';this.style.boxShadow='0 3px 12px rgba(14,165,233,0.2)'">
              <span style="font-size: 34px;">🛠️</span>
              <span>Services</span>
            </button>

          </div>

        </div>
      </div>
    `;
  }

  renderAdminProducts() {
    const searchTerm = (document.getElementById("adminSearch")?.value || "").toLowerCase();
    const filteredProducts = this.products.filter(
      (product) =>
        product.name.toLowerCase().includes(searchTerm) || product.category.toLowerCase().includes(searchTerm),
    );

    const outOfStock = this.products.filter(p => (Number(p.stock) || 0) === 0 && p.inStock !== false);
    const lowStock = this.products.filter(p => { const s = Number(p.stock) || 0; return s > 0 && s <= 3; });

    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px;">&#8592; Dashboard</button>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px;">
            <div>
              <h1 style="font-size: 36px; font-weight: 700; margin-bottom: 8px;">Products Management</h1>
              <p style="color: #94a3b8;">Manage your product inventory</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-primary" data-action="add-product-form" style="padding: 12px 24px; font-size: 16px;">+ Add Product</button>
              <button onclick="app.exportProductsPDF()" style="padding: 12px 24px; background:#1e293b; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📄 PDF</button>
            </div>
          </div>

          ${(outOfStock.length > 0 || lowStock.length > 0) ? `
          <div style="background: rgba(255,255,255,0.95); border-radius: 12px; padding: 16px 20px; margin-bottom: 20px; border: 2px solid #fca5a5;">
            <div style="font-weight:700; color:#111; font-size:14px; margin-bottom:10px;">⚠️ Stock Alerts</div>
            ${outOfStock.length > 0 ? `
              <div style="margin-bottom:8px;">
                <span style="background:#fee2e2; color:#dc2626; padding:3px 10px; border-radius:20px; font-size:12px; font-weight:700; margin-right:8px;">🔴 Out of Stock (${outOfStock.length})</span>
                <span style="font-size:13px; color:#dc2626; font-weight:600;">${outOfStock.map(p => p.name).join(' &nbsp;·&nbsp; ')}</span>
              </div>
            ` : ''}
            ${lowStock.length > 0 ? `
              <div>
                <span style="background:#fef3c7; color:#d97706; padding:3px 10px; border-radius:20px; font-size:12px; font-weight:700; margin-right:8px;">🟡 Low Stock ≤3 (${lowStock.length})</span>
                <span style="font-size:13px; color:#d97706; font-weight:600;">${lowStock.map(p => `${p.name} (${Number(p.stock)})`).join(' &nbsp;·&nbsp; ')}</span>
              </div>
            ` : ''}
          </div>
          ` : ''}

          <div style="margin-bottom: 24px; display: flex; gap: 16px; align-items: center;">
            <input 
              type="search" 
              name="admin_products_search"
              autocomplete="off"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
              class="input" 
              placeholder="Search products..." 
              id="adminSearch"
              style="flex: 1;"
              oninput="app.searchProducts(this.value)"
            >
            <span style="color: #94a3b8; font-size: 14px;">Total: ${filteredProducts.length} products</span>
          </div>

          <div class="admin-products-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;">
            ${filteredProducts.length > 0
        ? filteredProducts.map((product) => this.renderAdminProductCard(product)).join("")
        : '<div style="grid-column: 1/-1; text-align: center; padding: 48px; color: #94a3b8;">No products found</div>'
      }
          </div>
        </div>
      </div>
    `
  }

  renderAdminProductCard(product) {
    const productId = product.id || product._id || 'unknown';
    const discountPercent = product.originalPrice && product.price ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100) : 0;
    const stock = Number(product.stock) || 0;
    const stockAlert = stock === 0
      ? `<span style="background:rgba(239,68,68,0.2);color:#ef4444;font-size:10px;padding:2px 7px;border-radius:4px;font-weight:700;">⚠️ Out of Stock</span>`
      : stock <= 3
        ? `<span style="background:rgba(245,158,11,0.2);color:#f59e0b;font-size:10px;padding:2px 7px;border-radius:4px;font-weight:700;">⚠️ Low Stock (${stock})</span>`
        : `<span style="background:rgba(16,185,129,0.15);color:#10b981;font-size:10px;padding:2px 7px;border-radius:4px;font-weight:700;">📦 Stock: ${stock}</span>`;

    return `
      <div class="admin-product-card" style="background-color: rgba(30, 41, 59, 0.5); border: 1px solid ${stock === 0 ? '#ef4444' : stock <= 3 ? '#f59e0b' : '#334155'}; border-radius: 8px; padding: 16px; margin-bottom: 16px; max-width: 300px;">
        <div class="admin-product-image" style="width: 100%; height: 120px; margin-bottom: 12px; display: flex; align-items: center; justify-content: center; background: rgba(51, 65, 85, 0.3); border-radius: 6px;">
          ${product.imageUrl ?
        `<img src="${product.imageUrl}" alt="${product.name}" style="width: 100%; height: 100%; object-fit: cover; border-radius: 6px;">` :
        `<span style="font-size: 32px;">${product.image || '📦'}</span>`
      }
        </div>
        <div class="admin-product-info">
          <h3 style="margin-bottom: 6px; font-size: 14px; font-weight: 600; color: #f8fafc;">${product.name}</h3>
          <div style="color: #94a3b8; font-size: 11px; margin-bottom: 6px;">${product.category}</div>
          <div style="margin-bottom: 4px;">
            <span style="font-weight: 700; color: #10b981; font-size: 14px;">₹${(product.price || 0).toLocaleString()}</span>
            <span style="color: #94a3b8; text-decoration: line-through; margin-left: 6px; font-size: 12px;">₹${(product.originalPrice || 0).toLocaleString()}</span>
            ${discountPercent > 0 ? `<span style="color: #f59e0b; font-size: 10px; margin-left: 6px;">${discountPercent}% off</span>` : ''}
          </div>
          ${product.ownerPrice ? `<div style="margin-bottom: 6px; font-size: 12px; color: #f59e0b; font-weight: 600;">🔒 Owner: ₹${Number(product.ownerPrice).toLocaleString()}</div>` : ''}
          <div style="margin-bottom: 8px; display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <span class="stock-badge ${product.inStock ? 'in-stock' : 'out-of-stock'}" style="font-size: 10px; padding: 2px 6px; border-radius: 4px; ${product.inStock ? 'background: rgba(16, 185, 129, 0.2); color: #10b981;' : 'background: rgba(239, 68, 68, 0.2); color: #ef4444;'}">${product.inStock ? 'In Stock' : 'Out of Stock'}</span>
            ${stockAlert}
          </div>
          <div style="display: flex; gap: 6px;">
            <button class="btn btn-secondary" style="flex: 1; padding: 4px 8px; font-size: 11px;" data-action="edit-product" data-product-id="${productId}">Edit</button>
            <button class="btn" style="flex: 1; padding: 4px 8px; font-size: 11px; background: rgba(244, 63, 94, 0.1); color: #f87171; border: 1px solid #f87171; border-radius: 4px;" data-action="delete-product" data-product-id="${productId}">Delete</button>
          </div>
        </div>
      </div>
    `
  }

  renderAdminTracking() {
    // Daily Sales rule:
    // - Records saved WITH the new payment system: count advance + paid only (never full price or balance)
    // - Records saved BEFORE the new payment system (no advanceAmount field): count the stored amount
    //   so old data still shows correctly
    // Calculate today's income & this month's income based on actual payment dates
    const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const now = new Date();
    const thisMonth = now.getMonth();
    const thisYear = now.getFullYear();
    const monthLabel = now.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

    let todayIncome = 0;
    let todayPaymentsCount = 0;
    let monthIncome = 0;
    const monthRecordsSet = new Set();

    this.trackingData.forEach(t => {
      const isOldRecord = t.advanceAmount === undefined && t.paidAmount === undefined;

      if (isOldRecord) {
        const date = t.createdAt || '';
        const amt = Number(t.amount) || 0;
        if (date === today) {
          todayIncome += amt;
          todayPaymentsCount++;
        }
        if (date) {
          const parts = date.split('/');
          if (parts.length === 3) {
            const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
            if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
              monthIncome += amt;
              monthRecordsSet.add(t.qrId);
            }
          }
        }
      } else {
        // Advance Payment: counts on creation date
        const adv = Number(t.advanceAmount) || 0;
        const dateCreated = t.createdAt || '';
        if (adv > 0) {
          if (dateCreated === today) {
            todayIncome += adv;
            todayPaymentsCount++;
          }
          if (dateCreated) {
            const parts = dateCreated.split('/');
            if (parts.length === 3) {
              const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
              if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
                monthIncome += adv;
                monthRecordsSet.add(t.qrId);
              }
            }
          }
        }

        // Balance Payment: counts on balancePaidDate (falls back to creation date)
        const paid = Number(t.paidAmount) || 0;
        const datePaid = t.balancePaidDate || dateCreated;
        if (paid > 0) {
          if (datePaid === today) {
            todayIncome += paid;
            todayPaymentsCount++;
          }
          if (datePaid) {
            const parts = datePaid.split('/');
            if (parts.length === 3) {
              const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
              if (d.getMonth() === thisMonth && d.getFullYear() === thisYear) {
                monthIncome += paid;
                monthRecordsSet.add(t.qrId);
              }
            }
          }
        }
      }
    });

    const monthRecordsCountTotal = monthRecordsSet.size;

    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px;">&#8592; Dashboard</button>
          <div style="margin-bottom: 24px;">
            <!-- Row 1: Title + Income Widgets -->
            <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: 12px; margin-bottom: 14px;">
              <div>
                <h1 style="font-size: 36px; font-weight: 800; color: #ffffff; margin-bottom: 6px;">Tracking Management</h1>
                <p style="color: #ffffff; font-weight: 700; opacity: 0.92;">Manage repair tracking records</p>
              </div>
              <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
                <!-- Today's Income widget -->
                <div onclick="app.renderPage('admin-tracking-daily')" style="background: linear-gradient(135deg,#065f46,#047857); border: 2px solid #10b981; border-radius: 10px; padding: 10px 16px; cursor: pointer; min-width: 130px; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform=''">
                  <div style="font-size: 10px; color: #6ee7b7; font-weight: 600; margin-bottom: 2px;">📅 Today</div>
                  <div style="font-size: 20px; font-weight: 800; color: #fff; line-height:1;">₹${todayIncome.toLocaleString('en-IN')}</div>
                  <div style="font-size: 10px; color: #a7f3d0; margin-top: 2px;">${todayPaymentsCount} payment${todayPaymentsCount !== 1 ? 's' : ''} →</div>
                </div>
                <!-- Monthly Income widget -->
                <div onclick="app.renderPage('admin-tracking-monthly')" style="background: linear-gradient(135deg,#1e3a8a,#1d4ed8); border: 2px solid #3b82f6; border-radius: 10px; padding: 10px 16px; cursor: pointer; min-width: 130px; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform=''">
                  <div style="font-size: 10px; color: #93c5fd; font-weight: 600; margin-bottom: 2px;">📆 ${monthLabel}</div>
                  <div style="font-size: 20px; font-weight: 800; color: #fff; line-height:1;">₹${monthIncome.toLocaleString('en-IN')}</div>
                  <div style="font-size: 10px; color: #bfdbfe; margin-top: 2px;">${monthRecordsCountTotal} record${monthRecordsCountTotal !== 1 ? 's' : ''} →</div>
                </div>
              </div>
            </div>
            <!-- Row 2: Action Buttons -->
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <button class="btn btn-primary" data-action="toggle-tracking-form" style="padding: 11px 22px; font-size: 15px; font-weight: 700; white-space: nowrap;">+ Add Tracking</button>
              <button onclick="app.exportTrackingPDF()" style="padding: 10px 16px; background:#1e293b; color:#fff; border:none; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">📄 PDF</button>
              <button onclick="app.showTrackingA4ReceiptModal()" style="padding: 10px 16px; background:#0ea5e9; color:#fff; border:none; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">🗒️ A4 Receipts PDF</button>
              <button onclick="app.exportTrackingXL()" style="padding: 10px 16px; background:#16a34a; color:#fff; border:none; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">📊 XL Sheet</button>
              <!-- Amount Unlock -->
              <div style="display:flex; align-items:center; gap:6px; background:rgba(0,0,0,0.3); border:1px solid #334155; border-radius:8px; padding:6px 10px;">
                <span style="font-size:11px; color:${this.trackingAmountUnlocked ? '#10b981' : '#94a3b8'}; font-weight:700; white-space:nowrap;">${this.trackingAmountUnlocked ? '🔓' : '🔒'} Amounts</span>
                <input type="password" id="trackingAmountPassword" placeholder="Password"
                  value="${this.trackingAmountUnlocked ? 'admin123' : ''}"
                  autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                  style="width:90px; padding:4px 8px; background:rgba(30,41,59,0.8); border:1px solid #475569; border-radius:5px; color:#fff; font-size:12px;"
                  oninput="app.checkTrackingAmountPassword(this.value)">
              </div>
            </div>
          </div>

          ${this.renderTrackingForm()}

          <!-- Permanent Barcode Scan Bar — always visible, works anytime -->
          <div id="persistentScanBar" style="background:rgba(16,185,129,0.12); border:1.5px solid #10b981; border-radius:10px; padding:10px 16px; margin-bottom:20px; display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
            <span style="font-size:13px; font-weight:700; color:#10b981; white-space:nowrap;">📷 Scan Barcode:</span>
            <input type="search" id="globalScanInput" name="tracking_barcode_scan" placeholder="Scan barcode here to lookup any tracking record..."
              style="flex:1; min-width:200px; padding:8px 12px; border:1px solid #10b981; border-radius:6px; background:rgba(30,41,59,0.9); color:#fff; font-size:13px; outline:none;"
              autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
              onkeydown="if(event.key==='Enter'){ event.preventDefault(); const v=this.value.trim(); this.value=''; app._scannerBuffer=''; if(v.length>=3){ app.lookupBarcode(v); } }">
            <button type="button" onclick="app.openMobileCameraBarcodeScanner('tracking')"
              style="background:linear-gradient(135deg, #4f46e5, #3b82f6); color:#fff; border:none; border-radius:6px; padding:8px 16px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; display:flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(79,70,229,0.4);">
              📷 Camera Scan
            </button>
            <button onclick="const v=document.getElementById('globalScanInput').value.trim(); document.getElementById('globalScanInput').value=''; app._scannerBuffer=''; if(v.length>=3) app.lookupBarcode(v);"
              style="background:#10b981; color:#fff; border:none; border-radius:6px; padding:8px 16px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">
              🔍 Lookup
            </button>
          </div>

          ${this.renderTrackingList()}
        </div>
      </div>
    `
  }

  renderTrackingDailyIncome() {
    // Group payments by date
    const paymentsByDate = {};
    this.trackingData.forEach(t => {
      const isOldRecord = t.advanceAmount === undefined && t.paidAmount === undefined;

      if (isOldRecord) {
        const date = t.createdAt || 'Unknown';
        if (!paymentsByDate[date]) paymentsByDate[date] = [];
        paymentsByDate[date].push({
          qrId: t.qrId,
          customerName: t.customerName,
          productName: t.productName || t.deviceModel || '',
          type: 'Full Payment',
          amount: Number(t.amount) || 0,
          balance: 0
        });
      } else {
        const adv = Number(t.advanceAmount) || 0;
        if (adv > 0) {
          const date = t.createdAt || 'Unknown';
          if (!paymentsByDate[date]) paymentsByDate[date] = [];
          paymentsByDate[date].push({
            qrId: t.qrId,
            customerName: t.customerName,
            productName: t.productName || t.deviceModel || '',
            type: 'Advance',
            amount: adv,
            balance: Number(t.balanceAmount) || 0
          });
        }

        const paid = Number(t.paidAmount) || 0;
        if (paid > 0) {
          const date = t.balancePaidDate || t.createdAt || 'Unknown';
          if (!paymentsByDate[date]) paymentsByDate[date] = [];
          paymentsByDate[date].push({
            qrId: t.qrId,
            customerName: t.customerName,
            productName: t.productName || t.deviceModel || '',
            type: 'Balance',
            amount: paid,
            balance: Number(t.balanceAmount) || 0
          });
        }
      }
    });

    // Sort dates newest first (DD/MM/YYYY format)
    const sortedKeys = Object.keys(paymentsByDate).sort((a, b) => {
      const parseDate = s => {
        const p = s.split('/');
        return p.length === 3 ? new Date(`${p[2]}-${p[1]}-${p[0]}`) : new Date(0);
      };
      return parseDate(b) - parseDate(a);
    });

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin-tracking" style="margin-bottom:20px;">&#8592; Tracking</button>
          <div style="margin-bottom:28px;">
            <h1 style="font-size:32px; font-weight:800; color:#ffffff; margin-bottom:4px;">📅 Daily Tracking Income</h1>
            <p style="color:#ffffff; font-weight:700; opacity:0.92;">Repair income grouped by the actual payment date</p>
          </div>

          ${sortedKeys.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">No tracking payments found</div>
          ` : sortedKeys.map(dateKey => {
      const payments = paymentsByDate[dateKey];
      const totalReceived = payments.reduce((sum, p) => sum + p.amount, 0);

      return `
              <div style="background:rgba(255,255,255,0.95); border-radius:12px; margin-bottom:20px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
                <div style="background:linear-gradient(135deg,#065f46,#047857); padding:14px 20px; display:flex; justify-content:space-between; align-items:center;">
                  <div style="color:#fff; font-weight:700; font-size:16px;">📅 ${dateKey}</div>
                  <div style="text-align:right;">
                    <div style="color:#6ee7b7; font-size:12px;">${payments.length} payment${payments.length !== 1 ? 's' : ''}</div>
                    <div style="color:#fff; font-weight:800; font-size:20px;">₹${totalReceived.toLocaleString('en-IN')} received</div>
                  </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                  <thead>
                    <tr style="background:#f1f5f9;">
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:700;">Service Code</th>
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:700;">Customer</th>
                      <th style="padding:10px 14px; text-align:center; color:#374151; font-weight:700;">Payment Type</th>
                      <th style="padding:10px 14px; text-align:right; color:#374151; font-weight:700;">Amount Received</th>
                      <th style="padding:10px 14px; text-align:right; color:#374151; font-weight:700;">Remaining Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${payments.map((p, i) => {
        const displayBal = p.balance > 0 ? p.balance : 0;
        return `
                      <tr style="border-top:1px solid #e5e7eb; background:${i % 2 === 0 ? '#fff' : '#f9fafb'};">
                        <td style="padding:10px 14px; color:#1d4ed8; font-weight:700;">${p.qrId}</td>
                        <td style="padding:10px 14px; color:#111827; font-size:12px;">
                          <div style="font-weight:600;">${p.customerName}</div>
                          <div style="color:#6b7280; font-size:11px;">${p.productName}</div>
                        </td>
                        <td style="padding:10px 14px; text-align:center;">
                          <span style="padding:2px 8px; border-radius:4px; font-size:11px; font-weight:700; 
                            background:${p.type === 'Advance' ? '#fef3c7; color:#d97706;' : p.type === 'Balance' ? '#d1fae5; color:#059669;' : '#dbeafe; color:#2563eb;'}">
                            ${p.type}
                          </span>
                        </td>
                        <td style="padding:10px 14px; text-align:right; color:#1d4ed8; font-weight:800; font-size:14px;">
                          ₹${p.amount.toLocaleString('en-IN')}
                        </td>
                        <td style="padding:10px 14px; text-align:right; font-weight:700;">
                          ${p.type === 'Full Payment' ? '<span style="color:#10b981;">✓ Paid</span>' : (displayBal > 0
            ? `<span style="color:#dc2626; font-weight:800;">₹${displayBal.toLocaleString('en-IN')}</span>`
            : `<span style="color:#10b981;">✓ Cleared</span>`)}
                        </td>
                      </tr>
                    `}).join('')}
                    <tr style="border-top:2px solid #10b981; background:#f0fdf4; font-weight:800; font-size:13px;">
                      <td colspan="3" style="padding:10px 14px; color:#065f46;">📊 Total Daily Income</td>
                      <td style="padding:10px 14px; text-align:right; color:#1d4ed8; font-size:15px;">
                        ₹${totalReceived.toLocaleString('en-IN')}
                      </td>
                      <td style="padding:10px 14px; text-align:right;">
                        -
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  renderTrackingMonthlyIncome() {
    // Group payments by month (YYYY-MM)
    const groups = {};

    this.trackingData.forEach(t => {
      const isOldRecord = t.advanceAmount === undefined && t.paidAmount === undefined;

      if (isOldRecord) {
        if (!t.createdAt) return;
        const parts = t.createdAt.split('/');
        const key = parts.length === 3 ? `${parts[2]}-${parts[1]}` : 'Unknown';
        if (!groups[key]) groups[key] = [];
        groups[key].push({
          date: t.createdAt,
          qrId: t.qrId,
          customerName: t.customerName,
          productName: t.productName || t.deviceModel || '-',
          status: t.status,
          amount: Number(t.amount) || 0
        });
      } else {
        // Advance
        const adv = Number(t.advanceAmount) || 0;
        if (adv > 0) {
          if (!t.createdAt) return;
          const parts = t.createdAt.split('/');
          const key = parts.length === 3 ? `${parts[2]}-${parts[1]}` : 'Unknown';
          if (!groups[key]) groups[key] = [];
          groups[key].push({
            date: t.createdAt,
            qrId: t.qrId,
            customerName: t.customerName,
            productName: t.productName || t.deviceModel || '-',
            status: t.status,
            amount: adv,
            type: 'Advance'
          });
        }

        // Balance
        const paid = Number(t.paidAmount) || 0;
        if (paid > 0) {
          const date = t.balancePaidDate || t.createdAt;
          if (!date) return;
          const parts = date.split('/');
          const key = parts.length === 3 ? `${parts[2]}-${parts[1]}` : 'Unknown';
          if (!groups[key]) groups[key] = [];
          groups[key].push({
            date: date,
            qrId: t.qrId,
            customerName: t.customerName,
            productName: t.productName || t.deviceModel || '-',
            status: t.status,
            amount: paid,
            type: 'Balance'
          });
        }
      }
    });

    const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    // Apply date range filter — keep only records whose date falls within [from, to]
    const fromMs = this._trackingMonthlyFrom ? new Date(this._trackingMonthlyFrom).getTime() : null;
    const toMs   = this._trackingMonthlyTo   ? new Date(this._trackingMonthlyTo).getTime() + 86399999 : null;

    const parseRecDate = str => {
      if (!str) return null;
      const p = str.split('/');
      if (p.length === 3) return new Date(`${p[2]}-${p[1]}-${p[0]}`).getTime();
      return new Date(str).getTime();
    };

    const filteredGroups = {};
    sortedKeys.forEach(key => {
      const recs = groups[key].filter(r => {
        const ms = parseRecDate(r.date);
        if (ms === null) return true;
        if (fromMs !== null && ms < fromMs) return false;
        if (toMs   !== null && ms > toMs)   return false;
        return true;
      });
      if (recs.length > 0) filteredGroups[key] = recs;
    });
    const filteredKeys = sortedKeys.filter(k => filteredGroups[k]);

    const monthLabel = key => {
      if (key === 'Unknown') return 'Unknown Date';
      const [y, m] = key.split('-');
      return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    };

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin-tracking" style="margin-bottom:20px;">&#8592; Tracking</button>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px; margin-bottom:28px;">
            <div>
              <h1 style="font-size:32px; font-weight:800; color:#ffffff; margin-bottom:4px;">📆 Monthly Tracking Income</h1>
              <p style="color:#ffffff; font-weight:700; opacity:0.92;">Repair income grouped by month — actual payment dates</p>
            </div>
            <!-- Date range filter + Print -->
            <div style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); border-radius:12px; padding:14px 18px; display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <label style="color:#e2e8f0; font-size:12px; font-weight:700; white-space:nowrap;">📅 From:</label>
                <input type="date" id="trackingMonthlyFrom" value="${this.escapeHtml(this._trackingMonthlyFrom || '')}"
                  oninput="app._trackingMonthlyFrom = this.value; app.renderPage('admin-tracking-monthly')"
                  style="padding:7px 10px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:7px; font-size:13px;">
                <label style="color:#e2e8f0; font-size:12px; font-weight:700; white-space:nowrap;">To:</label>
                <input type="date" id="trackingMonthlyTo" value="${this.escapeHtml(this._trackingMonthlyTo || '')}"
                  oninput="app._trackingMonthlyTo = this.value; app.renderPage('admin-tracking-monthly')"
                  style="padding:7px 10px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:7px; font-size:13px;">
                <button type="button" onclick="app._trackingMonthlyFrom=''; app._trackingMonthlyTo=''; app.renderPage('admin-tracking-monthly')"
                  style="padding:7px 12px; background:#475569; color:#fff; border:none; border-radius:7px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">✕ Clear</button>
              </div>
              <button type="button" onclick="app.printTrackingMonthlyPDF(app._trackingMonthlyFrom||'', app._trackingMonthlyTo||'')"
                style="padding:9px 18px; background:linear-gradient(135deg,#dc2626,#b91c1c); color:#fff; border:none; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; box-shadow:0 2px 8px rgba(220,38,38,0.4);">
                🖨️ Print PDF
              </button>
            </div>
          </div>          ${filteredKeys.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">${sortedKeys.length === 0 ? 'No tracking records found' : 'No records match the selected date range'}</div>
          ` : filteredKeys.map(monthKey => {
      const recs = filteredGroups[monthKey];
      const total = recs.reduce((s, t) => s + t.amount, 0);
      return `
              <div style="background:rgba(255,255,255,0.95); border-radius:12px; margin-bottom:20px; overflow:hidden; box-shadow:0 2px 8px rgba(0,0,0,0.1);">
                <div style="background:linear-gradient(135deg,#1e3a8a,#1d4ed8); padding:14px 20px; display:flex; justify-content:space-between; align-items:center;">
                  <div style="color:#fff; font-weight:700; font-size:16px;">📆 ${monthLabel(monthKey)}</div>
                  <div style="text-align:right;">
                    <div style="color:#93c5fd; font-size:12px;">${recs.length} payment${recs.length !== 1 ? 's' : ''}</div>
                    <div style="color:#fff; font-weight:800; font-size:20px;">₹${total.toLocaleString('en-IN')}</div>
                  </div>
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:13px;">
                  <thead>
                    <tr style="background:#f1f5f9;">
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:600;">Date</th>
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:600;">QR ID</th>
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:600;">Customer</th>
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:600;">Device</th>
                      <th style="padding:10px 14px; text-align:left; color:#374151; font-weight:600;">Status/Type</th>
                      <th style="padding:10px 14px; text-align:right; color:#374151; font-weight:600;">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${recs.map((p, i) => `
                      <tr style="border-top:1px solid #e5e7eb; background:${i % 2 === 0 ? '#fff' : '#f9fafb'};">
                        <td style="padding:10px 14px; color:#374151; font-size:12px;">${p.date}</td>
                        <td style="padding:10px 14px; color:#1d4ed8; font-weight:600;">${p.qrId}</td>
                        <td style="padding:10px 14px; color:#111827;">${p.customerName}</td>
                        <td style="padding:10px 14px; color:#374151;">${p.productName}</td>
                        <td style="padding:10px 14px;">
                          <span style="background:#dbeafe; color:#1e40af; padding:2px 8px; border-radius:4px; font-size:11px; font-weight:600;">${p.status}</span>
                          ${p.type ? `<span style="background:${p.type === 'Advance' ? '#fef3c7' : '#d1fae5'}; color:${p.type === 'Advance' ? '#b45309' : '#047857'}; padding:2px 6px; border-radius:4px; font-size:9px; font-weight:700; margin-left:4px;">${p.type}</span>` : ''}
                        </td>
                        <td style="padding:10px 14px; text-align:right; color:#1d4ed8; font-weight:700;">₹${(p.amount).toLocaleString('en-IN')}</td>
                      </tr>
                    `).join('')}
                    <tr style="border-top:2px solid #3b82f6; background:#eff6ff;">
                      <td colspan="5" style="padding:10px 14px; font-weight:700; color:#1e3a8a;">Monthly Total</td>
                      <td style="padding:10px 14px; text-align:right; font-weight:800; color:#1e3a8a; font-size:15px;">₹${total.toLocaleString('en-IN')}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  printTrackingMonthlyPDF(fromDate, toDate) {
    // Rebuild filtered groups exactly as renderTrackingMonthlyIncome does
    const groups = {};
    this.trackingData.forEach(t => {
      const isOldRecord = t.advanceAmount === undefined && t.paidAmount === undefined;
      const addEntry = (date, amount, type) => {
        if (!date) return;
        const p = date.split('/');
        const key = p.length === 3 ? `${p[2]}-${p[1]}` : 'Unknown';
        if (!groups[key]) groups[key] = [];
        groups[key].push({ date, qrId: t.qrId, customerName: t.customerName || '', productName: t.productName || t.deviceModel || '-', status: t.status || '', amount, type });
      };
      if (isOldRecord) {
        addEntry(t.createdAt, Number(t.amount) || 0, 'Full');
      } else {
        const adv = Number(t.advanceAmount) || 0;
        if (adv > 0) addEntry(t.createdAt, adv, 'Advance');
        const paid = Number(t.paidAmount) || 0;
        if (paid > 0) addEntry(t.balancePaidDate || t.createdAt, paid, 'Balance');
      }
    });

    const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    // Date range filter
    const fromMs = fromDate ? new Date(fromDate).getTime() : null;
    const toMs   = toDate   ? new Date(toDate).getTime() + 86399999 : null;
    const parseD = str => {
      if (!str) return null;
      const p = str.split('/');
      return p.length === 3 ? new Date(`${p[2]}-${p[1]}-${p[0]}`).getTime() : new Date(str).getTime();
    };

    const filteredGroups = {};
    sortedKeys.forEach(key => {
      const recs = groups[key].filter(r => {
        const ms = parseD(r.date);
        if (ms === null) return true;
        if (fromMs !== null && ms < fromMs) return false;
        if (toMs   !== null && ms > toMs)   return false;
        return true;
      });
      if (recs.length > 0) filteredGroups[key] = recs;
    });
    const filteredKeys = sortedKeys.filter(k => filteredGroups[k]);

    if (filteredKeys.length === 0) { alert('No records found for the selected date range.'); return; }

    const monthLabel = key => {
      if (key === 'Unknown') return 'Unknown Date';
      const [y, m] = key.split('-');
      return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    };

    const grandTotal = filteredKeys.reduce((s, k) => s + filteredGroups[k].reduce((ss, r) => ss + r.amount, 0), 0);
    const dateLabel = fromDate || toDate
      ? `${fromDate ? 'From ' + fromDate : ''} ${toDate ? 'To ' + toDate : ''}`.trim()
      : 'All Dates';

    const tableRows = filteredKeys.map(key => {
      const recs = filteredGroups[key];
      const monthTotal = recs.reduce((s, r) => s + r.amount, 0);
      const rows = recs.map((r, i) => `
        <tr style="background:${i%2===0?'#fff':'#f9fafb'}; border-bottom:1px solid #e5e7eb;">
          <td style="padding:7px 10px; color:#374151; font-size:12px;">${r.date}</td>
          <td style="padding:7px 10px; color:#1d4ed8; font-weight:600;">${r.qrId}</td>
          <td style="padding:7px 10px; color:#111827;">${r.customerName}</td>
          <td style="padding:7px 10px; color:#374151;">${r.productName}</td>
          <td style="padding:7px 10px; color:#374151;">${r.status}</td>
          <td style="padding:7px 10px; text-align:center;">
            <span style="background:${r.type==='Advance'?'#fef3c7':r.type==='Balance'?'#d1fae5':'#dbeafe'}; color:${r.type==='Advance'?'#b45309':r.type==='Balance'?'#047857':'#1e40af'}; padding:2px 7px; border-radius:4px; font-size:10px; font-weight:700;">${r.type}</span>
          </td>
          <td style="padding:7px 10px; text-align:right; color:#1d4ed8; font-weight:700;">₹${r.amount.toLocaleString('en-IN')}</td>
        </tr>
      `).join('');
      return `
        <div style="margin-bottom:24px; break-inside:avoid;">
          <div style="background:#1e3a8a; color:#fff; padding:10px 14px; border-radius:8px 8px 0 0; display:flex; justify-content:space-between; align-items:center;">
            <span style="font-weight:700; font-size:14px;">📆 ${monthLabel(key)}</span>
            <span style="font-weight:800; font-size:15px;">₹${monthTotal.toLocaleString('en-IN')} (${recs.length} payment${recs.length!==1?'s':''})</span>
          </div>
          <table style="width:100%; border-collapse:collapse; font-size:12px; border:1px solid #e5e7eb;">
            <thead><tr style="background:#eff6ff;">
              <th style="padding:8px 10px; text-align:left; color:#374151;">Date</th>
              <th style="padding:8px 10px; text-align:left; color:#374151;">QR ID</th>
              <th style="padding:8px 10px; text-align:left; color:#374151;">Customer</th>
              <th style="padding:8px 10px; text-align:left; color:#374151;">Device</th>
              <th style="padding:8px 10px; text-align:left; color:#374151;">Status</th>
              <th style="padding:8px 10px; text-align:center; color:#374151;">Type</th>
              <th style="padding:8px 10px; text-align:right; color:#374151;">Amount</th>
            </tr></thead>
            <tbody>${rows}
            <tr style="background:#eff6ff; border-top:2px solid #3b82f6; font-weight:800;">
              <td colspan="6" style="padding:8px 10px; color:#1e3a8a;">Monthly Total</td>
              <td style="padding:8px 10px; text-align:right; color:#1e3a8a; font-size:13px;">₹${monthTotal.toLocaleString('en-IN')}</td>
            </tr></tbody>
          </table>
        </div>
      `;
    }).join('');

    const win = window.open('', '_blank', 'width=1000,height=800');
    if (!win) { alert('Pop-up blocked. Please allow pop-ups and try again.'); return; }
    win.document.write(`
      <!DOCTYPE html><html><head><title>Tracking Monthly Report — Manjula Mobile World</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
        @media print { .no-print { display: none; } body { padding: 10px; } }
        h2 { margin-bottom: 2px; } p { margin: 2px 0; color: #6b7280; font-size: 13px; }
      </style></head><body>
      <div class="no-print" style="margin-bottom:16px; display:flex; gap:12px;">
        <button onclick="window.print()" style="padding:10px 24px; background:#dc2626; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">🖨️ Print / Save PDF</button>
        <button onclick="window.close()" style="padding:10px 20px; background:#475569; color:#fff; border:none; border-radius:8px; font-size:14px; cursor:pointer;">✕ Close</button>
      </div>
      <h2>📆 Tracking Monthly Income Report</h2>
      <p>Manjula Mobile World — ${dateLabel}</p>
      <p style="font-weight:700; color:#1d4ed8; font-size:14px; margin-top:4px;">Grand Total: ₹${grandTotal.toLocaleString('en-IN')}</p>
      <hr style="margin:12px 0; border-color:#e5e7eb;">
      ${tableRows}
      </body></html>
    `);
    win.document.close();
  }

  renderTrackingForm() {
    return `
      <div id="trackingForm" style="display: none; background-color: rgba(30, 41, 59, 0.5); border: 1px solid #334155; border-radius: 12px; padding: 14px 16px; margin-bottom: 16px;">

        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <h3 style="margin:0; font-size:15px;">Add New Tracking Record</h3>
          <div style="display:flex; gap:6px;">
            <button type="button" onclick="app.printTrackingLabel(document.getElementById('newTrackingQRId').value, document.getElementById('newTrackingCustomer')?.value, document.getElementById('newTrackingDevice')?.value)"
              style="background:#1e293b; color:#fff; border:none; border-radius:6px; padding:5px 12px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
              🏷️ Print
            </button>
            <button type="button" onclick="app.printTSCLabel(document.getElementById('newTrackingQRId').value, document.getElementById('newTrackingCustomer')?.value, document.getElementById('newTrackingDevice')?.value)"
              style="background:#ea580c; color:#fff; border:none; border-radius:6px; padding:5px 12px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
              🖶 TSC
            </button>
            <canvas id="formBarcodeCanvas" style="display:none; max-width:100%;"></canvas>
          </div>
        </div>

        <!-- Row 1: QR ID, Password, Est. Completion, Date In, Date Out, IMEI -->
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 1fr 1fr; gap:10px; margin-bottom:10px;">
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">QR ID *</label>
            <input type="text" class="input" id="newTrackingQRId" oninput="app._renderFormBarcode(this.value)" placeholder="Auto-generated" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Password *</label>
            <input type="text" class="input" placeholder="Password" id="newTrackingPassword" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Est. Completion</label>
            <select class="input" id="newTrackingDays" style="background-color:rgba(51,65,85,0.5); color:#f8fafc; padding:7px 10px; font-size:13px;">
              <option value="0">Same Day</option>
              <option value="1">1 Day</option>
              <option value="2">2 Days</option>
              <option value="3">3 Days</option>
              <option value="4">4 Days</option>
              <option value="5">5 Days</option>
              <option value="7">1 Week</option>
              <option value="10">10 Days</option>
              <option value="14">2 Weeks</option>
              <option value="30">1 Month</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">📥 Date In</label>
            <input type="date" class="input" id="newTrackingDateIn" style="background-color:rgba(51,65,85,0.5); color:#f8fafc; padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">📤 Date Out</label>
            <input type="date" class="input" id="newTrackingDateOut" style="background-color:rgba(51,65,85,0.5); color:#f8fafc; padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">IMEI <span style="color:#94a3b8;">(Optional)</span></label>
            <div style="display:flex; gap:4px;">
              <input type="text" class="input" placeholder="15-digit IMEI" id="newTrackingIMEI" maxlength="20" style="flex:1; font-family:monospace; padding:7px 10px; font-size:13px;">
              <button type="button" onclick="app._scanToTrackingField('newTrackingIMEI')" style="background:#4f46e5; color:#fff; border:none; border-radius:6px; padding:7px 8px; font-size:11px; cursor:pointer;">📷</button>
            </div>
          </div>
        </div>

        <!-- Barcode scan lookup -->
        <div style="background:rgba(16,185,129,0.1); border:1px solid #10b981; border-radius:8px; padding:8px 12px; margin-bottom:10px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:12px; font-weight:700; color:#10b981; white-space:nowrap;">📷 Scan:</span>
          <input type="text" id="barcodeScanInput" placeholder="Scan or type barcode..."
            style="flex:1; min-width:160px; padding:6px 10px; border:1px solid #334155; border-radius:6px; background:rgba(30,41,59,0.8); color:#fff; font-size:12px;"
            oninput="app.handleBarcodeScan(this.value)"
            onkeydown="if(event.key==='Enter'){app.lookupBarcode(this.value);}">
          <button type="button" onclick="app.openMobileCameraBarcodeScanner('tracking-form')"
            style="background:linear-gradient(135deg,#4f46e5,#3b82f6); color:#fff; border:none; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">📷 Camera</button>
          <button onclick="app.lookupBarcode(document.getElementById('barcodeScanInput').value)"
            style="background:#10b981; color:#fff; border:none; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">🔍</button>
        </div>

        <!-- Row 2: Contact, Customer Name, Address, Device Model, Issue Description -->
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 2fr; gap:10px; margin-bottom:10px;">
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Contact</label>
            <input type="tel" class="input" placeholder="Contact number" id="newTrackingContact" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Customer Name *</label>
            <input type="text" class="input" placeholder="Customer name" id="newTrackingCustomer" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Address</label>
            <input type="text" class="input" placeholder="Customer address" id="newTrackingAddress" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Device Model *</label>
            <input type="text" class="input" placeholder="Device model" id="newTrackingDevice" style="padding:7px 10px; font-size:13px;">
          </div>
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Issue Description *</label>
            <textarea class="input" placeholder="Describe the issue..." id="newTrackingIssue" rows="2" style="padding:7px 10px; font-size:13px; resize:vertical; width:100%;"></textarea>
          </div>
        </div>

        <!-- Row 3: Initial Status -->
        <div style="margin-bottom:10px;">
          <div class="form-field">
            <label class="form-label" style="font-size:11px; margin-bottom:3px;">Initial Status</label>
            <select class="input" id="newTrackingStatus" style="background-color:rgba(51,65,85,0.5); color:#f8fafc; padding:7px 10px; font-size:13px; max-width:280px;">
              <option value="Received">📥 Received</option>
              <option value="Diagnostics">🔍 Diagnostics</option>
              <option value="Return">↩️ Return</option>
              <option value="In Progress">🔧 In Progress</option>
              <option value="Parts Ordered">📦 Parts Ordered</option>
              <option value="Quality Check">✅ Quality Check</option>
              <option value="Ready for Pickup">📢 Ready for Pickup</option>
              <option value="Completed">🎉 Completed</option>
              <option value="Delivered">🚀 Delivered</option>
            </select>
          </div>
        </div>

        <!-- Payment Details — compact row -->
        <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(16,185,129,0.3); border-radius:8px; padding:10px 12px; margin-bottom:10px;">
          <div style="font-size:12px; font-weight:700; color:#10b981; margin-bottom:8px;">💰 Payment Details</div>
          <div style="display:grid; grid-template-columns:1fr 1fr 1fr 1fr 1fr 1fr; gap:10px;">
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Full Price (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingAmount" min="0" step="1" style="padding:7px 10px; font-size:13px;"
                oninput="var f=Number(this.value)||0,d=Number(document.getElementById('newTrackingDiscount').value)||0,a=Number(document.getElementById('newTrackingAdvance').value)||0,p=Number(document.getElementById('newTrackingPaid').value)||0,t=a+p;document.getElementById('newTrackingTotalReceived').value=t;document.getElementById('newTrackingBalance').value=Math.max(0,f-d-t);">
            </div>
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Discount (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingDiscount" min="0" step="1" style="padding:7px 10px; font-size:13px; background:rgba(251,191,36,0.08); color:#fbbf24;"
                oninput="var f=Number(document.getElementById('newTrackingAmount').value)||0,d=Number(this.value)||0,a=Number(document.getElementById('newTrackingAdvance').value)||0,p=Number(document.getElementById('newTrackingPaid').value)||0,t=a+p;document.getElementById('newTrackingTotalReceived').value=t;document.getElementById('newTrackingBalance').value=Math.max(0,f-d-t);">
            </div>
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Advance (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingAdvance" min="0" step="1" style="padding:7px 10px; font-size:13px;"
                oninput="var f=Number(document.getElementById('newTrackingAmount').value)||0,d=Number(document.getElementById('newTrackingDiscount').value)||0,a=Number(this.value)||0,p=Number(document.getElementById('newTrackingPaid').value)||0,t=a+p;document.getElementById('newTrackingTotalReceived').value=t;document.getElementById('newTrackingBalance').value=Math.max(0,f-d-t);">
            </div>
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Paid (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingPaid" min="0" step="1" style="padding:7px 10px; font-size:13px;"
                oninput="var f=Number(document.getElementById('newTrackingAmount').value)||0,d=Number(document.getElementById('newTrackingDiscount').value)||0,a=Number(document.getElementById('newTrackingAdvance').value)||0,p=Number(this.value)||0,t=a+p;document.getElementById('newTrackingTotalReceived').value=t;document.getElementById('newTrackingBalance').value=Math.max(0,f-d-t);">
            </div>
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Total Received (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingTotalReceived" min="0" readonly style="background:rgba(16,185,129,0.1); color:#10b981; font-weight:700; padding:7px 10px; font-size:13px;">
            </div>
            <div class="form-field">
              <label class="form-label" style="font-size:11px; margin-bottom:3px;">Balance (₹)</label>
              <input type="number" class="input" placeholder="0" id="newTrackingBalance" min="0" readonly style="background:rgba(239,68,68,0.1); color:#f87171; font-weight:700; padding:7px 10px; font-size:13px;">
            </div>
          </div>
        </div>

        <!-- Spare Parts -->
        ${this._renderTrackingSparePartsSectionHTML('new')}

        <div style="display:flex; gap:10px;">
          <button class="btn btn-primary" data-action="save-new-tracking" style="flex:1; padding:9px;">Save Tracking</button>
          <button class="btn btn-secondary" data-action="toggle-tracking-form" style="flex:1; padding:9px;">Cancel</button>
        </div>
      </div>
    `
  }

  renderTrackingList() {
    // Get filter and search values
    const filterStatus = this.trackingFilter || 'all';
    const searchTerm = (this.trackingSearch || '').toLowerCase();

    // Filter tracking data
    let filteredTracking = this.trackingData;

    // Apply status filter
    if (filterStatus !== 'all') {
      filteredTracking = filteredTracking.filter(t => t.status === filterStatus);
    }

    // Apply search filter
    if (searchTerm) {
      filteredTracking = filteredTracking.filter(t =>
        t.customerName?.toLowerCase().includes(searchTerm) ||
        t.qrId?.toLowerCase().includes(searchTerm) ||
        t.productName?.toLowerCase().includes(searchTerm) ||
        t.deviceModel?.toLowerCase().includes(searchTerm) ||
        t.contact?.toLowerCase().includes(searchTerm) ||
        t.address?.toLowerCase().includes(searchTerm) ||
        t.customerAddress?.toLowerCase().includes(searchTerm)
      );
    }

    // Sort newest first — by numeric QR ID descending, fallback to createdAt
    filteredTracking = [...filteredTracking].sort((a, b) => {
      const numA = parseInt(a.qrId, 10);
      const numB = parseInt(b.qrId, 10);
      if (!isNaN(numA) && !isNaN(numB)) return numB - numA;
      // Fallback: sort by createdAt date string (DD/MM/YYYY)
      const parseDate = s => {
        if (!s) return 0;
        const p = s.split('/');
        return p.length === 3 ? new Date(`${p[2]}-${p[1]}-${p[0]}`).getTime() : 0;
      };
      return parseDate(b.createdAt) - parseDate(a.createdAt);
    });

    return `
      <div class="tracking-list">
        <!-- Search Bar -->
        <div style="margin-bottom: 20px;">
          <input 
            type="search" 
            id="trackingSearchInput"
            name="tracking_search"
            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
            placeholder="🔍 Search by customer name, QR ID, device, phone or address..."
            style="width: 100%; padding: 12px 16px; background: rgba(30, 41, 59, 0.5); border: 2px solid #334155; border-radius: 8px; color: #ffffff; font-size: 14px; font-weight: 700;"
            value="${this.escapeHtml(this.trackingSearch || '')}"
          >
        </div>
        
        <!-- Filter Buttons -->
        <div style="display: flex; gap: 12px; margin-bottom: 24px; flex-wrap: wrap;">
          <button 
            class="filter-btn ${filterStatus === 'all' ? 'active' : ''}"
            data-filter="all"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'all' ? '#10b981' : '#334155'}; background: ${filterStatus === 'all' ? '#10b981' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            📋 All (${this.trackingData.length})
          </button>
          <button 
            class="filter-btn ${filterStatus === 'Received' ? 'active' : ''}"
            data-filter="Received"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'Received' ? '#f59e0b' : '#334155'}; background: ${filterStatus === 'Received' ? '#f59e0b' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            📥 Received (${this.trackingData.filter(t => t.status === 'Received').length})
          </button>
          <button 
            class="filter-btn ${filterStatus === 'Return' ? 'active' : ''}"
            data-filter="Return"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'Return' ? '#ef4444' : '#334155'}; background: ${filterStatus === 'Return' ? '#ef4444' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            ↩️ Return (${this.trackingData.filter(t => t.status === 'Return').length})
          </button>
          <button 
            class="filter-btn ${filterStatus === 'Ready for Pickup' ? 'active' : ''}"
            data-filter="Ready for Pickup"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'Ready for Pickup' ? '#f59e0b' : '#334155'}; background: ${filterStatus === 'Ready for Pickup' ? '#f59e0b' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            📢 Ready for Pickup (${this.trackingData.filter(t => t.status === 'Ready for Pickup').length})
          </button>
          <button 
            class="filter-btn ${filterStatus === 'Completed' ? 'active' : ''}"
            data-filter="Completed"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'Completed' ? '#10b981' : '#334155'}; background: ${filterStatus === 'Completed' ? '#10b981' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            🎉 Completed (${this.trackingData.filter(t => t.status === 'Completed').length})
          </button>
          <button 
            class="filter-btn ${filterStatus === 'Delivered' ? 'active' : ''}"
            data-filter="Delivered"
            style="padding: 10px 20px; border-radius: 8px; border: 2px solid ${filterStatus === 'Delivered' ? '#2563eb' : '#334155'}; background: ${filterStatus === 'Delivered' ? '#2563eb' : 'rgba(30, 41, 59, 0.5)'}; color: #ffffff; cursor: pointer; font-weight: 700; transition: all 0.3s;"
          >
            � Delivered (${this.trackingData.filter(t => t.status === 'Delivered').length})
          </button>
        </div>
        
        <!-- Results Count -->
        <div style="margin-bottom: 24px; display: flex; gap: 16px; align-items: center;">
          <h3 style="color: #ffffff; font-weight: 800; margin: 0;">
            ${filterStatus === 'all' ? 'All' : filterStatus} Tracking Records 
            <span style="color: #dcfce7;">(${filteredTracking.length})</span>
          </h3>
          ${searchTerm ? `<span style="color: #f59e0b; font-size: 14px;">Searching: "${searchTerm}"</span>` : ''}
        </div>
        
        <!-- Tracking Cards Grid (matching product grid) -->
        <div class="admin-tracking-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px;">
          ${filteredTracking.length > 0
        ? filteredTracking.map(tracking => this.renderTrackingCard(tracking)).join('')
        : `<div style="grid-column: 1/-1; text-align: center; padding: 48px; color: #94a3b8; background: rgba(30, 41, 59, 0.3); border-radius: 12px; border: 2px dashed #334155;">
                  <div style="font-size: 48px; margin-bottom: 16px;">🔍</div>
                  <div style="font-size: 18px; font-weight: 600; margin-bottom: 8px;">No tracking records found</div>
                  <div style="font-size: 14px;">Try adjusting your search or filter</div>
                </div>`
      }
        </div>
      </div>
    `
  }

  renderTrackingCard(tracking) {
    const statusColors = {
      'Received': '#f59e0b',
      'Diagnostics': '#7c3aed',
      'Return': '#dc2626',
      'In Progress': '#d97706',
      'Parts Ordered': '#db2777',
      'Quality Check': '#0891b2',
      'Ready for Pickup': '#d97706',
      'Completed': '#059669',
      'Delivered': '#1d4ed8'
    };
    const statusColor = statusColors[tracking.status] || '#059669';
    const bcId = `bc_card_${tracking.qrId.replace(/[^a-zA-Z0-9]/g, '_')}`;

    // Schedule barcode render after this HTML is injected into DOM
    setTimeout(() => {
      const el = document.getElementById(bcId);
      if (el && typeof JsBarcode !== 'undefined') {
        try {
          JsBarcode(el, tracking.qrId, {
            format: 'CODE128', width: 2, height: 80,
            displayValue: true, fontSize: 12, margin: 4,
            background: '#ffffff', lineColor: '#000000',
            font: 'monospace', fontOptions: 'bold'
          });
          el.style.display = 'block';
          el.style.width = '100%';
          el.style.height = '100px';
          el.setAttribute('height', '100');
        } catch (e) { }
      }
    }, 50);

    return `
      <div class="admin-tracking-card" style="background-color: rgba(30, 41, 59, 0.5); border: 1px solid #334155; border-radius: 8px; padding: 12px; max-width: 300px;">

        <!-- Barcode at top — scan this to lookup details -->
        <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; padding:6px 4px; margin-bottom:10px; text-align:center; width:100%; cursor:pointer; overflow:hidden; height:120px; display:flex; flex-direction:column; align-items:center; justify-content:center;"
             onclick="app.showTrackingLookupResult(app.trackingData.find(t=>t.qrId==='${tracking.qrId}'))"
             title="Click or scan to view full details">
          <svg id="${bcId}" style="display:none; width:100%; height:100px;"></svg>
          <div style="font-size:10px; color:#334155; font-weight:700; margin-top:2px;">📷 Scan or click to view details</div>
        </div>

        <!-- Status Badge -->
        <div style="margin-bottom: 10px;">
          <span style="display: inline-block; font-size: 12px; font-weight: 800; padding: 4px 10px; border-radius: 6px; background: ${statusColor}; color: #ffffff; letter-spacing: 0.3px;">
            ${this.getStatusEmoji(tracking.status)} ${tracking.status}
          </span>
        </div>
        
        <!-- QR ID -->
        <h3 style="margin-bottom: 6px; font-size: 16px; font-weight: 800; color: #ffffff;">QR: ${tracking.qrId}</h3>
        
        <!-- Customer & Device -->
        <div style="color: #ffffff; font-size: 13px; font-weight: 700; margin-bottom: 8px;">
          ${this.escapeHtml(tracking.customerName || '')} • ${this.escapeHtml(tracking.productName || tracking.deviceModel || '')}
        </div>
        
        <!-- Contact -->
        ${tracking.contact ? `<div style="color:#f8fafc; font-size:12px; font-weight:700; margin-bottom:6px;">📞 ${this.escapeHtml(tracking.contact)}</div>` : ''}

        <!-- Dates -->
        <div style="color: #e2e8f0; font-size: 12px; font-weight: 700; margin-bottom: 8px; line-height: 1.5;">
          📅 ${tracking.createdAt}
          ${tracking.completedAt ? `<br>✅ Completed: ${tracking.completedAt}` : ''}
          ${tracking.deliveredAt ? `<br>🚀 Delivered: ${tracking.deliveredAt}` : ''}
          ${tracking.returnedAt ? `<br>↩️ Returned: ${tracking.returnedAt}` : ''}
        </div>
        
        ${tracking.status === 'Return' ? `
        <div style="background:#fef2f2; border:1px solid #fca5a5; border-radius:6px; padding:6px 10px; margin-bottom:8px; font-size:12px; font-weight:800; color:#dc2626; text-align:center;">
          ↩️ DEVICE RETURNED TO CUSTOMER
        </div>` : ''}
        
        <!-- Amount -->
        ${tracking.amount ? `
        <div style="margin-bottom: 8px; display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          ${this.trackingAmountUnlocked ? `
            <span style="font-weight: 800; color: #34d399; font-size: 15px;">₹${Number(tracking.amount).toLocaleString()}</span>
            <span style="color: #e2e8f0; font-size: 11px; font-weight: 700;">Full Price</span>
            ${Number(tracking.discount) > 0 ? `
              <span style="color:#fbbf24; font-size:12px; font-weight:800;">Disc: ₹${Number(tracking.discount).toLocaleString()}</span>
              <span style="color:#4ade80; font-size:13px; font-weight:800;">Net: ₹${(Number(tracking.amount) - Number(tracking.discount)).toLocaleString()}</span>
            ` : ''}
            ${Number(tracking.advanceAmount) > 0 ? `
              <span style="color:#fbbf24; font-size:12px; font-weight:800;">Adv: ₹${Number(tracking.advanceAmount).toLocaleString()}</span>
              <span style="color:#fca5a5; font-size:12px; font-weight:800;">Bal: ₹${Number(tracking.balanceAmount || (tracking.amount - tracking.discount - tracking.advanceAmount)).toLocaleString()}</span>
            ` : ''}
          ` : `<span style="color:#f8fafc; font-family:monospace; font-size:14px; font-weight:800; letter-spacing:2px;">₹ ••••</span><span style="color:#fbbf24; font-size:11px; font-weight:700; margin-left:4px;">🔒 locked</span>`}
        </div>
        ` : ''}
        ${tracking.address ? `<div style="color:#f8fafc; font-size:12px; font-weight:700; margin-bottom:6px;">📍 ${this.escapeHtml(tracking.address)}</div>` : ''}
        <div style="display:flex; gap:12px; margin-bottom:8px; font-size:12px; font-weight:700; flex-wrap:wrap;">
          <span style="color:${tracking.dateIn ? '#86efac' : '#ffffff'};">📥 In: <strong>${tracking.dateIn || '—'}</strong></span>
          <span style="color:${tracking.dateOut ? '#fde047' : '#ffffff'};">📤 Out: <strong>${tracking.dateOut || '—'}</strong></span>
        </div>
        
        <!-- Issue Description -->
        <div style="margin-bottom: 10px; padding: 8px 10px; background: rgba(51, 65, 85, 0.3); border-radius: 4px;">
          <div style="color: #ffffff; font-size: 12px; font-weight: 700; line-height: 1.45; max-height: 42px; overflow: hidden; text-overflow: ellipsis;">
            ${this.escapeHtml(tracking.issue || '')}
          </div>
        </div>
        ${Array.isArray(tracking.sparePartsUsed) && tracking.sparePartsUsed.length > 0 ? `
        <div style="margin-bottom: 10px; padding: 6px 10px; background: rgba(14, 165, 233, 0.14); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 6px; font-size: 11px; font-weight: 700; color: #7dd3fc;">
          🔩 ${tracking.sparePartsUsed.map(sp => this.escapeHtml(sp.partName || '')).filter(Boolean).join(', ')}
        </div>` : ''}
        
        <!-- Action Buttons -->
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <button onclick="app.showEditTrackingModal('${tracking.qrId}')" style="flex: 1; padding: 6px 8px; font-size: 12px; background:#f59e0b; color:#ffffff; border:none; border-radius:6px; cursor:pointer; font-weight: 800;">✏️ Edit</button>
          <button class="btn btn-secondary" style="flex: 1; padding: 6px 8px; font-size: 12px; font-weight: 800;" data-action="edit-tracking" data-qr-id="${tracking.qrId}">🔄 Status</button>
          <button class="btn" style="flex: 1; padding: 6px 8px; font-size: 12px; font-weight: 800; background: #dc2626; color: #ffffff; border: none; border-radius: 6px;" data-action="delete-tracking" data-qr-id="${tracking.qrId}">Delete</button>
          <button onclick="app.printTrackingCard('${tracking.qrId}')" style="flex: 1; padding: 6px 8px; font-size: 12px; background: #059669; color: #ffffff; border: none; border-radius: 6px; cursor: pointer; font-weight: 800;">🖨️ Print</button>
          <button onclick="app.printTrackingLabel('${tracking.qrId}','${(tracking.customerName || '').replace(/'/g, "\\'")}','${((tracking.productName || tracking.deviceModel || '')).replace(/'/g, "\\'")}');" style="flex: 1; padding: 6px 8px; font-size: 12px; background: #334155; color: #ffffff; border: 1px solid #64748b; border-radius: 6px; cursor: pointer; font-weight: 800;">🏷️ Label</button>
          <button onclick="app.printTSCLabel('${tracking.qrId}','${(tracking.customerName || '').replace(/'/g, "\\'")}','${((tracking.productName || tracking.deviceModel || '')).replace(/'/g, "\\'")}');" style="flex: 1; padding: 6px 8px; font-size: 12px; background: #ea580c; color: #ffffff; border: none; border-radius: 6px; cursor: pointer; font-weight: 800;">🖶 TSC</button>
        </div>
      </div>
    `
  }

  renderAdminOrders() {
    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px;">&#8592; Dashboard</button>
          <div style="margin-bottom: 32px;">
            <h1 style="font-size: 36px; font-weight: 700; margin-bottom: 8px;">Orders Management</h1>
            <p style="color: #94a3b8;">View and manage customer orders</p>
          </div>

          <div style="margin-bottom: 24px;">
            <span style="color: #94a3b8; font-size: 14px;">Total Orders: ${this.orders.length}</span>
          </div>

          <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap:10px;">
            ${this.orders.length > 0
        ? this.orders.map(order => this.renderOrderCard(order)).join('')
        : '<div style="grid-column:1/-1; text-align: center; padding: 48px; color: #94a3b8;">No orders found</div>'
      }
          </div>
        </div>
      </div>
    `
  }

  renderOrderCard(order) {
    // Fix order date formatting
    let formattedDate = 'Date not available';
    if (order.orderDate) {
      try {
        const date = new Date(order.orderDate);
        formattedDate = date.toLocaleString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });
      } catch (e) {
        console.error('Date formatting error:', e);
        formattedDate = order.orderDate.toString();
      }
    } else if (order.createdAt) {
      try {
        const date = new Date(order.createdAt);
        formattedDate = date.toLocaleString('en-IN', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });
      } catch (e) {
        console.error('Date formatting error:', e);
        formattedDate = order.createdAt.toString();
      }
    }

    return `
      <div class="order-card" style="background-color: rgba(30, 41, 59, 0.6); border: 1px solid #334155; border-radius: 6px; padding: 10px 12px; margin-bottom: 8px;">
        <!-- Header row -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
          <div>
            <span style="font-size:12px; font-weight:700; color:#f8fafc;">Order #${order.id || order.orderId}</span>
            <span style="font-size:10px; color:#94a3b8; margin-left:8px;">📅 ${formattedDate}</span>
          </div>
          <span style="font-size:9px; padding:2px 7px; border-radius:4px; background:rgba(16,185,129,0.2); color:#10b981; font-weight:600; white-space:nowrap;">${order.status}</span>
        </div>

        <!-- Customer + Items + Payment in one compact row -->
        <div style="display:grid; grid-template-columns:1fr 1fr auto; gap:8px; align-items:start; margin-bottom:8px;">
          <!-- Customer -->
          <div style="font-size:10px; color:#cbd5e1; line-height:1.5;">
            <div style="font-weight:600; color:#e2e8f0; margin-bottom:2px; font-size:11px;">👤 ${order.customer.name}</div>
            <div>${order.customer.phone}</div>
            <div style="color:#94a3b8;">${order.customer.email}</div>
            <div style="color:#94a3b8; font-size:9px;">${order.customer.address}</div>
          </div>

          <!-- Items -->
          <div style="background:rgba(51,65,85,0.4); border-radius:4px; padding:6px; font-size:10px;">
            ${order.items.map(item => `
              <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
                <span style="color:#e2e8f0;">${item.name} ×${item.quantity}</span>
                <span style="color:#10b981; font-weight:600;">₹${(item.price * item.quantity).toLocaleString()}</span>
              </div>
            `).join('')}
            <div style="border-top:1px solid #334155; margin-top:4px; padding-top:4px; display:flex; justify-content:space-between; font-weight:700;">
              <span style="color:#e2e8f0;">Total</span>
              <span style="color:#10b981;">₹${order.total.toLocaleString()}</span>
            </div>
          </div>

          <!-- Screenshot thumbnail -->
          <div style="text-align:center;">
            ${order.paymentScreenshot && order.paymentScreenshot.data ? `
              <img src="${order.paymentScreenshot.data}" alt="Screenshot"
                style="width:60px; height:45px; object-fit:cover; border-radius:4px; border:1px solid #334155; cursor:pointer; display:block;"
                onclick="app.showScreenshotFromOrder('${order.orderId || order.id}')"
                onerror="this.style.display='none'">
              <div style="font-size:8px; color:#64748b; margin-top:2px;">📎 UPI</div>
            ` : `<div style="font-size:9px; color:#94a3b8; padding:4px;">${order.paymentMethod || 'COD'}</div>`}
          </div>
        </div>

        <!-- Action buttons -->
        <div style="display:flex; gap:6px;">
          <button class="btn btn-primary" style="flex:1; padding:5px 8px; font-size:10px; display:flex; align-items:center; justify-content:center; gap:3px;" onclick="app.printOrder('${order.id || order.orderId}')">
            🖨️ Print
          </button>
          <button class="btn" style="flex:1; padding:5px 8px; font-size:10px; background:rgba(244,63,94,0.1); color:#f87171; border:1px solid #f87171; border-radius:4px;" onclick="app.deleteOrder('${order.id || order.orderId}')">🗑️ Delete</button>
        </div>
      </div>
    `
  }

  showScreenshotFromOrder(orderId) {
    // Find the order by ID
    const order = this.orders.find(o => (o.orderId === orderId || o.id === orderId));

    if (!order || !order.paymentScreenshot || !order.paymentScreenshot.data) {
      alert('Screenshot not found for this order.');
      return;
    }

    // Use base64 data directly (same as product images)
    const imageSrc = order.paymentScreenshot.data || order.paymentScreenshot.imageUrl;

    // Show the screenshot modal
    this.showScreenshotModal(imageSrc, order.paymentScreenshot.fileName);
  }

  showScreenshotModal(imageSrc, fileName) {
    const modal = document.createElement('div');
    modal.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0,0,0,0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      padding: 20px;
      box-sizing: border-box;
    `;

    modal.innerHTML = `
      <div style="background: white; border-radius: 12px; padding: 24px; max-width: 600px; width: 100%; text-align: center;">
        <h3 style="margin-bottom: 16px; color: #000;">Payment Screenshot</h3>
        <img src="${imageSrc}" alt="Payment Screenshot" style="max-width: 100%; max-height: 400px; border-radius: 8px; margin-bottom: 16px; border: 2px solid #fecaca;">
        <p style="color: #666; font-size: 14px; margin-bottom: 20px;">File: ${fileName}</p>
        <button id="closeModal" style="background: #dc2626; color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer; font-weight: 600;">Close</button>
      </div>
    `;

    document.body.appendChild(modal);

    // Handle close button
    document.getElementById('closeModal').onclick = () => {
      document.body.removeChild(modal);
    };

    // Close on background click
    modal.onclick = (e) => {
      if (e.target === modal) {
        document.body.removeChild(modal);
      }
    };
  }

  // Print Order functionality
  printOrder(orderId) {
    // Find the order by ID
    const order = this.orders.find(o => (o.orderId === orderId || o.id === orderId));

    if (!order) {
      alert('Order not found!');
      return;
    }

    // Format order date
    let formattedDate = 'Date not available';
    if (order.orderDate) {
      try {
        const date = new Date(order.orderDate);
        formattedDate = date.toLocaleString('en-IN', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });
      } catch (e) {
        formattedDate = order.orderDate.toString();
      }
    } else if (order.createdAt) {
      try {
        const date = new Date(order.createdAt);
        formattedDate = date.toLocaleString('en-IN', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata'
        });
      } catch (e) {
        formattedDate = order.createdAt.toString();
      }
    }

    // Create printable content
    const printContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Order #${order.orderId || order.id} - Manjula Mobile World</title>
        <style>
          body { 
            font-family: Arial, sans-serif; 
            margin: 20px; 
            color: #000; 
            background: white;
          }
          .header { 
            text-align: center; 
            border-bottom: 2px solid #dc2626; 
            padding-bottom: 20px; 
            margin-bottom: 30px; 
          }
          .logo { 
            font-size: 24px; 
            font-weight: bold; 
            color: #dc2626; 
            margin-bottom: 5px; 
          }
          .subtitle { 
            color: #666; 
            font-size: 14px; 
          }
          .order-info { 
            display: flex; 
            justify-content: space-between; 
            margin-bottom: 30px; 
          }
          .order-details, .customer-details { 
            width: 48%; 
          }
          .section-title { 
            font-weight: bold; 
            color: #dc2626; 
            margin-bottom: 10px; 
            border-bottom: 1px solid #eee; 
            padding-bottom: 5px; 
          }
          .items-table { 
            width: 100%; 
            border-collapse: collapse; 
            margin: 20px 0; 
          }
          .items-table th, .items-table td { 
            border: 1px solid #ddd; 
            padding: 12px; 
            text-align: left; 
          }
          .items-table th { 
            background-color: #f8f9fa; 
            font-weight: bold; 
          }
          .total-row { 
            font-weight: bold; 
            background-color: #f8f9fa; 
          }
          .payment-info { 
            background-color: #f0f9ff; 
            padding: 15px; 
            border-radius: 8px; 
            margin: 20px 0; 
            border-left: 4px solid #dc2626; 
          }
          .footer { 
            text-align: center; 
            margin-top: 40px; 
            padding-top: 20px; 
            border-top: 1px solid #eee; 
            color: #666; 
            font-size: 12px; 
          }
          @media print {
            body { margin: 0; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="logo">📱 MANJULA MOBILE WORLD</div>
          <div class="subtitle">Mobile Repair & Parts • Ramapuram, Tamil Nadu</div>
          <div class="subtitle">📞 +91 82484 54841 • ✉️ manjulamobiles125@gmail.com</div>
        </div>

        <div class="order-info">
          <div class="order-details">
            <div class="section-title">Order Information</div>
            <p><strong>Order ID:</strong> #${order.orderId || order.id}</p>
            <p><strong>Date:</strong> ${formattedDate}</p>
            <p><strong>Status:</strong> ${order.status}</p>
            <p><strong>Payment Method:</strong> ${order.paymentMethod}</p>
          </div>
          
          <div class="customer-details">
            <div class="section-title">Customer Details</div>
            <p><strong>Name:</strong> ${order.customer.name}</p>
            <p><strong>Phone:</strong> ${order.customer.phone}</p>
            <p><strong>Email:</strong> ${order.customer.email}</p>
            <p><strong>Address:</strong> ${order.customer.address}</p>
          </div>
        </div>

        <div class="section-title">Order Items</div>
        <table class="items-table">
          <thead>
            <tr>
              <th>Item Name</th>
              <th>Quantity</th>
              <th>Unit Price</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            ${order.items.map(item => `
              <tr>
                <td>${item.name}</td>
                <td>${item.quantity}</td>
                <td>₹${item.price.toLocaleString()}</td>
                <td>₹${(item.price * item.quantity).toLocaleString()}</td>
              </tr>
            `).join('')}
            <tr class="total-row">
              <td colspan="3"><strong>Total Amount</strong></td>
              <td><strong>₹${order.total.toLocaleString()}</strong></td>
            </tr>
          </tbody>
        </table>

        <div class="payment-info">
          <div class="section-title">Payment Information</div>
          <p><strong>Payment Method:</strong> ${order.paymentMethod}</p>
          ${order.paymentScreenshot && order.paymentScreenshot.data ?
        `<p><strong>Payment Screenshot:</strong> Attached (${order.paymentScreenshot.fileName})</p>` :
        '<p><strong>Payment Screenshot:</strong> Not available</p>'
      }
        </div>

        <div class="footer">
          <p>Thank you for choosing Manjula Mobile World!</p>
          <p>For any queries, contact us at +91 82484 54841 or manjulamobiles125@gmail.com</p>
          <p>Printed on: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
        </div>
      </body>
      </html>
    `;

    // Open print window
    const printWindow = window.open('', '_blank', 'width=800,height=900');
    printWindow.document.write(printContent);
    printWindow.document.close();

    // Wait for content to load then show printer dialog
    printWindow.onload = function () {
      printWindow.focus();
      printWindow.print();
      // Do NOT auto-close — let the user finish with the printer dialog
    };
  }

  renderAddProductForm() {
    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 600px;">
          <button class="back-button" data-page="admin-products" style="margin-bottom:20px;">← Back to Products</button>
          <h1 style="font-size: 36px; font-weight: 700; margin-bottom: 32px; color: #fff;">Add New Product</h1>

          <div style="background-color: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px;">
            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Product Name *</label>
              <input type="text" class="input" placeholder="Enter product name" id="productName" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
            </div>

            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Category *</label>
              <select class="input" id="productCategory" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;" onchange="
                const custom = document.getElementById('customCategoryWrap');
                if(this.value === '__custom__') { custom.style.display='block'; document.getElementById('customCategoryInput').focus(); }
                else { custom.style.display='none'; }
              ">
                <option value="">Select category</option>
                <option value="Smartphones">Smartphones</option>
                <option value="Services">Services</option>
                <option value="Accessories">Accessories</option>
                <option value="Chargers">Chargers</option>
                <option value="Audio">Audio</option>
                <option value="Power">Power Banks</option>
                ${(this.customCategories || []).map(c => `<option value="${c}">${c}</option>`).join('')}
                <option value="__custom__">➕ Add Custom Category...</option>
              </select>
              <div id="customCategoryWrap" style="display:none; margin-top:8px;">
                <div style="display:flex; gap:8px;">
                  <input type="text" id="customCategoryInput" class="input" placeholder="Type new category name..." style="flex:1; background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
                  <button type="button" onclick="
                    const val = document.getElementById('customCategoryInput').value.trim();
                    if(!val) return;
                    if(!app.customCategories) app.customCategories = [];
                    if(!app.customCategories.includes(val)) { app.customCategories.push(val); localStorage.setItem('manjula_custom_categories', JSON.stringify(app.customCategories)); }
                    const sel = document.getElementById('productCategory');
                    const existing = [...sel.options].find(o => o.value === val);
                    if(!existing) {
                      const opt = new Option(val, val);
                      sel.insertBefore(opt, sel.options[sel.options.length - 1]);
                    }
                    sel.value = val;
                    document.getElementById('customCategoryWrap').style.display='none';
                  " style="padding:8px 16px; background:#dc2626; color:#fff; border:none; border-radius:8px; cursor:pointer; font-weight:600; white-space:nowrap;">✓ Add</button>
                </div>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Customer Price (₹) *</label>
                <input type="number" class="input" placeholder="2999" id="productPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Original / MRP Price (₹)</label>
                <input type="number" class="input" placeholder="3999" id="productOriginalPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Owner Price (₹) <span style="font-size:11px; color:#f59e0b;">🔒 Owner only</span></label>
                <input type="number" class="input" placeholder="2500" id="productOwnerPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Stock Quantity</label>
                <input type="number" class="input" placeholder="0" id="productStock" min="0" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Product Images</label>
              <div style="margin-bottom: 16px; padding: 16px; background: #f1f5f9; border-radius: 8px; border:1px solid #e2e8f0;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight: 600;">Image 1 (Main)</p>
                <input type="url" class="input" placeholder="https://example.com/image1.jpg" id="productImageUrl" style="margin-bottom: 8px; background:#fff; color:#111; border:1px solid #cbd5e1;">
                <input type="file" class="input" accept="image/*" id="productImageFile1" onchange="app.handleImageUpload(event, 1)" style="font-size: 12px; background:#fff; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div style="margin-bottom: 16px; padding: 16px; background: #f1f5f9; border-radius: 8px; border:1px solid #e2e8f0;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight: 600;">Image 2 (Secondary)</p>
                <input type="url" class="input" placeholder="https://example.com/image2.jpg" id="productImageUrl2" style="margin-bottom: 8px; background:#fff; color:#111; border:1px solid #cbd5e1;">
                <input type="file" class="input" accept="image/*" id="productImageFile2" onchange="app.handleImageUpload(event, 2)" style="font-size: 12px; background:#fff; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div style="margin-bottom: 12px;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight:600;">Emoji/Icon (if no images)</p>
                <input type="text" class="input" placeholder="📱 or 🔧 or 📦" id="productImage" maxlength="2" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 24px;">
              <input type="checkbox" id="productInStock" checked style="width: 18px; height: 18px; cursor: pointer;">
              <label for="productInStock" style="cursor: pointer; color: #1e293b; font-weight:600; font-size:14px;">In Stock</label>
            </div>

            <button class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 16px; margin-bottom: 12px;" data-action="save-product">Add Product</button>
            <button class="btn btn-secondary" style="width: 100%; padding: 12px; font-size: 16px;" data-page="admin-products">Cancel</button>
          </div>
        </div>
      </div>
    `
  }

  renderEditProductForm() {
    const editingIdStr = String(this.editingProductId);
    const product = this.products.find((p) => String(p.id) === editingIdStr || String(p._id) === editingIdStr)
    if (!product) return `<div>Product not found</div>`

    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 600px;">
          <button class="back-button" data-page="admin-products" style="margin-bottom:20px;">← Back to Products</button>
          <h1 style="font-size: 36px; font-weight: 700; margin-bottom: 32px; color:#fff;">Edit Product</h1>

          <div style="background-color: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px;">
            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Product Name *</label>
              <input type="text" class="input" value="${product.name}" id="productName" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
            </div>

            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Category *</label>
              <select class="input" id="productCategory" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;" onchange="
                const custom = document.getElementById('customCategoryWrapEdit');
                if(this.value === '__custom__') { custom.style.display='block'; document.getElementById('customCategoryInputEdit').focus(); }
                else { custom.style.display='none'; }
              ">
                <option value="Smartphones" ${product.category === "Smartphones" ? "selected" : ""}>Smartphones</option>
                <option value="Services" ${product.category === "Services" ? "selected" : ""}>Services</option>
                <option value="Accessories" ${product.category === "Accessories" ? "selected" : ""}>Accessories</option>
                <option value="Chargers" ${product.category === "Chargers" ? "selected" : ""}>Chargers</option>
                <option value="Audio" ${product.category === "Audio" ? "selected" : ""}>Audio</option>
                <option value="Power" ${product.category === "Power" ? "selected" : ""}>Power Banks</option>
                ${(this.customCategories || []).filter(c => !['Smartphones', 'Services', 'Accessories', 'Chargers', 'Audio', 'Power'].includes(c)).map(c => `<option value="${c}" ${product.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                ${!['Smartphones', 'Services', 'Accessories', 'Chargers', 'Audio', 'Power'].includes(product.category) && !(this.customCategories || []).includes(product.category) && product.category ? `<option value="${product.category}" selected>${product.category}</option>` : ''}
                <option value="__custom__">➕ Add Custom Category...</option>
              </select>
              <div id="customCategoryWrapEdit" style="display:none; margin-top:8px;">
                <div style="display:flex; gap:8px;">
                  <input type="text" id="customCategoryInputEdit" class="input" placeholder="Type new category name..." style="flex:1; background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
                  <button type="button" onclick="
                    const val = document.getElementById('customCategoryInputEdit').value.trim();
                    if(!val) return;
                    if(!app.customCategories) app.customCategories = [];
                    if(!app.customCategories.includes(val)) { app.customCategories.push(val); localStorage.setItem('manjula_custom_categories', JSON.stringify(app.customCategories)); }
                    const sel = document.getElementById('productCategory');
                    const existing = [...sel.options].find(o => o.value === val);
                    if(!existing) {
                      const opt = new Option(val, val);
                      sel.insertBefore(opt, sel.options[sel.options.length - 1]);
                    }
                    sel.value = val;
                    document.getElementById('customCategoryWrapEdit').style.display='none';
                  " style="padding:8px 16px; background:#dc2626; color:#fff; border:none; border-radius:8px; cursor:pointer; font-weight:600; white-space:nowrap;">✓ Add</button>
                </div>
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Customer Price (₹) *</label>
                <input type="number" class="input" value="${product.price}" id="productPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Original / MRP Price (₹)</label>
                <input type="number" class="input" value="${product.originalPrice}" id="productOriginalPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px;">
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Owner Price (₹) <span style="font-size:11px; color:#f59e0b;">🔒 Owner only</span></label>
                <input type="number" class="input" value="${product.ownerPrice || ''}" placeholder="2500" id="productOwnerPrice" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div class="form-field">
                <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Stock Quantity</label>
                <input type="number" class="input" value="${product.stock !== undefined ? product.stock : ''}" placeholder="0" id="productStock" min="0" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div class="form-field">
              <label style="display:block; font-size:13px; font-weight:700; color:#1e293b; margin-bottom:6px;">Product Images</label>
              <div style="margin-bottom: 16px; padding: 16px; background: #f1f5f9; border-radius: 8px; border:1px solid #e2e8f0;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight: 600;">Image 1 (Main)</p>
                <input type="url" class="input" placeholder="https://example.com/image1.jpg" id="productImageUrl" value="${product.imageUrl || ""}" style="margin-bottom: 8px; background:#fff; color:#111; border:1px solid #cbd5e1;">
                <input type="file" class="input" accept="image/*" id="productImageFile1" onchange="app.handleImageUpload(event, 1)" style="font-size: 12px; background:#fff; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div style="margin-bottom: 16px; padding: 16px; background: #f1f5f9; border-radius: 8px; border:1px solid #e2e8f0;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight: 600;">Image 2 (Secondary)</p>
                <input type="url" class="input" placeholder="https://example.com/image2.jpg" id="productImageUrl2" value="${product.imageUrl2 || ""}" style="margin-bottom: 8px; background:#fff; color:#111; border:1px solid #cbd5e1;">
                <input type="file" class="input" accept="image/*" id="productImageFile2" onchange="app.handleImageUpload(event, 2)" style="font-size: 12px; background:#fff; color:#111; border:1px solid #cbd5e1;">
              </div>
              <div style="margin-bottom: 12px;">
                <p style="color: #475569; font-size: 12px; margin-bottom: 8px; font-weight:600;">Emoji/Icon (if no images)</p>
                <input type="text" class="input" value="${product.image}" id="productImage" maxlength="2" style="background:#f8fafc; color:#111; border:1px solid #cbd5e1;">
              </div>
            </div>

            <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 24px;">
              <input type="checkbox" id="productInStock" ${product.inStock ? "checked" : ""} style="width: 18px; height: 18px; cursor: pointer;">
              <label for="productInStock" style="cursor: pointer; color: #1e293b; font-weight:600; font-size:14px;">In Stock</label>
            </div>

            <button class="btn btn-primary" style="width: 100%; padding: 12px; font-size: 16px; margin-bottom: 12px;" data-action="save-product">Update Product</button>
            <button class="btn btn-secondary" style="width: 100%; padding: 12px; font-size: 16px;" data-page="admin-products">Cancel</button>
          </div>
        </div>
      </div>
    `
  }

  renderAdminSales() {
    const search = (this.salesSearch || '').toLowerCase();
    const filtered = this.salesRecords.filter(s =>
      s.customerName?.toLowerCase().includes(search) ||
      s.phoneNumber?.includes(search) ||
      s.productName?.toLowerCase().includes(search) ||
      s.customerAddress?.toLowerCase().includes(search)
    );

    return `
      <div style="min-height: 100vh; background-color: #f13e74fb; padding-top: 96px; padding-bottom: 80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px;">&#8592; Dashboard</button>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 12px;">
            <div>
              <h1 style="font-size: 32px; font-weight: 700; margin-bottom: 4px;">🛍️ Sales Records</h1>
              <p style="color: #94a3b8;">Store and lookup customer purchase details</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="app.toggleSalesForm()" style="padding: 12px 24px;">+ Add Sale</button>
              <button onclick="app.renderPage('admin-sales-monthly')" style="padding: 12px 24px; background:#1d4ed8; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📅 Monthly Sales</button>
              <button onclick="app.exportSalesPDF()" style="padding: 12px 24px; background:#1e293b; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📄 PDF</button>
              <button onclick="app.showSalesA4ReceiptModal()" style="padding: 12px 24px; background:#0ea5e9; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">🗒️ A4 Receipts PDF</button>
              <button onclick="app.exportSalesXL()" style="padding: 12px 24px; background:#16a34a; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📊 XL Sheet</button>
            </div>
          </div>

          <!-- Add Sale Form -->
          <div id="salesForm" style="display:none; background:linear-gradient(135deg, #fff5f5 0%, #fef2f2 40%, #fdf4ff 100%); border:2px solid #dc2626; border-radius:12px; padding:0 0 14px 0; margin-bottom:16px; box-shadow:0 4px 16px rgba(220,38,38,0.10);">
            <div style="background:linear-gradient(90deg, #dc2626 0%, #be185d 100%); border-radius:10px 10px 0 0; padding:10px 16px; margin-bottom:12px;">
              <h3 style="font-size:15px; font-weight:700; margin:0; color:#fff; letter-spacing:0.3px;">🧾 New Sale Record</h3>
            </div>
            <div style="padding:0 16px;">

            <!-- Row 1: Purchase Date & IMEI at top -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:10px;">
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Purchase Date *</label>
                <input class="input" type="date" id="sale_purchaseDate" value="${new Date().toISOString().split('T')[0]}" style="width:100%; padding:7px 10px; font-size:13px;">
              </div>
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">IMEI <span style="font-weight:400; color:#9ca3af;">(Optional)</span></label>
                <input class="input" id="sale_imei" placeholder="15-digit IMEI" maxlength="20" style="width:100%; font-family:monospace; padding:7px 10px; font-size:13px;">
              </div>
            </div>

            <!-- Row 2: Customer Name, Phone, Address -->
            <div style="display:grid; grid-template-columns:1fr 1fr 1.5fr; gap:10px; margin-bottom:10px;">
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Customer Name *</label>
                <input class="input" id="sale_customerName" placeholder="Customer name" style="width:100%; padding:7px 10px; font-size:13px;">
              </div>
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Phone Number *</label>
                <input class="input" id="sale_phoneNumber" placeholder="Phone number" style="width:100%; padding:7px 10px; font-size:13px;">
              </div>
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Address</label>
                <input class="input" id="sale_customerAddress" placeholder="Customer address" style="width:100%; padding:7px 10px; font-size:13px;">
              </div>
            </div>

            <!-- Row 3: Warranty & Notes -->
            <div style="display:grid; grid-template-columns:1fr 2fr; gap:10px; margin-bottom:10px;">
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Warranty Period</label>
                <select class="input" id="sale_warrantyPeriod" style="width:100%; padding:7px 10px; font-size:13px;">
                  <option value="">No Warranty</option>
                  <option value="1 Month">1 Month</option>
                  <option value="3 Months">3 Months</option>
                  <option value="6 Months">6 Months</option>
                  <option value="1 Year">1 Year</option>
                  <option value="2 Years">2 Years</option>
                </select>
              </div>
              <div>
                <label style="font-size:11px; font-weight:600; color:#374151; display:block; margin-bottom:3px;">Notes</label>
                <textarea class="input" id="sale_notes" placeholder="Any additional notes..." rows="1" style="width:100%; resize:vertical; padding:7px 10px; font-size:13px;"></textarea>
              </div>
            </div>

            <!-- Products Section -->
            <div style="margin-bottom:10px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                <label style="font-size:12px; font-weight:700; color:#374151;">Products *</label>
                <button type="button" onclick="app.addSaleProductRow()"
                  style="background:#dc2626; color:#fff; border:none; border-radius:6px; padding:4px 12px; font-size:12px; font-weight:700; cursor:pointer;">+ Add Row</button>
              </div>
              <!-- Barcode scan row -->
              <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px; background:#f0fdf4; border:1.5px solid #86efac; border-radius:8px; padding:6px 10px;">
                <span style="font-size:11px; font-weight:700; color:#15803d; white-space:nowrap;">🔍 Scan:</span>
                <input id="sale_barcode_scan" placeholder="Scan barcode or product name..." autocomplete="off"
                  style="flex:1; padding:6px 10px; border:1px solid #86efac; border-radius:6px; font-size:12px; color:#111; background:#fff;"
                  oninput="app.onSaleBarcodeInput(this.value)"
                  onkeydown="if(event.key==='Enter'){event.preventDefault();app.addSaleItemByBarcode(this.value);}">
                <button type="button" onclick="app.addSaleItemByBarcode(document.getElementById('sale_barcode_scan').value)"
                  style="background:#15803d; color:#fff; border:none; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">+ Add</button>
                <button type="button" onclick="app.openSaleBarcodeCamera()"
                  style="background:#4f46e5; color:#fff; border:none; border-radius:6px; padding:6px 10px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">📷</button>
              </div>
              <!-- Column headers -->
              <div style="display:grid; grid-template-columns:2fr 1.1fr 1fr 0.7fr 0.9fr 0.9fr 32px; gap:6px; margin-bottom:4px; padding:0 2px;">
                <span style="font-size:11px; font-weight:700; color:#6b7280;">Product Name</span>
                <span style="font-size:11px; font-weight:700; color:#15803d;">Barcode</span>
                <span style="font-size:11px; font-weight:700; color:#6b7280;">Category</span>
                <span style="font-size:11px; font-weight:700; color:#6b7280;">Qty</span>
                <span style="font-size:11px; font-weight:700; color:#6b7280;">Amount (₹)</span>
                <span style="font-size:11px; font-weight:700; color:#6b7280;">Discount (₹)</span>
                <span></span>
              </div>
              <div id="sale_items_container"></div>
            </div>

            <!-- Photos + Total in one row -->
            <div style="display:grid; grid-template-columns:1fr auto; gap:10px; align-items:start; margin-bottom:10px;">
              <div style="background:#f0f9ff; border:1.5px solid #bae6fd; border-radius:8px; padding:10px;">
                <div style="font-size:12px; font-weight:700; color:#0369a1; margin-bottom:6px;">📷 Device &amp; Proof Photos</div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                  <button type="button" onclick="document.getElementById('sale_photo_input').click()"
                    style="background:#2563eb; color:#fff; border:none; border-radius:7px; padding:6px 14px; font-size:12px; font-weight:700; cursor:pointer;">📁 Upload</button>
                  <button type="button" onclick="app.openSaleCamera()"
                    style="background:#7c3aed; color:#fff; border:none; border-radius:7px; padding:6px 14px; font-size:12px; font-weight:700; cursor:pointer;">📸 Camera</button>
                </div>
                <input type="file" id="sale_photo_input" accept="image/*" multiple style="display:none" onchange="app.onSalePhotoUpload(event)">
                <div id="sale_photos_preview" style="display:flex; gap:8px; flex-wrap:wrap;"></div>
              </div>
              <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:12px 20px; text-align:center; white-space:nowrap;">
                <div style="font-size:12px; color:#374151; margin-bottom:4px;">Net Payable</div>
                <span id="bill_preview_total" style="font-size:22px; font-weight:700; color:#16a34a;">₹0</span>
              </div>
            </div>

            </div><!-- /padding wrapper -->
            <div style="display:flex; gap:0; border-top:2px solid #dc2626; border-radius:0 0 10px 10px; overflow:hidden; margin-top:14px;">
              <button class="btn btn-primary" onclick="app.saveSaleRecord()" style="flex:1; padding:11px; border-radius:0; background:linear-gradient(90deg,#dc2626,#b91c1c); border:none; font-size:14px; font-weight:700; letter-spacing:0.3px;">💾 Save Record</button>
              <button class="btn btn-secondary" onclick="app.toggleSalesForm()" style="flex:1; padding:11px; border-radius:0; background:linear-gradient(90deg,#1e1e2e,#374151); border:none; color:#fff; font-size:14px; font-weight:700;">Cancel</button>
            </div>
          </div>

          <!-- Search -->
          <div style="margin-bottom: 20px; display: flex; gap: 12px; align-items: center;">
            <input type="search" class="input" id="salesSearchInput" name="sales_search" placeholder="🔍 Search by name, phone, product or address..." 
              style="flex:1;" 
              autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
              oninput="app.searchSales(this.value)"
              value="${this.escapeHtml(this.salesSearch || '')}">
            <span style="color: #fff; font-size: 14px; font-weight: 600;" class="sales-counter">${filtered.length} records</span>
          </div>

          <!-- Records Grid -->
          ${filtered.length === 0 ? `
            <div style="text-align:center; padding: 60px; color: #fff; font-size: 16px;">
              <div style="font-size: 48px; margin-bottom: 16px;">🛍️</div>
              <p>No sales records found. Add your first sale!</p>
            </div>
          ` : `
            <div class="sales-records-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px;">
              ${filtered.map(sale => {
      const amount = Number(sale.saleAmount) || 0;
      const discount = Number(sale.discount) || 0;
      const netAmount = amount - discount;
      return `
                <div style="background: rgba(255,255,255,0.95); border-radius: 12px; padding: 16px; border: 2px solid #fecaca; position: relative;">
                  <div style="margin-bottom: 12px;">
                    <div style="font-size: 16px; font-weight: 700; color: #000;">${sale.customerName}</div>
                    <div style="font-size: 13px; color: #dc2626; font-weight: 600;">📞 ${sale.phoneNumber}</div>
                    ${sale.customerAddress ? `<div style="font-size: 12px; color: #6b7280;">📍 ${sale.customerAddress}</div>` : ''}
                  </div>
                  <!-- Action buttons — 2×2 grid -->
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:12px;">
                    <button onclick="app.showEditSaleModal('${sale.saleId}')" style="background:#16a34a; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Edit">✏️ Edit</button>
                    <button onclick="app.printBill('${sale.saleId}')" style="background:#1d4ed8; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Print Receipt">🧾 Print</button>
                    <button onclick="app.shareSaleWhatsApp('${sale.saleId}')" style="background:#25d366; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Share on WhatsApp">💬 WhatsApp</button>
                    <button onclick="app.deleteSaleRecord('${sale.saleId}')" style="background:#dc2626; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Delete">🗑️ Delete</button>
                  </div>
                  <div style="border-top: 1px solid #fecaca; padding-top: 10px; display: flex; flex-direction: column; gap: 6px;">
                    <div style="font-size: 13px; color: #000;"><span style="color: #6b7280;">📱 Product:</span> <strong>${sale.productName}</strong></div>
                    <div style="font-size: 13px; color: #000;"><span style="color: #6b7280;">📅 Date:</span> ${sale.purchaseDate}</div>
                    ${amount ? `<div style="font-size: 13px; color: #374151;">Price: ₹${amount.toLocaleString()}${discount ? ` &nbsp;|&nbsp; Discount: ₹${discount.toLocaleString()}` : ''}</div>` : ''}
                    ${amount ? `<div style="font-size: 14px; font-weight: 700; color: #16a34a;">💰 Net: ₹${netAmount.toLocaleString()}</div>` : ''}
                    ${sale.warrantyPeriod ? `<div style="font-size: 12px; background: #dcfce7; color: #16a34a; padding: 3px 8px; border-radius: 20px; display: inline-block; font-weight: 600;">🛡️ Warranty: ${sale.warrantyPeriod}</div>` : ''}
                    ${sale.notes ? `<div style="font-size: 12px; color: #6b7280; font-style: italic;">${sale.notes}</div>` : ''}
                  </div>
                </div>
              `}).join('')}
            </div>
          `}
        </div>
      </div>
    `
  }

  toggleDisplayDistributorSection() {
    this.showDisplayDistributorSection = !this.showDisplayDistributorSection;
    this.renderPage('admin-display-stock');
  }

  setDisplayDistributorTab(tab) {
    this.displayDistributorTab = tab;
    this.renderPage('admin-display-distributors');
  }

  renderDisplayDistributorsPage() {
    const search = (this.displayDistributorSearch || "").toLowerCase().trim();
    const monthFilter = this.displayDistributorFilterMonth || "all";
    const yearFilter = this.displayDistributorFilterYear || "all";

    // Display page: only show bills that have at least one Display-category item
    let list = (Array.isArray(this.purchaseBills) ? [...this.purchaseBills] : [])
      .filter(b => (b.items || []).some(it => (it.category || '').trim().toLowerCase() === 'display'));

    if (search) {
      list = list.filter(b =>
        (b.billNumber && b.billNumber.toLowerCase().includes(search)) ||
        (b.distributorName && b.distributorName.toLowerCase().includes(search)) ||
        (b.distributorMobile && b.distributorMobile.includes(search)) ||
        (b.items && b.items.some(it =>
          (it.productName && it.productName.toLowerCase().includes(search)) ||
          (it.barcode && it.barcode.toLowerCase().includes(search))
        ))
      );
    }

    if (monthFilter !== "all") {
      list = list.filter(b => b.month === monthFilter);
    }
    if (yearFilter !== "all") {
      list = list.filter(b => String(b.year) === String(yearFilter));
    }

    const isHistory = this.displayDistributorTab === 'history';

    return `
      <div style="min-height:100vh; background-color:#f8fafc; color:#0f172a; padding-top:96px; padding-bottom:80px;">
        <div class="container" style="max-width:1400px; margin:0 auto; padding:0 20px;">
          <!-- Top Navigation Button -->
          <div style="margin-bottom:20px;">
            <button class="back-button" data-page="admin-display-stock" style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; font-weight:700;">&#8592; Back to Display Stock Page</button>
          </div>

          <!-- Page Header & Action Controls -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; flex-wrap:wrap; gap:16px;">
            <div>
              <h1 style="font-size:32px; font-weight:800; color:#0f172a; margin-bottom:4px;">🏢 Distributor Information & Bills</h1>
              <p style="color:#64748b; font-size:14px; margin:0;">Complete synchronized purchase history and saved bills linked directly to the Display Page</p>
            </div>
            
            <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
              <!-- Tab Switcher -->
              <div style="display:inline-flex; background:#e2e8f0; padding:4px; border-radius:10px; border:1px solid #cbd5e1;">
                <button onclick="app.setDisplayDistributorTab('history')" 
                  style="padding:10px 20px; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer; border:none; transition:all 0.2s; 
                  background:${isHistory ? '#6d28d9' : 'transparent'}; color:${isHistory ? '#ffffff' : '#475569'}; box-shadow:${isHistory ? '0 2px 6px rgba(109,40,217,0.3)' : 'none'};">
                  📦 Purchase History
                </button>
                <button onclick="app.setDisplayDistributorTab('saved-bills')" 
                  style="padding:10px 20px; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer; border:none; transition:all 0.2s; 
                  background:${!isHistory ? '#6d28d9' : 'transparent'}; color:${!isHistory ? '#ffffff' : '#475569'}; box-shadow:${!isHistory ? '0 2px 6px rgba(109,40,217,0.3)' : 'none'};">
                  🧾 Saved Bills
                </button>
              </div>

              <!-- Add Purchase Transaction Button -->
              <button data-action="open-add-purchase" 
                style="padding:12px 22px; background:linear-gradient(135deg, #10b981, #059669); color:#ffffff; border:none; border-radius:8px; font-weight:700; font-size:14px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.3); display:flex; align-items:center; gap:6px;">
                ➕ Add Purchase Transaction
              </button>
            </div>
          </div>

          <!-- Search and Date Filter Bar -->
          <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:12px; padding:16px; margin-bottom:24px; display:flex; gap:16px; flex-wrap:wrap; box-shadow:0 4px 16px rgba(0,0,0,0.03);">
            <div style="flex:1; min-width:260px;">
              <input type="search" id="displayDistributorSearchInput" name="display_dist_search" class="input" 
                placeholder="🔍 Search by distributor name, bill # (e.g. PUR-0001), product, barcode..." 
                value="${this.escapeHtml(this.displayDistributorSearch || '')}" 
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                style="width:100%; padding:10px 14px; background:#f8fafc; border:1px solid #cbd5e1; color:#0f172a; border-radius:8px; font-size:14px;">
            </div>
            
            <div style="width:150px;">
              <select id="displayDistributorMonthFilter" class="input" 
                onchange="app.displayDistributorFilterMonth = this.value; app.renderPage('admin-display-distributors')" 
                style="width:100%; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; color:#0f172a; border-radius:8px; font-size:14px; font-weight:600;">
                <option value="all" ${monthFilter === 'all' ? 'selected' : ''}>All Months</option>
                <option value="Jan" ${monthFilter === 'Jan' ? 'selected' : ''}>January</option>
                <option value="Feb" ${monthFilter === 'Feb' ? 'selected' : ''}>February</option>
                <option value="Mar" ${monthFilter === 'Mar' ? 'selected' : ''}>March</option>
                <option value="Apr" ${monthFilter === 'Apr' ? 'selected' : ''}>April</option>
                <option value="May" ${monthFilter === 'May' ? 'selected' : ''}>May</option>
                <option value="Jun" ${monthFilter === 'Jun' ? 'selected' : ''}>June</option>
                <option value="Jul" ${monthFilter === 'Jul' ? 'selected' : ''}>July</option>
                <option value="Aug" ${monthFilter === 'Aug' ? 'selected' : ''}>August</option>
                <option value="Sep" ${monthFilter === 'Sep' ? 'selected' : ''}>September</option>
                <option value="Oct" ${monthFilter === 'Oct' ? 'selected' : ''}>October</option>
                <option value="Nov" ${monthFilter === 'Nov' ? 'selected' : ''}>November</option>
                <option value="Dec" ${monthFilter === 'Dec' ? 'selected' : ''}>December</option>
              </select>
            </div>

            <div style="width:120px;">
              <select id="displayDistributorYearFilter" class="input" 
                onchange="app.displayDistributorFilterYear = this.value; app.renderPage('admin-display-distributors')" 
                style="width:100%; padding:10px; background:#f8fafc; border:1px solid #cbd5e1; color:#0f172a; border-radius:8px; font-size:14px; font-weight:600;">
                <option value="all" ${yearFilter === 'all' ? 'selected' : ''}>All Years</option>
                <option value="2026" ${yearFilter === '2026' ? 'selected' : ''}>2026</option>
                <option value="2025" ${yearFilter === '2025' ? 'selected' : ''}>2025</option>
              </select>
            </div>
          </div>

          <!-- Tab 1: Purchase History View -->
          ${isHistory ? `
            <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.04);">
              <div style="overflow-x:auto;">
                <table style="width:100%; border-collapse:collapse; text-align:left; color:#0f172a; font-size:14px;">
                  <thead>
                    <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1; color:#475569; font-weight:700; text-transform:uppercase; font-size:12px; letter-spacing:0.5px;">
                      <th style="padding:16px 20px;">Bill #</th>
                      <th style="padding:16px 20px;">Distributor</th>
                      <th style="padding:16px 20px;">Date & Time</th>
                      <th style="padding:16px 20px;">Products Details</th>
                      <th style="padding:16px 20px; text-align:center;">Total Qty</th>
                      <th style="padding:16px 20px; text-align:right;">Total Amount</th>
                      <th style="padding:16px 20px; text-align:center;">Payment Status</th>
                      <th style="padding:16px 20px; text-align:center;">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list.length === 0 ? `
                      <tr>
                        <td colspan="8" style="padding:40px; text-align:center; color:#64748b; font-size:15px;">
                          <div style="font-size:40px; margin-bottom:10px;">📦</div>
                          No distributor purchase history found matching your search.
                        </td>
                      </tr>
                    ` : list.map((b, idx) => `
                      <tr style="border-bottom:1px solid #e2e8f0; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                        <td style="padding:16px 20px; font-weight:700; font-family:monospace; color:#2563eb; font-size:15px;">
                          🧾 ${b.billNumber}
                        </td>
                        <td style="padding:16px 20px;">
                          <div style="font-weight:700; color:#0f172a; font-size:15px;">🏢 ${this.escapeHtml(b.distributorName || 'Distributor')}</div>
                          <div style="font-size:12px; color:#64748b; font-family:monospace;">📞 ${this.escapeHtml(b.distributorMobile || 'N/A')}</div>
                        </td>
                        <td style="padding:16px 20px; color:#334155;">
                          <div style="font-weight:600;">${b.purchaseDate}</div>
                          <div style="font-size:12px; color:#94a3b8;">${b.purchaseTime || ''}</div>
                        </td>
                        <td style="padding:16px 20px;">
                          <div style="max-height:90px; overflow-y:auto;">
                            ${(b.items || []).filter(it => (it.category || '').trim().toLowerCase() === 'display').map(it => `
                              <div style="font-size:13px; color:#1e293b; margin-bottom:3px;">
                                • <strong>${this.escapeHtml(it.productName)}</strong> × ${it.quantity} <span style="color:#64748b;">(${this.formatDistributorPrice(it.distributorPrice)}/unit)</span>
                              </div>
                            `).join('')}
                          </div>
                        </td>
                        <td style="padding:16px 20px; text-align:center; font-weight:700; color:#059669;">
                          ${b.totalQuantity} units
                        </td>
                        <td style="padding:16px 20px; text-align:right; font-weight:800; color:#059669; font-size:16px;">
                          ₹${this.getBillCustomerTotal(b).toLocaleString('en-IN')}
                        </td>
                        <td style="padding:16px 20px; text-align:center;">
                          <span style="background:#d1fae5; color:#059669; border:1px solid #a7f3d0; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:700;">
                            ✓ Completed / Paid
                          </span>
                        </td>
                        <td style="padding:16px 20px; text-align:center;">
                          <button data-action="view-purchase-bill" data-bill="${b.billNumber}" 
                            style="background:#2563eb; color:#ffffff; border:none; padding:8px 16px; border-radius:6px; font-weight:700; font-size:13px; cursor:pointer;">
                            📄 View Bill
                          </button>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}

          <!-- Tab 2: Saved Bills -->
          ${!isHistory ? `
            <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.04);">
              <div style="overflow-x:auto;">
                <table style="width:100%; border-collapse:collapse; text-align:left; color:#0f172a; font-size:14px;">
                  <thead>
                    <tr style="background:#f1f5f9; border-bottom:2px solid #cbd5e1; color:#475569; font-weight:700; text-transform:uppercase; font-size:12px; letter-spacing:0.5px;">
                      <th style="padding:16px 20px;">Bill Number</th>
                      <th style="padding:16px 20px;">Distributor Name</th>
                      <th style="padding:16px 20px;">Contact Mobile</th>
                      <th style="padding:16px 20px;">Saved Date</th>
                      <th style="padding:16px 20px; text-align:center;">Products Count</th>
                      <th style="padding:16px 20px; text-align:center;">Total Units</th>
                      <th style="padding:16px 20px; text-align:right;">Bill Total</th>
                      <th style="padding:16px 20px; text-align:center;">Payment Status</th>
                      <th style="padding:16px 20px; text-align:center;">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${list.length === 0 ? `
                      <tr>
                        <td colspan="9" style="padding:40px; text-align:center; color:#64748b; font-size:15px;">
                          <div style="font-size:40px; margin-bottom:10px;">🧾</div>
                          No saved purchase bills found matching your search.
                        </td>
                      </tr>
                    ` : list.map((b, idx) => `
                      <tr style="border-bottom:1px solid #e2e8f0; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                        <td style="padding:16px 20px; font-weight:700; font-family:monospace; color:#2563eb; font-size:15px;">
                          🧾 ${b.billNumber}
                        </td>
                        <td style="padding:16px 20px; font-weight:700; color:#0f172a;">
                          🏢 ${this.escapeHtml(b.distributorName || 'Distributor')}
                        </td>
                        <td style="padding:16px 20px; font-family:monospace; color:#334155;">
                          📞 ${this.escapeHtml(b.distributorMobile || 'N/A')}
                        </td>
                        <td style="padding:16px 20px; color:#334155;">
                          ${b.purchaseDate} <span style="font-size:12px; color:#94a3b8;">(${b.purchaseTime || ''})</span>
                        </td>
                        <td style="padding:16px 20px; text-align:center; font-weight:700; color:#d97706;">
                          ${b.totalProducts} items
                        </td>
                        <td style="padding:16px 20px; text-align:center; font-weight:700; color:#059669;">
                          ${b.totalQuantity} units
                        </td>
                        <td style="padding:16px 20px; text-align:right; font-weight:800; color:#059669; font-size:16px;">
                          ₹${this.getBillCustomerTotal(b).toLocaleString('en-IN')}
                        </td>
                        <td style="padding:16px 20px; text-align:center;">
                          <span style="background:#d1fae5; color:#059669; border:1px solid #a7f3d0; padding:4px 12px; border-radius:999px; font-size:12px; font-weight:700;">
                            Saved / Completed
                          </span>
                        </td>
                        <td style="padding:16px 20px; text-align:center;">
                          <div style="display:flex; gap:6px; justify-content:center;">
                            <button data-action="view-purchase-bill" data-bill="${b.billNumber}" 
                              style="background:#2563eb; color:#ffffff; border:none; padding:6px 14px; border-radius:6px; font-weight:700; font-size:12px; cursor:pointer;">
                              📄 View
                            </button>
                            <button data-action="edit-purchase-bill" data-bill="${b.billNumber}" 
                              style="background:#d97706; color:#ffffff; border:none; padding:6px 14px; border-radius:6px; font-weight:700; font-size:12px; cursor:pointer;">
                              ✏️ Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  renderDisplayStock() {
    const search = (this.stockSearch || '').toLowerCase().trim();
    const displayList = Array.isArray(this.displayStock) ? this.displayStock : [];

    // Sort by MMW barcode number (ascending) so MMW001 → MMW002 → MMW003...
    // Fall back to creation timestamp for items without an MMW barcode
    const getOrder = item => {
      const bc = (item.barcode || '').trim();
      const m = bc.match(/^MMW(\d+)$/i) || bc.match(/^M(\d+)$/i);
      if (m) return parseInt(m[1], 10);
      // Fall back to creation timestamp from stockItemId
      return parseInt((item.stockItemId || '').replace('STK-', '')) || 999999;
    };

    const sortedList = [...displayList].sort((a, b) => getOrder(a) - getOrder(b));

    // Build barcode map: use the ACTUAL stored barcode — no override
    const barcodeMap = new Map();
    sortedList.forEach(item => {
      const id = item.stockItemId || item._id;
      barcodeMap.set(id, (item.barcode || item.displayId || '').trim());
    });

    const filtered = search
      ? displayList.filter(d =>
          (d && d.displayName && d.displayName.toLowerCase().includes(search)) ||
          (d && d.displayId && d.displayId.toLowerCase().includes(search)) ||
          (d && d.barcode && d.barcode.toLowerCase().includes(search))
        )
      : [...sortedList]; // when no search, use sorted order

    const lowStock = filtered.filter(d => d && this._getInventoryLiveQty(d) === 1);

    return `
      <div style="min-height:100vh; background-color:#f8fafc; color:#0f172a; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px; background:#ffffff; color:#334155; border:1px solid #cbd5e1;">&#8592; Dashboard</button>
          <!-- Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:800; color:#0f172a; margin-bottom:4px;">🖥️ Display Stock</h1>
              <p style="color:#64748b;">Manage display inventory, barcodes, pricing & track live stock</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
              <button onclick="app.renderPage('admin-display-distributors')" id="btnDisplayDistributor" style="padding: 12px 20px; background: linear-gradient(135deg, #7c3aed, #6d28d9); color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer; box-shadow: 0 4px 12px rgba(109,40,217,0.3); display:flex; align-items:center; gap:8px; transition: transform 0.2s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform=''">
                🏢 Distributor <span style="background:#ffffff; color:#6d28d9; padding:2px 8px; border-radius:999px; font-size:12px; font-weight:800;">${this.purchaseBills ? this.purchaseBills.length : 0}</span>
              </button>
              <button class="btn btn-primary" onclick="app.toggleStockForm()" style="padding:12px 24px; background:#2563eb;">+ Add Display</button>
              <button onclick="app.renderPage('admin-pos')" style="padding: 12px 20px; background:#059669; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">🛒 POS Billing</button>
              <button onclick="app.exportDisplayStockPDF()" style="padding: 12px 24px; background:#0f172a; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📄 PDF</button>
              <button onclick="app.exportDisplayStockXL()" style="padding: 12px 24px; background:#16a34a; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📊 XL Sheet</button>
            </div>
          </div>

          <!-- Add Form -->
          <div id="stockForm" style="display:none; background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px; padding:24px; margin-bottom:24px; box-shadow: 0 4px 16px rgba(0,0,0,0.04);">
            <!-- Barcode preview and print buttons -->
            <div style="margin-bottom: 20px; display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
              <div style="background:#fff; padding:8px; border-radius:8px; text-align:center; display:inline-block; flex-shrink: 0; border:1px solid #cbd5e1;">
                <canvas id="displayStockFormBarcodeCanvas" style="display:none; max-width:100%;"></canvas>
              </div>
              <div style="display:flex; flex-direction:column; gap:8px;">
                <button type="button" onclick="app.printDisplayStockLabelDirect(document.getElementById('stk_barcode')?.value, document.getElementById('stk_displayName')?.value, document.getElementById('stk_customerPrice')?.value)"
                  style="background:#1e293b; color:#fff; border:none; border-radius:6px; padding:7px 16px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🏷️ Print Label (Browser)
                </button>
                <button type="button" onclick="app.printDisplayStockTSCLabelDirect(document.getElementById('stk_barcode')?.value, document.getElementById('stk_displayName')?.value, document.getElementById('stk_customerPrice')?.value)"
                  style="background:#ea580c; color:#fff; border:none; border-radius:6px; padding:7px 16px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🖶 TSC Printer (.prn)
                </button>
              </div>
            </div>

            <h3 style="font-size:18px; font-weight:700; margin-bottom:16px; color:#0f172a;">Add New Display Stock</h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:14px;">
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Display Name *</label>
                <input class="input" id="stk_displayName" placeholder="e.g. Samsung A54 OLED" oninput="app._handleNamedFieldFullProductInput(this, 'stk_barcode', val => app._renderDisplayStockFormBarcode(val))" autocomplete="off" style="width:100%; border:1px solid #cbd5e1; color:#0f172a; background:#f8fafc;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Barcode (CODE128)</label>
                <input class="input" id="stk_barcode" value="${this._generateNextDisplayBarcode()}" oninput="app._renderDisplayStockFormBarcode(this.value)" placeholder="e.g. MMW001" style="width:100%; border:1px solid #cbd5e1; color:#2563eb; font-weight:700; font-family:monospace; background:#f8fafc;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Initial Stock (Qty) *</label>
                <input class="input" type="number" id="stk_stock" placeholder="Enter quantity" min="0" style="width:100%; border:1px solid #cbd5e1; color:#0f172a; background:#f8fafc;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#0284c7; display:block; margin-bottom:4px;">Empty (Multiplier)</label>
                <input class="input" type="number" id="stk_emptyQty" placeholder="Optional (e.g. 2)" min="0" step="any" style="width:100%; border:1px solid #cbd5e1; color:#0284c7; font-weight:700; background:#f8fafc;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Distributor Price</label>
                <input class="input" type="text" id="stk_distributorPrice" placeholder="Amount or code (e.g. 500 / R500)" style="width:100%; border:1px solid #cbd5e1; color:#0f172a; background:#f8fafc;">
              </div>
            </div>
            <div style="display:flex; gap:12px; margin-top:20px;">
              <button class="btn btn-primary" onclick="app.saveDisplayStock()" style="padding:10px 24px; background:#2563eb;">💾 Save Display</button>
              <button class="btn btn-secondary" onclick="app.toggleStockForm()" style="padding:10px 24px;">Cancel</button>
            </div>
          </div>

          <!-- Search -->
          <div style="margin-bottom:16px; display:flex; gap:12px; align-items:center;">
            <div style="flex:1; position:relative;">
              <input type="search" class="input" id="stockSearchInput" name="display_stock_search" placeholder="🔍 Search by display name, ID, or barcode (e.g. M001)..."
                style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; padding:10px 14px; border-radius:8px;"
                oninput="app.stockSearch = this.value; app.renderPage('admin-display-stock')"
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                value="${this.escapeHtml(this.stockSearch || '')}">
            </div>
            <button type="button" onclick="app.openMobileCameraBarcodeScanner('display-search')"
              style="padding: 10px 16px; background: #4f46e5; color: white; border: none; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px; white-space: nowrap;">
              📷 Camera Scan
            </button>
            <span style="color:#475569; font-size:14px; font-weight:700; white-space:nowrap; background:#e2e8f0; padding:8px 14px; border-radius:8px;" class="stock-counter">${filtered.length} items</span>
          </div>

          <!-- Low stock warning -->
          ${lowStock.length > 0 ? `
            <div style="background:#fef2f2; border:1px solid #fca5a5; border-radius:10px; padding:12px 18px; margin-bottom:16px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:10px;">
                <span style="font-size:20px;">⚠️</span>
                <span style="font-size:13px; color:#dc2626; font-weight:700;">Only 1 unit left — ${lowStock.map(d => d.displayName).join(', ')}</span>
              </div>
              <button onclick="app.downloadLowStockAlertPDF()" style="background:#0f172a; color:#fff; border:none; border-radius:7px; padding:6px 14px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">📄 Download PDF</button>
            </div>
          ` : ''}

          <!-- Table -->
          ${filtered.length === 0 ? `
            <div style="text-align:center; padding:60px; background:#ffffff; border-radius:12px; border:1px solid #e2e8f0; color:#64748b; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">📦</div>
              <p>No display stock found. Add your first display!</p>
            </div>
          ` : `
            <div style="background:#ffffff; border-radius:12px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.05); border:1px solid #e2e8f0;">
              <div style="overflow-x:auto;">
                <table style="width:100%; border-collapse:collapse; font-size:13px; min-width:850px; text-align:left;">
                  <thead>
                    <tr style="background:#f1f5f9; color:#475569; font-weight:700; text-transform:uppercase; font-size:11px;">
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:36px; text-align:center;">#</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; min-width:180px;">Display Name</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:130px; text-align:center;">Barcode</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:125px; text-align:center;">Distributor Price</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:170px; text-align:center;">
                        <div style="display:flex; flex-direction:column; align-items:center; gap:4px;">
                          <span>Total Value (₹) + Password</span>
                          <input type="text" id="stockTotalValuePassword" name="stock_unlock_pin" placeholder="Enter password"
                            value="${this.stockTotalValueUnlocked ? 'admin123' : ''}"
                            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                            oninput="app.checkStockTotalValuePassword(this.value)"
                            onkeydown="if(event.key === 'Enter') app.checkStockTotalValuePassword(this.value, true)"
                            style="width:110px; padding:3px 6px; border:1px solid #cbd5e1; border-radius:4px; font-size:11px; text-align:center; color:#000; outline:none; font-weight:normal; -webkit-text-security:disc;">
                        </div>
                      </th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:80px; text-align:center;">Qty</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:75px; text-align:center; color:#0284c7;">Empty</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; width:75px; text-align:center; color:#0e7490;">Tally</th>
                      <th style="padding:12px 14px; border-right:1px solid #e2e8f0; min-width:160px; text-align:center;">Adjust Stock</th>
                      <th style="padding:12px 14px; text-align:center; min-width:120px;">Action</th>
                    </tr>
                  </thead>
                  <tbody class="stock-table-body">
                    ${filtered.map((item, idx) => {
      const stock = Number(item.stock) || 0;
      const liveQty = this._getInventoryLiveQty(item);
      const distRaw = this._getDisplayDistributorPriceRaw(item);
      const distNumeric = this._getDisplayNumericCost(item);
      const customerPrice = Number(item.customerPrice || item.price) || 0;
      const barVal = barcodeMap.get(item.stockItemId || item._id) || (item.barcode || '').trim() || ('MMW' + String(idx + 1).padStart(3, '0'));
      const stockColor = liveQty === 0 ? '#dc2626' : liveQty <= 1 ? '#dc2626' : liveQty <= 3 ? '#d97706' : '#16a34a';
      const stockBg = liveQty === 0 ? '#fef2f2' : liveQty <= 1 ? '#fef2f2' : liveQty <= 3 ? '#fffbeb' : '#f0fdf4';
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const bcCanvasId = `bc_disp_${(item.stockItemId || item._id || idx).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;

      setTimeout(() => {
        const el = document.getElementById(bcCanvasId);
        if (el && typeof JsBarcode !== 'undefined') {
          try {
            JsBarcode(el, barVal, {
              format: 'CODE128', width: 1.2, height: 28,
              displayValue: true, fontSize: 10, margin: 2,
              background: '#ffffff', lineColor: '#000000'
            });
          } catch (e) { }
        }
      }, 50);

      return `
                        <tr class="stock-item-row" data-id="${item.stockItemId}" style="background:${rowBg}; border-bottom:1px solid #e2e8f0; transition:background 0.2s;"
                            onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='${rowBg}'">
                          <td style="padding:10px 14px; color:#64748b; font-weight:600; border-right:1px solid #e2e8f0; text-align:center;">${idx + 1}</td>
                          <td style="padding:10px 14px; font-weight:700; color:#0f172a; border-right:1px solid #e2e8f0;">
                            ${this.escapeHtml(item.displayName)}
                            ${liveQty <= 1 && liveQty > 0 ? `<span style="margin-top:2px; background:#fef2f2; color:#dc2626; font-size:10px; font-weight:800; padding:1px 6px; border-radius:4px; border:1px solid #fca5a5; display:inline-block;">⚠️ LAST 1</span>` : ''}
                            ${liveQty === 0 ? `<span style="margin-top:2px; background:#fef2f2; color:#dc2626; font-size:10px; font-weight:800; padding:1px 6px; border-radius:4px; border:1px solid #fca5a5; display:inline-block;">❌ OUT OF STOCK</span>` : ''}
                          </td>
                          <td style="padding:8px 10px; text-align:center; border-right:1px solid #e2e8f0;">
                            <div style="display:inline-flex; flex-direction:column; align-items:center; gap:4px;">
                              <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:6px; padding:4px; text-align:center; cursor:pointer; display:flex; align-items:center; justify-content:center;"
                                   onclick="app.printDisplayStockLabelDirect('${barVal}', '${(item.displayName || '').replace(/'/g, "\\'")}', '${customerPrice}')"
                                   title="Click to print barcode label">
                                <svg id="${bcCanvasId}" style="max-width: 120px; display: block; margin: 0 auto;"></svg>
                              </div>
                              <div style="display:flex; gap:4px; justify-content:center;">
                                <button onclick="app.printDisplayStockLabelDirect('${barVal}', '${(item.displayName || '').replace(/'/g, "\\'")}', '${customerPrice}')"
                                  style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:10px; font-weight:600; cursor:pointer;" title="Print Browser Label">
                                  🏷️ Print
                                </button>
                                <button onclick="app.printDisplayStockTSCLabelDirect('${barVal}', '${(item.displayName || '').replace(/'/g, "\\'")}', '${customerPrice}')"
                                  style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:10px; font-weight:600; cursor:pointer;" title="Print TSC Label">
                                  🖶 TSC
                                </button>
                              </div>
                            </div>
                          </td>
                          <td style="padding:10px 14px; text-align:center; color:#d97706; font-weight:700; border-right:1px solid #e2e8f0;">
                            ${this.stockTotalValueUnlocked
          ? this.formatDistributorPrice(distRaw)
          : `<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>`}
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:700; color:#1d4ed8; border-right:1px solid #e2e8f0;">
                            ${this.stockTotalValueUnlocked
          ? (distNumeric && stock ? `₹${(distNumeric * stock).toLocaleString('en-IN')}` : '<span style="color:#9ca3af;">—</span>')
          : '<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>'}
                          </td>
                          <td style="padding:10px 14px; text-align:center; border-right:1px solid #e2e8f0;">
                            <span style="display:inline-block; background:${stockBg}; color:${stockColor}; font-weight:800; font-size:14px; padding:3px 10px; border-radius:6px; border:1px solid ${stockColor}40;">
                              ${liveQty}
                            </span>
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:700; color:#0284c7; border-right:1px solid #e2e8f0;">
                            ${this.stockTotalValueUnlocked
          ? (item.emptyQty !== null && item.emptyQty !== undefined && Number(item.emptyQty) > 0 ? item.emptyQty : '<span style="color:#9ca3af;">—</span>')
          : '<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>'}
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:800; color:#0e7490; border-right:1px solid #e2e8f0;">
                            <span style="display:inline-block; min-width:30px; padding:3px 8px; background:#ecfeff; border:1px solid #a5f3fc; border-radius:6px;">${stock}</span>
                          </td>
                          <td style="padding:8px 14px; border-right:1px solid #e2e8f0;">
                            <div style="display:flex; gap:6px; align-items:center; justify-content:center;">
                              <input type="number" id="qty_${item.stockItemId}" min="1" value="1"
                                style="width:46px; padding:4px; border:1px solid #cbd5e1; border-radius:6px; font-size:12px; text-align:center; color:#0f172a;">
                              <button onclick="app.adjustStock('${item.stockItemId}', 1)"
                                style="background:#16a34a; color:#fff; border:none; border-radius:6px; padding:5px 10px; font-size:11px; font-weight:700; cursor:pointer;">
                                ▲ In
                              </button>
                              <button onclick="app.adjustStock('${item.stockItemId}', -1)"
                                style="background:#dc2626; color:#fff; border:none; border-radius:6px; padding:5px 10px; font-size:11px; font-weight:700; cursor:pointer; ${liveQty === 0 ? 'opacity:0.45;cursor:not-allowed;' : ''}">
                                ▼ Out
                              </button>
                            </div>
                          </td>
                          <td style="padding:10px 14px; text-align:center;">
                            <div style="display:flex; gap:6px; justify-content:center;">
                              <button onclick="app.billItemInPOS('display', '${item.stockItemId}')"
                                style="background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:6px; padding:5px 8px; font-size:12px; font-weight:700; cursor:pointer;" title="Bill in POS">
                                🛒 POS Bill
                              </button>
                              <button data-action="print-display-barcode" data-id="${item.stockItemId}"
                                style="background:#e0e7ff; color:#3730a3; border:1px solid #c7d2fe; border-radius:6px; padding:5px 8px; font-size:12px; cursor:pointer;" title="Print Barcode">
                                🏷️
                              </button>
                              <button onclick="app.showEditStockModal('${item.stockItemId}')"
                                style="background:#dbeafe; color:#1d4ed8; border:1px solid #93c5fd; border-radius:6px; padding:5px 8px; font-size:12px; cursor:pointer;" title="Edit">
                                ✏️
                              </button>
                              <button onclick="app.deleteDisplayStock('${item.stockItemId}')"
                                style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5; border-radius:6px; padding:5px 8px; font-size:12px; cursor:pointer;" title="Delete">
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
    }).join('')}
                  </tbody>
                  <tfoot>
                    <tr style="background:#0f172a; color:#fff; font-weight:700;">
                      <td colspan="3" style="padding:12px 16px; font-size:13px; border-right:1px solid #334155;">📊 TOTAL</td>
                      <td style="padding:12px 16px; text-align:center; font-size:13px; color:#fbbf24; border-right:1px solid #334155;">
                        ${this.stockTotalValueUnlocked ? `₹${filtered.reduce((s, d) => s + this._getDisplayNumericCost(d), 0).toLocaleString('en-IN')} avg` : '<span style="color:#94a3b8; font-family:monospace;">••••</span>'}
                      </td>
                      <td style="padding:12px 16px; text-align:center; font-size:15px; font-weight:900; color:#86efac; border-right:1px solid #334155;">
                        ${this.stockTotalValueUnlocked
        ? `<span style="color:#fbbf24; font-size:15px; font-weight:900;">₹${filtered.reduce((s, d) => s + (this._getDisplayNumericCost(d) * (Number(d.stock) || 0)), 0).toLocaleString('en-IN')}</span>`
        : `<span style="color:#94a3b8; font-family:monospace;">••••</span>`}
                      </td>
                      <td style="padding:12px 16px; text-align:center; font-size:15px; font-weight:900; color:#86efac; border-right:1px solid #334155;">
                        ${filtered.reduce((s, d) => s + this._getInventoryLiveQty(d), 0)} units
                      </td>
                      <td style="padding:12px 16px; text-align:center; font-size:13px; color:#38bdf8; border-right:1px solid #334155;">
                        ${this.stockTotalValueUnlocked
        ? (() => { const em = filtered.reduce((s, d) => s + (Number(d.emptyQty) || 0), 0); return em > 0 ? em : '—'; })()
        : '<span style="color:#94a3b8; font-family:monospace;">••••</span>'}
                      </td>
                      <td style="padding:12px 16px; text-align:center; font-size:15px; font-weight:900; color:#67e8f9; border-right:1px solid #334155;">
                        ${filtered.reduce((s, d) => s + (Number(d.stock) || 0), 0)}
                      </td>
                      <td colspan="2" style="padding:12px 16px; text-align:center; font-size:12px; color:#94a3b8;">
                        ${filtered.length} item${filtered.length !== 1 ? 's' : ''}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          `}
        </div>
      </div>`;
  }

  toggleStockForm() {
    const f = document.getElementById('stockForm');
    if (f) {
      const isVisible = f.style.display !== 'none';
      f.style.display = isVisible ? 'none' : 'block';
      if (!isVisible) {
        // Fetch the authoritative next M-barcode from server
        fetch(`${this.API_URL}/display-stock/next-barcode`)
          .then(res => res.ok ? res.json() : null)
          .then(data => {
            const nextBarcode = data ? data.next : this._generateNextDisplayBarcode();
            const barcodeField = document.getElementById('stk_barcode');
            if (barcodeField) {
              barcodeField.value = nextBarcode;
              this._renderDisplayStockFormBarcode(nextBarcode);
            }
          })
          .catch(() => {
            const nextBarcode = this._generateNextDisplayBarcode();
            const barcodeField = document.getElementById('stk_barcode');
            if (barcodeField) {
              barcodeField.value = nextBarcode;
              this._renderDisplayStockFormBarcode(nextBarcode);
            }
          });
      }
    }
  }

  async renumberDisplayBarcodes() {
    if (!confirm('Re-number all Display Stock barcodes as MMW001, MMW002, MMW003... in creation order?\n\nThis will update all existing barcodes in the database. This action cannot be undone.')) return;

    try {
      // Sort all display items by creation time (STK-<timestamp>)
      const sorted = [...(this.displayStock || [])].sort((a, b) => {
        const tsA = parseInt((a.stockItemId || '').replace('STK-', '')) || 0;
        const tsB = parseInt((b.stockItemId || '').replace('STK-', '')) || 0;
        return tsA - tsB;
      });

      let updated = 0;
      for (let i = 0; i < sorted.length; i++) {
        const item = sorted[i];
        const newBarcode = 'MMW' + String(i + 1).padStart(3, '0');
        const newDisplayId = 'DS-' + newBarcode;

        const res = await fetch(`${this.API_URL}/display-stock/${item.stockItemId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ barcode: newBarcode, displayId: newDisplayId })
        });

        if (res.ok) {
          const saved = await res.json();
          const idx = this.displayStock.findIndex(d => d.stockItemId === item.stockItemId);
          if (idx !== -1) this.displayStock[idx] = saved;
          updated++;
        }
      }

      alert(`✅ Done! Re-numbered ${updated} items as MMW001 → MMW${String(updated).padStart(3, '0')}`);
      this.renderPage('admin-display-stock');
    } catch (e) {
      alert('❌ Error: ' + e.message);
    }
  }

  _renderDisplayStockFormBarcode(value) {
    const canvas = document.getElementById('displayStockFormBarcodeCanvas');
    if (!canvas) return;
    const barcodeVal = (value || '').trim();
    if (barcodeVal && typeof JsBarcode !== 'undefined') {
      try {
        JsBarcode(canvas, barcodeVal, {
          format: 'CODE128',
          width: 1.5,
          height: 36,
          displayValue: true,
          fontSize: 12,
          margin: 4,
          background: '#ffffff',
          lineColor: '#000000',
          font: 'monospace',
          fontOptions: 'bold'
        });
        canvas.style.display = 'block';
      } catch (e) {
        canvas.style.display = 'none';
      }
    } else {
      canvas.style.display = 'none';
    }
  }

  printDisplayStockLabelDirect(barcode, name, price) {
    const barVal = (barcode || '').trim();
    const dev = (name || '').substring(0, 16).toUpperCase();

    const win = window.open('', '_blank', 'width=920,height=480');
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Label - ${barVal}</title>
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      background: #f1f5f9;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 24px 16px;
      min-height: 100vh;
    }
    h2 { font-size: 17px; font-weight: 800; color: #1e293b; margin-bottom: 4px; }
    .hint { font-size: 12px; color: #64748b; margin-bottom: 18px; text-align:center; line-height:1.5; }
    .hint strong { color: #1e293b; }
    .scale-wrap {
      zoom: 2;
      margin-top: 12px;
      margin-bottom: 16px;
      flex-shrink: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .strip {
      display: flex;
      flex-direction: row;
      width: 101.5mm;
      height: 25mm;
      background: #fff;
      border: 0.3mm solid #ccc;
    }
    .label {
      width: 33.83mm;
      height: 25mm;
      border-right: 0.2mm dashed #ccc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 4.5mm 0.5mm 0 0.5mm;
      overflow: hidden;
      gap: 0;
    }
    .label:last-child { border-right: none; }
    .shop {
      font-size: 7.5pt;
      font-weight: 800;
      text-align: center;
      color: #000;
      line-height: 1.2;
      letter-spacing: 0.3px;
      white-space: nowrap;
      margin-bottom: 0.8mm;
    }
    svg.bc, canvas.bc {
      display: block;
      max-width: 31mm;
      width: 31mm;
      margin: 0 auto;
    }
    .barnum {
      font-size: 7pt;
      font-weight: 700;
      color: #000;
      letter-spacing: 1px;
      text-align: center;
      margin-top: 0.5mm;
      margin-bottom: 0.4mm;
    }
    .device {
      font-size: 7.5pt;
      font-weight: 800;
      color: #000;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 31mm;
      text-transform: uppercase;
      letter-spacing: 0.2px;
    }
    .print-btn {
      padding: 12px 44px;
      background: #1e293b;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0,0,0,0.18);
      margin-top: 8px;
    }
    .print-btn:hover { background: #0f172a; }
    @media print {
      @page { size: 25mm 101.5mm portrait; margin: 0; }
      html, body { width: 25mm; height: 101.5mm; margin: 0; padding: 0; overflow: hidden; background: #fff; }
      body * { visibility: hidden; }
      .print-strip, .print-strip * { visibility: visible; }
      .print-strip {
        display: flex !important;
        flex-direction: column !important;
        width: 25mm !important;
        height: 101.5mm !important;
        position: absolute;
        top: 0; left: 0;
      }
      .label {
        width: 25mm !important;
        height: 33.83mm !important;
        border-right: none !important;
        position: relative !important;
        overflow: hidden !important;
      }
      .label-inner {
        width: 33.83mm !important;
        height: 25mm !important;
        position: absolute !important;
        top: 4.415mm !important;
        left: -4.415mm !important;
        transform: rotate(90deg);
        transform-origin: center !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        padding: 4.5mm 0.5mm 0 0.5mm !important;
        box-sizing: border-box !important;
      }
      h2, .hint, .print-btn, .scale-wrap { display: none !important; }
    }
  </style>
</head>
<body>
  <h2>🏷️ Barcode Sticker Label (101.5mm × 25mm)</h2>
  <div class="hint">Paper: <strong>101.5 mm × 25 mm</strong> &nbsp;|&nbsp; 3 labels per strip</div>

  <div class="scale-wrap">
    <div class="strip">
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>

  <button class="print-btn" onclick="window.print()">🖨️ Print Labels</button>

  <!-- Hidden print-only strip (exact size) -->
  <div class="print-strip" style="display:none;">
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>

  <script>
    window.onload = function() {
      if (typeof JsBarcode === 'undefined') { setTimeout(renderBarcodes, 800); } else { renderBarcodes(); }
    };
    function renderBarcodes() {
      try {
        var opts = {
          format: 'CODE128',
          width: 3,
          height: 35,
          displayValue: false,
          margin: 8,
          background: '#ffffff',
          lineColor: '#000000'
        };
        ['bc1','bc2','bc3','bcp1','bcp2','bcp3'].forEach(function(id){
          var canvas = document.getElementById(id);
          if (!canvas) return;
          JsBarcode(canvas, '${barVal}', opts);
          canvas.style.width  = '31mm';
          canvas.style.height = 'auto';
        });
      } catch(e) { console.error('Barcode error:', e); }
    }
  <\/script>
</body>
</html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  async printDisplayStockTSCLabelDirect(barcode, name, price) {
    const barVal = (barcode || '').replace(/[^A-Za-z0-9]/g, '');
    const dev = (name || '').substring(0, 14).toUpperCase().replace(/"/g, '');

    const tspl = [
      'SIZE 101.5 mm, 25 mm',
      'GAP 2 mm, 0 mm',
      'DIRECTION 0,0',
      'REFERENCE 0,4',
      'OFFSET 0 mm',
      'SET PEEL OFF',
      'SET CUTTER OFF',
      'SET PARTIAL_CUTTER OFF',
      'SET TEAR OFF',
      'CLS',
      `BARCODE 225,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      'CODEPAGE 1252',
      `TEXT 176,78,"0",180,8,8,"${barVal}"`,
      `TEXT 214,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 260,50,"0",180,8,8,"${dev}"`,
      `TEXT 261,50,"0",180,8,8,"${dev}"`,
      'BAR 96,12, 78, 2',
      'BAR 99,11, 1, 2',
      `BARCODE 496,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      `TEXT 447,78,"0",180,8,8,"${barVal}"`,
      `TEXT 485,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 531,50,"0",180,8,8,"${dev}"`,
      `TEXT 532,50,"0",180,8,8,"${dev}"`,
      'BAR 367,12, 78, 2',
      'BAR 370,11, 1, 2',
      `BARCODE 766,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      `TEXT 717,78,"0",180,8,8,"${barVal}"`,
      `TEXT 755,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 801,50,"0",180,8,8,"${dev}"`,
      `TEXT 802,50,"0",180,8,8,"${dev}"`,
      'BAR 637,12, 78, 2',
      'BAR 640,11, 1, 2',
      'PRINT 1,1'
    ].join('\r\n');

    try {
      const response = await fetch('http://localhost:9101/print', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: tspl
      });
      if (response.ok) {
        alert('✅ Sent label to TSC Printer!');
      } else {
        throw new Error('Local TSC agent response not ok');
      }
    } catch (e) {
      const blob = new Blob([tspl], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `display_label_${barVal || 'barcode'}.prn`;
      link.click();
      URL.revokeObjectURL(link.href);
      alert('📄 Downloaded TSC Printer command file (.prn)');
    }
  }

  toggleStockHistory(stockItemId) {
    const el = document.getElementById(`hist_${stockItemId}`);
    if (el) el.style.display = el.style.display === 'none' ? 'table-row' : 'none';
  }

  checkStockTotalValuePassword(val, isSubmit = false) {
    const isCorrect = (val === 'admin123');
    if (isCorrect !== this.stockTotalValueUnlocked) {
      this.stockTotalValueUnlocked = isCorrect;
      this.renderPage('admin-display-stock');
      setTimeout(() => {
        const input = document.getElementById('stockTotalValuePassword');
        if (input) {
          input.focus();
          input.value = val;
          input.setSelectionRange(val.length, val.length);
        }
      }, 50);
    } else if (isSubmit && !isCorrect) {
      alert('❌ Invalid password');
    }
  }

  checkTrackingAmountPassword(val) {
    const isCorrect = (val === 'admin123');
    if (isCorrect !== this.trackingAmountUnlocked) {
      this.trackingAmountUnlocked = isCorrect;
      this.renderPage('admin-tracking');
      setTimeout(() => {
        const input = document.getElementById('trackingAmountPassword');
        if (input) {
          input.focus();
          input.value = val;
          input.setSelectionRange(val.length, val.length);
        }
      }, 50);
    }
  }

  _generateNextDisplayBarcode(offset = 0) {
    let maxNum = 0;
    (this.displayStock || []).forEach(d => {
      const bc = (d.barcode || '').trim();
      const did = (d.displayId || '').trim();
      // New MMW-number: MMW001
      const matchMmw = bc.match(/^MMW(\d+)$/i) || did.match(/^MMW(\d+)$/i);
      if (matchMmw) {
        const num = parseInt(matchMmw[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
      // Legacy plain M-number M001
      const matchBc = bc.match(/^M(\d+)$/i);
      if (matchBc) {
        const num = parseInt(matchBc[1], 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    // Also scan current draft rows already set to Display
    (this.purchaseDraftRows || []).forEach(row => {
      if (row.category === 'Display' && row.barcode) {
        const matchMmw = (row.barcode).match(/^MMW(\d+)$/i);
        if (matchMmw) { const n = parseInt(matchMmw[1], 10); if (!isNaN(n) && n > maxNum) maxNum = n; }
        const matchM = (row.barcode).match(/^M(\d+)$/i);
        if (matchM) { const n = parseInt(matchM[1], 10); if (!isNaN(n) && n > maxNum) maxNum = n; }
      }
    });
    return 'MMW' + String(maxNum + 1 + offset).padStart(3, '0');
  }

  _getDisplayDistributorPriceRaw(item) {
    if (!item) return '';
    if (item.distributorPrice !== undefined && item.distributorPrice !== null && String(item.distributorPrice).trim() !== '') {
      return item.distributorPrice;
    }
    if (item.ownerPrice !== undefined && item.ownerPrice !== null && String(item.ownerPrice).trim() !== '') {
      return item.ownerPrice;
    }
    return (item.price !== undefined && item.price !== null) ? item.price : '';
  }

  _getDisplayNumericCost(item) {
    const raw = this._getDisplayDistributorPriceRaw(item);
    const s = String(raw ?? '').trim();
    if (s !== '' && /^-?\d+(\.\d+)?$/.test(s)) return Number(s) || 0;
    return Number(item?.ownerPrice || item?.price) || 0;
  }

  async saveDisplayStock() {
    const displayName = document.getElementById('stk_displayName')?.value?.trim();
    const barcode = document.getElementById('stk_barcode')?.value?.trim() || this._generateNextDisplayBarcode();
    const stock = document.getElementById('stk_stock')?.value;
    const emptyRaw = document.getElementById('stk_emptyQty')?.value;
    const distPriceRaw = document.getElementById('stk_distributorPrice')?.value?.trim() ?? '';

    // Auto-generate displayId from name + barcode
    const displayId = barcode || displayName?.replace(/\s+/g, '-').toUpperCase().substring(0, 20) || 'DISP-' + Date.now();

    if (!displayName || stock === '' || stock === null) {
      alert('Please fill in Display Name and Initial Stock.');
      return;
    }

    const inputQty = Number(stock) || 0;
    const emptyQty = (emptyRaw !== undefined && emptyRaw !== null && String(emptyRaw).trim() !== '' && !isNaN(Number(emptyRaw))) ? Number(emptyRaw) : null;
    const finalStock = (emptyQty !== null && emptyQty > 0) ? Math.round(inputQty * emptyQty) : inputQty;
    const distNumeric = (distPriceRaw !== '' && /^-?\d+(\.\d+)?$/.test(distPriceRaw)) ? Number(distPriceRaw) : null;

    const data = {
      displayName,
      displayId,
      barcode,
      stock: finalStock,
      inputQty,
      emptyQty,
      distributorPrice: distPriceRaw,
      ownerPrice: distNumeric,
      customerPrice: null,
      price: distNumeric,
      history: [{ change: finalStock, stockAfter: finalStock, date: new Date().toLocaleDateString('en-IN') }]
    };

    try {
      const response = await fetch(`${this.API_URL}/display-stock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (response.ok) {
        const saved = await response.json();
        this.displayStock.unshift(saved);
        this.displayStock.sort((a, b) => {
          const nameA = (a.displayName || '').trim().toLowerCase();
          const nameB = (b.displayName || '').trim().toLowerCase();
          return nameA.localeCompare(nameB);
        });
        alert('✅ Display stock saved!');
        this.renderPage('admin-display-stock');
      } else {
        alert('❌ Failed to save display stock.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error saving display stock.');
    }
  }

  async adjustStock(stockItemId, direction) {
    const qtyInput = document.getElementById(`qty_${stockItemId}`);
    const qty = Math.max(1, Number(qtyInput?.value) || 1);
    const item = (this.displayStock || []).find(d => d.stockItemId === stockItemId);
    if (!item) return;

    const change = direction * qty;
    const curQty = this._getInventoryLiveQty(item);
    const hasEmpty = Number(item.emptyQty) > 0;
    const newQty = Math.max(0, curQty + change);
    const newStock = hasEmpty ? (Number(item.stock) || 0) : newQty;

    const historyEntry = {
      change,
      stockAfter: newQty,
      date: new Date().toLocaleDateString('en-IN')
    };

    try {
      const response = await fetch(`${this.API_URL}/display-stock/${stockItemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta: change, inputQty: newQty, stock: newStock, historyEntry })
      });
      if (response.ok) {
        const updated = await response.json();
        const idx = this.displayStock.findIndex(d => d.stockItemId === stockItemId);
        if (idx !== -1) this.displayStock[idx] = updated;

        // Show low stock warning modal with PDF option when Qty reaches 1
        if (this._getInventoryLiveQty(updated) === 1) {
          this.showLowStockAlert(updated);
        }

        this.renderPage('admin-display-stock');
      } else {
        alert('❌ Failed to update stock.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error updating stock.');
    }
  }

  showLowStockAlert(item) {
    const existing = document.getElementById('lowStockAlertModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="lowStockAlertModal" onclick="if(event.target===this)this.remove()" 
        style="position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:14px;padding:28px;max-width:420px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.4);text-align:center;">
          <div style="font-size:48px;margin-bottom:12px;">⚠️</div>
          <h2 style="font-size:20px;font-weight:800;color:#dc2626;margin-bottom:8px;">Low Stock Alert!</h2>
          <p style="font-size:15px;font-weight:700;color:#111;margin-bottom:6px;">${item.displayName}</p>
          <p style="font-size:13px;color:#6b7280;margin-bottom:16px;">Only <strong style="color:#dc2626;">1 unit</strong> remaining in stock. Please reorder soon.</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button onclick="app.downloadLowStockPDF('${item.stockItemId}')" 
              style="background:#1e293b;color:#fff;border:none;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:700;cursor:pointer;">
              📄 Download PDF
            </button>
            <button onclick="document.getElementById('lowStockAlertModal').remove()"
              style="background:#f1f5f9;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer;">
              ✕ Dismiss
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  downloadLowStockAlertPDF() {
    const lowItems = (this.displayStock || []).filter(d => this._getInventoryLiveQty(d) === 1);
    if (lowItems.length === 0) return;

    const win = window.open('', '_blank', 'width=700,height=500');
    const rows = lowItems.map((d, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#fef2f2'}">
        <td>${i + 1}</td>
        <td style="font-weight:700;">${d.displayName}</td>
        <td>${d.displayId}</td>
        <td style="color:#dc2626;font-weight:900;">1 unit</td>
        <td>₹${Number(d.customerPrice || d.price || 0).toLocaleString('en-IN')}</td>
      </tr>`).join('');

    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Low Stock Alert Report</title>
    <style>
      body{font-family:Arial,sans-serif;padding:30px;color:#111;}
      h2{color:#dc2626;}
      table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px;}
      th{background:#dc2626;color:#fff;padding:9px 12px;text-align:left;}
      td{padding:8px 12px;border-bottom:1px solid #e5e7eb;}
      .footer{margin-top:20px;font-size:12px;color:#6b7280;}
      @media print{button{display:none;}}
    </style></head><body>
    <h2>⚠️ Low Stock Alert — Manjula Mobile World</h2>
    <p style="color:#6b7280;font-size:13px;">Generated: ${new Date().toLocaleString('en-IN')} &nbsp;|&nbsp; Items with only 1 unit remaining: ${lowItems.length}</p>
    <table>
      <thead><tr><th>#</th><th>Display Name</th><th>Display ID</th><th>Stock</th><th>Unit Price</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="margin-top:20px;font-size:13px;color:#dc2626;font-weight:700;">⚠️ Please reorder the above items immediately!</p>
    <div class="footer">Manjula Mobile World | Ramapuram, Tamil Nadu | Ph: +91 82484 54841</div>
    <br>
    <button onclick="window.print()" style="padding:10px 24px;background:#1e293b;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
    </body></html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  downloadLowStockPDF(stockItemId) {
    const item = (this.displayStock || []).find(d => d.stockItemId === stockItemId);
    if (!item) return;

    const win = window.open('', '_blank', 'width=600,height=500');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Low Stock Alert</title>
    <style>
      body{font-family:Arial,sans-serif;padding:30px;color:#111;}
      h2{color:#dc2626;}
      .box{border:2px solid #dc2626;border-radius:8px;padding:20px;margin-top:16px;}
      .row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f3f4f6;font-size:14px;}
      .label{color:#6b7280;}
      .value{font-weight:700;}
      @media print{button{display:none;}}
    </style></head><body>
    <h2>⚠️ Low Stock Alert — Manjula Mobile World</h2>
    <p style="color:#6b7280;font-size:13px;">Generated: ${new Date().toLocaleString('en-IN')}</p>
    <div class="box">
      <div class="row"><span class="label">Display Name</span><span class="value">${item.displayName}</span></div>
      <div class="row"><span class="label">Display ID</span><span class="value">${item.displayId}</span></div>
      <div class="row"><span class="label">Remaining Stock</span><span class="value" style="color:#dc2626;">1 unit</span></div>
      <div class="row"><span class="label">Unit Price</span><span class="value">₹${Number(item.customerPrice || item.price || 0).toLocaleString('en-IN')}</span></div>
    </div>
    <p style="margin-top:20px;font-size:13px;color:#dc2626;font-weight:700;">⚠️ Please reorder this display immediately!</p>
    <br>
    <button onclick="window.print()" style="padding:10px 24px;background:#1e293b;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
    </body></html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  showEditStockModal(stockItemId) {
    const item = (this.displayStock || []).find(d => d.stockItemId === stockItemId);
    if (!item) return;

    const existing = document.getElementById('editStockModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="editStockModal" style="position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;">
        <div style="background:#fff; border-radius:14px; padding:28px; width:100%; max-width:480px; box-shadow:0 20px 60px rgba(0,0,0,0.3);">
          <h3 style="font-size:18px; font-weight:800; color:#111; margin-bottom:20px;">✏️ Edit Display Stock</h3>

          <div style="display:flex; flex-direction:column; gap:14px;">
            <div>
              <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Display Name *</label>
              <input id="edit_displayName" class="input" value="${this.escapeHtml(item.displayName || '')}"
                style="width:100%; background:#f8fafc; color:#111; border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Display ID *</label>
              <input id="edit_displayId" class="input" value="${this.escapeHtml(item.displayId || '')}"
                style="width:100%; background:#f8fafc; color:#111; border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Barcode (CODE128)</label>
              <input id="edit_barcode" class="input" value="${this.escapeHtml(item.barcode || item.displayId || '')}"
                style="width:100%; background:#f8fafc; color:#2563eb; font-family:monospace; border:1px solid #d1d5db;">
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Distributor Price</label>
                <input id="edit_distributorPrice" class="input" type="text" value="${this.escapeHtml(String(this._getDisplayDistributorPriceRaw(item)))}" placeholder="Amount or code (e.g. 500 / R500)"
                  style="width:100%; background:#f8fafc; color:#111; border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Cust Price (₹)</label>
                <input id="edit_customerPrice" class="input" type="number" min="0" value="${item.customerPrice || item.price || ''}"
                  style="width:100%; background:#f8fafc; color:#111; border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#0284c7; display:block; margin-bottom:4px;">Empty (Multiplier)</label>
                <input id="edit_emptyQty" class="input" type="number" min="0" step="any" value="${item.emptyQty !== null && item.emptyQty !== undefined ? item.emptyQty : ''}" placeholder="Optional"
                  style="width:100%; background:#f8fafc; color:#0284c7; font-weight:700; border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#0f172a; display:block; margin-bottom:4px;">Stock / Tally</label>
                <input id="edit_stock" class="input" type="number" min="0" value="${item.stock || 0}"
                  style="width:100%; background:#f8fafc; color:#111; border:1px solid #d1d5db;">
              </div>
            </div>
          </div>

          <div style="display:flex; gap:10px; margin-top:22px;">
            <button onclick="app.saveEditDisplayStock('${stockItemId}')"
              style="flex:1; background:#1d4ed8; color:#fff; border:none; border-radius:8px; padding:11px; font-size:14px; font-weight:700; cursor:pointer;">
              💾 Save Changes
            </button>
            <button onclick="document.getElementById('editStockModal').remove()"
              style="flex:1; background:#f1f5f9; color:#374151; border:1px solid #d1d5db; border-radius:8px; padding:11px; font-size:14px; font-weight:600; cursor:pointer;">
              Cancel
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  async saveEditDisplayStock(stockItemId) {
    const displayName = document.getElementById('edit_displayName')?.value?.trim();
    const displayId = document.getElementById('edit_displayId')?.value?.trim();
    const barcode = document.getElementById('edit_barcode')?.value?.trim() || displayId;
    const distPriceRaw = document.getElementById('edit_distributorPrice')?.value?.trim() ?? '';
    const customerPrice = document.getElementById('edit_customerPrice')?.value;
    const emptyRaw = document.getElementById('edit_emptyQty')?.value;
    const stockRaw = document.getElementById('edit_stock')?.value;

    if (!displayName || !displayId) {
      alert('Display Name and Display ID are required.');
      return;
    }

    const distNumeric = (distPriceRaw !== '' && /^-?\d+(\.\d+)?$/.test(distPriceRaw)) ? Number(distPriceRaw) : null;

    const updates = {
      displayName,
      displayId,
      barcode,
      emptyQty: (emptyRaw !== undefined && emptyRaw !== null && String(emptyRaw).trim() !== '' && !isNaN(Number(emptyRaw))) ? Number(emptyRaw) : null,
      stock: stockRaw !== '' && stockRaw !== undefined ? Number(stockRaw) : undefined,
      distributorPrice: distPriceRaw,
      ownerPrice: distNumeric,
      customerPrice: customerPrice !== '' && customerPrice !== null ? Number(customerPrice) : null,
      price: customerPrice !== '' && customerPrice !== null ? Number(customerPrice) : distNumeric
    };

    try {
      const response = await fetch(`${this.API_URL}/display-stock/${stockItemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates)
      });

      if (response.ok) {
        const updated = await response.json();
        const idx = this.displayStock.findIndex(d => d.stockItemId === stockItemId);
        if (idx !== -1) this.displayStock[idx] = updated;
        this.displayStock.sort((a, b) => {
          const nameA = (a.displayName || '').trim().toLowerCase();
          const nameB = (b.displayName || '').trim().toLowerCase();
          return nameA.localeCompare(nameB);
        });
        document.getElementById('editStockModal')?.remove();
        this.renderPage('admin-display-stock');
      } else {
        alert('❌ Failed to update display stock.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error updating display stock.');
    }
  }

  printDisplayStockLabel(stockItemId) {
    const item = (this.displayStock || []).find(d => d.stockItemId === stockItemId);
    if (!item) return;

    const barVal = (item.barcode || item.displayId || '').trim();
    const devName = (item.displayName || '').substring(0, 24);

    const win = window.open('', '_blank', 'width=920,height=480');
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Display Label - ${barVal}</title>
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: monospace; padding: 20px; background: #f8fafc; text-align: center; }
    .label-card { background: #fff; border: 2px dashed #000; border-radius: 8px; padding: 16px; display: inline-block; max-width: 320px; }
    .title { font-weight: 800; font-size: 14px; color: #000; margin-bottom: 4px; text-transform: uppercase; }
    .sub { font-size: 11px; color: #444; margin-bottom: 8px; }
    svg { display: block; margin: 0 auto; }
    .price { font-size: 16px; font-weight: 800; color: #059669; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="label-card">
    <div class="title">MANJULA MOBILE WORLD</div>
    <div class="sub">${devName} (${item.displayId})</div>
    <svg id="barcodeCanvas"></svg>
  </div>
  <script>
    window.onload = function() {
      try {
        JsBarcode("#barcodeCanvas", "${barVal}", {
          format: "CODE128", width: 2, height: 44, displayValue: true, fontSize: 13, margin: 4
        });
      } catch(e) {}
      setTimeout(function() { window.print(); }, 400);
    };
  <\/script>
</body>
</html>`);
    win.document.close();
  }

  async deleteDisplayStock(stockItemId) {
    if (!confirm('Delete this display stock item?')) return;
    try {
      const response = await fetch(`${this.API_URL}/display-stock/${stockItemId}`, { method: 'DELETE' });
      if (response.ok) {
        this.displayStock = this.displayStock.filter(d => d.stockItemId !== stockItemId);
        this.renderPage('admin-display-stock');
        alert('✅ Display stock deleted.');
      }
    } catch (err) {
      console.error(err);
    }
  }

  renderAdminServices() {
    const search = (this.serviceSearch || '').toLowerCase();
    const filtered = (this.serviceRecords || []).filter(s =>
      s.customerName?.toLowerCase().includes(search) ||
      s.phoneNumber?.includes(search) ||
      s.serviceDetails?.toLowerCase().includes(search) ||
      s.customerAddress?.toLowerCase().includes(search)
    );

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom: 20px;">&#8592; Dashboard</button>
          <!-- Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:700; margin-bottom:4px;">🔧 Services</h1>
              <p style="color:#94a3b8;">Manage customer service & repair records</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="app.toggleServiceForm()" style="padding:12px 24px;">+ Add Service</button>
              <button onclick="app.renderPage('admin-services-daily')" style="padding:12px 24px; background:#0891b2; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📅 Daily</button>
              <button onclick="app.renderPage('admin-services-monthly')" style="padding:12px 24px; background:#1d4ed8; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📆 Monthly</button>
            </div>
          </div>

          <!-- Add Service Form -->
          <div id="serviceForm" style="display:none; background:rgba(255,255,255,0.97); border:2px solid #dc2626; border-radius:12px; padding:24px; margin-bottom:24px;">
            <h3 style="font-size:18px; font-weight:700; margin-bottom:16px; color:#000;">New Service Record</h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Customer Name *</label>
                <input class="input" id="svc_customerName" placeholder="Enter customer name" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Phone Number *</label>
                <input class="input" id="svc_phoneNumber" placeholder="Enter phone number" style="width:100%;">
              </div>
              <div style="grid-column:1/-1;">
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Address</label>
                <input class="input" id="svc_customerAddress" placeholder="Enter customer address" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Service Price (₹) *</label>
                <input class="input" type="number" id="svc_price" placeholder="Total service price" style="width:100%;" oninput="app.updateServicePreview()">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Advance Paid (₹)</label>
                <input class="input" type="number" id="svc_advance" placeholder="Advance amount received" style="width:100%;" oninput="app.updateServicePreview()">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Service Date *</label>
                <input class="input" type="date" id="svc_serviceDate" value="${new Date().toISOString().split('T')[0]}" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Status</label>
                <select class="input" id="svc_status" style="width:100%;">
                  <option value="Received">📥 Received</option>
                  <option value="In Progress">🔧 In Progress</option>
                  <option value="Ready for Pickup">📢 Ready for Pickup</option>
                  <option value="Completed">✅ Completed</option>
                  <option value="Delivered">🎉 Delivered</option>
                </select>
              </div>
              <div style="grid-column:1/-1;">
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Product / Service Details *</label>
                <textarea class="input" id="svc_serviceDetails" placeholder="e.g. iPhone 13 - Screen replacement, battery issue fixed..." rows="3" style="width:100%; resize:vertical;"></textarea>
              </div>
              <!-- Balance preview -->
              <div style="grid-column:1/-1; background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:10px 16px; display:flex; gap:32px; align-items:center; flex-wrap:wrap;">
                <div><span style="font-size:12px; color:#6b7280;">Total Price:</span> <span id="svc_preview_total" style="font-size:16px; font-weight:700; color:#374151;">₹0</span></div>
                <div><span style="font-size:12px; color:#6b7280;">Advance:</span> <span id="svc_preview_advance" style="font-size:16px; font-weight:700; color:#16a34a;">₹0</span></div>
                <div><span style="font-size:12px; color:#6b7280;">Balance Due:</span> <span id="svc_preview_balance" style="font-size:18px; font-weight:800; color:#dc2626;">₹0</span></div>
              </div>
            </div>
            <div style="display:flex; gap:12px; margin-top:16px;">
              <button class="btn btn-primary" onclick="app.saveServiceRecord()" style="padding:10px 24px;">💾 Save Service</button>
              <button class="btn btn-secondary" onclick="app.toggleServiceForm()" style="padding:10px 24px;">Cancel</button>
            </div>
          </div>

          <!-- Search -->
          <div style="margin-bottom:20px; display:flex; gap:12px; align-items:center;">
            <input type="search" class="input" id="serviceSearchInput" name="services_search" placeholder="🔍 Search by name, phone, address or service details..."
              style="flex:1;"
              autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
              oninput="app.searchServices(this.value)"
              value="${this.escapeHtml(this.serviceSearch || '')}">
            <span style="color:#fff; font-size:14px; font-weight:600;" class="services-counter">${filtered.length} records</span>
          </div>

          <!-- Records -->
          ${filtered.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">🔧</div>
              <p>No service records yet. Add your first service!</p>
            </div>
          ` : `
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:16px;">
              ${filtered.map(svc => {
      const price = Number(svc.price) || 0;
      const advance = Number(svc.advance) || 0;
      const balance = price - advance;
      const statusColors = {
        'Received': '#6b7280',
        'In Progress': '#d97706',
        'Ready for Pickup': '#2563eb',
        'Completed': '#16a34a',
        'Delivered': '#7c3aed'
      };
      const color = statusColors[svc.status] || '#6b7280';
      return `
                  <div style="background:rgba(255,255,255,0.97); border-radius:12px; padding:16px; border:2px solid #fecaca; position:relative;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:10px;">
                      <div>
                        <div style="font-size:16px; font-weight:700; color:#000;">${svc.customerName}</div>
                        <div style="font-size:13px; color:#dc2626; font-weight:600;">📞 ${svc.phoneNumber}</div>
                        ${svc.customerAddress ? `<div style="font-size:12px; color:#6b7280;">📍 ${svc.customerAddress}</div>` : ''}
                      </div>
                      <div style="display:flex; gap:6px; align-items:center;">
                        <span style="font-size:11px; font-weight:700; color:${color}; background:${color}18; padding:3px 8px; border-radius:20px; border:1px solid ${color}40;">${svc.status || 'Received'}</span>
                        <button onclick="app.showServiceBill('${svc.serviceId}')" style="background:#dbeafe; border:none; border-radius:6px; padding:4px 8px; cursor:pointer; color:#1d4ed8; font-size:12px;" title="View Bill">🧾</button>
                        <button onclick="app.deleteServiceRecord('${svc.serviceId}')" style="background:#fee2e2; border:none; border-radius:6px; padding:4px 8px; cursor:pointer; color:#dc2626; font-size:12px;" title="Delete">🗑️</button>
                      </div>
                    </div>
                    <div style="border-top:1px solid #fecaca; padding-top:10px; display:flex; flex-direction:column; gap:5px;">
                      <div style="font-size:13px; color:#374151;"><span style="color:#6b7280;">🔧 Service:</span> ${svc.serviceDetails}</div>
                      <div style="font-size:12px; color:#6b7280;">📅 Date: ${svc.serviceDate}</div>
                      <div style="display:flex; gap:16px; margin-top:4px; flex-wrap:wrap;">
                        <div style="font-size:13px;"><span style="color:#6b7280;">Price:</span> <strong>₹${price.toLocaleString()}</strong></div>
                        <div style="font-size:13px; color:#16a34a;"><span style="color:#6b7280;">Advance:</span> <strong>₹${advance.toLocaleString()}</strong></div>
                        <div style="font-size:14px; font-weight:800; color:${balance > 0 ? '#dc2626' : '#16a34a'};">Balance: ₹${balance.toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                `;
    }).join('')}
            </div>
          `}
        </div>
      </div>
    `;
  }

  toggleServiceForm() {
    const form = document.getElementById('serviceForm');
    if (form) form.style.display = form.style.display === 'none' ? 'block' : 'none';
  }

  updateServicePreview() {
    const price = Number(document.getElementById('svc_price')?.value) || 0;
    const advance = Number(document.getElementById('svc_advance')?.value) || 0;
    const balance = price - advance;
    const t = document.getElementById('svc_preview_total');
    const a = document.getElementById('svc_preview_advance');
    const b = document.getElementById('svc_preview_balance');
    if (t) t.textContent = `₹${price.toLocaleString()}`;
    if (a) a.textContent = `₹${advance.toLocaleString()}`;
    if (b) b.textContent = `₹${balance.toLocaleString()}`;
  }

  async saveServiceRecord() {
    const customerName = document.getElementById('svc_customerName')?.value?.trim();
    const phoneNumber = document.getElementById('svc_phoneNumber')?.value?.trim();
    const serviceDetails = document.getElementById('svc_serviceDetails')?.value?.trim();
    const serviceDate = document.getElementById('svc_serviceDate')?.value;
    const price = document.getElementById('svc_price')?.value;

    if (!customerName || !phoneNumber || !serviceDetails || !serviceDate || !price) {
      alert('Please fill in Customer Name, Phone Number, Service Details, Date and Price.');
      return;
    }

    const serviceData = {
      customerName,
      phoneNumber,
      customerAddress: document.getElementById('svc_customerAddress')?.value?.trim(),
      price,
      advance: document.getElementById('svc_advance')?.value || '0',
      serviceDate,
      status: document.getElementById('svc_status')?.value || 'Received',
      serviceDetails
    };

    try {
      const response = await fetch(`${this.API_URL}/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serviceData)
      });
      if (response.ok) {
        const saved = await response.json();
        this.serviceRecords.unshift(saved);
        alert('✅ Service record saved successfully!');
        this.renderPage('admin-services');
      } else {
        alert('❌ Failed to save service record.');
      }
    } catch (error) {
      console.error('Error saving service:', error);
      alert('❌ Error saving service record.');
    }
  }

  async deleteServiceRecord(serviceId) {
    if (!confirm('Delete this service record?')) return;
    try {
      const response = await fetch(`${this.API_URL}/services/${serviceId}`, { method: 'DELETE' });
      if (response.ok) {
        this.serviceRecords = this.serviceRecords.filter(s => s.serviceId !== serviceId);
        this.renderPage('admin-services');
        alert('✅ Service record deleted.');
      }
    } catch (error) {
      console.error('Error deleting service:', error);
    }
  }

  showServiceBill(serviceId) {
    const svc = this.serviceRecords.find(s => s.serviceId === serviceId);
    if (!svc) return;

    const price = Number(svc.price) || 0;
    const advance = Number(svc.advance) || 0;
    const balance = price - advance;

    const billHTML = `
      <div id="serviceBillModal" style="position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:12px;max-width:520px;width:100%;max-height:90vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
          <div id="serviceBillContent" style="padding:32px;">
            <!-- Header -->
            <div style="text-align:center;border-bottom:2px solid #dc2626;padding-bottom:16px;margin-bottom:20px;">
              <div style="font-size:22px;font-weight:800;color:#dc2626;letter-spacing:1px;">MANJULA MOBILE WORLD</div>
              <div style="font-size:12px;color:#6b7280;margin-top:4px;">📞 +91 82484 54841 &nbsp;|&nbsp; ✉️ manjulamobiles125@gmail.com</div>
              <div style="font-size:13px;font-weight:700;color:#374151;margin-top:6px;">SERVICE RECEIPT</div>
            </div>

            <div style="display:flex;justify-content:space-between;margin-bottom:20px;">
              <div style="font-size:13px;color:#6b7280;">Date: <strong style="color:#111;">${svc.serviceDate}</strong></div>
              <div style="font-size:12px;background:${svc.status === 'Delivered' || svc.status === 'Completed' ? '#dcfce7' : '#fef3c7'};color:${svc.status === 'Delivered' || svc.status === 'Completed' ? '#16a34a' : '#d97706'};padding:3px 10px;border-radius:20px;font-weight:700;">${svc.status}</div>
            </div>

            <!-- Customer -->
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:14px;margin-bottom:20px;">
              <div style="font-size:12px;font-weight:700;color:#dc2626;margin-bottom:8px;text-transform:uppercase;">Customer Details</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
                <div style="font-size:13px;"><span style="color:#6b7280;">Name:</span> <strong>${svc.customerName}</strong></div>
                <div style="font-size:13px;"><span style="color:#6b7280;">Phone:</span> <strong>${svc.phoneNumber}</strong></div>
                <div style="font-size:13px;grid-column:1/-1;"><span style="color:#6b7280;">Address:</span> <strong>${svc.customerAddress || '—'}</strong></div>
              </div>
            </div>

            <!-- Service details -->
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:14px;margin-bottom:20px;">
              <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:8px;text-transform:uppercase;">Service Details</div>
              <div style="font-size:13px;color:#374151;line-height:1.6;">${svc.serviceDetails}</div>
            </div>

            <!-- Payment summary -->
            <div style="border-top:2px solid #dc2626;padding-top:12px;margin-bottom:20px;">
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;">
                <span style="color:#6b7280;">Service Price</span>
                <span>₹${price.toLocaleString()}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:6px;color:#16a34a;">
                <span>Advance Paid</span>
                <span>- ₹${advance.toLocaleString()}</span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;color:${balance > 0 ? '#dc2626' : '#16a34a'};border-top:1px dashed #fecaca;padding-top:8px;margin-top:4px;">
                <span>${balance > 0 ? 'Balance Due' : 'Fully Paid ✅'}</span>
                <span>₹${balance.toLocaleString()}</span>
              </div>
            </div>

            <div style="text-align:center;border-top:1px solid #e5e7eb;padding-top:14px;font-size:11px;color:#9ca3af;">
              Thank you for choosing Manjula Mobile World! 🙏<br>
              Please keep this receipt for reference.
            </div>
          </div>

          <div style="display:flex;gap:12px;padding:16px 32px 24px;border-top:1px solid #e5e7eb;">
            <button onclick="app.printServiceBill()" style="flex:1;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:12px;font-size:14px;font-weight:700;cursor:pointer;">🖨️ Print / Save PDF</button>
            <button onclick="app.closeServiceBillModal()" style="flex:1;background:#f1f5f9;color:#374151;border:none;border-radius:8px;padding:12px;font-size:14px;font-weight:600;cursor:pointer;">✕ Close</button>
          </div>
        </div>
      </div>
    `;

    const existing = document.getElementById('serviceBillModal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', billHTML);
  }

  closeBillModal() {
    const m = document.getElementById('billModal');
    if (m) m.remove();
  }

  closeServiceBillModal() {
    const m = document.getElementById('serviceBillModal');
    if (m) m.remove();
  }

  printServiceBill() {
    const content = document.getElementById('serviceBillContent');
    if (!content) return;
    const printWindow = window.open('', '_blank', 'width=600,height=800');
    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Service Receipt - Manjula Mobile World</title><style>body{font-family:Arial,sans-serif;margin:0;padding:20px;color:#111;}@media print{button{display:none!important;}}.print-btn{display:block;margin:20px auto;padding:10px 28px;background:#000;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;font-family:monospace;}</style></head><body>${content.innerHTML}<br><button class="print-btn" onclick="window.print()">🖨️ PRINT</button></body></html>`);
    printWindow.document.close();
    setTimeout(() => { try { printWindow.focus(); } catch (e) { } }, 200);
  }

  // ── Helper: parse service/sale date to a Date object ──────────────────
  _parseDate(str) {
    if (!str) return null;
    if (str.includes('-')) return new Date(str);
    const p = str.split('/');
    if (p.length === 3) return new Date(`${p[2]}-${p[1]}-${p[0]}`);
    return null;
  }

  renderDailyServices() {
    const records = this.serviceRecords || [];

    // Group by date string (YYYY-MM-DD)
    const groups = {};
    records.forEach(svc => {
      const d = this._parseDate(svc.serviceDate);
      const key = d && !isNaN(d) ? d.toISOString().split('T')[0] : 'Unknown';
      if (!groups[key]) groups[key] = [];
      groups[key].push(svc);
    });

    const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    const fmtDate = key => {
      if (key === 'Unknown') return 'Unknown Date';
      const d = new Date(key);
      return d.toLocaleDateString('en-IN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    };

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin-services" style="margin-bottom: 20px;">&#8592; Services</button>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:28px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:700; margin-bottom:4px;">📅 Daily Service Records</h1>
              <p style="color:#94a3b8;">Services grouped by day — ${records.length} total records</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button onclick="app.renderPage('admin-services-monthly')" style="padding:12px 20px; background:#1d4ed8; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📆 Monthly View</button>
              <button onclick="app.renderPage('admin-services')" style="padding:12px 20px; background:#374151; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">← All Records</button>
            </div>
          </div>

          ${sortedKeys.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">📅</div><p>No service records yet.</p>
            </div>
          ` : sortedKeys.map(key => {
      const dayRecords = groups[key];
      const totalPrice = dayRecords.reduce((s, r) => s + (Number(r.price) || 0), 0);
      const totalAdvance = dayRecords.reduce((s, r) => s + (Number(r.advance) || 0), 0);
      const totalBalance = totalPrice - totalAdvance;
      return `
              <div style="background:rgba(255,255,255,0.97); border-radius:14px; margin-bottom:24px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.12);">
                <!-- Day header -->
                <div style="background:linear-gradient(135deg,#0891b2,#0e7490); padding:14px 24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                  <div style="font-size:16px; font-weight:800; color:#fff;">📅 ${fmtDate(key)}</div>
                  <div style="display:flex; gap:20px; flex-wrap:wrap;">
                    <div style="text-align:center;"><div style="font-size:18px; font-weight:800; color:#fff;">${dayRecords.length}</div><div style="font-size:11px; color:#cffafe;">Jobs</div></div>
                    <div style="text-align:center;"><div style="font-size:18px; font-weight:800; color:#fff;">₹${totalPrice.toLocaleString()}</div><div style="font-size:11px; color:#cffafe;">Total</div></div>
                    <div style="text-align:center;"><div style="font-size:18px; font-weight:800; color:#a7f3d0;">₹${totalAdvance.toLocaleString()}</div><div style="font-size:11px; color:#cffafe;">Advance</div></div>
                    <div style="text-align:center;"><div style="font-size:18px; font-weight:800; color:${totalBalance > 0 ? '#fde68a' : '#a7f3d0'};">₹${totalBalance.toLocaleString()}</div><div style="font-size:11px; color:#cffafe;">Balance</div></div>
                  </div>
                </div>
                <!-- Table -->
                <div style="overflow-x:auto;">
                  <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                      <tr style="background:#ecfeff; border-bottom:2px solid #a5f3fc;">
                        <th style="padding:9px 14px; text-align:left; color:#374151;">#</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Customer</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Phone</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Service Details</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Status</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Price</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Advance</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Balance</th>
                        <th style="padding:9px 14px; text-align:center; color:#374151;">Bill</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${dayRecords.map((svc, i) => {
        const p = Number(svc.price) || 0, a = Number(svc.advance) || 0, b = p - a;
        return `
                          <tr style="border-bottom:1px solid #ecfeff; ${i % 2 === 1 ? 'background:#f0fdff;' : ''}">
                            <td style="padding:9px 14px; color:#9ca3af;">${i + 1}</td>
                            <td style="padding:9px 14px; font-weight:600; color:#111;">${svc.customerName}</td>
                            <td style="padding:9px 14px; color:#0891b2;">${svc.phoneNumber}</td>
                            <td style="padding:9px 14px; color:#374151; max-width:200px;">${svc.serviceDetails}</td>
                            <td style="padding:9px 14px;"><span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:20px; background:#f0fdf4; color:#16a34a;">${svc.status || 'Received'}</span></td>
                            <td style="padding:9px 14px; text-align:right;">${p ? '₹' + p.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:right; color:#16a34a;">${a ? '₹' + a.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:right; font-weight:700; color:${b > 0 ? '#dc2626' : '#16a34a'};">${p ? '₹' + b.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:center;"><button onclick="app.showServiceBill('${svc.serviceId}')" style="background:#dbeafe; border:none; border-radius:6px; padding:4px 10px; cursor:pointer; color:#1d4ed8; font-size:13px;">🧾</button></td>
                          </tr>`;
      }).join('')}
                    </tbody>
                    <tfoot>
                      <tr style="background:#ecfeff; border-top:2px solid #a5f3fc;">
                        <td colspan="5" style="padding:9px 14px; font-weight:700; color:#374151;">Day Total</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:700;">₹${totalPrice.toLocaleString()}</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:700; color:#16a34a;">₹${totalAdvance.toLocaleString()}</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:800; color:${totalBalance > 0 ? '#dc2626' : '#16a34a'};">₹${totalBalance.toLocaleString()}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>`;
    }).join('')}
        </div>
      </div>`;
  }

  renderMonthlyServices() {
    const records = this.serviceRecords || [];

    // Group by YYYY-MM
    const groups = {};
    records.forEach(svc => {
      const d = this._parseDate(svc.serviceDate);
      const key = d && !isNaN(d)
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        : 'Unknown';
      if (!groups[key]) groups[key] = [];
      groups[key].push(svc);
    });

    const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));
    const monthLabel = key => {
      if (key === 'Unknown') return 'Unknown Date';
      const [y, m] = key.split('-');
      return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    };

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin-services" style="margin-bottom: 20px;">&#8592; Services</button>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:28px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:700; margin-bottom:4px;">📆 Monthly Service Records</h1>
              <p style="color:#94a3b8;">Services grouped by month — ${records.length} total records</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button onclick="app.renderPage('admin-services-daily')" style="padding:12px 20px; background:#0891b2; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📅 Daily View</button>
              <button onclick="app.renderPage('admin-services')" style="padding:12px 20px; background:#374151; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">← All Records</button>
            </div>
          </div>

          ${sortedKeys.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">📆</div><p>No service records yet.</p>
            </div>
          ` : sortedKeys.map(key => {
      const monthRecords = groups[key];
      const totalPrice = monthRecords.reduce((s, r) => s + (Number(r.price) || 0), 0);
      const totalAdvance = monthRecords.reduce((s, r) => s + (Number(r.advance) || 0), 0);
      const totalBalance = totalPrice - totalAdvance;
      return `
              <div style="background:rgba(255,255,255,0.97); border-radius:14px; margin-bottom:28px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.12);">
                <!-- Month header -->
                <div style="background:linear-gradient(135deg,#1d4ed8,#1e40af); padding:16px 24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                  <div style="font-size:18px; font-weight:800; color:#fff;">📆 ${monthLabel(key)}</div>
                  <div style="display:flex; gap:20px; flex-wrap:wrap;">
                    <div style="text-align:center;"><div style="font-size:20px; font-weight:800; color:#fff;">${monthRecords.length}</div><div style="font-size:11px; color:#bfdbfe;">Jobs</div></div>
                    <div style="text-align:center;"><div style="font-size:20px; font-weight:800; color:#fff;">₹${totalPrice.toLocaleString()}</div><div style="font-size:11px; color:#bfdbfe;">Total Revenue</div></div>
                    <div style="text-align:center;"><div style="font-size:20px; font-weight:800; color:#a7f3d0;">₹${totalAdvance.toLocaleString()}</div><div style="font-size:11px; color:#bfdbfe;">Advance Collected</div></div>
                    <div style="text-align:center;"><div style="font-size:20px; font-weight:800; color:${totalBalance > 0 ? '#fde68a' : '#a7f3d0'};">₹${totalBalance.toLocaleString()}</div><div style="font-size:11px; color:#bfdbfe;">Balance Pending</div></div>
                  </div>
                </div>
                <!-- Table -->
                <div style="overflow-x:auto;">
                  <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                      <tr style="background:#eff6ff; border-bottom:2px solid #bfdbfe;">
                        <th style="padding:9px 14px; text-align:left; color:#374151;">#</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Customer</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Phone</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Service Details</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Date</th>
                        <th style="padding:9px 14px; text-align:left; color:#374151;">Status</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Price</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Advance</th>
                        <th style="padding:9px 14px; text-align:right; color:#374151;">Balance</th>
                        <th style="padding:9px 14px; text-align:center; color:#374151;">Bill</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${monthRecords.map((svc, i) => {
        const p = Number(svc.price) || 0, a = Number(svc.advance) || 0, b = p - a;
        return `
                          <tr style="border-bottom:1px solid #eff6ff; ${i % 2 === 1 ? 'background:#f8faff;' : ''}">
                            <td style="padding:9px 14px; color:#9ca3af;">${i + 1}</td>
                            <td style="padding:9px 14px; font-weight:600; color:#111;">${svc.customerName}</td>
                            <td style="padding:9px 14px; color:#1d4ed8;">${svc.phoneNumber}</td>
                            <td style="padding:9px 14px; color:#374151; max-width:200px;">${svc.serviceDetails}</td>
                            <td style="padding:9px 14px; color:#6b7280;">${svc.serviceDate}</td>
                            <td style="padding:9px 14px;"><span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:20px; background:#f0fdf4; color:#16a34a;">${svc.status || 'Received'}</span></td>
                            <td style="padding:9px 14px; text-align:right;">${p ? '₹' + p.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:right; color:#16a34a;">${a ? '₹' + a.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:right; font-weight:700; color:${b > 0 ? '#dc2626' : '#16a34a'};">${p ? '₹' + b.toLocaleString() : '—'}</td>
                            <td style="padding:9px 14px; text-align:center;"><button onclick="app.showServiceBill('${svc.serviceId}')" style="background:#dbeafe; border:none; border-radius:6px; padding:4px 10px; cursor:pointer; color:#1d4ed8; font-size:13px;">🧾</button></td>
                          </tr>`;
      }).join('')}
                    </tbody>
                    <tfoot>
                      <tr style="background:#eff6ff; border-top:2px solid #bfdbfe;">
                        <td colspan="6" style="padding:9px 14px; font-weight:700; color:#374151;">Month Total</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:700;">₹${totalPrice.toLocaleString()}</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:700; color:#16a34a;">₹${totalAdvance.toLocaleString()}</td>
                        <td style="padding:9px 14px; text-align:right; font-weight:800; color:${totalBalance > 0 ? '#dc2626' : '#16a34a'};">₹${totalBalance.toLocaleString()}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>`;
    }).join('')}
        </div>
      </div>`;
  }

  renderMonthlySales() {
    // Group sales by year-month
    const groups = {};
    this.salesRecords.forEach(sale => {
      // purchaseDate can be "YYYY-MM-DD" or "DD/MM/YYYY"
      let dateObj = null;
      if (sale.purchaseDate) {
        if (sale.purchaseDate.includes('-')) {
          dateObj = new Date(sale.purchaseDate);
        } else {
          // DD/MM/YYYY
          const parts = sale.purchaseDate.split('/');
          if (parts.length === 3) dateObj = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
        }
      }
      const key = dateObj && !isNaN(dateObj)
        ? `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}`
        : 'Unknown';
      if (!groups[key]) groups[key] = [];
      groups[key].push(sale);
    });

    // Sort months descending
    const sortedKeys = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    const monthLabel = (key) => {
      if (key === 'Unknown') return 'Unknown Date';
      const [y, m] = key.split('-');
      return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
    };

    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin-sales" style="margin-bottom: 20px;">&#8592; Sales Records</button>
          <!-- Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:28px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:700; margin-bottom:4px;">📅 Monthly Sales</h1>
              <p style="color:#94a3b8;">Sales grouped by month — ${this.salesRecords.length} total records</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
              <button class="btn btn-primary" onclick="app.toggleSalesForm(); app.renderPage('admin-sales')" style="padding:12px 24px;">+ Add Sale</button>
              <button onclick="app.renderPage('admin-sales')" style="padding:12px 24px; background:#374151; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">← All Records</button>
            </div>
          </div>

          ${sortedKeys.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">📅</div>
              <p>No sales records yet.</p>
            </div>
          ` : sortedKeys.map(key => {
      const sales = groups[key];
      const totalRevenue = sales.reduce((sum, s) => sum + (Number(s.saleAmount) || 0), 0);
      const totalDiscount = sales.reduce((sum, s) => sum + (Number(s.discount) || 0), 0);
      const netRevenue = totalRevenue - totalDiscount;

      return `
              <div style="background:rgba(255,255,255,0.97); border-radius:14px; margin-bottom:28px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.12);">
                <!-- Month header -->
                <div style="background:linear-gradient(135deg,#dc2626,#b91c1c); padding:16px 24px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                  <div style="font-size:18px; font-weight:800; color:#fff;">📅 ${monthLabel(key)}</div>
                  <div style="display:flex; gap:20px; flex-wrap:wrap;">
                    <div style="text-align:center;">
                      <div style="font-size:20px; font-weight:800; color:#fff;">${sales.length}</div>
                      <div style="font-size:11px; color:#fecaca;">Sales</div>
                    </div>
                    <div style="text-align:center;">
                      <div style="font-size:20px; font-weight:800; color:#fff;">₹${netRevenue.toLocaleString()}</div>
                      <div style="font-size:11px; color:#fecaca;">Net Revenue</div>
                    </div>
                    ${totalDiscount > 0 ? `
                    <div style="text-align:center;">
                      <div style="font-size:20px; font-weight:800; color:#fde68a;">₹${totalDiscount.toLocaleString()}</div>
                      <div style="font-size:11px; color:#fecaca;">Discounts</div>
                    </div>` : ''}
                  </div>
                </div>

                <!-- Sales table -->
                <div style="overflow-x:auto;">
                  <table style="width:100%; border-collapse:collapse; font-size:13px;">
                    <thead>
                      <tr style="background:#fef2f2; border-bottom:2px solid #fecaca;">
                        <th style="padding:10px 16px; text-align:left; color:#374151; font-weight:700;">#</th>
                        <th style="padding:10px 16px; text-align:left; color:#374151; font-weight:700;">Customer</th>
                        <th style="padding:10px 16px; text-align:left; color:#374151; font-weight:700;">Phone</th>
                        <th style="padding:10px 16px; text-align:left; color:#374151; font-weight:700;">Product</th>
                        <th style="padding:10px 16px; text-align:left; color:#374151; font-weight:700;">Date</th>
                        <th style="padding:10px 16px; text-align:right; color:#374151; font-weight:700;">Amount</th>
                        <th style="padding:10px 16px; text-align:right; color:#374151; font-weight:700;">Discount</th>
                        <th style="padding:10px 16px; text-align:right; color:#374151; font-weight:700;">Net</th>
                        <th style="padding:10px 16px; text-align:center; color:#374151; font-weight:700;">Bill</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${sales.map((sale, idx) => {
        const amt = Number(sale.saleAmount) || 0;
        const disc = Number(sale.discount) || 0;
        const net = amt - disc;
        return `
                          <tr style="border-bottom:1px solid #fef2f2; ${idx % 2 === 1 ? 'background:#fffbfb;' : ''}">
                            <td style="padding:10px 16px; color:#9ca3af;">${idx + 1}</td>
                            <td style="padding:10px 16px; font-weight:600; color:#111;">${sale.customerName}</td>
                            <td style="padding:10px 16px; color:#dc2626;">${sale.phoneNumber}</td>
                            <td style="padding:10px 16px; color:#374151;">${sale.productName}</td>
                            <td style="padding:10px 16px; color:#6b7280;">${sale.purchaseDate}</td>
                            <td style="padding:10px 16px; text-align:right; color:#374151;">${amt ? '₹' + amt.toLocaleString() : '—'}</td>
                            <td style="padding:10px 16px; text-align:right; color:#16a34a;">${disc ? '₹' + disc.toLocaleString() : '—'}</td>
                            <td style="padding:10px 16px; text-align:right; font-weight:700; color:#dc2626;">${amt ? '₹' + net.toLocaleString() : '—'}</td>
                            <td style="padding:10px 16px; text-align:center;">
                              <div style="display:flex;gap:6px;justify-content:center;">
                                <button onclick="app.showEditSaleModal('${sale.saleId}')" style="background:#16a34a; border:none; border-radius:8px; padding:6px 12px; cursor:pointer; color:#fff; font-size:13px; font-weight:700;" title="Edit">✏️ Edit</button>
                                <button onclick="app.printBill('${sale.saleId}')" style="background:#1d4ed8; border:none; border-radius:8px; padding:6px 12px; cursor:pointer; color:#fff; font-size:13px; font-weight:700;" title="Print Receipt">🧾 Print</button>
                                <button onclick="app.shareSaleWhatsApp('${sale.saleId}')" style="background:#25d366; border:none; border-radius:8px; padding:6px 12px; cursor:pointer; color:#fff; font-size:13px; font-weight:700;" title="WhatsApp">💬</button>
                              </div>
                            </td>
                          </tr>
                        `;
      }).join('')}
                    </tbody>
                    <!-- Month total row -->
                    <tfoot>
                      <tr style="background:#fef2f2; border-top:2px solid #fecaca;">
                        <td colspan="5" style="padding:10px 16px; font-weight:700; color:#374151;">Month Total</td>
                        <td style="padding:10px 16px; text-align:right; font-weight:700; color:#374151;">₹${totalRevenue.toLocaleString()}</td>
                        <td style="padding:10px 16px; text-align:right; font-weight:700; color:#16a34a;">₹${totalDiscount.toLocaleString()}</td>
                        <td style="padding:10px 16px; text-align:right; font-weight:800; color:#dc2626; font-size:14px;">₹${netRevenue.toLocaleString()}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }

  toggleSalesForm() {
    const form = document.getElementById('salesForm');
    if (!form) return;
    const isHidden = form.style.display === 'none';
    form.style.display = isHidden ? 'block' : 'none';
    if (isHidden) {
      // Seed one empty product row when opening
      const container = document.getElementById('sale_items_container');
      if (container && container.children.length === 0) {
        this.addSaleProductRow();
      }
      this.updateBillPreview();
      // Reset photos
      this._salePhotos = [];
      const preview = document.getElementById('sale_photos_preview');
      if (preview) preview.innerHTML = '';
    }
  }

  _initSaleSignaturePad() {
    const canvas = document.getElementById('sale_signature_canvas');
    if (!canvas || canvas._sigInited) return;
    canvas._sigInited = true;
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let lastX = 0, lastY = 0;

    const getPos = (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return [(clientX - rect.left) * scaleX, (clientY - rect.top) * scaleY];
    };

    canvas.addEventListener('mousedown', (e) => { drawing = true;[lastX, lastY] = getPos(e); });
    canvas.addEventListener('mousemove', (e) => { if (!drawing) return; const [x, y] = getPos(e); ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();[lastX, lastY] = [x, y]; });
    canvas.addEventListener('mouseup', () => { drawing = false; });
    canvas.addEventListener('mouseleave', () => { drawing = false; });
    canvas.addEventListener('touchstart', (e) => { e.preventDefault(); drawing = true;[lastX, lastY] = getPos(e); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); if (!drawing) return; const [x, y] = getPos(e); ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();[lastX, lastY] = [x, y]; }, { passive: false });
    canvas.addEventListener('touchend', () => { drawing = false; });
  }

  clearSaleSignature() {
    const canvas = document.getElementById('sale_signature_canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  onSalePhotoUpload(event) {
    const files = Array.from(event.target.files || []);
    if (!this._salePhotos) this._salePhotos = [];
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (e) => {
        this._salePhotos.push(e.target.result);
        this._renderSalePhotosPreview();
      };
      reader.readAsDataURL(file);
    });
    event.target.value = '';
  }

  openSaleCamera() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = (e) => this.onSalePhotoUpload(e);
    input.click();
  }

  _renderSalePhotosPreview() {
    const preview = document.getElementById('sale_photos_preview');
    if (!preview) return;
    preview.innerHTML = (this._salePhotos || []).map((src, i) => `
      <div style="position:relative; display:inline-block;">
        <img src="${src}" style="width:72px; height:72px; object-fit:cover; border-radius:8px; border:2px solid #93c5fd;">
        <button type="button" onclick="app._removeSalePhoto(${i})"
          style="position:absolute; top:-6px; right:-6px; background:#dc2626; color:#fff; border:none; border-radius:50%; width:18px; height:18px; font-size:11px; cursor:pointer; line-height:1; padding:0;">×</button>
      </div>
    `).join('');
  }

  _removeSalePhoto(index) {
    if (this._salePhotos) this._salePhotos.splice(index, 1);
    this._renderSalePhotosPreview();
  }

  onSaleBarcodeInput(value) {
    // If a hardware scanner fires Enter automatically, the keydown handler catches it.
    // This is a no-op hook for future live suggestions if needed.
  }

  addSaleItemByBarcode(code) {
    const query = (code || '').trim().toLowerCase();
    if (!query) return;

    const allItems = this._getFullProductCatalogEntries({ includeProducts: true }).map(p => ({
      name: p.name,
      category: p.category || p.source || 'Product',
      price: Number(p.cPrice) || 0,
      barcode: p.barcode || '',
      barcodeLower: (p.barcode || '').toLowerCase()
    }));

    // Exact barcode match first, then name contains
    let match = allItems.find(i => i.barcodeLower === query);
    if (!match) match = allItems.find(i => i.name?.toLowerCase().includes(query));

    if (match) {
      // Add a new product row pre-filled
      this.addSaleProductRow();
      const container = document.getElementById('sale_items_container');
      if (!container) return;
      const lastRow = container.lastElementChild;
      if (!lastRow) return;
      const nameInput = lastRow.querySelector('.sp_name');
      const barcodeInput = lastRow.querySelector('.sp_barcode');
      const catInput = lastRow.querySelector('.sp_cat');
      const amountInput = lastRow.querySelector('.sp_amount');
      if (nameInput) nameInput.value = match.name;
      if (barcodeInput) barcodeInput.value = match.barcode || '';
      if (catInput) catInput.value = match.category;
      if (amountInput) amountInput.value = match.price || '';
      this.updateBillPreview();

      // Flash feedback and clear scan input
      const scanInput = document.getElementById('sale_barcode_scan');
      if (scanInput) {
        scanInput.value = '';
        scanInput.style.background = '#d1fae5';
        setTimeout(() => { scanInput.style.background = '#fff'; scanInput.focus(); }, 600);
      }
    } else {
      // Not found — show red flash and keep text so user can edit
      const scanInput = document.getElementById('sale_barcode_scan');
      if (scanInput) {
        scanInput.style.background = '#fee2e2';
        setTimeout(() => { scanInput.style.background = '#fff'; }, 800);
      }
      this.showNotification(`⚠️ Item not found: "${code}"`);
    }
  }

  openSaleBarcodeCamera() {
    // Reuse the existing mobile camera scanner if available
    if (typeof this.openMobileCameraBarcodeScanner === 'function') {
      this.openMobileCameraBarcodeScanner('sale-barcode');
    } else {
      // Fallback: file input with camera capture
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.capture = 'environment';
      input.onchange = () => this.showNotification('📷 Camera scan requires the barcode scanner module.');
      input.click();
    }
  }

  // Scan a barcode directly into a specific tracking form field
  _scanToTrackingField(fieldId) {
    this._pendingScanFieldId = fieldId;
    this.openMobileCameraBarcodeScanner('tracking-field-scan');
  }

  // Generate a unique row ID
  _saleRowId() {
    return 'row_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  }

  addSaleProductRow() {
    const container = document.getElementById('sale_items_container');
    if (!container) return;
    const rowId = this._saleRowId();
    const rowHtml = `
      <div id="${rowId}" style="display:grid; grid-template-columns:2fr 1.1fr 1fr 0.7fr 0.9fr 0.9fr 32px; gap:6px; margin-bottom:6px; align-items:start;">
        <div style="position:relative;">
          <input class="input sp_name" data-row="${rowId}" placeholder="Type to search products..."
            style="width:100%; font-size:13px; color:#111; background:#fff; border:1px solid #d1d5db;"
            autocomplete="off"
            oninput="app.showRowProductSuggestions(this, '${rowId}')"
            onblur="setTimeout(()=>{ const d=document.getElementById('dd_${rowId}'); if(d) d.style.display='none'; }, 150)">
          <div id="dd_${rowId}" style="display:none; position:absolute; top:100%; left:0; right:0; background:#fff; border:2px solid #dc2626; border-radius:8px; max-height:180px; overflow-y:auto; z-index:9999; box-shadow:0 4px 12px rgba(0,0,0,0.15);"></div>
        </div>
        <input class="input sp_barcode" data-row="${rowId}" placeholder="Barcode"
          style="width:100%; font-size:12px; font-family:monospace; font-weight:700; background:#f0fdf4; color:#15803d; border:1px solid #86efac;">
        <input class="input sp_cat" data-row="${rowId}" placeholder="Category" readonly
          style="width:100%; font-size:13px; background:#f9fafb; color:#6b7280; border:1px solid #e5e7eb;">
        <input class="input sp_qty" data-row="${rowId}" type="number" placeholder="1" min="1" value="1"
          style="width:100%; font-size:13px; color:#111; border:1px solid #d1d5db;"
          oninput="app.updateBillPreview()">
        <input class="input sp_amount" data-row="${rowId}" type="number" placeholder="Amount" min="0"
          style="width:100%; font-size:13px; color:#111; border:1px solid #d1d5db;"
          oninput="app.updateBillPreview()">
        <input class="input sp_discount" data-row="${rowId}" type="number" placeholder="0" min="0" value="0"
          style="width:100%; font-size:13px; color:#111; border:1px solid #d1d5db;"
          oninput="app.updateBillPreview()">
        <button type="button" onclick="app.removeSaleProductRow('${rowId}')"
          style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5; border-radius:6px; width:28px; height:34px; font-size:16px; cursor:pointer; display:flex; align-items:center; justify-content:center; padding:0; flex-shrink:0;">
          ×
        </button>
      </div>`;
    container.insertAdjacentHTML('beforeend', rowHtml);
    // Focus the name input of the new row
    const newRow = document.getElementById(rowId);
    if (newRow) newRow.querySelector('.sp_name')?.focus();
    this.updateBillPreview();
  }

  removeSaleProductRow(rowId) {
    const row = document.getElementById(rowId);
    if (!row) return;
    // Always keep at least 1 row
    const container = document.getElementById('sale_items_container');
    if (container && container.children.length <= 1) {
      alert('You need at least one product.');
      return;
    }
    row.remove();
    this.updateBillPreview();
  }

  showRowProductSuggestions(input, rowId) {
    const query = (input.value || '').trim().toLowerCase();
    const dropdown = document.getElementById(`dd_${rowId}`);
    if (!dropdown) return;

    const rowEl = document.getElementById(rowId);
    const barcodeInput = rowEl?.querySelector('.sp_barcode');

    if (!query) { dropdown.style.display = 'none'; return; }

    // Exact name match auto-fills barcode (from Full Product catalog)
    const exact = this._findExactFullProductByName(input.value, { includeProducts: true });
    if (exact && exact.barcode && barcodeInput && (!barcodeInput.value.trim() || barcodeInput.dataset.autoFromFullProduct === '1')) {
      barcodeInput.value = exact.barcode;
      barcodeInput.dataset.autoFromFullProduct = '1';
    }

    const matches = this._findFullProductMatches(query, { includeProducts: true, limit: 10 });
    if (matches.length === 0) { dropdown.style.display = 'none'; return; }

    dropdown.innerHTML = matches.map(p => `
      <div onmousedown="app.selectRowProduct('${this._escapeJsAttr(rowId)}', '${this._escapeJsAttr(p.name)}', '${this._escapeJsAttr(p.barcode)}', '${this._escapeJsAttr(p.category || p.source || '')}', ${Number(p.cPrice) || 0})"
        style="padding:10px 14px; cursor:pointer; border-bottom:1px solid #f3f4f6; font-size:13px; display:flex; justify-content:space-between; align-items:center; gap:8px;"
        onmouseover="this.style.background='#fef2f2'" onmouseout="this.style.background='#fff'">
        <span style="font-weight:600; color:#111;">${this.escapeHtml(p.name || '—')}</span>
        <span style="display:flex; align-items:center; gap:6px; white-space:nowrap;">
          ${p.barcode ? `<span style="background:#dcfce7; color:#15803d; font-family:monospace; font-weight:700; font-size:11px; padding:1px 6px; border-radius:4px;">${this.escapeHtml(p.barcode)}</span>` : ''}
          <span style="color:#16a34a; font-weight:700; font-size:12px;">${p.cPrice ? '₹' + Number(p.cPrice).toLocaleString('en-IN') : ''}</span>
        </span>
      </div>
    `).join('');
    dropdown.style.display = 'block';
  }

  selectRowProduct(rowId, name, barcode, category, price) {
    const row = document.getElementById(rowId);
    if (!row) return;
    const nameInput = row.querySelector('.sp_name');
    const barcodeInput = row.querySelector('.sp_barcode');
    const catInput = row.querySelector('.sp_cat');
    const amountInput = row.querySelector('.sp_amount');
    const dropdown = document.getElementById(`dd_${rowId}`);

    if (nameInput) nameInput.value = name;
    if (barcodeInput && barcode) {
      barcodeInput.value = barcode;
      barcodeInput.dataset.autoFromFullProduct = '1';
    }
    if (catInput) catInput.value = category;
    if (amountInput && price) amountInput.value = price;
    if (dropdown) dropdown.style.display = 'none';

    this.updateBillPreview();
  }

  async saveSaleRecord() {
    const customerName = document.getElementById('sale_customerName')?.value?.trim();
    const phoneNumber = document.getElementById('sale_phoneNumber')?.value?.trim();
    const purchaseDate = document.getElementById('sale_purchaseDate')?.value;

    if (!customerName || !phoneNumber || !purchaseDate) {
      alert('Please fill in Customer Name, Phone Number and Purchase Date.');
      return;
    }

    // Collect all product rows
    const container = document.getElementById('sale_items_container');
    const rows = container ? Array.from(container.children) : [];
    const items = rows.map(row => ({
      name: (row.querySelector('.sp_name')?.value || '').trim(),
      barcode: (row.querySelector('.sp_barcode')?.value || '').trim(),
      category: (row.querySelector('.sp_cat')?.value || '').trim(),
      quantity: Number(row.querySelector('.sp_qty')?.value) || 1,
      amount: Number(row.querySelector('.sp_amount')?.value) || 0,
      discount: Number(row.querySelector('.sp_discount')?.value) || 0
    })).filter(i => i.name);

    if (items.length === 0) {
      alert('Please add at least one product.');
      return;
    }

    // Build combined fields for backward-compat storage
    const productName = items.map(i => i.quantity > 1 ? `${i.name} (x${i.quantity})` : i.name).join(', ');
    const totalAmount = items.reduce((s, i) => s + (i.amount * i.quantity), 0);
    const totalDiscount = items.reduce((s, i) => s + (i.discount * i.quantity), 0);

    const saleData = {
      customerName,
      phoneNumber,
      customerAddress: document.getElementById('sale_customerAddress')?.value?.trim(),
      productName,
      productItems: items,         // full multi-item array
      saleAmount: totalAmount || null,
      discount: totalDiscount || null,
      purchaseDate,
      warrantyPeriod: document.getElementById('sale_warrantyPeriod')?.value,
      notes: document.getElementById('sale_notes')?.value?.trim(),
      imsi: null,
      imei: document.getElementById('sale_imei')?.value?.trim() || null,
      proofPhotos: this._salePhotos && this._salePhotos.length > 0 ? this._salePhotos : null,
      signature: (() => {
        const canvas = document.getElementById('sale_signature_canvas');
        if (!canvas) return null;
        // Check if anything was drawn (not all transparent)
        const ctx = canvas.getContext('2d');
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const hasContent = data.some((v, i) => i % 4 === 3 && v > 0);
        return hasContent ? canvas.toDataURL('image/png') : null;
      })()
    };

    try {
      const response = await fetch(`${this.API_URL}/sales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(saleData)
      });
      if (response.ok) {
        const saved = await response.json();
        this.salesRecords.unshift(saved);
        alert('✅ Sale record saved successfully!');
        this.renderPage('admin-sales');
      } else {
        alert('❌ Failed to save sale record.');
      }
    } catch (error) {
      console.error('Error saving sale:', error);
      alert('❌ Error saving sale record.');
    }
  }

  updateBillPreview() {
    const container = document.getElementById('sale_items_container');
    let total = 0;
    if (container) {
      Array.from(container.children).forEach(row => {
        const qty = Number(row.querySelector('.sp_qty')?.value) || 1;
        const amount = Number(row.querySelector('.sp_amount')?.value) || 0;
        const discount = Number(row.querySelector('.sp_discount')?.value) || 0;
        total += Math.max(0, (amount - discount) * qty);
      });
    }
    const el = document.getElementById('bill_preview_total');
    if (el) el.textContent = `₹${total.toLocaleString('en-IN')}`;
  }

  showEditSaleModal(saleId) {
    const sale = this.salesRecords.find(s => s.saleId === saleId);
    if (!sale) return;

    const existing = document.getElementById('editSaleModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="editSaleModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:14px;padding:28px;max-width:520px;width:100%;max-height:90vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
          <h3 style="font-size:18px;font-weight:800;color:#111;margin-bottom:20px;">✏️ Edit Sale Record</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Customer Name *</label>
              <input id="es_customerName" class="input" value="${sale.customerName || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Phone Number *</label>
              <input id="es_phoneNumber" class="input" value="${sale.phoneNumber || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div style="grid-column:1/-1;">
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Address</label>
              <input id="es_customerAddress" class="input" value="${sale.customerAddress || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Product Name *</label>
              <input id="es_productName" class="input" value="${sale.productName || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Sale Amount (₹)</label>
              <input id="es_saleAmount" class="input" type="number" value="${sale.saleAmount || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Discount (₹)</label>
              <input id="es_discount" class="input" type="number" value="${sale.discount || ''}" placeholder="0" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Purchase Date *</label>
              <input id="es_purchaseDate" class="input" type="date" value="${sale.purchaseDate || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Warranty Period</label>
              <select id="es_warrantyPeriod" class="input" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
                <option value="" ${!sale.warrantyPeriod ? 'selected' : ''}>No Warranty</option>
                <option value="1 Month" ${sale.warrantyPeriod === '1 Month' ? 'selected' : ''}>1 Month</option>
                <option value="3 Months" ${sale.warrantyPeriod === '3 Months' ? 'selected' : ''}>3 Months</option>
                <option value="6 Months" ${sale.warrantyPeriod === '6 Months' ? 'selected' : ''}>6 Months</option>
                <option value="1 Year" ${sale.warrantyPeriod === '1 Year' ? 'selected' : ''}>1 Year</option>
                <option value="2 Years" ${sale.warrantyPeriod === '2 Years' ? 'selected' : ''}>2 Years</option>
              </select>
            </div>
            <div style="grid-column:1/-1;">
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Notes</label>
              <textarea id="es_notes" class="input" rows="2" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;resize:vertical;">${sale.notes || ''}</textarea>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:20px;">
            <button onclick="app.saveEditSale('${sale.saleId}')"
              style="flex:1;background:#16a34a;color:#fff;border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer;">
              💾 Save Changes
            </button>
            <button onclick="document.getElementById('editSaleModal').remove()"
              style="flex:1;background:#f1f5f9;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:11px;font-size:14px;font-weight:600;cursor:pointer;">
              ✕ Cancel
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  async saveEditSale(saleId) {
    const customerName = document.getElementById('es_customerName')?.value?.trim();
    const phoneNumber = document.getElementById('es_phoneNumber')?.value?.trim();
    const productName = document.getElementById('es_productName')?.value?.trim();
    const purchaseDate = document.getElementById('es_purchaseDate')?.value;

    if (!customerName || !phoneNumber || !productName || !purchaseDate) {
      alert('Please fill in Customer Name, Phone, Product Name and Date.');
      return;
    }

    const updatedData = {
      customerName,
      phoneNumber,
      customerAddress: document.getElementById('es_customerAddress')?.value?.trim(),
      productName,
      saleAmount: document.getElementById('es_saleAmount')?.value || null,
      discount: document.getElementById('es_discount')?.value || null,
      purchaseDate,
      warrantyPeriod: document.getElementById('es_warrantyPeriod')?.value,
      notes: document.getElementById('es_notes')?.value?.trim()
    };

    try {
      const response = await fetch(`${this.API_URL}/sales/${saleId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData)
      });
      if (response.ok) {
        const updated = await response.json();
        const idx = this.salesRecords.findIndex(s => s.saleId === saleId);
        if (idx !== -1) this.salesRecords[idx] = updated;
        document.getElementById('editSaleModal')?.remove();
        this.renderPage('admin-sales');
      } else {
        alert('❌ Failed to update sale record.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error updating sale record.');
    }
  }

  showBillModal(saleId) {
    const sale = this.salesRecords.find(s => s.saleId === saleId);
    if (!sale) return;

    const amount = Number(sale.saleAmount) || 0;
    const discount = Number(sale.discount) || 0;
    const net = amount - discount;

    const receiptStyle = `
      font-family: Arial, 'Helvetica Neue', sans-serif;
      font-size: 12px;
      width: 300px;
      color: #000;
      background: #fff;
      padding: 16px;
      line-height: 1.5;
    `;

    const billHTML = `
      <div id="billModal" onclick="if(event.target===this)app.closeBillModal()" style="position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:8px;max-height:90vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.5);">

          <!-- Thermal Receipt Preview -->
          <div id="billContent" style="${receiptStyle}">

            <!-- Header -->
            <div style="text-align:center;">
              <div style="font-size:15px;font-weight:bold;">MANJULA MOBILE WORLD</div>
              <div style="font-size:10px;margin-top:2px;">The Final World of Mobile Solution</div>
              <div style="font-size:10px;">Ramapuram, Tamil Nadu - 603201</div>
              <div style="font-size:10px;">Ph: +91 82484 54841</div>
              <div style="font-size:10px;">manjulamobiles125@gmail.com</div>
            </div>

            <div style="border-top:1px solid #000;margin:6px 0;"></div>
            <div style="text-align:center;font-weight:bold;font-size:12px;letter-spacing:1px;">** SALES RECEIPT **</div>
            <div style="text-align:center;font-size:10px;">Date: ${sale.purchaseDate || new Date().toLocaleDateString('en-IN')}</div>
            <div style="text-align:center;font-size:10px;">Bill No: ${sale.saleId}</div>
            <div style="border-top:1px dashed #000;margin:6px 0;"></div>

            <!-- Customer -->
            <div style="font-weight:bold;margin-bottom:3px;">CUSTOMER DETAILS</div>
            <div style="display:flex;justify-content:space-between;"><span>Name</span><span style="font-weight:bold;text-align:right;max-width:55%;word-break:break-word;">${sale.customerName}</span></div>
            <div style="display:flex;justify-content:space-between;"><span>Phone</span><span style="font-weight:bold;">${sale.phoneNumber || '-'}</span></div>
            ${sale.customerAddress ? `<div style="display:flex;justify-content:space-between;"><span>Address</span><span style="font-weight:bold;text-align:right;max-width:55%;word-break:break-word;">${sale.customerAddress}</span></div>` : ''}

            <div style="border-top:1px dashed #000;margin:6px 0;"></div>

            <!-- Product -->
            <div style="font-weight:bold;margin-bottom:3px;">PRODUCT DETAILS</div>
            ${sale.productItems && sale.productItems.length > 0
        ? sale.productItems.map((it, idx) => {
          const qty = Number(it.quantity) || 1;
          const qtyStr = qty > 1 ? ` (x${qty})` : '';
          return `
                      <div style="display:flex;justify-content:space-between;margin-bottom:2px;">
                        <span style="max-width:65%;word-break:break-word;">${it.name}${qtyStr}</span>
                        <span style="font-weight:bold;">Rs.${(it.amount * qty).toLocaleString('en-IN')}</span>
                      </div>
                    `;
        }).join('')
        : `<div style="display:flex;justify-content:space-between;"><span>Product</span><span style="font-weight:bold;text-align:right;max-width:55%;word-break:break-word;">${sale.productName}</span></div>`
      }
            ${sale.productModel ? `<div style="display:flex;justify-content:space-between;"><span>Model</span><span style="font-weight:bold;">${sale.productModel}</span></div>` : ''}
            ${sale.warrantyPeriod ? `<div style="display:flex;justify-content:space-between;"><span>Warranty</span><span style="font-weight:bold;">${sale.warrantyPeriod}</span></div>` : ''}

            <div style="border-top:1px dashed #000;margin:6px 0;"></div>

            <!-- Amount -->
            <div style="display:flex;justify-content:space-between;"><span>Price</span><span style="font-weight:bold;">Rs.${amount.toLocaleString('en-IN')}</span></div>
            ${discount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Discount</span><span style="font-weight:bold;">- Rs.${discount.toLocaleString('en-IN')}</span></div>` : ''}

            <div style="border-top:1px solid #000;margin:6px 0;"></div>
            <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:bold;">
              <span>NET PAYABLE</span><span>Rs.${net.toLocaleString('en-IN')}</span>
            </div>
            <div style="border-top:1px solid #000;margin:6px 0;"></div>

            ${sale.notes ? `
            <div style="font-size:10px;margin:4px 0;">
              <div style="font-weight:bold;">Notes:</div>
              <div>${sale.notes}</div>
            </div>
            <div style="border-top:1px dashed #000;margin:6px 0;"></div>` : ''}

            <!-- Footer -->
            <div style="text-align:center;font-size:10px;margin-top:6px;">
              <div>Mon-Sun: 9:00 AM - 10:00 PM</div>
              <div>24/7 Emergency Service Available</div>
              <div style="margin-top:4px;">*** Thank You! Visit Again ***</div>
              <div style="margin-top:2px;">manjulamobilesworld-whwt.onrender.com</div>
            </div>

          </div>

          <!-- Action buttons -->
          <div style="display:flex;gap:12px;padding:12px 16px;border-top:1px solid #e5e7eb;">
            <button onclick="app.printBill('${sale.saleId}')" style="flex:1;background:#000;color:#fff;border:none;border-radius:6px;padding:10px;font-size:14px;font-weight:700;cursor:pointer;font-family:monospace;">🖨️ PRINT</button>
            <button onclick="app.closeBillModal()" style="flex:1;background:#f1f5f9;color:#374151;border:none;border-radius:6px;padding:10px;font-size:14px;font-weight:600;cursor:pointer;">✕ Close</button>
          </div>
        </div>
      </div>
    `;

    const existing = document.getElementById('billModal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', billHTML);
  }

  printBill(saleId) {
    const sale = this.salesRecords.find(s => s.saleId === saleId);
    if (!sale) return;

    const amount = Number(sale.saleAmount) || 0;
    const discount = Number(sale.discount) || 0;
    const net = amount - discount;

    const win = window.open('', '_blank', 'width=400,height=700');
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Sales Receipt - ${sale.saleId}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: 80mm auto; margin: 3mm 2mm; }
    html, body {
      font-family: Arial, 'Helvetica Neue', sans-serif;
      font-size: 13px;
      font-weight: 800;
      width: 76mm;
      color: #000;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      margin: 0 auto;
    }
    .receipt {
      width: 76mm;
      margin: 0 auto;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .center { text-align: center; }
    .bold { font-weight: 900; }
    .xlarge { font-size: 19px; font-weight: 900; letter-spacing: 0.5px; }
    .divider { border-top: 1.5px dashed #000; margin: 4px 0; }
    .divider-solid { border-top: 2.5px solid #000; margin: 4px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 13px; }
    .label { color: #000; font-weight: 700; }
    .value { font-weight: 900; text-align: right; max-width: 55%; word-break: break-word; color: #000; }
    .amount-row { display: flex; justify-content: space-between; font-size: 16px; font-weight: 900; margin: 3px 0; color: #000; letter-spacing: 0.5px; }
    .footer { font-size: 11px; text-align: center; margin-top: 5px; color: #000; font-weight: 700; line-height: 1.7; }
    @media print {
      html, body { color: #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      * { color: #000 !important; }
      button { display: none !important; }
      .receipt { page-break-after: avoid; break-after: avoid; }
      img { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
<div class="receipt">

  <!-- Shop Header -->
  <div class="center">
    <img src="${window.location.origin}/public/assets/images/logo.png" alt="Manjula Mobile World" style="width:70px; height:70px; object-fit:contain; border-radius:50%; margin-bottom:4px; display:block; margin-left:auto; margin-right:auto;">
    <div class="xlarge bold">MANJULA MOBILE WORLD</div>
    <div style="font-size:10px; margin-top:2px; font-weight:700;">The Final Word of Mobile Solution</div>
    <div style="font-size:10px; font-weight:700;">Ramapuram, Tamil Nadu - 603201</div>
    <div style="font-size:10px; font-weight:700;">Ph: +91 82484 54841</div>
    <div style="font-size:10px; font-weight:700;">manjulamobiles125@gmail.com</div>
  </div>

  <div class="divider-solid"></div>

  <div class="center bold" style="font-size:12px; letter-spacing:1px;">** SALES RECEIPT **</div>
  <div class="center" style="font-size:10px;">Date: ${sale.purchaseDate || new Date().toLocaleDateString('en-IN')}</div>
  <div class="center" style="font-size:10px;">Bill No: ${sale.saleId}</div>

  <div class="divider"></div>

  <!-- Customer Details -->
  <div class="bold" style="margin-bottom:3px;">CUSTOMER DETAILS</div>
  <div class="row"><span class="label">Name</span><span class="value">${sale.customerName}</span></div>
  <div class="row"><span class="label">Phone</span><span class="value">${sale.phoneNumber || '-'}</span></div>
  ${sale.customerAddress ? `<div class="row"><span class="label">Address</span><span class="value">${sale.customerAddress}</span></div>` : ''}

  <div class="divider"></div>

  <!-- Product Details -->
  <div class="bold" style="margin-bottom:3px;">PRODUCT DETAILS</div>
  <div class="row"><span class="label">Product</span><span class="value">${sale.productName}</span></div>
  ${sale.productModel ? `<div class="row"><span class="label">Model</span><span class="value">${sale.productModel}</span></div>` : ''}
  ${sale.imei ? `<div class="row"><span class="label">IMEI</span><span class="value" style="font-family:monospace;">${sale.imei}</span></div>` : ''}
  ${sale.warrantyPeriod ? `<div class="row"><span class="label">Warranty</span><span class="value">${sale.warrantyPeriod}</span></div>` : ''}

  <div class="divider"></div>

  <!-- Amount -->
  <div class="row"><span class="label">Price</span><span class="value">Rs.${amount.toLocaleString('en-IN')}</span></div>
  ${discount > 0 ? `<div class="row"><span class="label">Discount</span><span class="value">- Rs.${discount.toLocaleString('en-IN')}</span></div>` : ''}

  <div class="divider-solid"></div>

  <div class="row amount-row">
    <span>NET PAYABLE</span>
    <span>Rs.${net.toLocaleString('en-IN')}</span>
  </div>

  <div class="divider-solid"></div>

  ${sale.notes ? `
  <div style="font-size:10px; margin: 4px 0;">
    <div class="bold">Notes:</div>
    <div>${sale.notes}</div>
  </div>
  <div class="divider"></div>
  ` : ''}

  ${sale.proofPhotos && sale.proofPhotos.length > 0 ? `
  <div style="margin: 6px 0;">
    <div class="bold" style="font-size:11px; margin-bottom:4px;">DEVICE PROOF PHOTOS</div>
    <div style="display:flex; flex-wrap:wrap; gap:4px;">
      ${sale.proofPhotos.map(src => `<img src="${src}" style="width:60px; height:60px; object-fit:cover; border:1px solid #ccc; border-radius:4px;">`).join('')}
    </div>
  </div>
  <div class="divider"></div>
  ` : ''}

  <!-- Terms & Conditions in Tamil -->
  <div style="border:1.5px solid #000; border-radius:3px; padding:5px 6px; margin:4px 0; font-size:9px; line-height:1.7; font-weight:700; font-family: Arial, sans-serif; color:#000;">
    <div style="text-align:center; font-size:10px; font-weight:900; margin-bottom:4px; letter-spacing:0.5px;">
      ⚠ சேவை மற்றும் பயன்பாட்டு விதிமுறைகள் ⚠
    </div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">1.</span> விற்கப்பட்ட பொருட்கள் திரும்ப பெறப்படமாட்டாது. உத்தரவாத காலத்திற்குள் பழுது இருந்தால் மட்டுமே சர்வீஸ் செய்யப்படும்.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">2.</span> உத்தரவாதம் உடல் சேதம், தண்ணீர் பாதிப்பு அல்லது மூன்றாம் தரப்பு சர்வீஸ் ஆகியவற்றை உள்ளடக்காது.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">3.</span> பொருளை வாங்கும்போதே சரிபார்த்து பெற்றுக்கொள்ளவும். கடையிலிருந்து வெளியேறியபின் ஏற்படும் பழுதுகளுக்கு நிர்வாகம் பொறுப்பல்ல.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">4.</span> ரசீது இல்லாமல் உத்தரவாத சேவை வழங்கப்படமாட்டாது. இந்த ரசீதை பாதுகாத்து வையுங்கள்.</div>
    <div><span style="font-weight:900;">5.</span> கூடுதல் தகவலுக்கு: +91 82484 54841 அல்லது manjulamobiles125@gmail.com தொடர்பு கொள்ளவும்.</div>
  </div>

  <div class="divider"></div>

  <div class="footer">
    <div>Mon-Sun: 9:00 AM - 10:00 PM</div>
    <div>24/7 Emergency Service Available</div>
    <div style="margin-top:4px;">*** Thank You! Visit Again ***</div>
    <div style="margin-top:2px;">manjulamobilesworld-whwt.onrender.com</div>
  </div>

  <br>
  <div style="text-align:center;">
    <button onclick="window.print()" style="padding:8px 20px; background:#000; color:#fff; border:none; border-radius:4px; font-size:13px; cursor:pointer; font-family:monospace;">🖨️ PRINT</button>
  </div>

</div><!-- /.receipt -->
</body>
</html>`);
    win.document.close();
    // Focus the window — user clicks the PRINT button inside to trigger printer dialog
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  async deleteSaleRecord(saleId) {
    if (!confirm('Delete this sale record?')) return;
    try {
      const response = await fetch(`${this.API_URL}/sales/${saleId}`, { method: 'DELETE' });
      if (response.ok) {
        this.salesRecords = this.salesRecords.filter(s => s.saleId !== saleId);
        this.renderPage('admin-sales');
        alert('✅ Sale record deleted.');
      }
    } catch (error) {
      console.error('Error deleting sale:', error);
    }
  }

  async shareSaleWhatsApp(saleId) {
    const sale = this.salesRecords.find(s => s.saleId === saleId);
    if (!sale) return;

    const amount = Number(sale.saleAmount) || 0;
    const discount = Number(sale.discount) || 0;
    const net = amount - discount;

    const items = sale.productItems && sale.productItems.length > 0
      ? sale.productItems
      : [{ name: sale.productName, category: '', amount: amount, discount: discount }];

    // ── Build PDF using jsPDF ─────────────────────────────────────────────
    const { jsPDF } = window.jspdf;
    if (!jsPDF) { alert('PDF library not loaded yet. Please try again in a moment.'); return; }

    const doc = new jsPDF({ unit: 'mm', format: [80, 200], orientation: 'portrait' });
    const W = 80;
    let y = 6;

    const centerText = (text, size, bold) => {
      doc.setFontSize(size);
      doc.setFont('courier', bold ? 'bold' : 'normal');
      doc.text(text, W / 2, y, { align: 'center' });
      y += size * 0.45 + 1;
    };
    const rowText = (label, value, size = 9) => {
      doc.setFontSize(size); doc.setFont('courier', 'normal');
      doc.text(label, 4, y);
      doc.setFont('courier', 'bold');
      doc.text(value, W - 4, y, { align: 'right' });
      y += size * 0.4 + 1.5;
    };
    const dashed = () => {
      doc.setLineDashPattern([1, 1], 0); doc.setDrawColor(0); doc.setLineWidth(0.3);
      doc.line(4, y, W - 4, y); y += 3;
    };
    const solid = () => {
      doc.setLineDashPattern([], 0); doc.setLineWidth(0.5);
      doc.line(4, y, W - 4, y); y += 3;
    };

    centerText('MANJULA MOBILE WORLD', 11, true);
    centerText('The Final World of Mobile Solution', 7, false);
    centerText('Ramapuram, Tamil Nadu - 603201', 7, false);
    centerText('Ph: +91 82484 54841', 7, false);
    centerText('manjulamobiles125@gmail.com', 7, false);
    y += 1; solid();
    centerText('** SALES RECEIPT **', 9, true); y += 1;
    doc.setFontSize(8); doc.setFont('courier', 'normal');
    doc.text('Date: ' + (sale.purchaseDate || new Date().toLocaleDateString('en-IN')), 4, y); y += 4;
    doc.text('Bill No: ' + sale.saleId, 4, y); y += 4;
    dashed();
    doc.setFontSize(9); doc.setFont('courier', 'bold');
    doc.text('CUSTOMER DETAILS', 4, y); y += 5;
    rowText('Name', sale.customerName);
    rowText('Phone', sale.phoneNumber || '-');
    if (sale.customerAddress) rowText('Address', sale.customerAddress);
    dashed();
    doc.setFontSize(9); doc.setFont('courier', 'bold');
    doc.text('PRODUCT DETAILS', 4, y); y += 5;
    items.forEach((it, i) => {
      const itAmt = Number(it.amount || 0), itDisc = Number(it.discount || 0);
      const qty = Number(it.quantity) || 1;
      const qtyStr = qty > 1 ? ` (x${qty})` : '';
      rowText(`${i + 1}. ${it.name || '—'}${qtyStr}`, 'Rs.' + (itAmt * qty).toLocaleString('en-IN'));
      if (itDisc > 0) rowText('   Discount', '- Rs.' + (itDisc * qty).toLocaleString('en-IN'));
    });
    if (sale.warrantyPeriod) rowText('Warranty', sale.warrantyPeriod);
    dashed();
    if (discount > 0) {
      rowText('Sub-Total', 'Rs.' + amount.toLocaleString('en-IN'));
      rowText('Discount', '- Rs.' + discount.toLocaleString('en-IN'));
    }
    solid();
    doc.setFontSize(11); doc.setFont('courier', 'bold');
    doc.text('NET PAYABLE', 4, y);
    doc.text('Rs.' + net.toLocaleString('en-IN'), W - 4, y, { align: 'right' });
    y += 6; solid();
    if (sale.notes) {
      doc.setFontSize(8); doc.setFont('courier', 'normal');
      doc.text('Notes: ' + sale.notes, 4, y); y += 5; dashed();
    }
    centerText('Mon-Sun: 9:00 AM - 10:00 PM', 7, false);
    centerText('24/7 Emergency Service Available', 7, false);
    y += 1;
    centerText('*** Thank You! Visit Again ***', 8, true);
    centerText('manjulamobilesworld-whwt.onrender.com', 7, false);

    // ── Share caption text ────────────────────────────────────────────────
    const productList = items.map(it => it.name).join(', ');
    const caption = [
      '*MANJULA MOBILE WORLD*',
      '_Ramapuram, Tamil Nadu | +91 82484 54841_',
      '',
      'Dear *' + sale.customerName + '*,',
      'Thank you for your purchase!',
      '',
      'Bill No: ' + sale.saleId,
      'Date: ' + (sale.purchaseDate || new Date().toLocaleDateString('en-IN')),
      'Product: ' + productList,
      sale.warrantyPeriod ? 'Warranty: ' + sale.warrantyPeriod : null,
      '*Net Payable: \u20B9' + net.toLocaleString('en-IN') + '*',
      '',
      'Visit us: https://manjulamobilesworld-whwt.onrender.com'
    ].filter(Boolean).join('\n');

    const fileName = `receipt-${sale.saleId}.pdf`;

    // Build the direct WhatsApp link for this customer's number
    let phone = (sale.phoneNumber || '').replace(/\D/g, '');
    if (phone.length === 10) phone = '91' + phone;
    else if (phone.startsWith('0')) phone = '91' + phone.slice(1);
    const waUrl = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(caption);

    // ── On mobile: share PDF via Web Share API, then open the customer's WhatsApp chat ──
    if (navigator.canShare) {
      try {
        const pdfBlob = doc.output('blob');
        const file = new File([pdfBlob], fileName, { type: 'application/pdf' });
        if (navigator.canShare({ files: [file] })) {
          // Open customer's WhatsApp chat directly first
          window.open(waUrl, '_blank');
          // Then trigger file share so owner can attach the PDF
          setTimeout(async () => {
            try { await navigator.share({ files: [file], title: 'Receipt - ' + sale.saleId }); }
            catch (e) { if (e.name !== 'AbortError') doc.save(fileName); }
          }, 500);
          return;
        }
      } catch (err) {
        if (err.name !== 'AbortError') console.warn('Share API error:', err);
      }
    }

    // ── Fallback (desktop): download PDF + open customer's WhatsApp chat directly ──
    doc.save(fileName);
    setTimeout(() => { window.open(waUrl, '_blank'); }, 600);
  }

  printTrackingCard(qrId) {
    const t = this.trackingData.find(t => t.qrId === qrId);
    if (!t) return;
    const win = window.open('', '_blank', 'width=400,height=700');
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Receipt - ${t.qrId}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    @page { size: 80mm auto; margin: 3mm 2mm; }
    html, body {
      font-family: Arial, 'Helvetica Neue', sans-serif;
      font-size: 13px;
      font-weight: 800;
      width: 76mm;
      color: #000;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      margin: 0 auto;
    }
    .receipt {
      width: 76mm;
      margin: 0 auto;
      page-break-inside: avoid;
      break-inside: avoid;
      overflow: hidden;
    }
    .center { text-align: center; }
    .bold { font-weight: 900; }
    .xlarge { font-size: 19px; font-weight: 900; letter-spacing: 0.5px; }
    .divider { border-top: 1.5px dashed #000; margin: 4px 0; }
    .divider-solid { border-top: 2.5px solid #000; margin: 4px 0; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; font-size: 13px; }
    .label { color: #000; font-weight: 700; }
    .value { font-weight: 900; text-align: right; max-width: 55%; word-break: break-word; color: #000; }
    .amount-row { display: flex; justify-content: space-between; font-size: 16px; font-weight: 900; margin: 3px 0; color: #000; letter-spacing: 0.5px; }
    .footer { font-size: 11px; text-align: center; margin-top: 5px; color: #000; font-weight: 700; line-height: 1.7; }
    .issue-box { border: 2px solid #000; padding: 4px; margin: 4px 0; font-size: 12px; word-break: break-word; font-weight: 800; line-height: 1.5; }
    .status-badge { border: 2px solid #000; padding: 2px 6px; font-weight: 900; font-size: 12px; letter-spacing: 0.5px; }
    @media print {
      html, body { color: #000 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      * { color: #000 !important; }
      button { display: none !important; }
      .receipt { page-break-after: avoid; break-after: avoid; }
      img { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
<div class="receipt">

  <!-- Shop Header -->
  <div class="center">
    <img src="${window.location.origin}/public/assets/images/logo.png" alt="Manjula Mobile World" style="width:70px; height:70px; object-fit:contain; border-radius:50%; margin-bottom:4px; display:block; margin-left:auto; margin-right:auto;">
    <div class="xlarge bold">MANJULA MOBILE WORLD</div>
    <div style="font-size:10px; margin-top:2px; font-weight:700;">The Final Word of Mobile Solution</div>
    <div style="font-size:10px; font-weight:700;">Ramapuram, Tamil Nadu - 603201</div>
    <div style="font-size:10px; font-weight:700;">Ph: +91 82484 54841</div>
    <div style="font-size:10px; font-weight:700;">manjulamobiles125@gmail.com</div>
  </div>

  <div class="divider-solid"></div>

  <div class="center bold" style="font-size:12px; letter-spacing:1px;">** REPAIR RECEIPT **</div>
  <div class="center" style="font-size:10px;">Date In: ${t.dateIn || t.createdAt || new Date().toLocaleDateString('en-IN')}</div>
  ${t.dateOut ? `<div class="center" style="font-size:10px;">Date Out: ${t.dateOut}</div>` : ''}

  <div class="divider"></div>

  <!-- Customer Details -->
  <div class="bold" style="margin-bottom:3px;">CUSTOMER DETAILS</div>
  <div class="row"><span class="label">Name</span><span class="value">${t.customerName}</span></div>
  <div class="row"><span class="label">Phone</span><span class="value">${t.contact || '-'}</span></div>
  ${t.address ? `<div class="row"><span class="label">Address</span><span class="value">${t.address}</span></div>` : ''}
  <div class="row"><span class="label">Device</span><span class="value">${t.productName || t.deviceModel || '-'}</span></div>

  <div class="divider"></div>

  <!-- Tracking Details -->
  <div class="bold" style="margin-bottom:3px;">TRACKING DETAILS</div>
  <div class="row"><span class="label">QR ID</span><span class="value bold">${t.qrId}</span></div>
  <div class="row"><span class="label">Password</span><span class="value bold">${t.qrPassword || '-'}</span></div>
  <div class="row"><span class="label">Status</span><span class="value"><span class="status-badge">${t.status}</span></span></div>
  <div class="row"><span class="label">Est. Days</span><span class="value">${t.estimatedDays == 0 ? 'Same Day' : ((t.estimatedDays || 2) + ' days')}</span></div>

  <div class="divider"></div>

  <!-- Issue -->
  <div class="bold" style="margin-bottom:3px;">ISSUE DESCRIPTION</div>
  <div class="issue-box">${t.issue}</div>

  <div class="divider"></div>

  <!-- Amount -->
  <div class="row"><span class="label">Full Price</span><span class="value">Rs.${(Number(t.amount) || 0).toLocaleString('en-IN')}</span></div>
  ${(Number(t.advanceAmount) > 0) ? `<div class="row"><span class="label">Advance Paid</span><span class="value">Rs.${Number(t.advanceAmount).toLocaleString('en-IN')}</span></div>` : ''}
  <div class="divider-solid"></div>
  <div class="row amount-row">
    <span>BALANCE DUE</span>
    <span>Rs.${(Number(t.balanceAmount) || Number(t.amount) || 0).toLocaleString('en-IN')}</span>
  </div>

  <div class="divider-solid"></div>

  <!-- Terms & Conditions in Tamil -->
  <div style="border:1.5px solid #000; border-radius:3px; padding:5px 6px; margin:4px 0; font-size:9px; line-height:1.7; font-weight:700; font-family: Arial, sans-serif; color:#000;">
    <div style="text-align:center; font-size:10px; font-weight:900; margin-bottom:4px; letter-spacing:0.5px;">
      ⚠ சேவை மற்றும் பயன்பாட்டு விதிமுறைகள் ⚠
    </div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">1.</span> சர்விஸ் கொடுக்கும் கைபேசியில் சிம் மற்றும் மெமரிகார்டு அகற்றிய பின்னரே சர்வீஸ் கொடுக்கவேண்டும். உங்களின் சிம் &amp; மெமரி கார்டுக்கு நிர்வாகம் எந்த வகையிலும் பொறுப்பாகாது.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">2.</span> நீங்கள் கூறும் குறைகள் மட்டுமே சரிசெய்து தரப்படும். வேறு ஏதேனும் பழுது இருந்தால் கூடுதல் கட்டணம் வசூலிக்கப்படும்.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">3.</span> சர்வீஸ் செய்து முடித்த கைபேசியை திரும்ப பெற்றுச்செல்லும்போது சரிபார்த்து பெற்றுக்கொள்ளவும். கடையிலிருந்து வெளியேறியபின் ஏற்படும் பழுதுகளுக்கு நிர்வாகம் பொறுப்பல்ல.</div>
    <div style="margin-bottom:3px;"><span style="font-weight:900;">4.</span> சர்விஸ் கொடுத்த தேதியிலிருந்து 30 நாட்களுக்குள் திரும்ப பெற்றுக்கொள்ளவேண்டும், தவறினால் நிர்வாகம் பொறுப்பல்ல.</div>
    <div><span style="font-weight:900;">5.</span> பழுது சரிபார்த்து திரும்ப கொடுக்கும் தேதி மற்றும் நேரம் தோராயமானது. புதிய பொருட்கள் கிடைப்பதற்கு ஏற்ப தேதி மற்றும் நேரம் மாறுபடும்.</div>
  </div>

  <div class="divider"></div>

  <!-- Track Online + Footer — after Tamil terms -->
  <div class="center" style="font-size:10px; margin: 4px 0;">
    <div>Track your repair online:</div>
    <div class="bold">manjulamobilesworld-whwt.onrender.com</div>
    <div style="margin-top:2px;">Use QR ID &amp; Password to check status</div>
  </div>

  <div class="divider"></div>

  <div class="footer">
    <div>Mon-Sun: 9:00 AM - 10:00 PM</div>
    <div>24/7 Emergency Service Available</div>
    <div style="margin-top:4px;">*** Thank You! Visit Again ***</div>
  </div>

  <br>
  <div style="text-align:center;">
    <button onclick="window.print()" style="padding:8px 20px; background:#000; color:#fff; border:none; border-radius:4px; font-size:13px; cursor:pointer; font-family:monospace;">🖨️ PRINT</button>
  </div>

</div><!-- /.receipt -->
</body>
</html>`);
    win.document.close();
    // Focus the window — user clicks the PRINT button inside to trigger printer dialog
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  exportProductsPDF() {
    const data = this.products;
    const win = window.open('', '_blank', 'width=1100,height=800');
    const rows = data.map((p, i) => {
      const stock = Number(p.stock) || 0;
      const stockColor = stock === 0 ? '#dc2626' : stock <= 3 ? '#d97706' : '#059669';
      const stockLabel = stock === 0 ? 'Out of Stock' : stock <= 3 ? `Low (${stock})` : stock;
      const discount = p.originalPrice && p.price && p.originalPrice > p.price
        ? Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100) + '%'
        : '-';
      const imgCell = p.imageUrl
        ? `<img src="${p.imageUrl}" style="width:40px;height:40px;object-fit:cover;border-radius:4px;border:1px solid #e5e7eb;" onerror="this.style.display='none'">`
        : (p.image ? `<span style="font-size:28px;">${p.image}</span>` : '<span style="color:#9ca3af;">—</span>');
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td style="text-align:center;">${i + 1}</td>
        <td style="text-align:center;">${imgCell}</td>
        <td><strong>${p.name}</strong>${p.badge ? `<br><span style="background:#fef3c7;color:#b45309;font-size:10px;padding:1px 5px;border-radius:3px;font-weight:700;">${p.badge}</span>` : ''}</td>
        <td>${p.category || '-'}</td>
        <td style="font-family:monospace;font-size:11px;">${p.barcode || p.id || '-'}</td>
        <td style="color:#059669;font-weight:700;">₹${(Number(p.price) || 0).toLocaleString('en-IN')}</td>
        <td style="color:#6b7280;text-decoration:line-through;">₹${(Number(p.originalPrice) || 0).toLocaleString('en-IN')}</td>
        <td style="color:#f59e0b;font-weight:700;">${discount}</td>
        <td style="color:#d97706;font-weight:700;">${p.ownerPrice ? '₹' + Number(p.ownerPrice).toLocaleString('en-IN') : '-'}</td>
        <td style="color:${stockColor};font-weight:700;text-align:center;">${stockLabel}</td>
        <td style="font-size:11px;color:#374151;max-width:160px;word-break:break-word;">${p.description || '-'}</td>
      </tr>`;
    }).join('');
    const lowStockCount = data.filter(p => { const s = Number(p.stock) || 0; return s > 0 && s <= 3; }).length;
    const outOfStockCount = data.filter(p => (Number(p.stock) || 0) === 0).length;
    const totalOwnerValue = data.reduce((s, p) => s + ((Number(p.ownerPrice) || 0) * (Number(p.stock) || 0)), 0);
    win.document.write(`
      <!DOCTYPE html><html><head><title>Products Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111;}
        h2{color:#dc2626;margin-bottom:4px;}
        table{width:100%;border-collapse:collapse;font-size:11px;margin-top:16px;}
        th{background:#dc2626;color:#fff;padding:8px 10px;text-align:left;white-space:nowrap;}
        td{padding:7px 10px;border-bottom:1px solid #e5e7eb;vertical-align:middle;}
        .summary{display:flex;gap:16px;margin:12px 0;flex-wrap:wrap;}
        .badge{padding:6px 14px;border-radius:6px;font-size:13px;font-weight:700;}
        @media print{button{display:none;} body{padding:10px;} table{font-size:10px;}}
      </style></head><body>
      <h2>MANJULA MOBILE WORLD — Products Report 🔒</h2>
      <p style="color:#6b7280;font-size:12px;">Generated: ${new Date().toLocaleString('en-IN')} | Total Products: ${data.length}</p>
      <div class="summary">
        <span class="badge" style="background:#dcfce7;color:#166534;">✅ Total: ${data.length}</span>
        <span class="badge" style="background:#fee2e2;color:#dc2626;">🔴 Out of Stock: ${outOfStockCount}</span>
        <span class="badge" style="background:#fef3c7;color:#d97706;">🟡 Low Stock: ${lowStockCount}</span>
        <span class="badge" style="background:#fef9c3;color:#854d0e;">💰 Total Stock Value: ₹${totalOwnerValue.toLocaleString('en-IN')}</span>
      </div>
      <table>
        <thead><tr>
          <th>#</th><th>Image</th><th>Product Name</th><th>Category</th><th>Barcode/ID</th>
          <th>Sale Price</th><th>MRP</th><th>Discount</th><th>Owner Price 🔒</th>
          <th>Stock</th><th>Description</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <br><button onclick="window.print()" style="padding:10px 24px;background:#dc2626;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
      </body></html>
    `);
    win.document.close();
  }

  exportTrackingPDF() {
    const data = this.trackingData;
    const win = window.open('', '_blank', 'width=900,height=700');
    const rows = data.map((t, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td>${i + 1}</td><td>${t.createdAt || '-'}</td><td>${t.qrId}</td>
        <td>${t.customerName}</td><td>${t.contact || '-'}</td>
        <td>${t.productName || t.deviceModel || '-'}</td><td>${t.issue}</td>
        <td>${t.status}</td><td style="font-weight:700;color:#059669;">₹${(Number(t.amount) || 0).toLocaleString('en-IN')}</td>
      </tr>`).join('');
    const total = data.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    win.document.write(`
      <!DOCTYPE html><html><head><title>Tracking Records</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111;}
        h2{color:#dc2626;}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#dc2626;color:#fff;padding:8px 10px;text-align:left;}
        td{padding:7px 10px;border-bottom:1px solid #e5e7eb;}
        .total{font-size:16px;font-weight:800;color:#059669;margin-top:12px;}
        @media print{button{display:none;}}
      </style></head><body>
      <h2>MANJULA MOBILE WORLD — Tracking Records</h2>
      <p style="color:#6b7280;font-size:12px;">Generated: ${new Date().toLocaleString('en-IN')} | Total Records: ${data.length}</p>
      <table><thead><tr><th>#</th><th>Date</th><th>QR ID</th><th>Customer</th><th>Contact</th><th>Device</th><th>Issue</th><th>Status</th><th>Amount</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="total">Total Income: ₹${total.toLocaleString('en-IN')}</div>
      <br><button onclick="window.print()" style="padding:10px 24px;background:#dc2626;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
      </body></html>
    `);
    win.document.close();
  }

  exportTrackingXL() {
    const data = this.trackingData;
    const headers = ['#', 'Date', 'QR ID', 'Customer', 'Contact', 'Device', 'Issue', 'Status', 'Amount (Rs)'];
    const rows = data.map((t, i) => [
      i + 1, t.createdAt || '', t.qrId, t.customerName, t.contact || '',
      t.productName || t.deviceModel || '', t.issue, t.status, Number(t.amount) || 0
    ]);
    this._downloadCSV('tracking_records', headers, rows);
  }

  _toDateInt(dateStr) {
    const s = String(dateStr || '').trim();
    if (!s) return NaN;
    const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (iso) {
      return Number(iso[1]) * 10000 + Number(iso[2]) * 100 + Number(iso[3]);
    }
    const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (dmy) {
      return Number(dmy[3]) * 10000 + Number(dmy[2]) * 100 + Number(dmy[1]);
    }
    return NaN;
  }

  _formatDisplayDate(dateStr) {
    const s = String(dateStr || '').trim();
    if (!s) return '—';
    const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (iso) {
      return `${String(iso[3]).padStart(2, '0')}.${String(iso[2]).padStart(2, '0')}.${iso[1]}`;
    }
    const dmy = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (dmy) {
      return `${String(dmy[1]).padStart(2, '0')}.${String(dmy[2]).padStart(2, '0')}.${dmy[3]}`;
    }
    return s;
  }

  _getRecordsInDateRange(items, getDateStrFn, getIdFn, fromStr, toStr) {
    const fromInt = this._toDateInt(fromStr);
    const toInt = this._toDateInt(toStr);
    if (isNaN(fromInt) || isNaN(toInt)) return [];
    const lo = Math.min(fromInt, toInt);
    const hi = Math.max(fromInt, toInt);

    return (items || [])
      .map(item => ({
        record: item,
        dateInt: this._toDateInt(getDateStrFn(item))
      }))
      .filter(entry => !isNaN(entry.dateInt) && entry.dateInt >= lo && entry.dateInt <= hi)
      .sort((a, b) => {
        if (a.dateInt !== b.dateInt) return a.dateInt - b.dateInt;
        const idA = String(getIdFn(a.record) || '');
        const idB = String(getIdFn(b.record) || '');
        const nA = parseInt(idA, 10);
        const nB = parseInt(idB, 10);
        if (!isNaN(nA) && !isNaN(nB)) return nA - nB;
        return idA.localeCompare(idB);
      })
      .map(entry => entry.record);
  }

  _getTrackingRecordsInDateRange(fromStr, toStr) {
    return this._getRecordsInDateRange(
      this.trackingData,
      t => t.dateIn || t.createdAt,
      t => t.qrId,
      fromStr,
      toStr
    );
  }

  _getSalesRecordsInDateRange(fromStr, toStr) {
    return this._getRecordsInDateRange(
      this.salesRecords,
      s => s.purchaseDate || s.createdAt,
      s => s.saleId,
      fromStr,
      toStr
    );
  }

  _getA4ReceiptModeConfig(mode) {
    if (mode === 'sales') {
      return {
        mode: 'sales',
        title: '🧾 Print Sales Receipts (A4 Sheet)',
        docTitle: 'A4 Sales Receipts PDF',
        tabTitle: 'Sales Receipts A4',
        noun: 'sales receipt',
        nounPlural: 'sales receipts',
        emptyMsg: 'No sales records found',
        getRecords: (f, t) => this._getSalesRecordsInDateRange(f, t),
        buildCard: (rec) => this._buildA4SalesReceiptCardHTML(rec)
      };
    }
    return {
      mode: 'tracking',
      title: '🧾 Print Tracking Receipts (A4 Sheet)',
      docTitle: 'A4 Tracking Receipts PDF',
      tabTitle: 'Tracking Receipts A4',
      noun: 'tracking receipt',
      nounPlural: 'tracking receipts',
      emptyMsg: 'No tracking records found',
      getRecords: (f, t) => this._getTrackingRecordsInDateRange(f, t),
      buildCard: (rec) => this._buildA4ReceiptCardHTML(rec)
    };
  }

  _updateA4ReceiptCount(mode = 'tracking') {
    const fromEl = document.getElementById('a4ReceiptFromDate');
    const toEl = document.getElementById('a4ReceiptToDate');
    const countEl = document.getElementById('a4ReceiptMatchCount');
    if (!fromEl || !toEl || !countEl) return;
    if (!fromEl.value || !toEl.value) {
      countEl.textContent = 'Select both start and end dates';
      countEl.style.color = '#f59e0b';
      return;
    }
    if (this._toDateInt(fromEl.value) > this._toDateInt(toEl.value)) {
      countEl.textContent = 'Start date must be on or before end date';
      countEl.style.color = '#ef4444';
      return;
    }
    const cfg = this._getA4ReceiptModeConfig(mode);
    const matched = cfg.getRecords(fromEl.value, toEl.value);
    countEl.textContent = `${matched.length} ${matched.length === 1 ? cfg.noun : cfg.nounPlural} matched`;
    countEl.style.color = matched.length > 0 ? '#10b981' : '#f59e0b';
  }

  showA4ReceiptModal(mode = 'tracking') {
    const existing = document.getElementById('a4ReceiptRangeModal');
    if (existing) existing.remove();

    const cfg = this._getA4ReceiptModeConfig(mode);
    const safeMode = this._escapeJsAttr(cfg.mode);
    const now = new Date();
    const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayStr = toISO(now);
    const monthAgo = new Date(now);
    monthAgo.setMonth(monthAgo.getMonth() - 1);
    const fromDefault = toISO(monthAgo);

    const modalHTML = `
      <div id="a4ReceiptRangeModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.68);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:14px;padding:26px;max-width:460px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.45);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
            <h2 style="font-size:19px;font-weight:800;margin:0;color:#fff;">${cfg.title}</h2>
            <button onclick="document.getElementById('a4ReceiptRangeModal').remove()"
              style="background:transparent;border:none;color:#94a3b8;font-size:20px;cursor:pointer;">✕</button>
          </div>
          <p style="font-size:13px;color:#94a3b8;margin-bottom:18px;line-height:1.5;">
            Select the starting and ending date range. All matching ${cfg.nounPlural} will be arranged in columns &amp; rows on A4 sheet(s) for printing or saving as PDF.
          </p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:6px;">From Date *</label>
              <input type="date" id="a4ReceiptFromDate" value="${fromDefault}"
                oninput="app._updateA4ReceiptCount('${safeMode}')" onchange="app._updateA4ReceiptCount('${safeMode}')"
                style="width:100%;padding:10px;background:#1e293b;border:1px solid #475569;border-radius:8px;color:#fff;font-size:14px;">
            </div>
            <div>
              <label style="display:block;font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:6px;">To Date *</label>
              <input type="date" id="a4ReceiptToDate" value="${todayStr}"
                oninput="app._updateA4ReceiptCount('${safeMode}')" onchange="app._updateA4ReceiptCount('${safeMode}')"
                style="width:100%;padding:10px;background:#1e293b;border:1px solid #475569;border-radius:8px;color:#fff;font-size:14px;">
            </div>
          </div>
          <div style="margin-bottom:14px;">
            <label style="display:block;font-size:12px;font-weight:700;color:#cbd5e1;margin-bottom:6px;">A4 Sheet Grid (Columns × Rows per page)</label>
            <select id="a4ReceiptGridLayout"
              style="width:100%;padding:10px;background:#1e293b;border:1px solid #475569;border-radius:8px;color:#fff;font-size:14px;">
              <option value="2x4" selected>2 Columns × 4 Rows (8 receipts per A4 sheet)</option>
              <option value="2x3">2 Columns × 3 Rows (6 receipts per A4 sheet — Larger)</option>
              <option value="3x4">3 Columns × 4 Rows (12 receipts per A4 sheet — Compact)</option>
            </select>
          </div>
          <div id="a4ReceiptMatchCount"
            style="background:#1e293b;border:1px solid #334155;border-radius:8px;padding:10px 12px;font-size:13px;font-weight:700;text-align:center;margin-bottom:18px;">
          </div>
          <div style="display:flex;gap:10px;">
            <button onclick="app.printA4Receipts('${safeMode}')"
              style="flex:1;background:#2563eb;color:#fff;border:none;border-radius:8px;padding:12px;font-size:14px;font-weight:700;cursor:pointer;">
              🖨️ Open A4 Print / PDF
            </button>
            <button onclick="document.getElementById('a4ReceiptRangeModal').remove()"
              style="background:#334155;color:#e2e8f0;border:none;border-radius:8px;padding:12px 18px;font-size:14px;font-weight:600;cursor:pointer;">
              Cancel
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    this._updateA4ReceiptCount(cfg.mode);
  }

  showTrackingA4ReceiptModal() {
    return this.showA4ReceiptModal('tracking');
  }

  exportTrackingReceiptsPDF() {
    return this.showA4ReceiptModal('tracking');
  }

  showSalesA4ReceiptModal() {
    return this.showA4ReceiptModal('sales');
  }

  _buildA4ReceiptCardHTML(t) {
    const esc = (v) => this.escapeHtml(v ?? '');
    const fullAmt = Number(t.amount) || 0;
    const discAmt = Number(t.discount) || 0;
    const advAmt = Number(t.advanceAmount) || 0;
    const balAmt = (t.balanceAmount !== undefined && t.balanceAmount !== null && t.balanceAmount !== '')
      ? Number(t.balanceAmount)
      : Math.max(0, fullAmt - discAmt - advAmt);
    const dateInLabel = this._formatDisplayDate(t.dateIn || t.createdAt);
    const dateOutLabel = t.dateOut ? this._formatDisplayDate(t.dateOut) : '';
    const deviceLabel = t.productName || t.deviceModel || '—';
    const estDays = (t.estimatedDays === 0 || t.estimatedDays === '0') ? 'Same Day' : `${t.estimatedDays || 2} days`;

    return `
      <div class="receipt-cell">
        <div>
          <div class="rc-shop">
            <div class="rc-brand">MANJULA MOBILE WORLD</div>
            <div class="rc-sub">Ramapuram, TN • Ph: +91 82484 54841</div>
            <div class="rc-title">** REPAIR RECEIPT **</div>
            <div class="rc-dates">Date In: ${esc(dateInLabel)}${dateOutLabel ? ` &nbsp;|&nbsp; Out: ${esc(dateOutLabel)}` : ''}</div>
          </div>
          <div class="rc-meta">
            <div><span class="lbl">QR ID:</span> <strong>${esc(t.qrId)}</strong></div>
            <div><span class="lbl">Pwd:</span> <strong>${esc(t.qrPassword || '—')}</strong></div>
            <div><span class="lbl">Status:</span> <span class="rc-badge">${esc(t.status || '—')}</span></div>
            <div><span class="lbl">Est:</span> <strong>${esc(estDays)}</strong></div>
          </div>
          <div class="rc-rows">
            <div><span class="lbl">Customer:</span> <strong>${esc(t.customerName || '—')}</strong></div>
            <div><span class="lbl">Phone:</span> <strong>${esc(t.contact || '—')}</strong></div>
            <div><span class="lbl">Device:</span> <strong>${esc(deviceLabel)}</strong></div>
            ${t.address ? `<div><span class="lbl">Addr:</span> <span>${esc(t.address)}</span></div>` : ''}
          </div>
          <div class="rc-issue"><span class="lbl">Issue:</span> ${esc(t.issue || '—')}</div>
        </div>
        <div class="rc-amounts">
          <div class="rc-amt-line">
            <span>Full: ₹${fullAmt.toLocaleString('en-IN')}</span>
            ${discAmt > 0 ? `<span>Disc: ₹${discAmt.toLocaleString('en-IN')}</span>` : ''}
            ${advAmt > 0 ? `<span>Adv: ₹${advAmt.toLocaleString('en-IN')}</span>` : ''}
          </div>
          <div class="rc-bal">
            <span>BALANCE DUE</span>
            <span>₹${balAmt.toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>
    `;
  }

  _buildA4SalesReceiptCardHTML(sale) {
    const esc = (v) => this.escapeHtml(v ?? '');
    const amount = Number(sale.saleAmount) || 0;
    const discount = Number(sale.discount) || 0;
    const net = Math.max(0, amount - discount);
    const dateLabel = this._formatDisplayDate(sale.purchaseDate || sale.createdAt);
    const imeiVal = sale.imei || sale.imeiNumber || '';
    const itemSummary = (Array.isArray(sale.productItems) && sale.productItems.length > 0)
      ? sale.productItems.map(it => `${it.name || it.productName || ''}${it.qty > 1 ? ' x' + it.qty : ''}`).filter(Boolean).join(', ')
      : (sale.productName || '—');

    return `
      <div class="receipt-cell">
        <div>
          <div class="rc-shop">
            <div class="rc-brand">MANJULA MOBILE WORLD</div>
            <div class="rc-sub">Ramapuram, TN • Ph: +91 82484 54841</div>
            <div class="rc-title">** SALES RECEIPT **</div>
            <div class="rc-dates">Date: ${esc(dateLabel)}${sale.saleId ? ` &nbsp;|&nbsp; Bill: ${esc(sale.saleId)}` : ''}</div>
          </div>
          <div class="rc-meta">
            <div><span class="lbl">Customer:</span> <strong>${esc(sale.customerName || '—')}</strong></div>
            <div><span class="lbl">Phone:</span> <strong>${esc(sale.phoneNumber || '—')}</strong></div>
            ${sale.productModel ? `<div><span class="lbl">Model:</span> <strong>${esc(sale.productModel)}</strong></div>` : ''}
            ${sale.warrantyPeriod ? `<div><span class="lbl">Warranty:</span> <span class="rc-badge">${esc(sale.warrantyPeriod)}</span></div>` : ''}
          </div>
          <div class="rc-rows">
            <div><span class="lbl">Product:</span> <strong>${esc(itemSummary)}</strong></div>
            ${imeiVal ? `<div><span class="lbl">IMEI:</span> <span style="font-family:monospace;">${esc(imeiVal)}</span></div>` : ''}
            ${sale.customerAddress ? `<div><span class="lbl">Addr:</span> <span>${esc(sale.customerAddress)}</span></div>` : ''}
          </div>
          ${sale.notes ? `<div class="rc-issue"><span class="lbl">Notes:</span> ${esc(sale.notes)}</div>` : ''}
        </div>
        <div class="rc-amounts">
          <div class="rc-amt-line">
            <span>Price: ₹${amount.toLocaleString('en-IN')}</span>
            ${discount > 0 ? `<span>Disc: -₹${discount.toLocaleString('en-IN')}</span>` : ''}
          </div>
          <div class="rc-bal">
            <span>NET PAYABLE</span>
            <span>₹${net.toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>
    `;
  }

  printA4Receipts(mode = 'tracking', fromOverride = null, toOverride = null, layoutOverride = null) {
    const cfg = this._getA4ReceiptModeConfig(mode);
    const fromStr = fromOverride || document.getElementById('a4ReceiptFromDate')?.value;
    const toStr = toOverride || document.getElementById('a4ReceiptToDate')?.value;
    const layoutVal = layoutOverride || document.getElementById('a4ReceiptGridLayout')?.value || '2x4';

    if (!fromStr || !toStr) {
      alert('Please select both From Date and To Date.');
      return;
    }
    if (this._toDateInt(fromStr) > this._toDateInt(toStr)) {
      alert('From Date cannot be after To Date.');
      return;
    }

    const records = cfg.getRecords(fromStr, toStr);
    if (records.length === 0) {
      alert(`${cfg.emptyMsg} between ${this._formatDisplayDate(fromStr)} and ${this._formatDisplayDate(toStr)}.`);
      return;
    }

    const [colsRaw, rowsRaw] = String(layoutVal).split('x').map(n => parseInt(n, 10));
    const cols = (!isNaN(colsRaw) && colsRaw >= 1) ? colsRaw : 2;
    const rowsPerPage = (!isNaN(rowsRaw) && rowsRaw >= 1) ? rowsRaw : 4;
    const perPage = cols * rowsPerPage;

    const pagesHTML = [];
    for (let i = 0; i < records.length; i += perPage) {
      const slice = records.slice(i, i + perPage);
      const cards = slice.map(rec => cfg.buildCard(rec)).join('');
      pagesHTML.push(`<div class="a4-page">${cards}</div>`);
    }

    const modal = document.getElementById('a4ReceiptRangeModal');
    if (modal) modal.remove();

    const rangeLabel = `${this._formatDisplayDate(fromStr)} to ${this._formatDisplayDate(toStr)}`;
    const isCompact = cols >= 3;
    const win = window.open('', '_blank', 'width=1024,height=840');
    if (!win) {
      alert('Popup blocked! Please allow popups to view the A4 PDF print layout.');
      return;
    }

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${cfg.tabTitle} - ${rangeLabel}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A4 portrait; margin: 8mm; }
    body {
      font-family: Arial, 'Helvetica Neue', sans-serif;
      background: #e2e8f0;
      color: #000;
      padding: 16px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 210mm;
      margin: 0 auto 14px auto;
      background: #0f172a;
      color: #fff;
      padding: 12px 16px;
      border-radius: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .toolbar-info { font-size: 13px; line-height: 1.4; }
    .toolbar button {
      background: #2563eb;
      color: #fff;
      border: none;
      border-radius: 7px;
      padding: 10px 18px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .a4-page {
      width: 194mm;
      min-height: 281mm;
      margin: 0 auto 16px auto;
      background: #fff;
      padding: 2mm;
      display: grid;
      grid-template-columns: repeat(${cols}, minmax(0, 1fr));
      grid-template-rows: repeat(${rowsPerPage}, minmax(0, 1fr));
      gap: 3mm;
      box-shadow: 0 6px 20px rgba(0,0,0,0.18);
      page-break-after: always;
      break-after: page;
    }
    .a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .receipt-cell {
      border: 1.5px dashed #1e293b;
      border-radius: 4px;
      padding: ${isCompact ? '4px 6px' : '6px 8px'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #fff;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
      font-size: ${isCompact ? '9px' : '10.5px'};
      line-height: 1.3;
    }
    .rc-shop { text-align: center; border-bottom: 1.5px solid #000; padding-bottom: 3px; margin-bottom: 4px; }
    .rc-brand { font-size: ${isCompact ? '10.5px' : '12px'}; font-weight: 900; letter-spacing: 0.3px; }
    .rc-sub { font-size: ${isCompact ? '7.5px' : '8.5px'}; color: #334155; font-weight: 600; }
    .rc-title { font-size: ${isCompact ? '8.5px' : '9.5px'}; font-weight: 900; margin-top: 2px; letter-spacing: 0.5px; }
    .rc-dates { font-size: ${isCompact ? '8px' : '9px'}; font-weight: 700; margin-top: 1px; }
    .rc-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 6px; border-bottom: 1px dashed #64748b; padding-bottom: 3px; margin-bottom: 4px; }
    .rc-rows div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 1.5px; }
    .lbl { color: #475569; font-weight: 700; }
    .rc-badge { border: 1px solid #000; padding: 0 4px; font-weight: 800; font-size: ${isCompact ? '8px' : '9px'}; }
    .rc-issue { border: 1px solid #334155; padding: 3px 5px; margin-top: 3px; font-weight: 700; font-size: ${isCompact ? '8.5px' : '9.5px'}; max-height: ${isCompact ? '26px' : '34px'}; overflow: hidden; word-break: break-word; }
    .rc-amounts { border-top: 1.5px solid #000; padding-top: 3px; margin-top: 4px; }
    .rc-amt-line { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px; font-size: ${isCompact ? '8.5px' : '9.5px'}; font-weight: 700; }
    .rc-bal { display: flex; justify-content: space-between; font-size: ${isCompact ? '10px' : '11.5px'}; font-weight: 900; border-top: 1px dashed #000; margin-top: 2px; padding-top: 2px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none !important; }
      .a4-page { width: 100%; height: 281mm; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-info">
      <strong>${cfg.docTitle}</strong><br>
      Date Range: <strong>${this.escapeHtml(rangeLabel)}</strong> &nbsp;|&nbsp; Total Receipts: <strong>${records.length}</strong> &nbsp;|&nbsp; Grid: <strong>${cols} Cols × ${rowsPerPage} Rows</strong> (${pagesHTML.length} A4 page${pagesHTML.length !== 1 ? 's' : ''})
    </div>
    <button onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  ${pagesHTML.join('')}
</body>
</html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  printTrackingA4Receipts(fromOverride = null, toOverride = null, layoutOverride = null) {
    return this.printA4Receipts('tracking', fromOverride, toOverride, layoutOverride);
  }

  printSalesA4Receipts(fromOverride = null, toOverride = null, layoutOverride = null) {
    return this.printA4Receipts('sales', fromOverride, toOverride, layoutOverride);
  }

  exportSalesPDF() {
    const data = this.salesRecords;
    const win = window.open('', '_blank', 'width=900,height=700');
    const rows = data.map((s, i) => {
      const net = (Number(s.saleAmount) || 0) - (Number(s.discount) || 0);
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td>${i + 1}</td><td>${s.purchaseDate || '-'}</td><td>${s.customerName}</td>
        <td>${s.phoneNumber || '-'}</td><td>${s.productName}</td>
        <td>${s.productModel || '-'}</td><td>${s.warrantyPeriod || '-'}</td>
        <td>₹${(Number(s.saleAmount) || 0).toLocaleString('en-IN')}</td>
        <td>₹${(Number(s.discount) || 0).toLocaleString('en-IN')}</td>
        <td style="font-weight:700;color:#059669;">₹${net.toLocaleString('en-IN')}</td>
      </tr>`;
    }).join('');
    const total = data.reduce((s, r) => (s + (Number(r.saleAmount) || 0) - (Number(r.discount) || 0)), 0);
    win.document.write(`
      <!DOCTYPE html><html><head><title>Sales Records</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111;}
        h2{color:#dc2626;}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#dc2626;color:#fff;padding:8px 10px;text-align:left;}
        td{padding:7px 10px;border-bottom:1px solid #e5e7eb;}
        .total{font-size:16px;font-weight:800;color:#059669;margin-top:12px;}
        @media print{button{display:none;}}
      </style></head><body>
      <h2>MANJULA MOBILE WORLD — Sales Records</h2>
      <p style="color:#6b7280;font-size:12px;">Generated: ${new Date().toLocaleString('en-IN')} | Total Records: ${data.length}</p>
      <table><thead><tr><th>#</th><th>Date</th><th>Customer</th><th>Phone</th><th>Product</th><th>Model</th><th>Warranty</th><th>Amount</th><th>Discount</th><th>Net</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="total">Total Net Sales: ₹${total.toLocaleString('en-IN')}</div>
      <br><button onclick="window.print()" style="padding:10px 24px;background:#dc2626;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
      </body></html>
    `);
    win.document.close();
  }

  exportSalesXL() {
    const data = this.salesRecords;
    const headers = ['#', 'Date', 'Customer', 'Phone', 'Product', 'Model', 'Warranty', 'Amount (Rs)', 'Discount (Rs)', 'Net (Rs)'];
    const rows = data.map((s, i) => {
      const net = (Number(s.saleAmount) || 0) - (Number(s.discount) || 0);
      return [i + 1, s.purchaseDate || '', s.customerName, s.phoneNumber || '', s.productName, s.productModel || '', s.warrantyPeriod || '', Number(s.saleAmount) || 0, Number(s.discount) || 0, net];
    });
    this._downloadCSV('sales_records', headers, rows);
  }

  exportDisplayStockPDF() {
    const data = this.displayStock || [];
    const win = window.open('', '_blank', 'width=900,height=700');
    const rows = data.map((d, i) => {
      const stock = Number(d.stock) || 0;
      const distRaw = this._getDisplayDistributorPriceRaw(d);
      const stockColor = stock === 0 ? '#dc2626' : stock <= 1 ? '#dc2626' : '#16a34a';
      const statusLabel = stock === 0 ? 'Out of Stock' : stock <= 1 ? 'Last 1 - Reorder!' : 'In Stock';
      return `<tr style="background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td>${i + 1}</td>
        <td>${d.displayName}</td>
        <td>${d.displayId}</td>
        <td>${this.stockTotalValueUnlocked ? this.formatDistributorPrice(distRaw) : '••••'}</td>
        <td style="font-weight:900; color:${stockColor};">${stock}</td>
        <td style="color:${stockColor}; font-weight:700;">${statusLabel}</td>
      </tr>`;
    }).join('');
    const totalValue = data.reduce((sum, d) => sum + (this._getDisplayNumericCost(d) * (Number(d.stock) || 0)), 0);
    win.document.write(`
      <!DOCTYPE html><html><head><title>Display Stock Report</title>
      <style>
        body{font-family:Arial,sans-serif;padding:20px;color:#111;}
        h2{color:#1e293b;}
        table{width:100%;border-collapse:collapse;font-size:12px;}
        th{background:#1e293b;color:#fff;padding:8px 10px;text-align:left;}
        td{padding:7px 10px;border-bottom:1px solid #e5e7eb;}
        .total{font-size:16px;font-weight:800;color:#1e293b;margin-top:12px;}
        @media print{button{display:none;}}
      </style></head><body>
      <h2>MANJULA MOBILE WORLD — Display Stock Report</h2>
      <p style="color:#6b7280;font-size:12px;">Generated: ${new Date().toLocaleString('en-IN')} | Total Items: ${data.length}</p>
      <table><thead><tr><th>#</th><th>Display Name</th><th>Display ID</th><th>Distributor Price</th><th>Stock Qty</th><th>Status</th></tr></thead>
      <tbody>${rows}</tbody></table>
      <div class="total">Total Stock Value: ${this.stockTotalValueUnlocked ? '₹' + totalValue.toLocaleString('en-IN') : '••••'}</div>
      <br><button onclick="window.print()" style="padding:10px 24px;background:#1e293b;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
      </body></html>
    `);
    win.document.close();
  }

  exportDisplayStockXL() {
    const data = this.displayStock || [];
    const headers = ['#', 'Display Name', 'Display ID', 'Distributor Price', 'Stock Qty', 'Status'];
    const rows = data.map((d, i) => {
      const stock = Number(d.stock) || 0;
      const distRaw = this._getDisplayDistributorPriceRaw(d);
      const status = stock === 0 ? 'Out of Stock' : stock <= 1 ? 'Last 1 - Reorder!' : 'In Stock';
      return [i + 1, d.displayName, d.displayId, this.stockTotalValueUnlocked ? (distRaw !== '' ? String(distRaw) : '—') : '••••', stock, status];
    });
    this._downloadCSV('display_stock', headers, rows);
  }

  _downloadCSV(filename, headers, rows) {
    const escape = v => {
      const s = String(v).replace(/"/g, '""');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
    };
    const csv = [headers, ...rows].map(r => r.map(escape).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  renderFooter() {
    return `
      <footer>
        <div class="footer-content">
          <div class="footer-section">
            <h4>Owner Portal</h4>
            <ul>
              <li><a href="#" data-page="admin">Dashboard</a></li>
              <li><a href="#" data-page="admin-products">Products</a></li>
              <li><a href="#" data-page="admin-tracking">Tracking</a></li>
              <li><a href="#" data-page="admin-orders">Orders</a></li>
            </ul>
          </div>
          <div class="footer-section">
            <h4>Main Site</h4>
            <ul>
              <li><a href="index.html">← Back to Main Site</a></li>
            </ul>
          </div>
          <div class="footer-section">
            <h4>Contact</h4>
            <ul>
              <li><a href="mailto:manjulamobiles125@gmail.com">manjulamobiles125@gmail.com</a></li>
              <li><a href="tel:+918248454841">+91 82484 54841</a></li>
              <li>Available 24/7</li>
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <p>&copy; 2025 Manjula Mobile World Owner Portal. All rights reserved.</p>
        </div>
      </footer>
    `
  }

  // Product Management Methods
  async saveProduct() {
    const name = document.getElementById("productName")?.value;
    const category = document.getElementById("productCategory")?.value;
    const price = Number.parseInt(document.getElementById("productPrice")?.value || 0);
    const originalPrice = Number.parseInt(document.getElementById("productOriginalPrice")?.value || 0);
    const ownerPrice = Number.parseInt(document.getElementById("productOwnerPrice")?.value || 0);
    const stock = Number.parseInt(document.getElementById("productStock")?.value || 0);
    const imageUrl = document.getElementById("productImageUrl")?.value?.trim();
    const imageUrl2 = document.getElementById("productImageUrl2")?.value?.trim();
    const emoji = document.getElementById("productImage")?.value?.trim();
    const inStock = document.getElementById("productInStock")?.checked || false;

    if (!name || !category || !price) {
      alert("Please fill all required fields");
      return;
    }

    if (imageUrl && imageUrl.length > 700000) {
      alert("❌ Image file is too large. Please use a smaller image (max 500KB).");
      return;
    }
    if (imageUrl2 && imageUrl2.length > 700000) {
      alert("❌ Image 2 file is too large. Please use a smaller image (max 500KB).");
      return;
    }

    try {
      // Show loading indicator
      const saveButton = document.querySelector('[data-action="save-product"]');
      const originalText = saveButton.textContent;
      saveButton.textContent = 'Saving...';
      saveButton.disabled = true;

      if (this.editingProductId) {
        // Update existing product - Database ONLY
        const updatedProduct = {
          name,
          category,
          price,
          originalPrice: originalPrice || price,
          ownerPrice: ownerPrice || 0,
          stock: stock || 0,
          imageUrl: imageUrl || "",
          imageUrl2: imageUrl2 || "",
          image: emoji || "📦",
          inStock
        };

        const editingIdStr = String(this.editingProductId);
        const existingProduct = this.products.find((p) => String(p.id) === editingIdStr || String(p._id) === editingIdStr);

        if (existingProduct) {
          const mongoId = existingProduct._id || existingProduct.id;
          console.log('💾 [OWNER PORTAL] Updating product in database...');

          // Update in database ONLY
          const response = await fetch(`${this.API_URL}/products/${mongoId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedProduct)
          });

          if (response.ok) {
            const savedProduct = await response.json();
            console.log('✅ [OWNER PORTAL] Product updated in database:', savedProduct);

            // Update local array (no localStorage)
            const productIndex = this.products.findIndex((p) => String(p.id) === editingIdStr || String(p._id) === editingIdStr);
            if (productIndex !== -1) {
              this.products[productIndex] = savedProduct;
            }

            alert("✅ Product updated in database successfully!");
          } else {
            const errorText = await response.text();
            console.error('❌ [OWNER PORTAL] Database update failed:', errorText);
            throw new Error(`Failed to update product: ${errorText}`);
          }

          this.editingProductId = null;
          console.log('🔄 Product updated in database, main website will see changes');
        } else {
          alert("❌ Product not found for editing");
        }
      } else {
        // Create new product - Save ONLY to DATABASE
        const newProduct = {
          name,
          category,
          price,
          originalPrice: originalPrice || price,
          ownerPrice: ownerPrice || 0,
          stock: stock || 0,
          image: emoji || "📦",
          imageUrl: imageUrl || "",
          imageUrl2: imageUrl2 || "",
          rating: 4.5,
          reviews: 0,
          inStock,
          badge: null,
          qrId: "",
          qrPassword: "",
          trackingStatus: "Received",
          ownerGender: "none"
        };

        console.log('💾 [OWNER PORTAL] Saving product to database...');

        // Save to database ONLY
        const response = await fetch(`${this.API_URL}/products`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newProduct)
        });

        if (response.ok) {
          const savedProduct = await response.json();
          console.log('✅ [OWNER PORTAL] Product saved to database:', savedProduct);

          // Add to local array (no localStorage)
          this.products.push(savedProduct);

          alert("✅ Product saved to database successfully!");
        } else {
          const errorText = await response.text();
          console.error('❌ [OWNER PORTAL] Database save failed:', errorText);
          throw new Error(`Failed to save product: ${errorText}`);
        }

        console.log('🔄 Product saved to database, main website will see it');
      }

      this.renderPage("admin-products");
    } catch (error) {
      console.error('❌ Error saving product:', error);

      let errorMessage = error.message;

      if (error.message.includes('timeout') || error.message.includes('timed out')) {
        alert(`⏰ Database operation timed out!\n\nThis usually means:\n• Slow internet connection\n• Database server is busy\n\nPlease try again in a few moments.`);
      } else if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
        alert(`🌐 Network connection error!\n\nPlease check:\n• Your internet connection\n• Server is running\n• Try refreshing the page`);
      } else if (error.message.includes('offline') || error.message.includes('not available')) {
        alert(`📡 Database is currently offline!\n\nThe server is running but can't connect to the database.\n\nPlease try again later.`);
      } else {
        alert(`❌ Error saving product:\n\n${errorMessage}\n\nPlease check your connection and try again.`);
      }
    } finally {
      // Restore button state
      const saveButton = document.querySelector('[data-action="save-product"]');
      if (saveButton) {
        saveButton.textContent = this.editingProductId ? 'Update Product' : 'Add Product';
        saveButton.disabled = false;
      }
    }
  }

  // Background sync method for product updates
  async syncProductUpdateToDatabase(mongoId, updatedProduct) {
    try {
      const response = await fetch(`${this.API_URL}/products/${mongoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedProduct)
      });

      if (response.ok) {
        const savedProduct = await response.json();

        // Update local storage with response from database
        const index = this.products.findIndex(p => (p._id || p.id) === mongoId);
        if (index !== -1) {
          this.products[index] = savedProduct;
          localStorage.setItem('manjula_products', JSON.stringify(this.products));
        }

        console.log('✅ Product update synced to database successfully');
      } else {
        console.error('❌ Failed to sync product update to database');
      }
    } catch (error) {
      console.error('❌ Background update sync error:', error);
    }
  }

  // Background sync method - doesn't block UI
  async syncProductToDatabase(product) {
    try {
      console.log('🔄 [OWNER PORTAL] Starting database sync for product:', product.name);

      const productForDB = { ...product };
      delete productForDB.id; // Remove temporary ID, let MongoDB generate _id

      const response = await fetch(`${this.API_URL}/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(productForDB)
      });

      if (response.ok) {
        const savedProduct = await response.json();
        console.log('✅ [OWNER PORTAL] Product saved to database:', savedProduct);

        // Update local storage with real database product
        const index = this.products.findIndex(p => p.id === product.id);
        if (index !== -1) {
          this.products[index] = savedProduct;
          localStorage.setItem('manjula_products', JSON.stringify(this.products));
          console.log('✅ [OWNER PORTAL] Local storage updated with database product');
        }

        console.log('✅ Product synced to database successfully - main website should see it now!');
      } else {
        const errorText = await response.text();
        console.error('❌ Failed to sync product to database:', errorText);
      }
    } catch (error) {
      console.error('❌ Background sync error:', error);
    }
  }

  async deleteProduct(productId) {
    if (confirm("Are you sure you want to delete this product?")) {
      try {
        const productIdStr = String(productId);
        const product = this.products.find(p => String(p.id) === productIdStr || String(p._id) === productIdStr);
        if (!product) {
          alert('Product not found');
          return;
        }

        const mongoId = product._id || product.id;
        console.log('💾 [OWNER PORTAL] Deleting product from database...');

        // Delete from database ONLY
        const response = await fetch(`${this.API_URL}/products/${mongoId}`, {
          method: 'DELETE'
        });

        if (response.ok) {
          console.log('✅ [OWNER PORTAL] Product deleted from database');

          // Remove from local array (no localStorage)
          this.products = this.products.filter((p) => String(p.id) !== productIdStr && String(p._id) !== productIdStr);

          this.renderPage("admin-products");
          alert('✅ Product deleted from database successfully!');
        } else {
          const errorText = await response.text();
          console.error('❌ [OWNER PORTAL] Database delete failed:', errorText);
          throw new Error(`Failed to delete product: ${errorText}`);
        }

        console.log('🔄 Product deleted from database, main website will see changes');
      } catch (error) {
        console.error('❌ Error deleting product:', error);
        alert('❌ Error deleting product: ' + error.message);
      }
    }
  }

  // Background sync method for product deletion
  async syncProductDeleteToDatabase(mongoId) {
    try {
      const response = await fetch(`${this.API_URL}/products/${mongoId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        console.log('✅ Product deletion synced to database successfully');
      } else {
        console.error('❌ Failed to sync product deletion to database');
      }
    } catch (error) {
      console.error('❌ Background delete sync error:', error);
    }
  }

  handleImageUpload(event, imageNumber = 1) {
    const file = event.target.files[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        const base64Image = e.target.result
        if (imageNumber === 1) {
          document.getElementById("productImageUrl").value = base64Image
        } else if (imageNumber === 2) {
          document.getElementById("productImageUrl2").value = base64Image
        }
      }
      reader.readAsDataURL(file)
    }
  }

  // ── Spare Parts Used in Tracking (shared between Create & Edit) ──────────

  _getTrackingSpareConfig(mode = 'new') {
    if (mode === 'edit') {
      return {
        mode: 'edit',
        prop: 'editTrackingSpares',
        inputId: 'editSparePartScanInput',
        dropdownId: 'editSparePartsSuggestionsDropdown',
        listId: 'editSparePartsUsedList'
      };
    }
    return {
      mode: 'new',
      prop: 'newTrackingSpares',
      inputId: 'sparePartScanInput',
      dropdownId: 'sparePartsSuggestionsDropdown',
      listId: 'sparePartsUsedList'
    };
  }

  _getLiveTrackingSpareItem(sp) {
    if (!sp) return null;
    const itemId = sp.itemId || '';
    const partCode = (sp.partId || '').trim().toLowerCase();
    if (sp.type === 'display') {
      return (this.displayStock || []).find(d =>
        (itemId && d.stockItemId === itemId) ||
        (partCode && ((d.barcode || '').trim().toLowerCase() === partCode || (d.displayId || '').trim().toLowerCase() === partCode))
      ) || null;
    }
    return (this.sparePartsStock || []).find(s =>
      (itemId && s.partItemId === itemId) ||
      (partCode && (s.partId || '').trim().toLowerCase() === partCode)
    ) || null;
  }

  _getPendingTrackingSpareStock(itemId, type, mode = 'new', partCode = '') {
    const liveItem = this._getLiveTrackingSpareItem({ itemId, type, partId: partCode });
    const liveStock = this._getInventoryLiveQty(liveItem);
    const cfg = this._getTrackingSpareConfig(mode);
    const curList = this[cfg.prop] || [];
    const curSelected = curList.some(sp => sp.itemId === itemId) ? 1 : 0;
    if (mode === 'edit') {
      const prevSelected = (this._editingTrackingPrevSpares || []).some(sp => sp.itemId === itemId) ? 1 : 0;
      return Math.max(0, liveStock + prevSelected - curSelected);
    }
    return Math.max(0, liveStock - curSelected);
  }

  _renderTrackingSparePartsItemsHTML(items, mode = 'new') {
    if (!items || items.length === 0) {
      return '<div style="color:#94a3b8; font-size:11px; text-align:center; padding:4px 0;">No items added yet.</div>';
    }
    const safeMode = this._escapeJsAttr(mode);
    return items.map((sp, i) => {
      const liveItem = this._getLiveTrackingSpareItem(sp);
      const resolvedId = liveItem ? (sp.type === 'display' ? liveItem.stockItemId : liveItem.partItemId) : sp.itemId;
      const displayStock = liveItem
        ? this._getPendingTrackingSpareStock(resolvedId, sp.type, mode, sp.partId)
        : (sp.stock !== undefined && sp.stock !== null ? sp.stock : null);
      const stockColor = Number(displayStock) > 0 ? '#34d399' : '#f87171';
      return `
      <div style="display:flex; align-items:center; justify-content:space-between; background:#1e293b; border-radius:6px; padding:6px 10px; margin-bottom:4px; gap:8px;">
        <div style="min-width:0;">
          <span style="color:#f8fafc; font-weight:700; font-size:12px;">${this.escapeHtml(sp.partName)}</span>
          <span style="background:${sp.type === 'display' ? '#0e4a2a' : '#1e3a5f'}; color:${sp.type === 'display' ? '#34d399' : '#38bdf8'}; font-size:10px; font-weight:700; padding:2px 6px; border-radius:4px; margin-left:6px;">${sp.type === 'display' ? '🖥️ Display' : '🔩 Spare'}</span>
          ${sp.partId ? `<span style="color:#94a3b8; font-size:11px; margin-left:6px;">ID: ${this.escapeHtml(sp.partId)}</span>` : ''}
          ${displayStock !== null ? `<span style="color:${stockColor}; font-size:11px; font-weight:700; margin-left:6px;">Stock: ${displayStock}</span>` : ''}
        </div>
        <button type="button" onclick="app.removeSparePartFromTracking(${i}, '${safeMode}')" style="background:transparent; border:none; color:#ef4444; font-size:14px; cursor:pointer; flex-shrink:0;">🗑️</button>
      </div>`;
    }).join('');
  }

  _renderTrackingSparePartsSectionHTML(mode = 'new') {
    const cfg = this._getTrackingSpareConfig(mode);
    const items = this[cfg.prop] || [];
    const safeMode = this._escapeJsAttr(cfg.mode);
    const wrapStyle = mode === 'edit'
      ? 'grid-column:1/-1; background:#0f172a; border:1px solid #334155; border-radius:8px; padding:12px;'
      : 'margin-bottom:10px; background:rgba(15,23,42,0.6); border:1px solid #334155; border-radius:8px; padding:10px 12px;';
    return `
      <div style="${wrapStyle}">
        <label style="font-size:12px; font-weight:700; color:#38bdf8; display:block; margin-bottom:6px;">🔩 Spare Parts Used (Optional)</label>
        <div style="position:relative; display:flex; gap:6px; margin-bottom:6px;">
          <div style="flex:1; position:relative;">
            <input type="text" id="${cfg.inputId}" placeholder="Type display or spare part name / barcode..."
              style="width:100%; padding:7px 10px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:7px; font-size:12px; font-family:monospace; box-sizing:border-box;"
              oninput="app._showSparePartsSuggestions(this.value, '${safeMode}')"
              onkeydown="if(event.key==='Enter'){event.preventDefault();app.addSparePartToTracking('${safeMode}');}"
              autocomplete="off">
            <div id="${cfg.dropdownId}" style="display:none; position:absolute; left:0; right:0; top:100%; z-index:10050; background:#1e293b; border:1px solid #38bdf8; border-radius:0 0 8px 8px; max-height:200px; overflow-y:auto;"></div>
          </div>
          <button type="button" onclick="app.addSparePartToTracking('${safeMode}')"
            style="background:#0ea5e9; color:#fff; border:none; border-radius:7px; padding:7px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">➕ Add</button>
        </div>
        <div id="${cfg.listId}">
          ${this._renderTrackingSparePartsItemsHTML(items, cfg.mode)}
        </div>
      </div>
    `;
  }

  _showSparePartsSuggestions(query, mode = 'new') {
    const cfg = this._getTrackingSpareConfig(mode);
    const dropdown = document.getElementById(cfg.dropdownId);
    if (!dropdown) return;
    const q = (query || '').trim().toLowerCase();
    if (!q) { dropdown.style.display = 'none'; return; }

    // Collect matches from spare parts + display stock using live remaining stock
    const results = [];
    (this.sparePartsStock || []).forEach(sp => {
      if (
        (sp.partName || '').toLowerCase().includes(q) ||
        (sp.partId || '').toLowerCase().includes(q)
      ) {
        results.push({
          itemId: sp.partItemId,
          name: sp.partName,
          code: sp.partId,
          stock: this._getPendingTrackingSpareStock(sp.partItemId, 'spare', cfg.mode, sp.partId),
          type: 'spare'
        });
      }
    });
    (this.displayStock || []).forEach(d => {
      if (
        (d.displayName || '').toLowerCase().includes(q) ||
        (d.barcode || '').toLowerCase().includes(q) ||
        (d.displayId || '').toLowerCase().includes(q)
      ) {
        const code = d.barcode || d.displayId;
        results.push({
          itemId: d.stockItemId,
          name: d.displayName,
          code,
          stock: this._getPendingTrackingSpareStock(d.stockItemId, 'display', cfg.mode, code),
          type: 'display'
        });
      }
    });

    if (results.length === 0) { dropdown.style.display = 'none'; return; }

    const safeMode = this._escapeJsAttr(cfg.mode);
    dropdown.innerHTML = results.slice(0, 12).map(r => `
      <div onmousedown="event.preventDefault(); app._selectSparePartSuggestion('${this._escapeJsAttr(r.code || r.name)}', '${safeMode}', '${this._escapeJsAttr(r.itemId || '')}', '${this._escapeJsAttr(r.type)}')"
        style="padding:8px 12px; cursor:pointer; border-bottom:1px solid #334155; display:flex; align-items:center; justify-content:space-between;"
        onmouseover="this.style.background='#0f172a'" onmouseout="this.style.background=''">
        <div>
          <span style="color:#f8fafc; font-size:13px; font-weight:600;">${this.escapeHtml(r.name)}</span>
          <span style="background:${r.type === 'display' ? '#0e4a2a' : '#1e3a5f'}; color:${r.type === 'display' ? '#34d399' : '#38bdf8'}; font-size:10px; font-weight:700; padding:1px 5px; border-radius:3px; margin-left:6px;">${r.type === 'display' ? '🖥️ Display' : '🔩 Spare'}</span>
          <span style="color:#64748b; font-size:11px; margin-left:6px;">${this.escapeHtml(r.code || '')}</span>
        </div>
        <span style="color:${r.stock > 0 ? '#34d399' : '#f87171'}; font-size:11px; font-weight:700; white-space:nowrap;">Stock: ${r.stock}</span>
      </div>
    `).join('');
    dropdown.style.display = 'block';

    // Close dropdowns when clicking outside
    if (!this._spareDropdownListener) {
      this._spareDropdownListener = (e) => {
        ['new', 'edit'].forEach(m => {
          const c = this._getTrackingSpareConfig(m);
          if (!e.target.closest(`#${c.dropdownId}`) && e.target.id !== c.inputId) {
            const dd = document.getElementById(c.dropdownId);
            if (dd) dd.style.display = 'none';
          }
        });
      };
      document.addEventListener('mousedown', this._spareDropdownListener);
    }
  }

  _selectSparePartSuggestion(code, mode = 'new', explicitItemId = '', explicitType = '') {
    const cfg = this._getTrackingSpareConfig(mode);
    const input = document.getElementById(cfg.inputId);
    if (input) { input.value = code; input.focus(); }
    const dd = document.getElementById(cfg.dropdownId);
    if (dd) dd.style.display = 'none';
    this.addSparePartToTracking(cfg.mode, explicitItemId, explicitType);
  }

  addSparePartToTracking(mode = 'new', explicitItemId = '', explicitType = '') {
    const cfg = this._getTrackingSpareConfig(mode);
    const input = document.getElementById(cfg.inputId);
    const query = (input?.value || '').trim().toLowerCase();
    if (!query && !explicitItemId) return;

    // Resolve by explicit ID+type from suggestion click first, then exact/partial code or name match
    let match = null;
    let matchType = null;

    if (explicitItemId && explicitType) {
      if (explicitType === 'display') {
        match = (this.displayStock || []).find(d => d.stockItemId === explicitItemId) || null;
        if (match) matchType = 'display';
      } else {
        match = (this.sparePartsStock || []).find(sp => sp.partItemId === explicitItemId) || null;
        if (match) matchType = 'spare';
      }
    }

    if (!match && query) {
      const exactSpare = (this.sparePartsStock || []).find(sp =>
        (sp.partId || '').toLowerCase() === query ||
        (sp.partName || '').toLowerCase() === query
      );
      const sparePart = exactSpare || (this.sparePartsStock || []).find(sp =>
        (sp.partId || '').toLowerCase().includes(query) ||
        (sp.partName || '').toLowerCase().includes(query)
      );
      const exactDisplay = (this.displayStock || []).find(d =>
        (d.barcode || '').toLowerCase() === query ||
        (d.displayId || '').toLowerCase() === query ||
        (d.displayName || '').toLowerCase() === query
      );
      const displayItem = exactDisplay || (this.displayStock || []).find(d =>
        (d.barcode || '').toLowerCase().includes(query) ||
        (d.displayId || '').toLowerCase().includes(query) ||
        (d.displayName || '').toLowerCase().includes(query)
      );

      if (exactSpare) {
        match = exactSpare;
        matchType = 'spare';
      } else if (exactDisplay) {
        match = exactDisplay;
        matchType = 'display';
      } else if (sparePart) {
        match = sparePart;
        matchType = 'spare';
      } else if (displayItem) {
        match = displayItem;
        matchType = 'display';
      }
    }

    const list = document.getElementById(cfg.listId);

    const showMsg = (text, color) => {
      if (!list) return;
      const msg = document.createElement('div');
      msg.style.cssText = `color:${color};font-size:12px;padding:4px 0;`;
      msg.textContent = text;
      list.prepend(msg);
      setTimeout(() => msg.remove(), 3000);
    };

    const itemName = matchType === 'display' ? (match?.displayName) : (match?.partName);
    const itemId = matchType === 'display' ? (match?.stockItemId) : (match?.partItemId);
    const itemCode = matchType === 'display' ? (match?.barcode || match?.displayId) : (match?.partId);
    const availBeforeAdd = match ? this._getPendingTrackingSpareStock(itemId, matchType, cfg.mode, itemCode) : 0;

    if (!match) { showMsg(`⚠️ No item found for: "${(input?.value || '').trim()}"`, '#f87171'); if (input) input.value = ''; return; }
    if ((this[cfg.prop] || []).find(sp => sp.itemId === itemId)) {
      showMsg(`ℹ️ "${itemName}" already added.`, '#facc15'); if (input) input.value = ''; return;
    }
    if (availBeforeAdd <= 0) { showMsg(`⚠️ "${itemName}" is out of stock!`, '#f97316'); if (input) input.value = ''; return; }

    if (!this[cfg.prop]) this[cfg.prop] = [];
    this[cfg.prop].push({
      itemId,
      partName: itemName,
      partId: itemCode,
      stock: Math.max(0, availBeforeAdd - 1),
      type: matchType   // 'spare' or 'display'
    });
    if (input) input.value = '';
    const dd = document.getElementById(cfg.dropdownId);
    if (dd) dd.style.display = 'none';
    this._renderSparePartsUsedList(cfg.mode);
    if (input && typeof input.focus === 'function') input.focus();
  }

  removeSparePartFromTracking(idx, mode = 'new') {
    const cfg = this._getTrackingSpareConfig(mode);
    if (!this[cfg.prop]) return;
    this[cfg.prop].splice(idx, 1);
    this._renderSparePartsUsedList(cfg.mode);
  }

  _renderSparePartsUsedList(mode = 'new') {
    const cfg = this._getTrackingSpareConfig(mode);
    const list = document.getElementById(cfg.listId);
    if (!list) return;
    list.innerHTML = this._renderTrackingSparePartsItemsHTML(this[cfg.prop] || [], cfg.mode);
  }

  async _refreshTrackingStockCaches(onDone) {
    const seq = this._stockMutationSeq || 0;
    try {
      const [dsRes, spRes] = await Promise.all([
        fetch(`${this.API_URL}/display-stock`).catch(() => null),
        fetch(`${this.API_URL}/spare-parts`).catch(() => null)
      ]);
      if ((this._stockMutationSeq || 0) !== seq) return;
      if (dsRes && dsRes.ok) {
        const dsData = await dsRes.json();
        if (Array.isArray(dsData) && (this._stockMutationSeq || 0) === seq) {
          dsData.sort((a, b) => (a.displayName || '').trim().toLowerCase().localeCompare((b.displayName || '').trim().toLowerCase()));
          this.displayStock = dsData;
        }
      }
      if (spRes && spRes.ok) {
        const spData = await spRes.json();
        if (Array.isArray(spData) && (this._stockMutationSeq || 0) === seq) {
          this.sparePartsStock = spData;
          this.spareParts = spData;
        }
      }
      if (typeof onDone === 'function') onDone();
    } catch (_) { }
  }

  async _adjustTrackingSpareStock(sp, delta, qrId, notePrefix) {
    if (!sp || !delta) return;
    this._stockMutationSeq = (this._stockMutationSeq || 0) + 1;
    try {
      const targetItem = this._getLiveTrackingSpareItem(sp);
      if (!targetItem) return;
      const curQty = this._getInventoryLiveQty(targetItem);
      if (delta < 0 && curQty <= 0) return;

      const hasEmpty = Number(targetItem.emptyQty) > 0;
      const nextQty = Math.max(0, curQty + delta);
      const nextStock = hasEmpty ? (Number(targetItem.stock) || 0) : nextQty;
      const historyEntry = {
        change: delta,
        stockAfter: nextQty,
        date: new Date().toLocaleDateString('en-IN'),
        note: `${notePrefix}: ${qrId}`
      };

      const url = sp.type === 'display'
        ? `${this.API_URL}/display-stock/${targetItem.stockItemId}`
        : `${this.API_URL}/spare-parts/${targetItem.partItemId}`;

      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta, inputQty: nextQty, stock: nextStock, historyEntry })
      });
      if (!res.ok) {
        console.warn(`⚠️ Stock PATCH returned HTTP ${res.status} for ${sp.partName}`);
        return;
      }
      const updated = await res.json().catch(() => null);
      if (updated && typeof updated === 'object') {
        Object.assign(targetItem, updated);
      } else {
        targetItem.inputQty = nextQty;
        targetItem.stock = nextStock;
      }
      console.log(`✅ Updated ${sp.type === 'display' ? 'display' : 'spare'} Qty (${delta > 0 ? '+' : ''}${delta}): ${sp.partName} → ${this._getInventoryLiveQty(targetItem)} (Tally: ${targetItem.stock})`);
    } catch (spErr) {
      console.warn(`⚠️ Failed to update stock for ${sp.partName}:`, spErr);
    }
  }

  // Tracking Management Methods
  async saveNewTracking() {
    const qrId = document.getElementById("newTrackingQRId")?.value?.trim();
    const password = document.getElementById("newTrackingPassword")?.value?.trim();
    const customer = document.getElementById("newTrackingCustomer")?.value?.trim();
    const device = document.getElementById("newTrackingDevice")?.value?.trim();
    const contact = document.getElementById("newTrackingContact")?.value?.trim();
    const address = document.getElementById("newTrackingAddress")?.value?.trim();
    const dateIn = document.getElementById("newTrackingDateIn")?.value?.trim();
    const dateOut = document.getElementById("newTrackingDateOut")?.value?.trim();
    const issue = document.getElementById("newTrackingIssue")?.value?.trim();
    const status = document.getElementById("newTrackingStatus")?.value;
    const days = document.getElementById("newTrackingDays")?.value;
    const amount = document.getElementById("newTrackingAmount")?.value?.trim();
    const discount = document.getElementById("newTrackingDiscount")?.value?.trim();
    const advance = document.getElementById("newTrackingAdvance")?.value?.trim();
    const paidAmount = document.getElementById("newTrackingPaid")?.value?.trim();
    const totalReceived = document.getElementById("newTrackingTotalReceived")?.value?.trim();
    const balance = document.getElementById("newTrackingBalance")?.value?.trim();
    const imei = document.getElementById("newTrackingIMEI")?.value?.trim() || '';
    if (!qrId || !password || !customer || !device || !issue || !amount) {
      alert("Please fill all required fields: QR ID, Password, Customer Name, Device Model, Issue Description, and Full Price");
      return;
    }

    if (this.trackingData.find((t) => t.qrId === qrId)) {
      alert("This QR ID already exists. Please use a unique QR ID.");
      return;
    }

    try {
      // Show loading indicator
      const saveButton = document.querySelector('[data-action="save-new-tracking"]');
      const originalText = saveButton.textContent;
      saveButton.textContent = 'Saving...';
      saveButton.disabled = true;

      const currentDate = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });

      const newTracking = {
        qrId: qrId,
        qrPassword: password,
        customerName: customer,
        productName: device,
        deviceModel: device,
        contact: contact,
        address: address || '',
        dateIn: dateIn || currentDate,
        dateOut: dateOut || '',
        status: status,
        issue: issue,
        estimatedDays: Number.parseInt(days) || 0,
        amount: Number.parseInt(amount) || 0,
        discount: Number.parseInt(discount) || 0,
        advanceAmount: Number.parseInt(advance) || 0,
        paidAmount: Number.parseInt(paidAmount) || 0,
        totalReceived: Number.parseInt(totalReceived) || 0,
        balanceAmount: Number.parseInt(balance) || Math.max(0, (Number.parseInt(amount) || 0) - (Number.parseInt(discount) || 0)) || 0,
        imsi: null,
        imei: imei || null,
        sparePartsUsed: (this.newTrackingSpares || []).map(sp => ({ ...sp })),
        createdAt: currentDate,
        completedAt: null,
        lastUpdated: new Date().toLocaleDateString('en-IN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      };

      // 1. Save to local storage IMMEDIATELY (instant)
      this.trackingData.push(newTracking);

      // 2. Deduct stock for each spare part / display item used
      if (this.newTrackingSpares && this.newTrackingSpares.length > 0) {
        for (const sp of this.newTrackingSpares) {
          await this._adjustTrackingSpareStock(sp, -1, qrId, 'Used in service');
        }
        this.newTrackingSpares = [];
        this._renderSparePartsUsedList('new');
      }

      // 2b. Show SUCCESS popup
      alert("✅ Tracking record created successfully!\n\nQR ID: " + qrId + "\nPassword: " + password + "\nAmount: ₹" + amount + "\n\nShare these details with your customer for tracking.");

      // 3. Clear form and render page immediately
      document.getElementById("newTrackingQRId").value = "";
      document.getElementById("newTrackingPassword").value = "";
      document.getElementById("newTrackingCustomer").value = "";
      document.getElementById("newTrackingDevice").value = "";
      document.getElementById("newTrackingContact").value = "";
      if (document.getElementById("newTrackingAddress")) document.getElementById("newTrackingAddress").value = "";
      if (document.getElementById("newTrackingDateIn")) document.getElementById("newTrackingDateIn").value = "";
      if (document.getElementById("newTrackingDateOut")) document.getElementById("newTrackingDateOut").value = "";
      document.getElementById("newTrackingIssue").value = "";
      document.getElementById("newTrackingDays").value = "0";
      document.getElementById("newTrackingAmount").value = "";
      if (document.getElementById("newTrackingDiscount")) document.getElementById("newTrackingDiscount").value = "";
      if (document.getElementById("newTrackingAdvance")) document.getElementById("newTrackingAdvance").value = "";
      if (document.getElementById("newTrackingPaid")) document.getElementById("newTrackingPaid").value = "";
      if (document.getElementById("newTrackingTotalReceived")) document.getElementById("newTrackingTotalReceived").value = "";
      if (document.getElementById("newTrackingBalance")) document.getElementById("newTrackingBalance").value = "";
      if (document.getElementById("newTrackingIMEI")) document.getElementById("newTrackingIMEI").value = "";

      this.toggleTrackingForm();
      this.renderPage("admin-tracking");

      // 4. Sync to database in background (don't wait for it)
      this.syncTrackingToDatabase(newTracking).catch(error => {
        console.error('❌ Background tracking sync failed:', error);
      });

      console.log('🔄 Tracking saved locally, syncing to database in background');
    } catch (error) {
      console.error('Error saving tracking:', error);
      alert('❌ Error saving tracking: ' + error.message + '\n\nPlease check your internet connection and try again.');
    } finally {
      // Restore button state
      const saveButton = document.querySelector('[data-action="save-new-tracking"]');
      if (saveButton) {
        saveButton.textContent = 'Save Tracking';
        saveButton.disabled = false;
      }
    }
  }

  // Background sync method for tracking
  async syncTrackingToDatabase(tracking) {
    try {
      const response = await fetch(`${this.API_URL}/tracking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tracking)
      });

      if (response.ok) {
        console.log('✅ Tracking synced to database successfully');
      } else {
        console.error('❌ Failed to sync tracking to database');
      }
    } catch (error) {
      console.error('❌ Background tracking sync error:', error);
    }
  }

  showEditTrackingModal(qrId) {
    const t = this.trackingData.find(t => t.qrId === qrId);
    if (!t) return;

    const prevSpares = Array.isArray(t.sparePartsUsed) ? t.sparePartsUsed.map(sp => ({ ...sp })) : [];
    this._editingTrackingPrevSpares = prevSpares.map(sp => ({ ...sp }));
    this.editTrackingSpares = prevSpares;
    if (typeof this._refreshTrackingStockCaches === 'function') {
      this._refreshTrackingStockCaches(() => {
        if (document.getElementById('editTrackingModal')) {
          this._renderSparePartsUsedList('edit');
        }
      });
    }

    const existing = document.getElementById('editTrackingModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="editTrackingModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:14px;padding:28px;max-width:540px;width:100%;max-height:90vh;overflow-y:auto;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
          <h3 style="font-size:18px;font-weight:800;color:#111;margin-bottom:20px;">✏️ Edit Tracking Record</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Contact Number</label>
              <input id="et_contact" class="input" value="${t.contact || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Customer Name *</label>
              <input id="et_customerName" class="input" value="${t.customerName || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Address</label>
              <input id="et_address" class="input" value="${t.address || ''}" placeholder="Enter customer address" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Device / Product Name *</label>
              <input id="et_productName" class="input" value="${t.productName || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Full Price (₹)</label>
              <input id="et_amount" class="input" type="number" value="${t.amount || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;"
                oninput="var f=Number(this.value)||0;var a=Number(document.getElementById('et_advance').value)||0;var p=Number(document.getElementById('et_paid').value)||0;var tot=a+p;document.getElementById('et_total').value=tot;document.getElementById('et_balance').value=Math.max(0,f-tot);">
              <small style="color:#6b7280;font-size:10px;">Owner reference — not in daily sales</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Advance Received (₹)</label>
              <input id="et_advance" class="input" type="number" value="${t.advanceAmount || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;"
                oninput="var f=Number(document.getElementById('et_amount').value)||0;var a=Number(this.value)||0;var p=Number(document.getElementById('et_paid').value)||0;var tot=a+p;document.getElementById('et_total').value=tot;document.getElementById('et_balance').value=Math.max(0,f-tot);">
              <small style="color:#10b981;font-size:10px;">Amount paid at drop-off → shows in Today's Sales</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Paid Amount (₹) <span style="color:#059669;">(balance received)</span></label>
              <input id="et_paid" class="input" type="number" value="${Number(t.paidAmount) || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;"
                oninput="var f=Number(document.getElementById('et_amount').value)||0;var a=Number(document.getElementById('et_advance').value)||0;var p=Number(this.value)||0;var tot=a+p;document.getElementById('et_total').value=tot;document.getElementById('et_balance').value=Math.max(0,f-tot); if(p > 0 && !document.getElementById('et_balancePaidDate').value) { document.getElementById('et_balancePaidDate').value = new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'2-digit',year:'numeric'}); }">
              <small style="color:#059669;font-size:10px;">Amount paid when customer collects → shows in Today's Sales</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Balance Paid Date</label>
              <input id="et_balancePaidDate" class="input" type="text" placeholder="DD/MM/YYYY" value="${t.balancePaidDate || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
              <small style="color:#6b7280;font-size:10px;">Date of balance payment (DD/MM/YYYY)</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Total Received (₹)</label>
              <input id="et_total" class="input" type="number" value="${Number(t.totalReceived) || (Number(t.advanceAmount || 0) + Number(t.paidAmount || 0))}" readonly style="width:100%;color:#059669;background:#f0fdf4;border:1px solid #d1d5db;font-weight:700;">
              <small style="color:#6b7280;font-size:10px;">Advance + Paid (auto)</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Balance Amount (₹)</label>
              <input id="et_balance" class="input" type="number"
                value="${Math.max(0, Number(t.amount || 0) - Number(t.advanceAmount || 0) - Number(t.paidAmount || 0))}"
                readonly style="width:100%;color:#dc2626;background:#fef2f2;border:1px solid #d1d5db;font-weight:700;">
              <small style="color:#6b7280;font-size:10px;">Full − Advance − Paid (auto)</small>
            </div>
            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Estimated Completion</label>
              <select id="et_estimatedDays" class="input" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
                <option value="0" ${(t.estimatedDays || 0) == 0 ? 'selected' : ''}>📅 Same Day</option>
                <option value="1" ${(t.estimatedDays || 0) == 1 ? 'selected' : ''}>1 Day</option>
                <option value="2" ${(t.estimatedDays || 0) == 2 ? 'selected' : ''}>2 Days</option>
                <option value="3" ${(t.estimatedDays || 0) == 3 ? 'selected' : ''}>3 Days</option>
                <option value="4" ${(t.estimatedDays || 0) == 4 ? 'selected' : ''}>4 Days</option>
                <option value="5" ${(t.estimatedDays || 0) == 5 ? 'selected' : ''}>5 Days</option>
                <option value="7" ${(t.estimatedDays || 0) == 7 ? 'selected' : ''}>1 Week</option>
                <option value="10" ${(t.estimatedDays || 0) == 10 ? 'selected' : ''}>10 Days</option>
                <option value="14" ${(t.estimatedDays || 0) == 14 ? 'selected' : ''}>2 Weeks</option>
                <option value="30" ${(t.estimatedDays || 0) == 30 ? 'selected' : ''}>1 Month</option>
              </select>
            </div>            <div>
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">QR Password</label>
              <input id="et_qrPassword" class="input" value="${t.qrPassword || ''}" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;">
            </div>
            <div style="grid-column:1/-1;">
              <label style="font-size:12px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Issue Description *</label>
              <textarea id="et_issue" class="input" rows="3" style="width:100%;color:#111;background:#f8fafc;border:1px solid #d1d5db;resize:vertical;">${t.issue || ''}</textarea>
            </div>
            ${this._renderTrackingSparePartsSectionHTML('edit')}
          </div>
          <div style="display:flex;gap:10px;margin-top:20px;">
            <button onclick="app.saveEditTracking('${t.qrId}')"
              style="flex:1;background:#dc2626;color:#fff;border:none;border-radius:8px;padding:11px;font-size:14px;font-weight:700;cursor:pointer;">
              💾 Save Changes
            </button>
            <button onclick="app.editTrackingSpares=[]; app._editingTrackingPrevSpares=[]; document.getElementById('editTrackingModal').remove()"
              style="flex:1;background:#f1f5f9;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:11px;font-size:14px;font-weight:600;cursor:pointer;">
              ✕ Cancel
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  async saveEditTracking(qrId) {
    const customerName = document.getElementById('et_customerName')?.value?.trim();
    const productName = document.getElementById('et_productName')?.value?.trim();
    const issue = document.getElementById('et_issue')?.value?.trim();

    if (!customerName || !productName || !issue) {
      alert('Please fill in Customer Name, Device Name and Issue.');
      return;
    }

    const existingRecord = (this.trackingData || []).find(t => t.qrId === qrId);
    const prevSpares = Array.isArray(existingRecord?.sparePartsUsed) ? existingRecord.sparePartsUsed : [];
    const nextSpares = (this.editTrackingSpares || []).map(sp => ({ ...sp }));

    const paidAmt = Number(document.getElementById('et_paid')?.value) || 0;
    const updatedData = {
      customerName,
      productName,
      contact: document.getElementById('et_contact')?.value?.trim(),
      address: document.getElementById('et_address')?.value?.trim(),
      amount: Number(document.getElementById('et_amount')?.value) || 0,
      advanceAmount: Number(document.getElementById('et_advance')?.value) || 0,
      paidAmount: paidAmt,
      totalReceived: Number(document.getElementById('et_total')?.value) || 0,
      balanceAmount: Number(document.getElementById('et_balance')?.value) || 0,
      balancePaidDate: document.getElementById('et_balancePaidDate')?.value?.trim() || (paidAmt > 0 ? new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''),
      estimatedDays: Number(document.getElementById('et_estimatedDays')?.value) || 0,
      qrPassword: document.getElementById('et_qrPassword')?.value?.trim(),
      issue,
      sparePartsUsed: nextSpares
    };

    try {
      const response = await fetch(`${this.API_URL}/tracking/${qrId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedData)
      });

      if (response.ok) {
        const prevIds = new Set(prevSpares.map(sp => sp.itemId).filter(Boolean));
        const nextIds = new Set(nextSpares.map(sp => sp.itemId).filter(Boolean));

        for (const sp of nextSpares) {
          if (sp.itemId && !prevIds.has(sp.itemId)) {
            await this._adjustTrackingSpareStock(sp, -1, qrId, 'Used in service (Edit)');
          }
        }
        for (const sp of prevSpares) {
          if (sp.itemId && !nextIds.has(sp.itemId)) {
            await this._adjustTrackingSpareStock(sp, 1, qrId, 'Removed from service (Edit)');
          }
        }

        const updated = await response.json();
        const idx = this.trackingData.findIndex(t => t.qrId === qrId);
        if (idx !== -1) this.trackingData[idx] = { ...this.trackingData[idx], ...updated, sparePartsUsed: nextSpares };
        this.editTrackingSpares = [];
        this._editingTrackingPrevSpares = [];
        document.getElementById('editTrackingModal')?.remove();
        this.renderTrackingListOnly();
        alert('✅ Tracking record updated!');
      } else {
        alert('❌ Failed to update tracking record.');
      }
    } catch (error) {
      console.error('Error updating tracking:', error);
      alert('❌ Error updating tracking record.');
    }
  }

  async editTracking(qrId) {
    const tracking = this.trackingData.find((t) => t.qrId === qrId);
    if (!tracking) return;

    this.showStatusModal(tracking);
  }

  showStatusModal(tracking) {
    const statuses = [
      { value: 'Received', label: '📥 Received', desc: 'Device received at service center' },
      { value: 'Diagnostics', label: '🔍 Diagnostics', desc: 'Checking device issues' },
      { value: 'Return', label: '↩️ Return', desc: 'Device returned to customer' },
      { value: 'In Progress', label: '🔧 In Progress', desc: 'Repair work in progress' },
      { value: 'Parts Ordered', label: '📦 Parts Ordered', desc: 'Waiting for replacement parts' },
      { value: 'Quality Check', label: '✅ Quality Check', desc: 'Final testing' },
      { value: 'Ready for Pickup', label: '📢 Ready for Pickup', desc: 'Ready for collection' },
      { value: 'Completed', label: '🎉 Completed', desc: 'Service completed' },
      { value: 'Delivered', label: '🚚 Delivered', desc: 'Device delivered to customer' }
    ];

    // Which options to hide when Return is selected
    const returnOnlyStatuses = ['Return'];
    const hiddenWhenReturn = ['In Progress', 'Parts Ordered', 'Quality Check', 'Ready for Pickup', 'Completed', 'Delivered'];

    const hasPaidFull = (Number(tracking.amount || 0) - Number(tracking.discount || 0) - Number(tracking.advanceAmount || 0) - Number(tracking.paidAmount || 0)) <= 0;

    const modalHTML = `
      <div class="status-modal" id="statusModal">
        <div class="status-modal-content">
          <div class="status-modal-header">
            <div class="status-modal-title">Update Repair Status</div>
            <div class="status-modal-subtitle">
              QR: ${tracking.qrId} | Device: ${tracking.productName} | Customer: ${tracking.customerName}
            </div>
          </div>
          
          <div class="status-select-group">
            <label class="status-select-label">Select New Status</label>
            <select class="status-select" id="newStatusSelect" data-qr-id="${tracking.qrId}" onchange="app.onStatusSelectChange(this)">
              ${statuses.map(s => {
      const isDelivered = s.value === 'Delivered';
      const hideReturn = hiddenWhenReturn.includes(s.value) && tracking.status === 'Return';
      const hideDelivered = isDelivered && !hasPaidFull && tracking.status !== 'Delivered';
      const hide = hideReturn || hideDelivered;

      return `
                  <option value="${s.value}" ${s.value === tracking.status ? 'selected' : ''}
                    ${hide ? 'style="display:none"' : ''}>
                    ${s.label} - ${s.desc}
                  </option>
                `;
    }).join('')}
            </select>
          </div>

          <!-- Return warning banner (shown only when Return is selected) -->
          <div id="returnWarning" style="display:${tracking.status === 'Return' ? 'flex' : 'none'}; align-items:center; gap:10px; background:#fef2f2; border:1px solid #fca5a5; border-radius:8px; padding:10px 14px; margin-top:12px;">
            <span style="font-size:18px;">↩️</span>
            <span style="font-size:13px; color:#dc2626; font-weight:600;">Return selected — device will be returned to customer. Further repair steps are hidden.</span>
          </div>
          
          <div class="status-modal-actions">
            <button class="status-btn status-btn-cancel" onclick="app.closeStatusModal()">Cancel</button>
            <button class="status-btn status-btn-save" onclick="app.saveTrackingStatus('${tracking.qrId}')">Update Status</button>
          </div>
        </div>
      </div>
    `;

    const existingModal = document.getElementById('statusModal');
    if (existingModal) existingModal.remove();
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  // Called when the status dropdown changes — hides/shows options based on Return and Payment status
  onStatusSelectChange(selectEl) {
    const hiddenWhenReturn = ['In Progress', 'Parts Ordered', 'Quality Check', 'Ready for Pickup', 'Completed', 'Delivered'];
    const isReturn = selectEl.value === 'Return';
    const warning = document.getElementById('returnWarning');

    const qrId = selectEl.dataset.qrId;
    const tracking = this.trackingData.find(t => t.qrId === qrId);
    const hasPaidFull = tracking ? ((Number(tracking.amount || 0) - Number(tracking.discount || 0) - Number(tracking.advanceAmount || 0) - Number(tracking.paidAmount || 0)) <= 0) : true;

    Array.from(selectEl.options).forEach(opt => {
      if (hiddenWhenReturn.includes(opt.value)) {
        if (opt.value === 'Delivered' && !hasPaidFull) {
          opt.style.display = 'none';
        } else {
          opt.style.display = isReturn ? 'none' : '';
        }
      }
    });

    // Only reset if Return is active AND the currently selected value is one of the hidden ones
    if (isReturn && hiddenWhenReturn.includes(selectEl.value)) {
      selectEl.value = 'Return';
    }

    if (warning) warning.style.display = isReturn ? 'flex' : 'none';
  }

  closeStatusModal() {
    const modal = document.getElementById('statusModal');
    if (modal) {
      modal.remove();
    }
  }

  async saveTrackingStatus(qrId) {
    const newStatus = document.getElementById('newStatusSelect').value;
    const tracking = this.trackingData.find((t) => t.qrId === qrId);

    if (!tracking) return;

    // 1. Update local storage IMMEDIATELY (instant)
    tracking.status = newStatus;
    tracking.lastUpdated = new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    // Set completed date when status is changed to "Completed"
    if (newStatus === 'Completed' && !tracking.completedAt) {
      tracking.completedAt = new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    }
    // Set delivered date and auto-fill dateOut
    if (newStatus === 'Delivered' && !tracking.deliveredAt) {
      tracking.deliveredAt = new Date().toLocaleDateString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      });
      // Auto-fill dateOut with today if not already set
      if (!tracking.dateOut) {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        tracking.dateOut = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      }
    }
    // Set return date
    if (newStatus === 'Return' && !tracking.returnedAt) {
      tracking.returnedAt = new Date().toLocaleDateString('en-IN', {
        day: '2-digit', month: '2-digit', year: 'numeric'
      });
    }

    // 2. Show SUCCESS and render page immediately
    this.closeStatusModal();
    this.renderPage("admin-tracking");
    alert(`✅ Status updated to: ${newStatus}${newStatus === 'Completed' ? '\n✅ Completed date recorded!' : ''}`);

    // 3. Sync to database in background (don't wait for it)
    this.syncTrackingStatusToDatabase(qrId, newStatus, tracking.lastUpdated, tracking.completedAt, tracking.deliveredAt, tracking.dateOut).catch(error => {
      console.error('❌ Background tracking status sync failed:', error);
    });

    console.log('🔄 Tracking status updated locally, syncing to database in background');
  }

  // Background sync method for tracking status updates
  async syncTrackingStatusToDatabase(qrId, newStatus, lastUpdated, completedAt, deliveredAt, dateOut) {
    try {
      const updateData = {
        status: newStatus,
        lastUpdated: lastUpdated
      };

      if (completedAt) updateData.completedAt = completedAt;
      if (deliveredAt) updateData.deliveredAt = deliveredAt;
      if (dateOut) updateData.dateOut = dateOut;

      const response = await fetch(`${this.API_URL}/tracking/${qrId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updateData)
      });

      if (response.ok) {
        console.log('✅ Tracking status synced to database successfully');
      } else {
        console.error('❌ Failed to sync tracking status to database');
      }
    } catch (error) {
      console.error('❌ Background tracking status sync error:', error);
    }
  }

  async deleteTracking(qrId) {
    if (confirm("Are you sure you want to delete this tracking record?")) {
      // 1. Delete from local storage IMMEDIATELY (instant)
      this.trackingData = this.trackingData.filter((t) => t.qrId !== qrId);

      // 2. Show SUCCESS and render page immediately
      this.renderPage("admin-tracking");
      alert('✅ Tracking deleted successfully!');

      // 3. Delete from database in background (don't wait for it)
      this.syncTrackingDeleteToDatabase(qrId).catch(error => {
        console.error('❌ Background tracking delete sync failed:', error);
      });

      console.log('🔄 Tracking deleted locally, syncing to database in background');
    }
  }

  // Background sync method for tracking deletion
  async syncTrackingDeleteToDatabase(qrId) {
    try {
      const response = await fetch(`${this.API_URL}/tracking/${qrId}`, {
        method: 'DELETE'
      });

      if (response.ok) {
        console.log('✅ Tracking deletion synced to database successfully');
      } else {
        console.error('❌ Failed to sync tracking deletion to database');
      }
    } catch (error) {
      console.error('❌ Background tracking delete sync error:', error);
    }
  }

  handleBarcodeScan(value) {
    // Auto-lookup when scanner sends a complete code (ends with Enter key via scanner)
    // Also update the barcode preview if it looks like a valid ID
    clearTimeout(this._scanTimer);
    this._scanTimer = setTimeout(() => {
      if (value && value.trim().length >= 4) {
        this.lookupBarcode(value.trim());
      }
    }, 400);
  }

  async lookupBarcode(value) {
    let code = (value || '').trim();
    if (!code) return;

    // If the scanner sends a full URL (e.g. https://...?scan=01518), extract the ID
    if (code.includes('scan=')) {
      try {
        const url = new URL(code.startsWith('http') ? code : 'https://x.x/' + code);
        code = url.searchParams.get('scan') || code;
      } catch (e) {
        const match = code.match(/[?&]scan=([^&\s]+)/);
        if (match) code = match[1];
      }
    }

    code = code.trim();
    if (!code) return;

    // 1. Try local data first (instant)
    let t = this.trackingData.find(tr => tr.qrId === code);

    // 2. If not found locally, fetch fresh from server
    if (!t) {
      try {
        const response = await fetch(`${this.API_URL}/tracking`);
        if (response.ok) {
          this.trackingData = await response.json();
          t = this.trackingData.find(tr => tr.qrId === code);
        }
      } catch (err) {
        console.warn('Fetch failed during barcode lookup:', err);
      }
    }

    if (t) {
      // If the tracking form is currently open, prefill it with this customer's info
      const form = document.getElementById('trackingForm');
      const formIsOpen = form && form.style.display !== 'none';
      if (formIsOpen) {
        // Fill contact details so owner can quickly create a new record for a returning customer
        const setVal = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val; };
        setVal('newTrackingContact', t.contact || '');
        setVal('newTrackingCustomer', t.customerName || '');
        setVal('newTrackingDevice', t.productName || t.deviceModel || '');
        setVal('newTrackingAddress', t.address || t.customerAddress || '');
        // Clear scan input and highlight the filled fields
        const scanInput = document.getElementById('barcodeScanInput');
        if (scanInput) {
          scanInput.value = '';
          scanInput.style.border = '2px solid #10b981';
          scanInput.placeholder = `✅ Filled from: ${t.customerName} (${t.qrId})`;
          setTimeout(() => {
            if (scanInput) {
              scanInput.style.border = '1px solid #334155';
              scanInput.placeholder = 'Scan or type barcode...';
            }
          }, 3000);
        }
        // Focus the QR ID field for a new entry
        const qrField = document.getElementById('newTrackingQRId');
        if (qrField) { qrField.value = ''; qrField.focus(); }
        return;
      }
      this.showTrackingLookupResult(t);
    } else {
      const scanInput = document.getElementById('globalScanInput') || document.getElementById('barcodeScanInput');
      if (scanInput) {
        scanInput.style.border = '2px solid #dc2626';
        scanInput.placeholder = `❌ Not found: "${code}" — check QR ID`;
        setTimeout(() => {
          if (scanInput) {
            scanInput.style.border = '1px solid #10b981';
            scanInput.placeholder = 'Scan barcode here to lookup any tracking record...';
          }
        }, 2000);
      }
    }
  }

  showTrackingLookupResult(t) {
    if (!t) return;
    const existing = document.getElementById('barcodeLookupModal');
    if (existing) existing.remove();

    const statusColors = {
      'Received': '#2563eb', 'Diagnostics': '#7c3aed', 'Return': '#dc2626',
      'In Progress': '#d97706', 'Parts Ordered': '#db2777', 'Quality Check': '#0891b2',
      'Ready for Pickup': '#d97706', 'Completed': '#059669', 'Delivered': '#1d4ed8'
    };
    const sc = statusColors[t.status] || '#059669';
    const bcModalId = `bc_modal_${t.qrId.replace(/[^a-zA-Z0-9]/g, '_')}`;

    const modal = `
      <div id="barcodeLookupModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;">
        <div style="background:#1e293b;border:2px solid #334155;border-radius:14px;padding:24px;max-width:500px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.5);max-height:90vh;overflow-y:auto;">

          <!-- Header -->
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
            <h2 style="font-size:18px;font-weight:800;color:#f8fafc;">📷 Tracking Details</h2>
            <button onclick="document.getElementById('barcodeLookupModal').remove()"
              style="background:rgba(244,63,94,0.15);color:#f87171;border:1px solid #f87171;border-radius:6px;padding:4px 10px;cursor:pointer;font-size:13px;">✕ Close</button>
          </div>

          <!-- Barcode display -->
          <div style="background:#fff;border-radius:8px;padding:8px;text-align:center;margin-bottom:16px;">
            <svg id="${bcModalId}" style="max-width:100%;"></svg>
          </div>

          <!-- Status + QR -->
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;flex-wrap:wrap;">
            <span style="font-size:20px;font-weight:900;color:#ffffff;font-family:monospace;">${t.qrId}</span>
            <span style="padding:5px 14px;border-radius:20px;font-size:13px;font-weight:800;background:${sc};color:#ffffff;border:none;">${t.status}</span>
            ${t.status === 'Return' ? `<span style="background:#fef2f2;color:#dc2626;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:800;border:1px solid #fca5a5;">↩️ RETURNED</span>` : ''}
          </div>

          <!-- All Details -->
          <div style="display:grid;gap:0;font-size:13px;border:1px solid #334155;border-radius:8px;overflow:hidden;">
            ${[
        ['👤 Customer', t.customerName],
        ['📞 Phone', t.contact || '—'],
        ['📱 Device', t.productName || t.deviceModel || '—'],
        ['🔑 Password', t.qrPassword || '—'],
        ['⏱ Est. Days', t.estimatedDays == 0 ? 'Same Day' : (t.estimatedDays ? t.estimatedDays + ' days' : '—')],
        ['💰 Amount', t.amount ? '₹' + Number(t.amount).toLocaleString('en-IN') : '—'],
        ['📅 Received', t.createdAt || '—'],
        ['✅ Completed', t.completedAt || '—'],
        ['🚀 Delivered', t.deliveredAt || '—'],
        ['↩️ Returned', t.returnedAt || '—'],
        ['🕒 Last Update', t.lastUpdated || '—'],
      ].filter(([, v]) => v !== '—' || ['👤 Customer', '📱 Device', '💰 Amount', '📅 Received'].some(l => l === [].toString())).map(([label, value], i) => `
              <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:9px 14px;background:${i % 2 === 0 ? '#0f172a' : '#1e293b'};border-bottom:1px solid #334155;">
                <span style="color:#cbd5e1;font-size:12px;font-weight:700;min-width:110px;">${label}</span>
                <span style="font-weight:800;color:#ffffff;text-align:right;max-width:55%;word-break:break-word;">${this.escapeHtml(value)}</span>
              </div>`).join('')}
            <!-- Issue — full display -->
            <div style="padding:9px 14px;background:#1e293b;">
              <div style="color:#cbd5e1;font-size:12px;font-weight:700;margin-bottom:4px;">🔧 Issue Description</div>
              <div style="color:#ffffff;font-size:13px;font-weight:700;line-height:1.5;">${this.escapeHtml(t.issue || '—')}</div>
            </div>
          </div>

          <!-- Action buttons -->
          <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">
            <button onclick="app.printTrackingLabel('${t.qrId}','${(t.customerName || '').replace(/'/g, "\\'")}','${((t.productName || t.deviceModel || '')).replace(/'/g, "\\'")}');document.getElementById('barcodeLookupModal').remove();"
              style="flex:1;min-width:100px;background:#1e293b;color:#fff;border:1px solid #475569;border-radius:8px;padding:10px;font-size:13px;font-weight:700;cursor:pointer;">
              🏷️ Print Label
            </button>
            <button onclick="app.printTSCLabel('${t.qrId}','${(t.customerName || '').replace(/'/g, "\\'")}','${((t.productName || t.deviceModel || '')).replace(/'/g, "\\'")}');document.getElementById('barcodeLookupModal').remove();"
              style="flex:1;min-width:100px;background:#ea580c;color:#fff;border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:700;cursor:pointer;">
              🖶 TSC Printer
            </button>
            <button onclick="app.printTrackingCard('${t.qrId}');document.getElementById('barcodeLookupModal').remove();"
              style="flex:1;min-width:100px;background:#1d4ed8;color:#fff;border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:700;cursor:pointer;">
              🖨️ Full Receipt
            </button>
            <button onclick="app.showEditTrackingModal('${t.qrId}');document.getElementById('barcodeLookupModal').remove();"
              style="flex:1;min-width:100px;background:#f59e0b;color:#fff;border:none;border-radius:8px;padding:10px;font-size:13px;font-weight:700;cursor:pointer;">
              ✏️ Edit
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modal);

    // Render barcode inside modal
    setTimeout(() => {
      const el = document.getElementById(bcModalId);
      if (el && typeof JsBarcode !== 'undefined') {
        try {
          JsBarcode(el, t.qrId, {
            format: 'CODE128', width: 2.2, height: 50,
            displayValue: true, fontSize: 14, margin: 6,
            background: '#ffffff', lineColor: '#000000', fontOptions: 'bold'
          });
        } catch (e) { }
      }
    }, 50);

    // Clear scan input
    const scanInput = document.getElementById('barcodeScanInput');
    if (scanInput) scanInput.value = '';
  }

  printTrackingLabel(qrId, customerName, deviceModel) {
    const t = this.trackingData.find(tr => tr.qrId === qrId) || {
      qrId, customerName: customerName || '', productName: deviceModel || '', contact: '', status: 'Received', amount: 0
    };

    const barVal = (t.qrId || '').trim();
    const cust = (t.customerName || '').substring(0, 14).toUpperCase();
    const dev = (t.productName || t.deviceModel || '').substring(0, 16);

    const win = window.open('', '_blank', 'width=920,height=480');
    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>TSC Label - ${barVal}</title>
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }

    /* ── Screen layout ── */
    body {
      font-family: Arial, Helvetica, sans-serif;
      background: #f1f5f9;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 24px 16px;
      min-height: 100vh;
    }
    h2 { font-size: 17px; font-weight: 800; color: #1e293b; margin-bottom: 4px; }
    .hint { font-size: 12px; color: #64748b; margin-bottom: 18px; text-align:center; line-height:1.5; }
    .hint strong { color: #1e293b; }

    /* ── Label strip container ── */
    .scale-wrap {
      zoom: 2;
      margin-top: 12px;
      margin-bottom: 16px;
      flex-shrink: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .strip {
      display: flex;
      flex-direction: row;
      width: 101.5mm;
      height: 25mm;
      background: #fff;
      border: 0.3mm solid #ccc;
    }
    .label {
      width: 33.83mm;
      height: 25mm;
      border-right: 0.2mm dashed #ccc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 4.5mm 0.5mm 0 0.5mm;
      overflow: hidden;
      gap: 0;
    }
    .label:last-child { border-right: none; }
    .shop {
      font-size: 7.5pt;
      font-weight: 800;
      text-align: center;
      color: #000;
      line-height: 1.2;
      letter-spacing: 0.3px;
      white-space: nowrap;
      margin-bottom: 0.8mm;
    }
    svg.bc, canvas.bc {
      display: block;
      max-width: 31mm;
      width: 31mm;
      margin: 0 auto;
    }
    .barnum {
      font-size: 7pt;
      font-weight: 700;
      color: #000;
      letter-spacing: 1px;
      text-align: center;
      margin-top: 0.5mm;
      margin-bottom: 0.4mm;
    }
    .device {
      font-size: 7.5pt;
      font-weight: 800;
      color: #000;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 31mm;
      text-transform: uppercase;
      letter-spacing: 0.2px;
    }
    .custname {
      font-size: 6pt;
      font-weight: 600;
      color: #333;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 31mm;
      text-transform: uppercase;
      letter-spacing: 0.2px;
      margin-top: 0.2mm;
    }

    /* ── Print button ── */
    .print-btn {
      padding: 12px 44px;
      background: #1e293b;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0,0,0,0.18);
      margin-top: 8px;
    }
    .print-btn:hover { background: #0f172a; }
    .steps {
      margin-top: 12px;
      font-size: 11px;
      color: #64748b;
      text-align: center;
      line-height: 1.8;
    }
    .steps span { color: #1e293b; font-weight: 700; }

    /* ── Print mode: only the strip, exact paper size ── */
    @media print {
      @page {
        size: 25mm 101.5mm portrait;
        margin: 0;
      }
      html,
      body {
        width: 25mm;
        height: 101.5mm;
        margin: 0;
        padding: 0;
        overflow: hidden;
        background: #fff;
      }
      body * {
        visibility: hidden;
      }
      .print-strip,
      .print-strip * {
        visibility: visible;
      }
      .print-strip {
        display: flex !important;
        flex-direction: column !important;
        width: 25mm !important;
        height: 101.5mm !important;
        position: absolute;
        top: 0;
        left: 0;
      }
      .label {
        width: 25mm !important;
        height: 33.83mm !important;
        border-right: none !important;
        position: relative !important;
        overflow: hidden !important;
      }
      .label-inner {
        width: 33.83mm !important;
        height: 25mm !important;
        position: absolute !important;
        top: 4.415mm !important;
        left: -4.415mm !important;
        transform: rotate(90deg); /* If sideways, try rotate(-90deg) */
        transform-origin: center !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        padding: 4.5mm 0.5mm 0 0.5mm !important;
        box-sizing: border-box !important;
      }
      h2, .hint, .print-btn, .steps, .scale-wrap {
        display: none !important;
      }
    }
  </style>
</head>
<body>

  <h2>🏷️ TSC Label Preview — ${barVal}</h2>
  <div class="hint">
    Paper: <strong>101.5 mm × 25 mm</strong> &nbsp;|&nbsp; 3 labels per strip<br>
    Select your <strong>TSC / Zenpert</strong> printer in the print dialog
  </div>

  <!-- Screen preview (scaled up 3.5×) -->
  <div class="scale-wrap">
    <div class="strip">
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>

  <button class="print-btn" onclick="window.print()">🖨️ Print to TSC Printer</button>

  <div class="steps">
    In the print dialog: &nbsp;
    ① Select <span>TSC / Zenpert</span> printer &nbsp;
    ② Paper size → <span>LABEL25</span> &nbsp;
    ③ Layout → <span>Portrait</span> &nbsp;
    ④ Margins → <span>None</span> &nbsp;
    ⑤ Click <span>Print</span>
  </div>

  <!-- Hidden print-only strip (exact size, no transform) -->
  <div class="print-strip" style="display:none;">
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>

  <script>
    window.onload = function() {
      if (typeof JsBarcode === 'undefined') {
        setTimeout(renderBarcodes, 800);
      } else {
        renderBarcodes();
      }
    };
    function renderBarcodes() {
      try {
        /* Render barcode at high resolution then stretch to fill label width.
           width:3 gives wider bars with clear gaps — fewer lines, less crowded.
           We then force the canvas CSS width to fill the full label (31mm ≈ 117px at 96dpi). */
        var opts = {
          format: 'CODE128',
          width: 3,
          height: 35,
          displayValue: false,
          margin: 8,
          background: '#ffffff',
          lineColor: '#000000'
        };
        ['bc1','bc2','bc3','bcp1','bcp2','bcp3'].forEach(function(id){
          var canvas = document.getElementById(id);
          if (!canvas) return;
          JsBarcode(canvas, '${barVal}', opts);
          // Force canvas to fill the label width — bars scale proportionally
          canvas.style.width  = '31mm';
          canvas.style.height = 'auto';
        });
      } catch(e) { console.error('Barcode error:', e); }
    }
  <\/script>
</body>
</html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  // ── Send ZPL command to Zebra-compatible thermal label printer ───────────
  async printTSCLabel(qrId, customerName, deviceModel) {
    const t = this.trackingData.find(tr => tr.qrId === qrId) || {
      qrId, customerName: customerName || '', productName: deviceModel || ''
    };

    const barVal = (t.qrId || '').replace(/[^A-Za-z0-9]/g, '');
    const cust = (t.customerName || customerName || '').substring(0, 14).toUpperCase().replace(/"/g, '');
    const dev = (t.productName || t.deviceModel || deviceModel || '').substring(0, 14).toUpperCase().replace(/"/g, '');

    // TSPL command for Zenpert 4T520 / TSC-compatible printer
    const tspl = [
      'SIZE 101.5 mm, 25 mm',
      'GAP 2 mm, 0 mm',
      'DIRECTION 0,0',
      'REFERENCE 0,4',
      'OFFSET 0 mm',
      'SET PEEL OFF',
      'SET CUTTER OFF',
      'SET PARTIAL_CUTTER OFF',
      'SET TEAR OFF',
      'CLS',
      `BARCODE 225,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      'CODEPAGE 1252',
      `TEXT 176,78,"0",180,8,8,"${barVal}"`,
      `TEXT 214,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 260,50,"0",180,8,8,"${dev}"`,
      `TEXT 261,50,"0",180,8,8,"${dev}"`,
      'BAR 96,12, 78, 2',
      'BAR 99,11, 1, 2',
      `BARCODE 496,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      `TEXT 447,78,"0",180,8,8,"${barVal}"`,
      `TEXT 485,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 531,50,"0",180,8,8,"${dev}"`,
      `TEXT 532,50,"0",180,8,8,"${dev}"`,
      'BAR 367,12, 78, 2',
      'BAR 370,11, 1, 2',
      `BARCODE 766,114,"128M",30,0,180,2,4,"!104${barVal}"`,
      `TEXT 717,78,"0",180,8,8,"${barVal}"`,
      `TEXT 755,160,"0",180,10,10,"MANJULA MOBILES"`,
      `TEXT 801,50,"0",180,8,8,"${dev}"`,
      `TEXT 802,50,"0",180,8,8,"${dev}"`,
      'BAR 637,12, 78, 2',
      'BAR 640,11, 1, 2',
      'PRINT 1,1'
    ].join('\r\n');

    // Try local print agent first (port 9101), then fall back to download
    try {
      const response = await fetch('http://localhost:9101/print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tspl })
      });
      const result = await response.json();
      if (result.success) {
        const btn = document.activeElement;
        if (btn && btn.textContent) {
          const orig = btn.textContent;
          btn.textContent = '✅ Printed!';
          btn.style.background = '#10b981';
          setTimeout(() => { btn.textContent = orig; btn.style.background = ''; }, 2000);
        }
        return;
      }
      throw new Error(result.error || 'Agent print failed');
    } catch (agentErr) {
      // Agent not running — try cloud server
      try {
        const response = await fetch(`${this.API_URL}/print-label`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tspl })
        });
        const result = await response.json();
        if (result.success) return;
        throw new Error(result.error);
      } catch (serverErr) {
        // Both failed — download as fallback
        const blob = new Blob([tspl], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `label-${barVal}.prn`; a.click();
        URL.revokeObjectURL(url);
        alert('⚠️ Print agent not running.\n\nFile downloaded: label-' + barVal + '.prn\n\nTo enable one-click printing:\n1. Run print-agent/start-agent.bat on this PC\n2. Keep it running in the background');
      }
    }
  }

  toggleTrackingForm() {
    const form = document.getElementById("trackingForm");
    if (!form) return;
    const isHidden = form.style.display === 'none';
    form.style.display = isHidden ? 'block' : 'none';
    if (isHidden) {
      // Reset spare parts list and refresh latest stock counts
      this.newTrackingSpares = [];
      this._renderSparePartsUsedList('new');
      if (typeof this._refreshTrackingStockCaches === 'function') {
        this._refreshTrackingStockCaches(() => {
          this._renderSparePartsUsedList('new');
          const inp = document.getElementById('sparePartScanInput');
          if (inp && inp.value.trim()) this._showSparePartsSuggestions(inp.value, 'new');
        });
      }
      // Auto-generate next QR ID starting from 01518
      const nextId = this._generateNextQRId();
      const qrInput = document.getElementById('newTrackingQRId');
      if (qrInput) {
        qrInput.value = nextId;
        this._renderFormBarcode(nextId);
      }

      // Auto-generate password: MMW + 3 random alphanumeric chars = 6 total (e.g. MMW4xK)
      const pwdInput = document.getElementById('newTrackingPassword');
      if (pwdInput && !pwdInput.value) {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
        let suffix = '';
        for (let i = 0; i < 3; i++) {
          suffix += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        pwdInput.value = 'MMW' + suffix;
      }

      // Auto-fill Date In with today's date
      const dateInInput = document.getElementById('newTrackingDateIn');
      if (dateInInput) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        dateInInput.value = `${yyyy}-${mm}-${dd}`;
      }

      // Show "Don't Get the SIM" reminder popup
      this._showSimReminder();
    }
  }

  _showSimReminder() {
    const existing = document.getElementById('simReminderPopup');
    if (existing) existing.remove();

    const popup = document.createElement('div');
    popup.id = 'simReminderPopup';
    popup.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 99999;
      background: #fff;
      border: 3px solid #dc2626;
      border-radius: 16px;
      padding: 32px 40px;
      text-align: center;
      box-shadow: 0 24px 80px rgba(0,0,0,0.5);
      min-width: 280px;
      animation: popIn 0.25s ease;
    `;
    popup.innerHTML = `
      <style>
        @keyframes popIn {
          from { transform: translate(-50%, -50%) scale(0.7); opacity: 0; }
          to   { transform: translate(-50%, -50%) scale(1);   opacity: 1; }
        }
      </style>
      <div style="font-size: 48px; margin-bottom: 12px;">⚠️</div>
      <div style="font-size: 22px; font-weight: 900; color: #dc2626; margin-bottom: 8px; letter-spacing: 0.5px;">
        DON'T GET THE SIM
      </div>
      <div style="font-size: 14px; color: #64748b; margin-bottom: 24px;">
        Please remember to remove the SIM card<br>before accepting the device.
      </div>
      <button onclick="document.getElementById('simReminderPopup').remove()"
        style="background: #dc2626; color: #fff; border: none; border-radius: 8px;
               padding: 12px 32px; font-size: 15px; font-weight: 700; cursor: pointer; width: 100%;">
        ✅ Got it
      </button>
    `;
    document.body.appendChild(popup);
  }

  _generateNextQRId() {
    const BASE = 1518;
    // Find the highest numeric suffix among existing IDs
    let max = BASE - 1;
    (this.trackingData || []).forEach(t => {
      const num = parseInt(t.qrId, 10);
      if (!isNaN(num) && num > max) max = num;
    });
    const next = max + 1;
    // Zero-pad to 5 digits minimum
    return String(next).padStart(5, '0');
  }

  _renderFormBarcode(value) {
    const canvas = document.getElementById('formBarcodeCanvas');
    if (!canvas) return;
    if (typeof JsBarcode === 'undefined') {
      setTimeout(() => this._renderFormBarcode(value), 300);
      return;
    }
    try {
      JsBarcode(canvas, value, {
        format: 'CODE128', width: 2, height: 40,
        displayValue: true, fontSize: 13, margin: 4,
        background: '#ffffff', lineColor: '#000000'
      });
      canvas.style.display = 'block';
      canvas.style.margin = '0 auto';
    } catch (e) { console.warn('Barcode render error:', e); }
  }

  handleTrackingSearch(value) {
    this.trackingSearch = value;
    // Clear existing timeout
    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }
    // Wait for user to stop typing before filtering
    this.searchTimeout = setTimeout(() => {
      this.renderTrackingListOnly();
    }, 500); // Increased to 500ms for smoother typing
  }

  async handleContactAutofill(phone, targetNameId, targetAddressId) {
    const trimmedPhone = phone.trim();
    if (trimmedPhone.length === 10) {
      try {
        const response = await fetch(`${this.API_URL}/customer/${encodeURIComponent(trimmedPhone)}`);
        if (response.ok) {
          const result = await response.json();
          if (result.success) {
            const customerInput = document.getElementById(targetNameId);
            const addressInput = document.getElementById(targetAddressId);

            if (customerInput && !customerInput.value.trim()) {
              customerInput.value = result.customerName;
            }
            if (addressInput && !addressInput.value.trim()) {
              addressInput.value = result.address;
            }
          }
        }
      } catch (err) {
        console.error('Error fetching customer details for autofill:', err);
      }
    }
  }

  getContactSuggestions(query) {
    const term = query.trim();
    if (term.length < 4) return [];

    const suggestionsMap = new Map();
    const addIfMatches = (phone, name, address, source) => {
      if (!phone) return;
      const cleanPhone = phone.trim();
      if (cleanPhone.includes(term) && !suggestionsMap.has(cleanPhone)) {
        suggestionsMap.set(cleanPhone, {
          phone: cleanPhone,
          name: (name || '').trim(),
          address: (address || '').trim(),
          source: source
        });
      }
    };

    if (this.trackingData) {
      this.trackingData.forEach(t => addIfMatches(t.contact, t.customerName, t.address, 'Repair'));
    }
    if (this.salesRecords) {
      this.salesRecords.forEach(s => addIfMatches(s.phoneNumber, s.customerName, s.customerAddress, 'Sale'));
    }
    if (this.serviceRecords) {
      this.serviceRecords.forEach(s => addIfMatches(s.phoneNumber, s.customerName, s.customerAddress, 'Service'));
    }
    if (this.orders) {
      this.orders.forEach(o => {
        if (o.customer) {
          addIfMatches(o.customer.phone, o.customer.name, o.customer.address, 'Order');
        }
      });
    }

    return Array.from(suggestionsMap.values()).slice(0, 10);
  }

  showContactSuggestions(inputElement, targetNameId, targetAddressId) {
    const value = inputElement.value;
    let dropdown = document.getElementById('contactSuggestionsDropdown');
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.id = 'contactSuggestionsDropdown';
      dropdown.style.cssText = 'display:none; position:absolute; background:#fff; border:1.5px solid #10b981; border-radius:8px; max-height:200px; overflow-y:auto; z-index:99999; box-shadow:0 6px 20px rgba(0,0,0,0.18);';
      document.body.appendChild(dropdown);
    }

    const matches = this.getContactSuggestions(value);
    if (matches.length === 0) {
      dropdown.style.display = 'none';
      return;
    }

    const rect = inputElement.getBoundingClientRect();
    dropdown.style.top = (rect.bottom + window.scrollY + 4) + 'px';
    dropdown.style.left = (rect.left + window.scrollX) + 'px';
    dropdown.style.width = rect.width + 'px';

    dropdown.innerHTML = matches.map(item => `
      <div onmousedown="event.preventDefault(); app.selectContactSuggestion('${item.phone}', '${item.name.replace(/'/g, "\\'")}', '${item.address.replace(/'/g, "\\'")}', '${inputElement.id}', '${targetNameId}', '${targetAddressId}');"
        style="padding:10px 14px; cursor:pointer; border-bottom:1px solid #f1f5f9; font-size:13px;"
        onmouseover="this.style.background='#f0fdf4'" onmouseout="this.style.background='#fff'">
        <div style="font-weight:700; color:#111827;">${item.phone}</div>
        <div style="font-size:11px; color:#4b5563; display:flex; justify-content:space-between; margin-top:2px;">
          <span>👤 ${item.name || 'No name'}</span>
          <span style="font-size:9px; background:#e0f2fe; color:#0369a1; padding:1px 4px; border-radius:4px;">${item.source}</span>
        </div>
        ${item.address ? `<div style="font-size:10px; color:#9ca3af; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">📍 ${item.address}</div>` : ''}
      </div>
    `).join('');

    dropdown.style.display = 'block';
  }

  selectContactSuggestion(phone, name, address, inputId, targetNameId, targetAddressId) {
    const contactInput = document.getElementById(inputId);
    const customerInput = document.getElementById(targetNameId);
    const addressInput = document.getElementById(targetAddressId);

    if (contactInput) contactInput.value = phone;
    if (customerInput) customerInput.value = name;
    if (addressInput) addressInput.value = address;

    const dropdown = document.getElementById('contactSuggestionsDropdown');
    if (dropdown) dropdown.style.display = 'none';
  }

  filterTracking(status) {
    this.trackingFilter = status;
    this.renderTrackingListOnly();
  }

  showProductSuggestions(value) {
    const dropdown = document.getElementById('sale_product_dropdown');
    if (!dropdown) return;
    const term = value.trim().toLowerCase();
    if (!term) { dropdown.style.display = 'none'; return; }

    const matches = this.products.filter(p =>
      p.name.toLowerCase().includes(term) ||
      (p.category && p.category.toLowerCase().includes(term))
    ).slice(0, 10);

    if (matches.length === 0) { dropdown.style.display = 'none'; return; }

    dropdown.innerHTML = matches.map(p => {
      // Use index reference to avoid quote-escaping issues with product names
      const idx = this.products.indexOf(p);
      const inStock = p.inStock !== false;
      return `
        <div onmousedown="event.preventDefault(); app.selectProductSuggestion(${idx});"
          style="padding:10px 14px; cursor:pointer; border-bottom:1px solid #fecaca; font-size:13px; ${!inStock ? 'opacity:0.5;' : ''}"
          onmouseover="this.style.background='#fef2f2'" onmouseout="this.style.background='#fff'">
          <div style="font-weight:600; color:#111;">${p.name} ${!inStock ? '<span style="color:#dc2626;font-size:10px;">(Out of Stock)</span>' : ''}</div>
          <div style="font-size:11px; color:#6b7280;">
            ${p.category ? `<span style="background:#fee2e2;color:#dc2626;padding:1px 6px;border-radius:4px;margin-right:4px;">${p.category}</span>` : ''}
            ${p.price ? `<span style="color:#16a34a;font-weight:600;">₹${Number(p.price).toLocaleString('en-IN')}</span>` : ''}
            ${p.originalPrice && p.originalPrice > p.price ? `<span style="color:#9ca3af;text-decoration:line-through;margin-left:4px;font-size:10px;">₹${Number(p.originalPrice).toLocaleString('en-IN')}</span>` : ''}
          </div>
        </div>
      `;
    }).join('');
    dropdown.style.display = 'block';
  }

  selectProductSuggestion(productIndex) {
    const p = this.products[productIndex];
    if (!p) return;

    const dropdown = document.getElementById('sale_product_dropdown');
    if (dropdown) dropdown.style.display = 'none';

    // Fill product name
    const nameInput = document.getElementById('sale_productName');
    if (nameInput) nameInput.value = p.name;

    // Fill sale amount from product price
    const amountInput = document.getElementById('sale_saleAmount');
    if (amountInput && p.price) {
      amountInput.value = p.price;
    }

    // Fill category/type field
    const categoryInput = document.getElementById('sale_productCategory');
    if (categoryInput) categoryInput.value = p.category || '';

    // Show original price as reference
    const origPriceEl = document.getElementById('sale_originalPrice_ref');
    if (origPriceEl) {
      if (p.originalPrice && p.originalPrice > p.price) {
        origPriceEl.textContent = `MRP: ₹${Number(p.originalPrice).toLocaleString('en-IN')}`;
        origPriceEl.style.display = 'inline';
      } else {
        origPriceEl.style.display = 'none';
      }
    }

    // Auto-set warranty if product has a badge hint
    const warrantySelect = document.getElementById('sale_warrantyPeriod');
    if (warrantySelect && p.badge) {
      const badge = p.badge.toLowerCase();
      if (badge.includes('1 year') || badge.includes('1year')) warrantySelect.value = '1 Year';
      else if (badge.includes('2 year') || badge.includes('2year')) warrantySelect.value = '2 Years';
      else if (badge.includes('6 month')) warrantySelect.value = '6 Months';
      else if (badge.includes('3 month')) warrantySelect.value = '3 Months';
    }

    this.updateBillPreview();
  }

  // ===== DEBOUNCED SEARCH METHODS (no full page re-render) =====

  searchProducts(value) {
    // Store value and update only the products grid
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => {
      const term = value.toLowerCase();
      const filtered = this.products.filter(p =>
        p.name.toLowerCase().includes(term) || p.category.toLowerCase().includes(term)
      );
      const grid = document.querySelector('.admin-products-grid');
      if (grid) {
        grid.innerHTML = filtered.length > 0
          ? filtered.map(p => this.renderAdminProductCard(p)).join('')
          : '<div style="grid-column:1/-1;text-align:center;padding:48px;color:#94a3b8;">No products found</div>';
      }
      const counter = document.querySelector('#adminSearch + span');
      if (counter) counter.textContent = `Total: ${filtered.length} products`;
    }, 300);
  }

  searchSales(value) {
    if (this._salesTimer) clearTimeout(this._salesTimer);
    this.salesSearch = value;
    this._salesTimer = setTimeout(() => {
      const term = value.toLowerCase();
      const filtered = this.salesRecords.filter(s =>
        s.customerName?.toLowerCase().includes(term) ||
        s.phoneNumber?.includes(term) ||
        s.productName?.toLowerCase().includes(term) ||
        s.customerAddress?.toLowerCase().includes(term)
      );
      const grid = document.querySelector('.sales-records-grid');
      const counter = document.querySelector('.sales-counter');
      if (counter) counter.textContent = `${filtered.length} records`;
      if (!grid) return;
      if (filtered.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;color:#374151;font-size:16px;"><div style="font-size:48px;margin-bottom:16px;">🛍️</div><p>No sales records found.</p></div>';
        return;
      }
      grid.innerHTML = filtered.map(sale => {
        const amount = Number(sale.saleAmount) || 0;
        const discount = Number(sale.discount) || 0;
        const netAmount = amount - discount;
        return `
          <div style="background: rgba(255,255,255,0.95); border-radius: 12px; padding: 16px; border: 2px solid #fecaca; position: relative;">
            <div style="margin-bottom: 12px;">
              <div style="font-size: 16px; font-weight: 700; color: #000;">${sale.customerName}</div>
              <div style="font-size: 13px; color: #dc2626; font-weight: 600;">📞 ${sale.phoneNumber}</div>
              ${sale.customerAddress ? `<div style="font-size: 12px; color: #6b7280;">📍 ${sale.customerAddress}</div>` : ''}
            </div>
            <!-- Action buttons — 2×2 grid -->
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:12px;">
              <button onclick="app.showEditSaleModal('${sale.saleId}')" style="background:#16a34a; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Edit">✏️ Edit</button>
              <button onclick="app.printBill('${sale.saleId}')" style="background:#1d4ed8; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Print Receipt">🧾 Print</button>
              <button onclick="app.shareSaleWhatsApp('${sale.saleId}')" style="background:#25d366; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Share on WhatsApp">💬 WhatsApp</button>
              <button onclick="app.deleteSaleRecord('${sale.saleId}')" style="background:#dc2626; border:none; border-radius:8px; padding:7px 10px; cursor:pointer; color:#fff; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:center; gap:4px;" title="Delete">🗑️ Delete</button>
            </div>
            <div style="border-top: 1px solid #fecaca; padding-top: 10px; display: flex; flex-direction: column; gap: 6px;">
              <div style="font-size: 13px; color: #000;"><span style="color: #6b7280;">📱 Product:</span> <strong>${sale.productName}</strong></div>
              <div style="font-size: 13px; color: #000;"><span style="color: #6b7280;">📅 Date:</span> ${sale.purchaseDate}</div>
              ${amount ? `<div style="font-size: 13px; color: #374151;">Price: ₹${amount.toLocaleString()}${discount ? ` &nbsp;|&nbsp; Discount: ₹${discount.toLocaleString()}` : ''}</div>` : ''}
              ${amount ? `<div style="font-size: 14px; font-weight: 700; color: #16a34a;">💰 Net: ₹${netAmount.toLocaleString()}</div>` : ''}
              ${sale.warrantyPeriod ? `<div style="font-size: 12px; background: #dcfce7; color: #16a34a; padding: 3px 8px; border-radius: 20px; display: inline-block; font-weight: 600;">🛡️ Warranty: ${sale.warrantyPeriod}</div>` : ''}
              ${sale.notes ? `<div style="font-size: 12px; color: #6b7280; font-style: italic;">${sale.notes}</div>` : ''}
            </div>
          </div>
        `;
      }).join('');
    }, 300);
  }

  searchStock(value) {
    if (this._stockTimer) clearTimeout(this._stockTimer);
    this.stockSearch = value;

    // Get or create a body-level dropdown (floats above everything)
    let dropdown = document.getElementById('stockSearchDropdown');
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.id = 'stockSearchDropdown';
      dropdown.style.cssText = 'display:none; position:fixed; background:#fff; border:2px solid #dc2626; border-radius:8px; max-height:200px; overflow-y:auto; z-index:99999; box-shadow:0 6px 20px rgba(0,0,0,0.18); min-width:280px;';
      document.body.appendChild(dropdown);
    }

    // Position it under the input
    const input = document.getElementById('stockSearchInput');
    if (input) {
      const rect = input.getBoundingClientRect();
      dropdown.style.top = (rect.bottom + window.scrollY + 4) + 'px';
      dropdown.style.left = rect.left + 'px';
      dropdown.style.width = rect.width + 'px';
    }

    // Hide if empty
    if (!value.trim()) {
      dropdown.style.display = 'none';
      return;
    }

    this._stockTimer = setTimeout(() => {
      const term = (this.stockSearch || '').toLowerCase();
      const matched = (this.displayStock || []).filter(d =>
        d.displayName?.toLowerCase().includes(term) ||
        d.displayId?.toLowerCase().includes(term)
      );
      matched.sort((a, b) => {
        const nameA = (a.displayName || '').trim().toLowerCase();
        const nameB = (b.displayName || '').trim().toLowerCase();
        return nameA.localeCompare(nameB);
      });

      if (matched.length === 0) {
        dropdown.innerHTML = `<div style="padding:12px; text-align:center; color:#9ca3af; font-size:12px;">No items found</div>`;
      } else {
        dropdown.innerHTML = matched.map(item => {
          const stock = Number(item.stock) || 0;
          const stockColor = stock === 0 ? '#dc2626' : stock <= 3 ? '#d97706' : '#16a34a';
          const stockLabel = stock === 0 ? '❌ Out' : stock <= 3 ? `⚠️ ${stock} left` : `✅ ${stock}`;
          return `
            <div style="padding:8px 12px; border-bottom:1px solid #f1f5f9; cursor:pointer; display:flex; justify-content:space-between; align-items:center; background:#fff;"
              onmouseover="this.style.background='#f0f9ff'" onmouseout="this.style.background='#fff'"
              onmousedown="event.preventDefault(); document.getElementById('stockSearchInput').value=''; document.getElementById('stockSearchDropdown').style.display='none'; app.stockSearch=''; app.scrollToStockItem('${item.stockItemId}')">
              <div>
                <div style="font-weight:700; color:#111827; font-size:13px;">${item.displayName}</div>
                <div style="font-size:11px; color:#6b7280; margin-top:1px;">${item.displayId}${item.price ? ' · ₹' + Number(item.price).toLocaleString('en-IN') : ''}</div>
              </div>
              <span style="font-size:11px; font-weight:700; color:${stockColor}; white-space:nowrap; margin-left:12px; padding:2px 8px; border-radius:12px; background:${stockColor}18;">${stockLabel}</span>
            </div>
          `;
        }).join('');
      }

      dropdown.style.display = 'block';
    }, 150);
  }

  scrollToStockItem(stockItemId) {
    // Highlight the row in the table
    const rows = document.querySelectorAll('.stock-item-row');
    rows.forEach(row => row.style.background = '');
    const target = document.querySelector(`.stock-item-row[data-id="${stockItemId}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.style.background = '#fef9c3';
      setTimeout(() => { target.style.background = ''; }, 2000);
    }
  }

  searchServices(value) {
    if (this._serviceTimer) clearTimeout(this._serviceTimer);
    this.serviceSearch = value;
    this._serviceTimer = setTimeout(() => {
      const term = value.toLowerCase();
      const filtered = (this.serviceRecords || []).filter(s =>
        s.customerName?.toLowerCase().includes(term) ||
        s.phoneNumber?.includes(term) ||
        s.serviceDetails?.toLowerCase().includes(term) ||
        s.customerAddress?.toLowerCase().includes(term)
      );
      const tbody = document.querySelector('.services-table-body');
      if (tbody) {
        tbody.innerHTML = filtered.length === 0
          ? '<tr><td colspan="9" style="text-align:center;padding:40px;color:#94a3b8;">No records found</td></tr>'
          : filtered.map((s, i) => this._renderServiceRow(s, i)).join('');
      }
      const counter = document.querySelector('.services-counter');
      if (counter) counter.textContent = `${filtered.length} records`;
    }, 300);
  }

  // Render only the tracking list without re-rendering the entire page
  renderTrackingListOnly() {
    const trackingListContainer = document.querySelector('.tracking-list');
    if (trackingListContainer) {
      const parent = trackingListContainer.parentElement;
      const newContent = this.renderTrackingList();
      const tempDiv = document.createElement('div');
      tempDiv.innerHTML = newContent;
      const newTrackingList = tempDiv.firstElementChild;

      // Preserve the search input value and focus
      const oldInput = trackingListContainer.querySelector('#trackingSearchInput');
      const hadFocus = oldInput && document.activeElement === oldInput;
      const cursorPos = oldInput ? oldInput.selectionStart : 0;

      parent.replaceChild(newTrackingList, trackingListContainer);

      // Restore focus and cursor position
      if (hadFocus) {
        const newInput = document.getElementById('trackingSearchInput');
        if (newInput) {
          newInput.focus();
          newInput.setSelectionRange(cursorPos, cursorPos);
        }
      }
    }
  }

  getStatusEmoji(status) {
    const emojiMap = {
      'Received': '📥',
      'Diagnostics': '🔍',
      'Return': '↩️',
      'In Progress': '🔧',
      'Parts Ordered': '📦',
      'Quality Check': '✅',
      'Ready for Pickup': '📢',
      'Completed': '🎉',
      'Delivered': '🚚'
    }
    return emojiMap[status] || '📱'
  }

  // Order Management Methods
  async updateOrderStatus(orderId) {
    const order = this.orders.find(o => o.id === orderId || o.orderId === orderId);
    if (!order) return;

    const newStatus = prompt(
      "Enter new order status:\n\nPending\nProcessing\nShipped\nDelivered\nCancelled",
      order.status
    );

    if (newStatus) {
      const validStatuses = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"];
      if (validStatuses.includes(newStatus)) {
        order.status = newStatus;
        this.renderPage("admin-orders");
        alert(`✅ Order status updated to: ${newStatus}`);
      } else {
        alert("Invalid status. Please use one of the suggested statuses.");
      }
    }
  }

  async deleteOrder(orderId) {
    if (confirm("Are you sure you want to delete this order?")) {
      try {
        const orderIdStr = String(orderId);
        const order = this.orders.find(o => String(o.id) === orderIdStr || String(o.orderId) === orderIdStr || String(o._id) === orderIdStr);

        if (!order) {
          throw new Error('Order not found in local array');
        }

        const dbOrderId = order.orderId || order.id;

        const response = await fetch(`${this.API_URL}/orders/${dbOrderId}`, {
          method: 'DELETE'
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Failed to delete order: ${errorText}`);
        }

        this.orders = this.orders.filter(o => o.id !== orderId && o.orderId !== orderId && o.id !== dbOrderId && o.orderId !== dbOrderId);

        this.renderPage("admin-orders");
        alert('✅ Order deleted successfully!');
      } catch (error) {
        console.error('❌ Error deleting order:', error);
        alert(`❌ Failed to delete order: ${error.message}`);
      }
    }
  }

  // ===== SPARE PARTS METHODS =====

  renderSpareParts() {
    const search = (this.sparePartsSearch || '').toLowerCase().trim();
    const filtered = (this.sparePartsStock || []).filter(d =>
      d.partName?.toLowerCase().includes(search) ||
      d.partId?.toLowerCase().includes(search) ||
      d.barcode?.toLowerCase().includes(search)
    );

    if (search) {
      filtered.sort((a, b) => {
        const bcA = (a.barcode || '').toLowerCase().trim();
        const bcB = (b.barcode || '').toLowerCase().trim();
        const idA = (a.partId || '').toLowerCase().trim();
        const idB = (b.partId || '').toLowerCase().trim();

        const rankA = (bcA === search || idA === search) ? 0 : (bcA.startsWith(search) || idA.startsWith(search)) ? 1 : 2;
        const rankB = (bcB === search || idB === search) ? 0 : (bcB.startsWith(search) || idB.startsWith(search)) ? 1 : 2;
        return rankA - rankB;
      });
    }

    const lowStock = filtered.filter(d => this._getInventoryLiveQty(d) === 1);
    return `
      <div style="min-height:100vh; background-color:#f13e74fb; padding-top:96px; padding-bottom:80px;">
        <div class="container">
          <button class="back-button" data-page="admin" style="margin-bottom:20px;">&#8592; Dashboard</button>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; flex-wrap:wrap; gap:12px;">
            <div>
              <h1 style="font-size:32px; font-weight:700; margin-bottom:4px;">🔩 Spare Parts</h1>
              <p style="color:#94a3b8;">Manage spare parts inventory — increase, decrease &amp; track stock</p>
            </div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
              <button class="btn btn-primary" onclick="app.toggleSparePartsForm()" style="padding:12px 24px;">+ Add Part</button>
              <button onclick="app.renderPage('admin-pos')" style="padding:12px 20px; background:#059669; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">🛒 POS Billing</button>
              <button onclick="app.exportSparePartsPDF()" style="padding:12px 24px; background:#1e293b; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📄 PDF</button>
              <button onclick="app.exportSparePartsXL()" style="padding:12px 24px; background:#16a34a; color:#fff; border:none; border-radius:8px; font-size:14px; font-weight:700; cursor:pointer;">📊 XL Sheet</button>
            </div>
          </div>
          <div id="sparePartsForm" style="display:none; background:rgba(255,255,255,0.97); border:2px solid #dc2626; border-radius:12px; padding:24px; margin-bottom:24px;">
            <!-- Barcode preview and print buttons -->
            <div style="margin-bottom: 20px; display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
              <div style="background:#fff; padding:8px; border-radius:8px; text-align:center; display:inline-block; flex-shrink: 0; border:1px solid #cbd5e1;">
                <canvas id="sparePartFormBarcodeCanvas" style="display:none; max-width:100%;"></canvas>
              </div>
              <div style="display:flex; flex-direction:column; gap:8px;">
                <button type="button" onclick="app.printSparePartLabel(document.getElementById('sp_partId').value, document.getElementById('sp_partName')?.value)"
                  style="background:#1e293b; color:#fff; border:none; border-radius:6px; padding:7px 16px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🏷️ Print Label (Browser)
                </button>
                <button type="button" onclick="app.printSparePartTSCLabel(document.getElementById('sp_partId').value, document.getElementById('sp_partName')?.value)"
                  style="background:#ea580c; color:#fff; border:none; border-radius:6px; padding:7px 16px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🖶 TSC Printer (.prn)
                </button>
              </div>
            </div>

            <h3 style="font-size:18px; font-weight:700; margin-bottom:16px; color:#000;">Add New Spare Part</h3>
            <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:12px;">
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Part Name *</label>
                <input class="input" id="sp_partName" placeholder="e.g. Samsung A54 Battery" oninput="app._handleNamedFieldFullProductInput(this, 'sp_partId', val => app._renderSparePartsFormBarcode(val))" autocomplete="off" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Part ID * <span style="font-size:11px; color:#10b981;">(auto-generated)</span></label>
                <input class="input" id="sp_partId" oninput="app._renderSparePartsFormBarcode(this.value)" placeholder="e.g. SPR001" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#374151; display:block; margin-bottom:4px;">Initial Stock (Qty) *</label>
                <input class="input" type="number" id="sp_stock" placeholder="Enter quantity" min="0" style="width:100%;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#0284c7; display:block; margin-bottom:4px;">Empty (Multiplier)</label>
                <input class="input" type="number" id="sp_emptyQty" placeholder="Optional (e.g. 2)" min="0" step="any" style="width:100%; color:#0284c7; font-weight:700;">
              </div>
              <div>
                <label style="font-size:13px; font-weight:600; color:#d97706; display:block; margin-bottom:4px;">Owner Price (₹)</label>
                <input class="input" type="number" id="sp_ownerPrice" placeholder="Cost price" min="0" style="width:100%;">
              </div>
            </div>
            <div style="display:flex; gap:12px; margin-top:16px;">
              <button class="btn btn-primary" onclick="app.saveSparePart()" style="padding:10px 24px;">💾 Save Part</button>
              <button class="btn btn-secondary" onclick="app.toggleSparePartsForm()" style="padding:10px 24px;">Cancel</button>
            </div>
          </div>
          <div style="margin-bottom:16px; display:flex; gap:12px; align-items:center;">
            <div style="flex:1;">
              <input type="search" class="input" id="sparePartsSearchInput" name="spare_parts_search" placeholder="🔍 Search by part name or ID..."
                style="width:100%; background:#fff; color:#111; border:1px solid #d1d5db;"
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                oninput="app.searchSpareParts(this.value)"
                value="${this.escapeHtml(this.sparePartsSearch || '')}">
            </div>
            <span style="color:#fff; font-size:14px; font-weight:600; white-space:nowrap;">${filtered.length} items</span>
          </div>
          ${lowStock.length > 0 ? `
            <div style="background:#fef2f2; border:2px solid #fca5a5; border-radius:10px; padding:12px 18px; margin-bottom:16px; display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
              <div style="display:flex; align-items:center; gap:10px;">
                <span style="font-size:20px;">⚠️</span>
                <span style="font-size:13px; color:#dc2626; font-weight:600;">Only 1 unit left — ${lowStock.map(d => d.partName).join(', ')}</span>
              </div>
              <button onclick="app.downloadSparePartsLowStockAlertPDF()" style="background:#1e293b; color:#fff; border:none; border-radius:7px; padding:6px 14px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">📄 Download PDF</button>
            </div>
          ` : ''}
          ${filtered.length === 0 ? `
            <div style="text-align:center; padding:60px; color:#fff; font-size:16px;">
              <div style="font-size:48px; margin-bottom:16px;">🖥️</div>
              <p>No spare parts found. Add your first part!</p>
            </div>
          ` : `
            <div style="background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 4px 24px rgba(0,0,0,0.15); border:2px solid #e2e8f0;">
              <div style="overflow-x:auto;">
                <table style="width:100%; border-collapse:collapse; font-size:13px; min-width:680px;">
                  <thead>
                    <tr style="background:#1e293b; color:#fff; text-align:left;">
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; width:36px;">#</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:180px;">Part Name</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:150px; text-align:center;">Barcode</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:100px; text-align:center;">Owner Price (₹)</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:100px; text-align:center;">Stock</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; width:75px; text-align:center; color:#38bdf8;">Empty</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; width:80px; text-align:center; color:#67e8f9;">Tally</th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:170px; text-align:center;">
                        <div style="display:flex; flex-direction:column; align-items:center; gap:4px;">
                          <span>Total Value (₹) + Password</span>
                          <input type="text" id="spareTotalValuePassword" name="spare_unlock_pin" placeholder="Enter password"
                            value="${this.spareTotalValueUnlocked ? 'admin123' : ''}"
                            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                            oninput="app.checkSpareTotalValuePassword(this.value)"
                            onkeydown="if(event.key === 'Enter') app.checkSpareTotalValuePassword(this.value, true)"
                            style="width:105px; padding:3px 6px; border:1px solid #cbd5e1; border-radius:4px; font-size:11px; text-align:center; color:#000; outline:none; font-weight:normal; -webkit-text-security:disc;">
                        </div>
                      </th>
                      <th style="padding:12px 14px; font-weight:700; border-right:1px solid #334155; min-width:200px; text-align:center;">Adjust Stock</th>
                      <th style="padding:12px 14px; font-weight:700; text-align:center; min-width:70px;">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filtered.map((item, idx) => {
      const stock = Number(item.stock) || 0;
      const liveQty = this._getInventoryLiveQty(item);
      const ownerPrice = Number(item.ownerPrice) || 0;
      const customerPrice = Number(item.customerPrice) || 0;
      const totalValue = customerPrice * liveQty;
      const stockColor = liveQty === 0 ? '#dc2626' : liveQty <= 1 ? '#dc2626' : liveQty <= 3 ? '#d97706' : '#16a34a';
      const stockBg = liveQty === 0 ? '#fef2f2' : liveQty <= 1 ? '#fef2f2' : liveQty <= 3 ? '#fffbeb' : '#f0fdf4';
      const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const spBcId = `bc_sp_${(item.partItemId || item._id || idx).toString().replace(/[^a-zA-Z0-9]/g, '_')}`;
      const spBarVal = this._normalizeSpareBarcode(item.partId) || this._formatSpareBarcode(idx + 1);
      const spSafeBar = this._escapeJsAttr(spBarVal);
      const spSafeName = this._escapeJsAttr(item.partName || '');

      setTimeout(() => {
        const el = document.getElementById(spBcId);
        if (el && typeof JsBarcode !== 'undefined') {
          try {
            JsBarcode(el, spBarVal, {
              format: 'CODE128', width: 1.5, height: 32,
              displayValue: true, fontSize: 11, margin: 4,
              background: '#ffffff', lineColor: '#000000',
              font: 'monospace', fontOptions: 'bold'
            });
            el.style.display = 'block';
            el.style.width = '120px';
          } catch (e) { }
        }
      }, 50);

      return `
                        <tr style="background:${rowBg}; border-bottom:1px solid #e2e8f0; transition:background 0.3s;"
                            onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='${rowBg}'">
                          <td style="padding:10px 14px; color:#9ca3af; font-weight:600; border-right:1px solid #e2e8f0; text-align:center;">${idx + 1}</td>
                          <td style="padding:10px 14px; font-weight:700; color:#111827; border-right:1px solid #e2e8f0;">
                            ${item.partName}
                            ${liveQty <= 1 && liveQty > 0 ? `<span style="margin-left:6px; background:#fef2f2; color:#dc2626; font-size:10px; font-weight:800; padding:2px 7px; border-radius:4px; border:1px solid #fca5a5;">⚠️ LAST 1</span>` : ''}
                            ${liveQty === 0 ? `<span style="margin-left:6px; background:#fef2f2; color:#dc2626; font-size:10px; font-weight:800; padding:2px 7px; border-radius:4px; border:1px solid #fca5a5;">❌ OUT</span>` : ''}
                          </td>
                          <td style="padding:8px 14px; text-align:center; border-right:1px solid #e2e8f0;">
                            <div style="display:inline-flex; flex-direction:column; align-items:center; gap:4px;">
                              <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; padding:4px; text-align:center; cursor:pointer; display:flex; align-items:center; justify-content:center;"
                                   onclick="app.printSparePartLabel('${spSafeBar}', '${spSafeName}')"
                                   title="Click to print barcode label">
                                <svg id="${spBcId}" style="display:none; width:120px; height:45px;"></svg>
                              </div>
                              <div style="display:flex; gap:4px; justify-content:center;">
                                <button onclick="app.printSparePartLabel('${spSafeBar}', '${spSafeName}')"
                                  style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:10px; font-weight:600; cursor:pointer;" title="Print Browser Label">
                                  🏷️ Print
                                </button>
                                <button onclick="app.printSparePartTSCLabel('${spSafeBar}', '${spSafeName}')"
                                  style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:10px; font-weight:600; cursor:pointer;" title="Print TSC Label">
                                  🖶 TSC
                                </button>
                              </div>
                            </div>
                          </td>
                          <td style="padding:10px 14px; text-align:center; color:#d97706; font-weight:700; border-right:1px solid #e2e8f0;">
                            ${this.spareTotalValueUnlocked ?
          (ownerPrice ? `₹${ownerPrice.toLocaleString('en-IN')}` : '<span style="color:#9ca3af;">—</span>') :
          '<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>'
        }
                          </td>
                          <td style="padding:10px 14px; text-align:center; border-right:1px solid #e2e8f0;">
                            <span style="display:inline-block; background:${stockBg}; color:${stockColor}; font-weight:900; font-size:18px; min-width:48px; padding:4px 10px; border-radius:6px; border:1px solid ${stockColor}40;">
                              ${liveQty}
                            </span>
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:700; color:#0284c7; border-right:1px solid #e2e8f0;">
                            ${item.emptyQty !== null && item.emptyQty !== undefined && Number(item.emptyQty) > 0 ? item.emptyQty : '<span style="color:#9ca3af;">—</span>'}
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:800; color:#0e7490; border-right:1px solid #e2e8f0;">
                            <span style="display:inline-block; min-width:34px; padding:4px 8px; background:#ecfeff; border:1px solid #a5f3fc; border-radius:6px;">${this._calcTallyDisplay(item.inputQty, item.emptyQty, stock)}</span>
                          </td>
                          <td style="padding:10px 14px; text-align:center; font-weight:700; color:#1d4ed8; border-right:1px solid #e2e8f0;">
                            ${this.spareTotalValueUnlocked ?
          (customerPrice && liveQty ? `₹${totalValue.toLocaleString('en-IN')}` : '<span style="color:#9ca3af;">—</span>') :
          '<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>'
        }
                          </td>
                          <td style="padding:8px 14px; border-right:1px solid #e2e8f0;">
                            <div style="display:flex; gap:6px; align-items:center; justify-content:center;">
                              <input type="number" id="spqty_${item.partItemId}" min="1" value="1"
                                style="width:52px; padding:5px 6px; border:1px solid #d1d5db; border-radius:6px; font-size:13px; text-align:center; color:#111;">
                              <button onclick="app.adjustSparePart('${item.partItemId}', 1)"
                                style="background:#16a34a; color:#fff; border:none; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;">
                                ▲ In
                              </button>
                              <button onclick="app.adjustSparePart('${item.partItemId}', -1)"
                                style="background:#dc2626; color:#fff; border:none; border-radius:6px; padding:6px 12px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap; ${liveQty === 0 ? 'opacity:0.45;cursor:not-allowed;' : ''}">
                                ▼ Out
                              </button>
                            </div>
                          </td>
                          <td style="padding:10px 14px; text-align:center;">
                            <div style="display:flex; gap:6px; justify-content:center;">
                              <button onclick="app.billItemInPOS('spare', '${item.partItemId}')"
                                style="background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:6px; padding:5px 10px; font-size:12px; font-weight:700; cursor:pointer;" title="Bill in POS">
                                🛒 POS Bill
                              </button>
                              <button onclick="app.showEditSparePartModal('${item.partItemId}')"
                                style="background:#dbeafe; color:#1d4ed8; border:1px solid #93c5fd; border-radius:6px; padding:5px 10px; font-size:12px; cursor:pointer;" title="Edit">
                                ✏️
                              </button>
                              <button onclick="app.deleteSparePart('${item.partItemId}')"
                                style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5; border-radius:6px; padding:5px 10px; font-size:12px; cursor:pointer;" title="Delete">
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      `;
    }).join('')}
                  </tbody>
                  <tfoot>
                    <tr style="background:#1e293b; color:#fff; font-weight:700;">
                      <td colspan="3" style="padding:12px 14px; font-size:13px; border-right:1px solid #334155;">📊 GRAND TOTAL</td>
                      <td style="padding:12px 14px; text-align:center; font-size:13px; border-right:1px solid #334155;">—</td>
                      <td style="padding:12px 14px; text-align:center; font-size:15px; font-weight:900; border-right:1px solid #334155;">
                        ${filtered.reduce((sum, d) => sum + this._getInventoryLiveQty(d), 0)} units
                      </td>
                      <td style="padding:12px 14px; text-align:center; font-size:13px; color:#38bdf8; border-right:1px solid #334155;">
                        ${(() => { const em = filtered.reduce((sum, d) => sum + (Number(d.emptyQty) || 0), 0); return em > 0 ? em : '—'; })()}
                      </td>
                      <td style="padding:12px 14px; text-align:center; font-size:15px; font-weight:900; color:#67e8f9; border-right:1px solid #334155;">
                        ${filtered.reduce((sum, d) => sum + this._calcTallyDisplay(d.inputQty, d.emptyQty, d.stock), 0)}
                      </td>
                      <td style="padding:12px 14px; text-align:center; font-size:15px; font-weight:900; color:#86efac; border-right:1px solid #334155;">
                        ${this.spareTotalValueUnlocked ?
        `₹${filtered.reduce((sum, d) => sum + ((Number(d.ownerPrice) || 0) * this._getInventoryLiveQty(d)), 0).toLocaleString('en-IN')}` :
        '<span style="color:#94a3b8; font-family:monospace; font-size:14px;">••••</span>'
      }
                      </td>
                      <td colspan="2" style="padding:12px 14px; text-align:center; font-size:12px; color:#94a3b8;">
                        ${filtered.length} item${filtered.length !== 1 ? 's' : ''}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          `}
        </div>
      </div>`;
  }

  toggleSparePartsForm() {
    const f = document.getElementById('sparePartsForm');
    if (f) {
      const isHidden = f.style.display === 'none';
      f.style.display = isHidden ? 'block' : 'none';
      if (isHidden) {
        const nextId = this._generateNextPartId();
        const partIdInput = document.getElementById('sp_partId');
        if (partIdInput) {
          partIdInput.value = nextId;
          this._renderSparePartsFormBarcode(nextId);
        }
      }
    }
  }

  checkSpareTotalValuePassword(val, isSubmit = false) {
    const isCorrect = (val === 'admin123');
    if (isCorrect !== this.spareTotalValueUnlocked) {
      this.spareTotalValueUnlocked = isCorrect;
      this.renderPage('admin-spare-parts');
      setTimeout(() => {
        const input = document.getElementById('spareTotalValuePassword');
        if (input) {
          input.focus();
          input.value = val;
          input.setSelectionRange(val.length, val.length);
        }
      }, 50);
    } else if (isSubmit && !isCorrect) {
      alert('❌ Invalid password');
    }
  }

  searchSpareParts(value) {
    this.sparePartsSearch = value || '';
    clearTimeout(this._sparePartsSearchTimer);
    this._sparePartsSearchTimer = setTimeout(() => {
      if (this.currentPage === 'admin-spare-parts') {
        this.renderPage('admin-spare-parts');
      }
    }, 250);
  }

  async saveSparePart() {
    const partName = document.getElementById('sp_partName')?.value?.trim();
    const partId = document.getElementById('sp_partId')?.value?.trim();
    const stock = document.getElementById('sp_stock')?.value;
    const emptyRaw = document.getElementById('sp_emptyQty')?.value;
    const ownerPrice = document.getElementById('sp_ownerPrice')?.value;
    const customerPrice = document.getElementById('sp_customerPrice')?.value;

    if (!partName || !partId || stock === '' || stock === null) {
      alert('Please fill in Part Name, Part ID and Initial Stock.');
      return;
    }

    const inputQty = Number(stock) || 0;
    const emptyQty = (emptyRaw !== undefined && emptyRaw !== null && String(emptyRaw).trim() !== '' && !isNaN(Number(emptyRaw))) ? Number(emptyRaw) : null;
    const finalStock = (emptyQty !== null && emptyQty > 0) ? Math.round(inputQty * emptyQty) : inputQty;

    const data = {
      partName,
      partId,
      stock: finalStock,
      inputQty,
      emptyQty,
      ownerPrice: ownerPrice ? Number(ownerPrice) : null,
      customerPrice: customerPrice ? Number(customerPrice) : null,
      history: [{ change: finalStock, stockAfter: finalStock, date: new Date().toLocaleDateString('en-IN') }]
    };

    try {
      const response = await fetch(`${this.API_URL}/spare-parts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (response.ok) {
        const saved = await response.json();
        this.sparePartsStock.unshift(saved);
        alert('✅ Spare part saved!');
        this.renderPage('admin-spare-parts');
      } else {
        alert('❌ Failed to save spare part.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error saving spare part.');
    }
  }

  async adjustSparePart(partItemId, direction) {
    const qtyInput = document.getElementById(`spqty_${partItemId}`);
    const qty = Math.max(1, Number(qtyInput?.value) || 1);
    const item = (this.sparePartsStock || []).find(d => d.partItemId === partItemId);
    if (!item) return;

    const change = direction * qty;
    const curQty = this._getInventoryLiveQty(item);
    const hasEmpty = Number(item.emptyQty) > 0;
    const newQty = Math.max(0, curQty + change);
    const newStock = hasEmpty ? (Number(item.stock) || 0) : newQty;

    const historyEntry = {
      change,
      stockAfter: newQty,
      date: new Date().toLocaleDateString('en-IN')
    };

    try {
      const response = await fetch(`${this.API_URL}/spare-parts/${partItemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta: change, inputQty: newQty, stock: newStock, historyEntry })
      });
      if (response.ok) {
        const updated = await response.json();
        const idx = this.sparePartsStock.findIndex(d => d.partItemId === partItemId);
        if (idx !== -1) this.sparePartsStock[idx] = updated;

        // Show low stock warning modal when Qty reaches 1
        if (this._getInventoryLiveQty(updated) === 1) {
          this.showSparePartsLowStockAlert(updated);
        }

        this.renderPage('admin-spare-parts');
      } else {
        alert('❌ Failed to update stock.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error updating stock.');
    }
  }

  showSparePartsLowStockAlert(item) {
    const existing = document.getElementById('sparePartsLowStockModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="sparePartsLowStockModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:14px;padding:28px;max-width:420px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.4);text-align:center;">
          <div style="font-size:48px;margin-bottom:12px;">⚠️</div>
          <h2 style="font-size:20px;font-weight:800;color:#dc2626;margin-bottom:8px;">Low Stock Alert!</h2>
          <p style="font-size:15px;font-weight:700;color:#111;margin-bottom:6px;">${item.partName}</p>
          <p style="font-size:13px;color:#6b7280;margin-bottom:16px;">Only <strong style="color:#dc2626;">1 unit</strong> remaining in stock. Please reorder soon.</p>
          ${item.customerPrice ? `<p style="font-size:13px;color:#374151;margin-bottom:4px;">Customer Price: <strong>${this.spareTotalValueUnlocked ? '₹' + Number(item.customerPrice).toLocaleString('en-IN') : '••••'}</strong></p>` : ''}
          ${item.ownerPrice ? `<p style="font-size:13px;color:#374151;margin-bottom:20px;">Owner Price: <strong>${this.spareTotalValueUnlocked ? '₹' + Number(item.ownerPrice).toLocaleString('en-IN') : '••••'}</strong></p>` : ''}
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button onclick="app.downloadSparePartsLowStockPDF('${item.partItemId}')"
              style="background:#1e293b;color:#fff;border:none;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:700;cursor:pointer;">
              📄 Download PDF
            </button>
            <button onclick="document.getElementById('sparePartsLowStockModal').remove()"
              style="background:#f1f5f9;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:10px 20px;font-size:14px;font-weight:600;cursor:pointer;">
              ✕ Dismiss
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);
  }

  downloadSparePartsLowStockAlertPDF() {
    const lowItems = (this.sparePartsStock || []).filter(d => this._getInventoryLiveQty(d) === 1);
    if (lowItems.length === 0) return;

    const win = window.open('', '_blank', 'width=700,height=500');
    const rows = lowItems.map((d, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#fef2f2'}">
        <td>${i + 1}</td>
        <td style="font-weight:700;">${d.partName}</td>
        <td>${d.partId}</td>
        <td style="color:#dc2626;font-weight:900;">1 unit</td>
        <td style="color:#d97706;font-weight:700;">${this.spareTotalValueUnlocked ? (d.ownerPrice ? '₹' + Number(d.ownerPrice).toLocaleString('en-IN') : '—') : '••••'}</td>
        <td style="color:#16a34a;font-weight:700;">${this.spareTotalValueUnlocked ? (d.customerPrice ? '₹' + Number(d.customerPrice).toLocaleString('en-IN') : '—') : '••••'}</td>
      </tr>`).join('');

    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Low Stock Alert — Spare Parts</title>
    <style>
      body{font-family:Arial,sans-serif;padding:30px;color:#111;}
      h2{color:#dc2626;}
      table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px;}
      th{background:#dc2626;color:#fff;padding:9px 12px;text-align:left;}
      td{padding:8px 12px;border-bottom:1px solid #e5e7eb;}
      .footer{margin-top:20px;font-size:12px;color:#6b7280;}
      @media print{button{display:none;}}
    </style></head><body>
    <h2>⚠️ Low Stock Alert — Spare Parts</h2>
    <p style="color:#6b7280;font-size:13px;">Generated: ${new Date().toLocaleString('en-IN')} &nbsp;|&nbsp; Items with only 1 unit remaining: ${lowItems.length}</p>
    <table>
      <thead><tr><th>#</th><th>Part Name</th><th>Part ID</th><th>Stock</th><th>Owner Price</th><th>Customer Price</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p style="margin-top:20px;font-size:13px;color:#dc2626;font-weight:700;">⚠️ Please reorder the above parts immediately!</p>
    <div class="footer">Manjula Mobile World | Ramapuram, Tamil Nadu | Ph: +91 82484 54841</div>
    <br>
    <button onclick="window.print()" style="padding:10px 24px;background:#1e293b;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
    </body></html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  downloadSparePartsLowStockPDF(partItemId) {
    const item = (this.sparePartsStock || []).find(d => d.partItemId === partItemId);
    if (!item) return;

    const win = window.open('', '_blank', 'width=600,height=500');
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Low Stock Alert</title>
    <style>
      body{font-family:Arial,sans-serif;padding:30px;color:#111;}
      h2{color:#dc2626;}
      .box{border:2px solid #dc2626;border-radius:8px;padding:20px;margin-top:16px;}
      .row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f3f4f6;font-size:14px;}
      .label{color:#6b7280;}
      .value{font-weight:700;}
      @media print{button{display:none;}}
    </style></head><body>
    <h2>⚠️ Low Stock Alert — Spare Parts</h2>
    <p style="color:#6b7280;font-size:13px;">Generated: ${new Date().toLocaleString('en-IN')}</p>
    <div class="box">
      <div class="row"><span class="label">Part Name</span><span class="value">${item.partName}</span></div>
      <div class="row"><span class="label">Part ID</span><span class="value">${item.partId}</span></div>
      <div class="row"><span class="label">Remaining Stock</span><span class="value" style="color:#dc2626;">1 unit</span></div>
      <div class="row"><span class="label">Owner Price</span><span class="value" style="color:#d97706;">${this.spareTotalValueUnlocked ? (item.ownerPrice ? '₹' + Number(item.ownerPrice).toLocaleString('en-IN') : '—') : '••••'}</span></div>
      <div class="row"><span class="label">Customer Price</span><span class="value" style="color:#16a34a;">${this.spareTotalValueUnlocked ? (item.customerPrice ? '₹' + Number(item.customerPrice).toLocaleString('en-IN') : '—') : '••••'}</span></div>
    </div>
    <p style="margin-top:20px;font-size:13px;color:#dc2626;font-weight:700;">⚠️ Please reorder this part immediately!</p>
    <br>
    <button onclick="window.print()" style="padding:10px 24px;background:#1e293b;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
    </body></html>`);
    win.document.close();
    setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
  }

  showEditSparePartModal(partItemId) {
    const item = (this.sparePartsStock || []).find(d => d.partItemId === partItemId);
    if (!item) return;

    const existing = document.getElementById('editSparePartModal');
    if (existing) existing.remove();

    const modalHTML = `
      <div id="editSparePartModal" onclick="if(event.target===this)this.remove()"
        style="position:fixed;inset:0;background:rgba(0,0,0,0.65);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;">
        <div style="background:#fff;border-radius:14px;padding:28px;max-width:520px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,0.4);">
          <h2 style="font-size:18px;font-weight:800;color:#111;margin-bottom:20px;">✏️ Edit Spare Part</h2>
          <div style="display:grid;gap:12px;">
            <div>
              <label style="font-size:13px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Part Name *</label>
              <input class="input" id="edit_sp_partName" value="${item.partName}" style="width:100%;background:#f8fafc;color:#111;border:1px solid #d1d5db;">
            </div>
            <div>
              <label style="font-size:13px;font-weight:600;color:#374151;display:block;margin-bottom:4px;">Part ID *</label>
              <input class="input" id="edit_sp_partId" value="${this.escapeHtml(item.partId || '')}" placeholder="e.g. SPR001" style="width:100%;background:#f8fafc;color:#111;border:1px solid #d1d5db;" oninput="app._renderEditSparePartsBarcode(this.value)">
              <div style="background:#fff; padding:6px; border-radius:8px; text-align:center; margin-top:8px; border:1px solid #cbd5e1; display:inline-block;">
                <canvas id="editSparePartBarcodeCanvas" style="display:none; max-width:100%; height:40px;"></canvas>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:10px;">
              <div>
                <label style="font-size:13px;font-weight:600;color:#d97706;display:block;margin-bottom:4px;">Owner Price (₹)</label>
                <input class="input" type="${this.spareTotalValueUnlocked ? 'number' : 'password'}" id="edit_sp_ownerPrice" value="${item.ownerPrice || ''}" placeholder="${this.spareTotalValueUnlocked ? 'Cost price' : '••••'}" ${this.spareTotalValueUnlocked ? '' : 'readonly'} min="0" style="width:100%;background:#f8fafc;color:#111;border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px;font-weight:600;color:#16a34a;display:block;margin-bottom:4px;">Customer Price (₹)</label>
                <input class="input" type="${this.spareTotalValueUnlocked ? 'number' : 'password'}" id="edit_sp_customerPrice" value="${item.customerPrice || ''}" placeholder="${this.spareTotalValueUnlocked ? 'Selling price' : '••••'}" ${this.spareTotalValueUnlocked ? '' : 'readonly'} min="0" style="width:100%;background:#f8fafc;color:#111;border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px;font-weight:600;color:#0284c7;display:block;margin-bottom:4px;">Empty</label>
                <input class="input" type="number" id="edit_sp_emptyQty" value="${item.emptyQty !== null && item.emptyQty !== undefined ? item.emptyQty : ''}" placeholder="Opt." min="0" step="any" style="width:100%;background:#f8fafc;color:#0284c7;font-weight:700;border:1px solid #d1d5db;">
              </div>
              <div>
                <label style="font-size:13px;font-weight:600;color:#1d4ed8;display:block;margin-bottom:4px;">Stock Qty</label>
                <input class="input" type="number" id="edit_sp_stock" value="${item.stock || 0}" placeholder="Quantity" min="0" style="width:100%;background:#f8fafc;color:#111;border:1px solid #d1d5db;">
              </div>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:20px;">
            <button onclick="app.saveEditSparePart('${partItemId}')"
              style="flex:1;background:#1d4ed8;color:#fff;border:none;border-radius:8px;padding:12px;font-size:14px;font-weight:700;cursor:pointer;">
              💾 Save Changes
            </button>
            <button onclick="document.getElementById('editSparePartModal').remove()"
              style="flex:1;background:#f1f5f9;color:#374151;border:1px solid #d1d5db;border-radius:8px;padding:12px;font-size:14px;font-weight:600;cursor:pointer;">
              Cancel
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHTML);

    setTimeout(() => {
      this._renderEditSparePartsBarcode(item.partId);
    }, 50);
  }

  async saveEditSparePart(partItemId) {
    const partName = document.getElementById('edit_sp_partName')?.value?.trim();
    const partId = document.getElementById('edit_sp_partId')?.value?.trim();
    const ownerPrice = document.getElementById('edit_sp_ownerPrice')?.value;
    const customerPrice = document.getElementById('edit_sp_customerPrice')?.value;
    const emptyRaw = document.getElementById('edit_sp_emptyQty')?.value;
    const stock = document.getElementById('edit_sp_stock')?.value;

    if (!partName || !partId) {
      alert('Part Name and Part ID are required.');
      return;
    }

    try {
      const response = await fetch(`${this.API_URL}/spare-parts/${partItemId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partName,
          partId,
          ownerPrice: ownerPrice ? Number(ownerPrice) : null,
          customerPrice: customerPrice ? Number(customerPrice) : null,
          emptyQty: (emptyRaw !== undefined && emptyRaw !== null && String(emptyRaw).trim() !== '' && !isNaN(Number(emptyRaw))) ? Number(emptyRaw) : null,
          stock: stock !== '' && stock !== undefined ? Number(stock) : undefined
        })
      });
      if (response.ok) {
        const updated = await response.json();
        const idx = this.sparePartsStock.findIndex(d => d.partItemId === partItemId);
        if (idx !== -1) this.sparePartsStock[idx] = updated;
        document.getElementById('editSparePartModal')?.remove();
        this.renderPage('admin-spare-parts');
      } else {
        alert('❌ Failed to update spare part.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error updating spare part.');
    }
  }

  async deleteSparePart(partItemId) {
    if (!confirm('Delete this spare part? This cannot be undone.')) return;
    try {
      const response = await fetch(`${this.API_URL}/spare-parts/${partItemId}`, { method: 'DELETE' });
      if (response.ok) {
        this.sparePartsStock = this.sparePartsStock.filter(d => d.partItemId !== partItemId);
        this.renderPage('admin-spare-parts');
      } else {
        alert('❌ Failed to delete spare part.');
      }
    } catch (err) {
      console.error(err);
      alert('❌ Error deleting spare part.');
    }
  }

  exportSparePartsPDF() {
    const data = this.sparePartsStock || [];
    const win = window.open('', '_blank', 'width=1000,height=750');
    const rows = data.map((p, i) => {
      const stock = Number(p.stock) || 0;
      const ownerPrice = Number(p.ownerPrice) || 0;
      const customerPrice = Number(p.customerPrice) || 0;
      const stockColor = stock === 0 ? '#dc2626' : stock <= 3 ? '#d97706' : '#16a34a';
      return `
        <tr style="background:${i % 2 === 0 ? '#fff' : '#f8fafc'};">
          <td style="padding:8px 10px; border:1px solid #e2e8f0; text-align:center; color:#9ca3af;">${i + 1}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0; font-weight:700;">${p.partName || '—'}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0;">${p.partId || '—'}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0; text-align:center; color:#d97706; font-weight:700;">${this.spareTotalValueUnlocked ? (ownerPrice ? '₹' + ownerPrice.toLocaleString('en-IN') : '—') : '••••'}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0; text-align:center; color:#16a34a; font-weight:700;">${this.spareTotalValueUnlocked ? (customerPrice ? '₹' + customerPrice.toLocaleString('en-IN') : '—') : '••••'}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0; text-align:center; font-weight:900; color:${stockColor};">${stock}</td>
          <td style="padding:8px 10px; border:1px solid #e2e8f0; text-align:center; font-weight:700; color:#1d4ed8;">${this.spareTotalValueUnlocked ? (customerPrice && stock ? '₹' + (customerPrice * stock).toLocaleString('en-IN') : '—') : '••••'}</td>
        </tr>`;
    }).join('');
    const totalUnits = data.reduce((s, p) => s + (Number(p.stock) || 0), 0);
    const totalValue = data.reduce((s, p) => s + ((Number(p.customerPrice) || 0) * (Number(p.stock) || 0)), 0);
    win.document.write(`
      <html><head><title>Spare Parts - Manjula Mobile World</title>
      <style>body{font-family:Arial,sans-serif;padding:20px;} table{width:100%;border-collapse:collapse;font-size:12px;} th{background:#1e293b;color:#fff;padding:10px;text-align:left;} tfoot td{background:#1e293b;color:#fff;font-weight:700;padding:10px;}</style>
      </head><body>
      <h2 style="margin-bottom:4px;">🔩 Spare Parts — Manjula Mobile World</h2>
      <p style="color:#64748b; font-size:12px; margin-bottom:16px;">Generated: ${new Date().toLocaleString('en-IN')}</p>
      <table>
        <thead><tr><th>#</th><th>Part Name</th><th>Part ID</th><th>Owner Price</th><th>Customer Price</th><th>Stock</th><th>Total Value</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr><td colspan="5" style="text-align:right;">GRAND TOTAL</td><td style="text-align:center;">${totalUnits} units</td><td style="text-align:center;">${this.spareTotalValueUnlocked ? '₹' + totalValue.toLocaleString('en-IN') : '••••'}</td></tr></tfoot>
      </table>
      <script>window.print();<\/script>
      </body></html>`);
    win.document.close();
  }

  exportSparePartsXL() {
    const data = this.sparePartsStock || [];
    const headers = ['#', 'Part Name', 'Part ID', 'Owner Price (₹)', 'Customer Price (₹)', 'Stock Qty', 'Total Value (₹)'];
    const rows = data.map((p, i) => [
      i + 1,
      p.partName || '',
      p.partId || '',
      this.spareTotalValueUnlocked ? (Number(p.ownerPrice) || 0) : '••••',
      this.spareTotalValueUnlocked ? (Number(p.customerPrice) || 0) : '••••',
      Number(p.stock) || 0,
      this.spareTotalValueUnlocked ? ((Number(p.customerPrice) || 0) * (Number(p.stock) || 0)) : '••••'
    ]);
    const totalUnits = data.reduce((s, p) => s + (Number(p.stock) || 0), 0);
    const totalValue = data.reduce((s, p) => s + ((Number(p.customerPrice) || 0) * (Number(p.stock) || 0)), 0);
    rows.push(['', 'GRAND TOTAL', '', '', '', totalUnits, this.spareTotalValueUnlocked ? totalValue : '••••']);

    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spare-parts-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

// ===== SPARE PARTS BARCODE & PRINT METHODS =====
_escapeJsAttr(val) {
  return this.escapeHtml(String(val ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' '));
}

_extractSpareBarcodeNum(value) {
  const m = String(value || '').trim().match(/^SPR(\d+)$/i);
  if (!m) return NaN;
  return parseInt(m[1], 10);
}

_formatSpareBarcode(num) {
  return 'SPR' + String(num).padStart(3, '0');
}

_normalizeSpareBarcode(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^SPR/i.test(raw)) return 'SPR' + raw.slice(3);
  if (/^MMW/i.test(raw)) return raw;
  if (/^\d+$/.test(raw)) return 'SPR' + raw.padStart(3, '0');
  return raw;
}

_generateNextSpareBarcode(draftRows = null) {
  let maxNum = 0;
  const check = (val) => {
    const n = this._extractSpareBarcodeNum(val);
    if (!isNaN(n) && n > maxNum) maxNum = n;
  };
  (this.sparePartsStock || []).forEach(p => check(p.partId));
  (draftRows || this.purchaseDraftRows || []).forEach(r => {
    if (r && r.category === 'Spare Parts' && r.barcode) check(r.barcode);
  });
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      if (item && item.category === 'Spare Parts' && item.barcode) check(item.barcode);
    });
  });
  return this._formatSpareBarcode(maxNum + 1);
}

_generateNextPartId() {
  return this._generateNextSpareBarcode();
}

_renderSparePartsFormBarcode(value) {
  const canvas = document.getElementById('sparePartFormBarcodeCanvas');
  if (!canvas) return;
  if (typeof JsBarcode === 'undefined') {
    setTimeout(() => this._renderSparePartsFormBarcode(value), 300);
    return;
  }
  const barcodeVal = this._normalizeSpareBarcode(value);
  if (!barcodeVal) { canvas.style.display = 'none'; return; }
  try {
    JsBarcode(canvas, barcodeVal, {
      format: 'CODE128', width: 2, height: 40,
      displayValue: true, fontSize: 13, margin: 4,
      background: '#ffffff', lineColor: '#000000'
    });
    canvas.style.display = 'block';
    canvas.style.margin = '0 auto';
  } catch (e) { console.warn('Barcode render error:', e); }
}

_renderEditSparePartsBarcode(value) {
  const canvas = document.getElementById('editSparePartBarcodeCanvas');
  if (!canvas) return;
  if (typeof JsBarcode === 'undefined') {
    setTimeout(() => this._renderEditSparePartsBarcode(value), 300);
    return;
  }
  const barcodeVal = this._normalizeSpareBarcode(value);
  if (!barcodeVal) { canvas.style.display = 'none'; return; }
  try {
    JsBarcode(canvas, barcodeVal, {
      format: 'CODE128', width: 2, height: 40,
      displayValue: true, fontSize: 13, margin: 4,
      background: '#ffffff', lineColor: '#000000'
    });
    canvas.style.display = 'block';
  } catch (e) { console.warn('Barcode render error:', e); }
}

printSparePartLabel(partId, partName) {
  const barVal = (partId || '').trim();
  const dev = (partName || '').substring(0, 16);

  const win = window.open('', '_blank', 'width=920,height=480');
  win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Spare Part Label - ${barVal}</title>
  <script src="https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js"><\/script>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      background: #f1f5f9;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 24px 16px;
      min-height: 100vh;
    }
    h2 { font-size: 17px; font-weight: 800; color: #1e293b; margin-bottom: 4px; }
    .hint { font-size: 12px; color: #64748b; margin-bottom: 18px; text-align:center; line-height:1.5; }
    .hint strong { color: #1e293b; }
    .scale-wrap {
      zoom: 2;
      margin-top: 12px;
      margin-bottom: 16px;
      flex-shrink: 0;
      max-width: 100%;
      overflow: hidden;
    }
    .strip {
      display: flex;
      flex-direction: row;
      width: 101.5mm;
      height: 25mm;
      background: #fff;
      border: 0.3mm solid #ccc;
    }
    .label {
      width: 33.83mm;
      height: 25mm;
      border-right: 0.2mm dashed #ccc;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      padding: 4.5mm 0.5mm 0 0.5mm;
      overflow: hidden;
      gap: 0;
    }
    .label:last-child { border-right: none; }
    .shop {
      font-size: 7.5pt;
      font-weight: 800;
      text-align: center;
      color: #000;
      line-height: 1.2;
      letter-spacing: 0.3px;
      white-space: nowrap;
      margin-bottom: 0.8mm;
    }
    svg.bc, canvas.bc {
      display: block;
      max-width: 31mm;
      width: 31mm;
      margin: 0 auto;
    }
    .barnum {
      font-size: 7pt;
      font-weight: 700;
      color: #000;
      letter-spacing: 1px;
      text-align: center;
      margin-top: 0.5mm;
      margin-bottom: 0.4mm;
    }
    .device {
      font-size: 7.5pt;
      font-weight: 800;
      color: #000;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 31mm;
      text-transform: uppercase;
      letter-spacing: 0.2px;
    }
    .print-btn {
      padding: 12px 44px;
      background: #1e293b;
      color: #fff;
      border: none;
      border-radius: 8px;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(0,0,0,0.18);
      margin-top: 8px;
    }
    .print-btn:hover { background: #0f172a; }
    .steps {
      margin-top: 12px;
      font-size: 11px;
      color: #64748b;
      text-align: center;
      line-height: 1.8;
    }
    .steps span { color: #1e293b; font-weight: 700; }
    @media print {
      @page {
        size: 25mm 101.5mm portrait;
        margin: 0;
      }
      html, body {
        width: 25mm;
        height: 101.5mm;
        margin: 0;
        padding: 0;
        overflow: hidden;
        background: #fff;
      }
      body * { visibility: hidden; }
      .print-strip, .print-strip * { visibility: visible; }
      .print-strip {
        display: flex !important;
        flex-direction: column !important;
        width: 25mm !important;
        height: 101.5mm !important;
        position: absolute;
        top: 0;
        left: 0;
      }
      .label {
        width: 25mm !important;
        height: 33.83mm !important;
        border-right: none !important;
        position: relative !important;
        overflow: hidden !important;
      }
      .label-inner {
        width: 33.83mm !important;
        height: 25mm !important;
        position: absolute !important;
        top: 4.415mm !important;
        left: -4.415mm !important;
        transform: rotate(90deg);
        transform-origin: center !important;
        display: flex !important;
        flex-direction: column !important;
        align-items: center !important;
        justify-content: flex-start !important;
        padding: 4.5mm 0.5mm 0 0.5mm !important;
        box-sizing: border-box !important;
      }
      h2, .hint, .print-btn, .steps, .scale-wrap { display: none !important; }
    }
  </style>
</head>
<body>
  <h2>🏷️ TSC Label Preview — ${barVal}</h2>
  <div class="hint">
    Paper: <strong>101.5 mm × 25 mm</strong> &nbsp;|&nbsp; 3 labels per strip<br>
    Select your <strong>TSC / Zenpert</strong> printer in the print dialog
  </div>
  <div class="scale-wrap">
    <div class="strip">
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
      <div class="label">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bc3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>
  <button class="print-btn" onclick="window.print()">🖨️ Print to TSC Printer</button>
  <div class="steps">
    In the print dialog: &nbsp;
    ① Select <span>TSC / Zenpert</span> printer &nbsp;
    ② Paper size → <span>LABEL25</span> &nbsp;
    ③ Layout → <span>Portrait</span> &nbsp;
    ④ Margins → <span>None</span> &nbsp;
    ⑤ Click <span>Print</span>
  </div>
  <div class="print-strip" style="display:none;">
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp1"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp2"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
    <div class="label">
      <div class="label-inner">
        <div class="shop">MANJULA MOBILES</div>
        <canvas class="bc" id="bcp3"></canvas>
        <div class="barnum">${barVal}</div>
        <div class="device">${dev}</div>
      </div>
    </div>
  </div>
  <script>
    window.onload = function() {
      if (typeof JsBarcode === 'undefined') {
        setTimeout(renderBarcodes, 800);
      } else {
        renderBarcodes();
      }
    };
    function renderBarcodes() {
      try {
        var opts = {
          format: 'CODE128',
          width: 3,
          height: 35,
          displayValue: false,
          margin: 8,
          background: '#ffffff',
          lineColor: '#000000'
        };
        ['bc1','bc2','bc3','bcp1','bcp2','bcp3'].forEach(function(id){
          var canvas = document.getElementById(id);
          if (!canvas) return;
          JsBarcode(canvas, '${barVal}', opts);
          canvas.style.width  = '31mm';
          canvas.style.height = 'auto';
        });
      } catch(e) { console.error('Barcode error:', e); }
    }
  <\/script>
</body>
</html>`);
  win.document.close();
  setTimeout(() => { try { win.focus(); } catch (e) { } }, 200);
}

  async printSparePartTSCLabel(partId, partName) {
  const barVal = (partId || '').replace(/[^A-Za-z0-9]/g, '');
  const dev = (partName || '').substring(0, 14).toUpperCase().replace(/"/g, '');

  const tspl = [
    'SIZE 101.5 mm, 25 mm',
    'GAP 2 mm, 0 mm',
    'DIRECTION 0,0',
    'REFERENCE 0,4',
    'OFFSET 0 mm',
    'SET PEEL OFF',
    'SET CUTTER OFF',
    'SET PARTIAL_CUTTER OFF',
    'SET TEAR OFF',
    'CLS',
    `BARCODE 225,114,"128M",30,0,180,2,4,"!104${barVal}"`,
    'CODEPAGE 1252',
    `TEXT 176,78,"0",180,8,8,"${barVal}"`,
    `TEXT 214,160,"0",180,10,10,"MANJULA MOBILES"`,
    `TEXT 260,50,"0",180,8,8,"${dev}"`,
    `TEXT 261,50,"0",180,8,8,"${dev}"`,
    'BAR 96,12, 78, 2',
    'BAR 99,11, 1, 2',
    `BARCODE 496,114,"128M",30,0,180,2,4,"!104${barVal}"`,
    `TEXT 447,78,"0",180,8,8,"${barVal}"`,
    `TEXT 485,160,"0",180,10,10,"MANJULA MOBILES"`,
    `TEXT 531,50,"0",180,8,8,"${dev}"`,
    `TEXT 532,50,"0",180,8,8,"${dev}"`,
    'BAR 367,12, 78, 2',
    'BAR 370,11, 1, 2',
    `BARCODE 766,114,"128M",30,0,180,2,4,"!104${barVal}"`,
    `TEXT 717,78,"0",180,8,8,"${barVal}"`,
    `TEXT 755,160,"0",180,10,10,"MANJULA MOBILES"`,
    `TEXT 801,50,"0",180,8,8,"${dev}"`,
    `TEXT 802,50,"0",180,8,8,"${dev}"`,
    'BAR 637,12, 78, 2',
    'BAR 640,11, 1, 2',
    'PRINT 1,1'
  ].join('\r\n');

  try {
    const response = await fetch('http://localhost:9101/print', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tspl })
    });
    const result = await response.json();
    if (result.success) {
      const btn = document.activeElement;
      if (btn && btn.textContent) {
        const orig = btn.textContent;
        btn.textContent = '✅ Printed!';
        btn.style.background = '#10b981';
        setTimeout(() => { btn.textContent = orig; btn.style.background = ''; }, 2000);
      }
      return;
    }
    throw new Error(result.error || 'Agent print failed');
  } catch (agentErr) {
    try {
      const response = await fetch(`${this.API_URL}/print-label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tspl })
      });
      const result = await response.json();
      if (result.success) return;
      throw new Error(result.error);
    } catch (serverErr) {
      const blob = new Blob([tspl], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `label-${barVal}.prn`; a.click();
      URL.revokeObjectURL(url);
      alert('⚠️ Print agent not running.\n\nFile downloaded: label-' + barVal + '.prn\n\nTo enable one-click printing:\n1. Run print-agent/start-agent.bat on this PC\n2. Keep it running in the background');
    }
  }
}

// ===== DISTRIBUTOR SYSTEM METHODS =====

// 1. Distributor Management Main Page
renderDistributorsPage() {
  const search = (this.distributorSearch || "").toLowerCase();
  const filtered = this.distributors.filter(d =>
    (d.name && d.name.toLowerCase().includes(search)) || (d.mobile && d.mobile.includes(search))
  );

  return `
      <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1300px; margin: 0 auto; padding: 0 20px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <div>
              <h1 style="font-size: 32px; font-weight: 700; color: #ffffff; margin-bottom: 4px;">🏢 Distributor Management</h1>
              <p style="color: #94a3b8; font-size: 14px;">Manage vendor distributors, purchase bills, and stock records</p>
            </div>
            <div style="display: flex; gap: 12px;">
              <button class="btn btn-primary" data-action="open-add-distributor-modal" style="background: linear-gradient(135deg, #2563eb, #1d4ed8); border: none; padding: 12px 20px; font-weight: 600; border-radius: 8px; font-size: 15px; cursor: pointer;">
                + Add Distributor
              </button>
            </div>
          </div>

          <!-- Search Bar -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin-bottom: 24px;">
            <div style="position: relative;">
              <input type="search" id="distributorSearchInput" name="distributor_search" class="input" placeholder="🔍 Search by distributor name or mobile number..." 
                value="${this.escapeHtml(this.distributorSearch || '')}" 
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                style="width: 100%; padding: 12px 16px; background: #0f172a; border: 1px solid #475569; color: #ffffff; border-radius: 8px; font-size: 15px;">
            </div>
          </div>

          <!-- Distributors List Table (One row per distributor profile) -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);">
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; color: #e2e8f0; font-size: 14px;">
                <thead>
                  <tr style="background: #0f172a; border-bottom: 2px solid #334155; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                    <th style="padding: 16px 20px; width: 60px;">#</th>
                    <th style="padding: 16px 20px;">Distributor Name</th>
                    <th style="padding: 16px 20px;">Mobile Number</th>
                    <th style="padding: 16px 20px; text-align: center;">Purchase Count</th>
                    <th style="padding: 16px 20px;">Last Purchase</th>
                    <th style="padding: 16px 20px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered.length === 0 ? `
                    <tr>
                      <td colspan="6" style="padding: 40px; text-align: center; color: #94a3b8; font-size: 15px;">
                        ${this.distributorSearch ? 'No distributors matching your search.' : 'No distributors created yet. Click <strong>+ Add Distributor</strong> above.'}
                      </td>
                    </tr>
                  ` : filtered.map((d, index) => `
                    <tr style="border-bottom: 1px solid #334155; transition: background 0.2s;" onmouseover="this.style.background='#334155'" onmouseout="this.style.background='transparent'">
                      <td style="padding: 16px 20px; color: #94a3b8;">${index + 1}</td>
                      <td style="padding: 16px 20px; font-weight: 600; color: #ffffff; font-size: 16px;">🏢 ${this.escapeHtml(d.name)}</td>
                      <td style="padding: 16px 20px; font-family: monospace; font-size: 15px; color: #38bdf8;">📞 ${this.escapeHtml(d.mobile)}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <span style="background: rgba(37, 99, 235, 0.2); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.3); padding: 4px 12px; border-radius: 9999px; font-weight: 700;">
                          ${d.purchaseCount || 0} Purchases
                        </span>
                      </td>
                      <td style="padding: 16px 20px; color: #cbd5e1;">${d.lastPurchaseDate || 'No purchases yet'}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                          <button class="btn btn-sm" data-action="view-distributor-history" data-id="${d.distributorId}" 
                            style="background: #0284c7; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; font-size: 13px; cursor: pointer;">
                            📂 View History
                          </button>
                          <button onclick="app.deleteDistributor('${d.distributorId}', '${(d.name || '').replace(/'/g, "\\'")}') "
                            style="background:#ef4444; color:#fff; border:none; padding:8px 14px; border-radius:6px; font-weight:600; font-size:13px; cursor:pointer;">
                            🗑️ Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <!-- Add Distributor Modal -->
      <div id="addDistributorModal" style="display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.75); backdrop-filter: blur(4px); z-index: 10000; align-items: center; justify-content: center;">
        <div style="background: #1e293b; border: 1px solid #475569; border-radius: 16px; width: 100%; max-width: 480px; padding: 28px; color: #fff; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.5);">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
            <h3 style="font-size: 20px; font-weight: 700; margin: 0;">+ Add New Distributor</h3>
            <button data-action="close-distributor-modal" style="background: transparent; border: none; color: #94a3b8; font-size: 20px; cursor: pointer;">✕</button>
          </div>
          <div style="display: flex; flex-direction: column; gap: 16px;">
            <div>
              <label style="display: block; font-size: 13px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px;">Distributor Name *</label>
              <input type="text" id="newDistributorName" placeholder="e.g. ABC Distributors" class="input" style="width: 100%; padding: 10px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px;">
            </div>
            <div>
              <label style="display: block; font-size: 13px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px;">Mobile Number *</label>
              <input type="tel" id="newDistributorMobile" placeholder="e.g. 9876543210" class="input" style="width: 100%; padding: 10px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px;">
            </div>
            <div id="addDistributorError" style="display: none; background: rgba(220,38,38,0.2); border: 1px solid #ef4444; color: #fca5a5; padding: 10px; border-radius: 8px; font-size: 13px;"></div>
            <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 10px;">
              <button data-action="close-distributor-modal" class="btn" style="background: #475569; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; cursor: pointer;">Cancel</button>
              <button data-action="submit-add-distributor" class="btn btn-primary" style="background: #2563eb; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer;">Save Distributor</button>
            </div>
          </div>
        </div>
      </div>
    `;
}

// 2. Distributor Profile / History Page
renderDistributorProfilePage() {
  const distributor = this.distributors.find(d => String(d.distributorId) === String(this.selectedDistributorId));
  if (!distributor) {
    return `
        <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; text-align: center;">
          <h2>Distributor not found</h2>
          <button class="btn btn-primary" data-page="admin-distributors">← Back to Distributors</button>
        </div>
      `;
  }

  const search = (this.distributorPurchaseSearch || "").toLowerCase();
  const monthFilter = this.distributorPurchaseFilterMonth || "all";
  const yearFilter = this.distributorPurchaseFilterYear || "all";

  // Filter purchases for this distributor
  let purchases = this.purchaseBills.filter(p => String(p.distributorId) === String(distributor.distributorId));

  if (search) {
    purchases = purchases.filter(p =>
      p.billNumber.toLowerCase().includes(search) ||
      (p.items && p.items.some(it => it.productName.toLowerCase().includes(search) || (it.barcode && it.barcode.toLowerCase().includes(search))))
    );
  }

  if (monthFilter !== "all") {
    purchases = purchases.filter(p => p.month === monthFilter);
  }
  if (yearFilter !== "all") {
    purchases = purchases.filter(p => String(p.year) === String(yearFilter));
  }

  return `
      <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1300px; margin: 0 auto; padding: 0 20px;">
          <!-- Top Breadcrumb & Profile Header -->
          <div style="margin-bottom: 24px;">
            <button data-page="admin-distributors" style="background: transparent; border: none; color: #38bdf8; cursor: pointer; font-size: 14px; font-weight: 600; margin-bottom: 12px;">
              ← Back to All Distributors
            </button>
            <div style="background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
              <div>
                <div style="display: flex; align-items: center; gap: 12px;">
                  <h1 style="font-size: 28px; font-weight: 700; color: #ffffff; margin: 0;">🏢 ${this.escapeHtml(distributor.name)}</h1>
                  <span style="background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.3); padding: 4px 12px; border-radius: 9999px; font-size: 12px; font-weight: 700;">
                    Profile ID: ${distributor.distributorId}
                  </span>
                </div>
                <div style="margin-top: 8px; color: #94a3b8; font-size: 15px; display: flex; gap: 20px; flex-wrap: wrap;">
                  <span>📞 Mobile: <strong style="color: #38bdf8;">${this.escapeHtml(distributor.mobile)}</strong></span>
                  <span>📦 Total Purchases: <strong style="color: #f59e0b;">${distributor.purchaseCount || 0}</strong></span>
                  <span>📅 Last Purchase: <strong style="color: #cbd5e1;">${distributor.lastPurchaseDate || 'N/A'}</strong></span>
                </div>
              </div>
              <div>
                <button data-action="open-add-purchase" style="background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; padding: 14px 24px; font-weight: 700; border-radius: 10px; font-size: 16px; cursor: pointer; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);">
                  + Add Purchase
                </button>
              </div>
            </div>
          </div>

          <!-- Purchase History Search & Filters -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin-bottom: 24px; display: flex; gap: 16px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 250px;">
              <input type="search" id="distPurchaseSearchInput" name="dist_purchase_search" class="input" placeholder="🔍 Search bill number, product name, barcode..." 
                value="${this.escapeHtml(this.distributorPurchaseSearch || '')}" 
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                style="width: 100%; padding: 10px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
            </div>
            <div style="width: 150px;">
              <select id="distPurchaseMonthFilter" class="input" onchange="app.distributorPurchaseFilterMonth = this.value; app.renderPage('admin-distributor-profile')" style="width: 100%; padding: 10px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
                <option value="all" ${monthFilter === 'all' ? 'selected' : ''}>All Months</option>
                <option value="Jan" ${monthFilter === 'Jan' ? 'selected' : ''}>January</option>
                <option value="Feb" ${monthFilter === 'Feb' ? 'selected' : ''}>February</option>
                <option value="Mar" ${monthFilter === 'Mar' ? 'selected' : ''}>March</option>
                <option value="Apr" ${monthFilter === 'Apr' ? 'selected' : ''}>April</option>
                <option value="May" ${monthFilter === 'May' ? 'selected' : ''}>May</option>
                <option value="Jun" ${monthFilter === 'Jun' ? 'selected' : ''}>June</option>
                <option value="Jul" ${monthFilter === 'Jul' ? 'selected' : ''}>July</option>
                <option value="Aug" ${monthFilter === 'Aug' ? 'selected' : ''}>August</option>
                <option value="Sep" ${monthFilter === 'Sep' ? 'selected' : ''}>September</option>
                <option value="Oct" ${monthFilter === 'Oct' ? 'selected' : ''}>October</option>
                <option value="Nov" ${monthFilter === 'Nov' ? 'selected' : ''}>November</option>
                <option value="Dec" ${monthFilter === 'Dec' ? 'selected' : ''}>December</option>
              </select>
            </div>
            <div style="width: 120px;">
              <select id="distPurchaseYearFilter" class="input" onchange="app.distributorPurchaseFilterYear = this.value; app.renderPage('admin-distributor-profile')" style="width: 100%; padding: 10px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
                <option value="all" ${yearFilter === 'all' ? 'selected' : ''}>All Years</option>
                <option value="2026" ${yearFilter === '2026' ? 'selected' : ''}>2026</option>
                <option value="2025" ${yearFilter === '2025' ? 'selected' : ''}>2025</option>
              </select>
            </div>
          </div>

          <!-- History Table -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);">
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; color: #e2e8f0; font-size: 14px;">
                <thead>
                  <tr style="background: #0f172a; border-bottom: 2px solid #334155; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                    <th style="padding: 16px 20px;">Bill Number</th>
                    <th style="padding: 16px 20px;">Date & Time</th>
                    <th style="padding: 16px 20px; text-align: center;">Products Count</th>
                    <th style="padding: 16px 20px; text-align: center;">Total Tally</th>
                    <th style="padding: 16px 20px; text-align: right;">Total Purchase Amount</th>
                    <th style="padding: 16px 20px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${purchases.length === 0 ? `
                    <tr>
                      <td colspan="6" style="padding: 40px; text-align: center; color: #94a3b8;">
                        No purchase transactions found for ${this.escapeHtml(distributor.name)}. Click <strong>+ Add Purchase</strong> to record a bill.
                      </td>
                    </tr>
                  ` : purchases.map(pur => `
                    <tr style="border-bottom: 1px solid #334155; transition: background 0.2s;" onmouseover="this.style.background='#334155'" onmouseout="this.style.background='transparent'">
                      <td style="padding: 16px 20px; font-weight: 700; font-family: monospace; color: #38bdf8; font-size: 15px;">🧾 ${pur.billNumber}</td>
                      <td style="padding: 16px 20px; color: #cbd5e1;">${pur.purchaseDate} <span style="color: #64748b; font-size: 12px;">(${pur.purchaseTime || ''})</span></td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 600; color: #f59e0b;">${pur.totalProducts} Items</td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 600; color: #a7f3d0;">${pur.totalQuantity} Units</td>
                      <td style="padding: 16px 20px; text-align: right; font-weight: 700; color: #34d399; font-size: 16px;">₹${this.getBillCustomerTotal(pur).toLocaleString('en-IN')}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <button class="btn btn-sm" data-action="view-purchase-bill" data-bill="${pur.billNumber}" 
                          style="background: #3b82f6; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 600; font-size: 13px; cursor: pointer;">
                          📄 View Bill
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
}

// Initialize Purchase Entry Form Draft Rows
// Generate next barcode for a distributor: first 3 letters of name + sequential number
// e.g. distributor "Keerthi" → KEE01, KEE02, KEE03...
// Scans all existing purchase bills AND current draft rows to find the highest number used
getNextBarcodeForDistributor(distributorName) {
  const prefix = (distributorName || 'PUR').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, 'X');
  let maxNum = 0;
  // Scan saved purchase bills
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      const bc = (item.barcode || '').toUpperCase();
      if (bc.startsWith(prefix)) {
        const num = parseInt(bc.slice(prefix.length), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
  });
  // Scan current draft rows
  (this.purchaseDraftRows || []).forEach(row => {
    const bc = (row.barcode || '').toUpperCase();
    if (bc.startsWith(prefix)) {
      const num = parseInt(bc.slice(prefix.length), 10);
      if (!isNaN(num) && num > maxNum) maxNum = num;
    }
  });
  return prefix + String(maxNum + 1).padStart(2, '0');
}

getPurchaseRowEffectiveQty(row) {
  const qty = parseInt(row?.qty) || 0;
  const emptyRaw = row?.emptyQty !== undefined && row?.emptyQty !== null ? String(row.emptyQty).trim() : '';
  if (emptyRaw === '') return qty;
  const emptyVal = parseFloat(emptyRaw);
  if (isNaN(emptyVal)) return qty;
  return Math.round(qty * emptyVal);
}

_hasPurchaseDraftContent(rows) {
  return (rows || []).some(r =>
    (r.name && String(r.name).trim() !== '') ||
    (r.qty !== undefined && r.qty !== null && String(r.qty).trim() !== '') ||
    (r.emptyQty !== undefined && r.emptyQty !== null && String(r.emptyQty).trim() !== '') ||
    (r.dPrice !== undefined && r.dPrice !== null && String(r.dPrice).trim() !== '') ||
    (r.oPrice !== undefined && r.oPrice !== null && String(r.oPrice).trim() !== '') ||
    (r.cPrice !== undefined && r.cPrice !== null && String(r.cPrice).trim() !== '')
  );
}

savePurchaseDraftToStorage() {
  try {
    const distId = String(this.selectedDistributorId || '');
    if (!distId) return;
    const dateEl = document.getElementById('purchaseEntryDate');
    if (dateEl && dateEl.value) {
      this.purchaseEntryDate = dateEl.value;
    }
    const drafts = JSON.parse(localStorage.getItem('manjula_purchase_bill_drafts') || '{}');
    const hasContent = this._hasPurchaseDraftContent(this.purchaseDraftRows);
    if (hasContent) {
      drafts[distId] = {
        distributorId: distId,
        purchaseDate: this.purchaseEntryDate || new Date().toISOString().split('T')[0],
        allRowsDisplayMode: !!this.allRowsDisplayMode,
        allRowsSpareMode: !!this.allRowsSpareMode,
        rows: this.purchaseDraftRows,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem('manjula_purchase_bill_drafts', JSON.stringify(drafts));
      localStorage.setItem('manjula_purchase_last_distributor_id', distId);
    } else {
      delete drafts[distId];
      localStorage.setItem('manjula_purchase_bill_drafts', JSON.stringify(drafts));
      if (localStorage.getItem('manjula_purchase_last_distributor_id') === distId) {
        localStorage.removeItem('manjula_purchase_last_distributor_id');
      }
    }
    const badge = document.getElementById('purchaseAutoSaveBadge');
    if (badge) {
      badge.textContent = hasContent ? '💾 Auto-saved' : '📝 Draft empty';
      badge.style.color = hasContent ? '#34d399' : '#94a3b8';
      badge.style.borderColor = hasContent ? 'rgba(52,211,153,0.4)' : '#475569';
    }
  } catch (e) {
    console.warn('Could not save purchase draft:', e);
  }
}

loadPurchaseDraftFromStorage(distributorId) {
  try {
    const distId = String(distributorId || this.selectedDistributorId || '');
    if (!distId) return false;
    const drafts = JSON.parse(localStorage.getItem('manjula_purchase_bill_drafts') || '{}');
    const draft = drafts[distId];
    if (!draft || !Array.isArray(draft.rows) || !this._hasPurchaseDraftContent(draft.rows)) {
      return false;
    }
    this.allRowsDisplayMode = !!draft.allRowsDisplayMode;
    this.allRowsSpareMode = !!draft.allRowsSpareMode;
    this.purchaseEntryDate = draft.purchaseDate || null;
    this.purchaseDraftRows = draft.rows.map((r, idx) => {
      const effectiveQty = this.getPurchaseRowEffectiveQty(r);
      const cPrice = parseFloat(r.cPrice) || 0;
      return {
        id: r.id || (Date.now() + idx),
        name: r.name || '',
        barcode: r.barcode || '',
        category: r.category || 'Accessories',
        qty: r.qty !== undefined && r.qty !== null ? r.qty : '',
        emptyQty: r.emptyQty !== undefined && r.emptyQty !== null ? r.emptyQty : '',
        dPrice: r.dPrice !== undefined && r.dPrice !== null ? r.dPrice : '',
        oPrice: r.oPrice !== undefined && r.oPrice !== null ? r.oPrice : '',
        cPrice: r.cPrice !== undefined && r.cPrice !== null ? r.cPrice : '',
        itemTotal: effectiveQty * cPrice,
        _isAutoBarcode: !!r._isAutoBarcode,
        _autoMatchedBarcode: r._autoMatchedBarcode || '',
        matchedInventory: r.matchedInventory || null
      };
    });
    return true;
  } catch (e) {
    console.warn('Could not load purchase draft:', e);
    return false;
  }
}

clearPurchaseDraftStorage(distributorId, reinit = false) {
  try {
    const distId = String(distributorId || this.selectedDistributorId || '');
    if (distId) {
      const drafts = JSON.parse(localStorage.getItem('manjula_purchase_bill_drafts') || '{}');
      delete drafts[distId];
      localStorage.setItem('manjula_purchase_bill_drafts', JSON.stringify(drafts));
      if (localStorage.getItem('manjula_purchase_last_distributor_id') === distId) {
        localStorage.removeItem('manjula_purchase_last_distributor_id');
      }
    }
    if (reinit) {
      this.purchaseEntryDate = null;
      this.initPurchaseForm();
      this.renderPage('admin-add-distributor-purchase');
    }
  } catch (e) {
    console.warn('Could not clear purchase draft:', e);
  }
}

initPurchaseForm() {
  const distributor = (this.distributors || []).find(d => String(d.distributorId) === String(this.selectedDistributorId));
  const dname = distributor ? distributor.name : 'PUR';
  // Reset display-all mode for fresh form
  this.allRowsDisplayMode = false;
  this.allRowsSpareMode = false;

  const prefix = (dname || 'PUR').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3).padEnd(3, 'X');

  // Find the highest existing barcode number for this prefix across saved bills
  let maxNum = 0;
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      const bc = (item.barcode || '').toUpperCase();
      if (bc.startsWith(prefix)) {
        const num = parseInt(bc.slice(prefix.length), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
  });

  // Assign sequential barcodes starting from maxNum+1
  this.purchaseDraftRows = [
    { id: 1, name: '', barcode: prefix + String(++maxNum).padStart(2, '0'), _isAutoBarcode: true, category: 'Accessories', qty: '', emptyQty: '', dPrice: '', oPrice: '', cPrice: '', itemTotal: 0, matchedInventory: null },
    { id: 2, name: '', barcode: prefix + String(++maxNum).padStart(2, '0'), _isAutoBarcode: true, category: 'Accessories', qty: '', emptyQty: '', dPrice: '', oPrice: '', cPrice: '', itemTotal: 0, matchedInventory: null },
    { id: 3, name: '', barcode: prefix + String(++maxNum).padStart(2, '0'), _isAutoBarcode: true, category: 'Accessories', qty: '', emptyQty: '', dPrice: '', oPrice: '', cPrice: '', itemTotal: 0, matchedInventory: null }
  ];
}

// 3. Dynamic Auto-expanding Matrix Purchase Entry Page
renderAddDistributorPurchasePage() {
  if (!this.selectedDistributorId && this.distributors && this.distributors.length > 0) {
    const lastDraftDistId = localStorage.getItem('manjula_purchase_last_distributor_id');
    const matchedLast = lastDraftDistId && this.distributors.find(d => String(d.distributorId) === String(lastDraftDistId));
    this.selectedDistributorId = matchedLast ? matchedLast.distributorId : this.distributors[0].distributorId;
  }

  let distributor = (this.distributors || []).find(d => String(d.distributorId) === String(this.selectedDistributorId));
  if (!distributor && this.distributors && this.distributors.length > 0) {
    this.selectedDistributorId = this.distributors[0].distributorId;
    distributor = this.distributors[0];
  }

  if (!distributor) {
    return `
        <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; text-align: center;">
          <h2>No Distributors Found</h2>
          <p style="color: #94a3b8; margin-bottom: 20px;">Please create a distributor profile first before adding a purchase transaction.</p>
          <button class="btn btn-primary" data-action="open-add-distributor-modal">+ Add Distributor</button>
          <button class="btn" data-page="admin-display-stock" style="margin-left:10px; background:#475569; color:#fff;">← Back to Display Stock</button>
        </div>
      `;
  }

  if (!this.purchaseDraftRows || this.purchaseDraftRows.length === 0) {
    if (!this.loadPurchaseDraftFromStorage(distributor.distributorId)) {
      this.initPurchaseForm();
    }
  }

  let initialValidCount = 0;
  let initialRawQty = 0;
  let initialTotalTally = 0;
  let initialGrandTotal = 0;
  (this.purchaseDraftRows || []).forEach(row => {
    const rawQty = parseInt(row.qty) || 0;
    const effectiveQty = this.getPurchaseRowEffectiveQty(row);
    const cPrice = parseFloat(row.cPrice) || 0;
    row.itemTotal = effectiveQty * cPrice;
    if (rawQty > 0) {
      initialRawQty += rawQty;
      initialTotalTally += effectiveQty;
    }
    if (row.name && row.name.trim() !== '' && effectiveQty > 0) {
      initialValidCount++;
    }
    initialGrandTotal += row.itemTotal;
  });

  const hasSavedDraft = this._hasPurchaseDraftContent(this.purchaseDraftRows);
  const todayStr = this.purchaseEntryDate || new Date().toISOString().split('T')[0];

  return `
      <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1440px; margin: 0 auto; padding: 0 20px;">
          
          <!-- Header Bar -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 16px;">
            <div>
              <button data-page="admin-display-stock" style="background: transparent; border: none; color: #38bdf8; cursor: pointer; font-size: 14px; font-weight: 600; margin-bottom: 6px;">
                ← Back to Display Stock Page
              </button>
              <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
                <h1 style="font-size: 28px; font-weight: 700; color: #ffffff; margin: 0;">➕ Add Purchase Transaction</h1>
                <span id="purchaseAutoSaveBadge" style="font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 9999px; background: rgba(15,23,42,0.8); border: 1px solid ${hasSavedDraft ? 'rgba(52,211,153,0.4)' : '#475569'}; color: ${hasSavedDraft ? '#34d399' : '#94a3b8'};">
                  ${hasSavedDraft ? '💾 Auto-saved' : '📝 Draft empty'}
                </span>
              </div>
            </div>
            <div style="display: flex; gap: 12px; flex-wrap: wrap;">
              <button type="button" onclick="if(confirm('Clear all unsaved rows for this distributor?')) app.clearPurchaseDraftStorage('${distributor.distributorId}', true)" class="btn" style="background: #334155; color: #fca5a5; border: 1px solid #ef4444; padding: 12px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer;">🧹 Clear Draft</button>
              <button data-page="admin-display-stock" class="btn" style="background: #475569; color: white; border: none; padding: 12px 20px; border-radius: 8px; font-size: 15px; cursor: pointer;">Cancel</button>
              <button data-action="save-distributor-purchase" class="btn btn-primary" style="background: linear-gradient(135deg, #10b981, #059669); color: white; border: none; padding: 12px 24px; font-weight: 700; border-radius: 8px; font-size: 16px; cursor: pointer; box-shadow: 0 4px 14px rgba(16, 185, 129, 0.4);">
                💾 Save & Complete Purchase
              </button>
            </div>
          </div>

          <!-- Distributor Profile Summary Card -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
            <div>
              <span style="color: #94a3b8; font-size: 13px; text-transform: uppercase; font-weight: 700;">Purchasing From:</span>
              <div style="margin-top: 4px;">
                <select onchange="app.selectedDistributorId = this.value; if(!app.loadPurchaseDraftFromStorage(this.value)){ app.purchaseEntryDate = null; app.initPurchaseForm(); } app.renderPage('admin-add-distributor-purchase')" 
                  style="padding: 8px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 16px; font-weight: 700;">
                  ${this.distributors.map(d => `
                    <option value="${d.distributorId}" ${String(d.distributorId) === String(distributor.distributorId) ? 'selected' : ''}>
                      🏢 ${this.escapeHtml(d.name)} (${this.escapeHtml(d.mobile)})
                    </option>
                  `).join('')}
                </select>
              </div>
            </div>
            <div style="display: flex; align-items: center; gap: 12px;">
              <label style="color: #cbd5e1; font-weight: 600; font-size: 14px;">Purchase Date:</label>
              <input type="date" id="purchaseEntryDate" value="${this.escapeHtml(todayStr)}" oninput="app.purchaseEntryDate = this.value; app.savePurchaseDraftToStorage()" class="input" style="padding: 10px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
            </div>
          </div>

          <!-- Dynamic Product Input Table Instructions -->
          <div style="background: rgba(59, 130, 246, 0.1); border: 1px solid rgba(59, 130, 246, 0.3); border-radius: 8px; padding: 12px 16px; margin-bottom: 16px; color: #93c5fd; font-size: 13px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
            <span>💡 <strong>Auto-Save &amp; Tally:</strong> Entries auto-save as you type (deleted rows are removed from auto-save). Enter <strong>Empty</strong> next to <strong>Qty</strong> to see <strong>Tally</strong> (e.g. Qty 5 × Empty 2 = 10). Distributor Price is optional.</span>
            <button data-action="add-purchase-row" style="background: #2563eb; color: white; border: none; padding: 6px 14px; border-radius: 6px; font-size: 13px; font-weight: 600; cursor: pointer;">+ Add Row Manually</button>
          </div>

          <!-- Dynamic Matrix Input Table -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3); margin-bottom: 24px;">
            <div style="overflow-x: auto;">
              <table id="distributorPurchaseTable" style="width: 100%; border-collapse: collapse; text-align: left; color: #e2e8f0; font-size: 14px;">
                <thead style="background: #0f172a; border-bottom: 2px solid #334155;">
                  <tr style="color: #94a3b8; font-weight: 700; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px;">
                    <th style="padding: 14px 10px; width: 60px; text-align: center;">
                      <div style="display:flex; flex-direction:column; align-items:center; gap:4px;">
                        <span>#</span>
                        <button type="button" tabindex="-1" onclick="app.setAllRowsDisplay()"
                          title="Mark all rows as Display"
                          style="background:${this.allRowsDisplayMode ? 'linear-gradient(135deg,#9333ea,#6b21a8)' : 'linear-gradient(135deg,#7c3aed,#5b21b6)'}; color:#fff; border:${this.allRowsDisplayMode ? '2px solid #e9d5ff' : 'none'}; border-radius:5px; padding:2px 6px; font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap;">
                          ${this.allRowsDisplayMode ? '✅' : '🖥️'} All Disp
                        </button>
                        <button type="button" tabindex="-1" onclick="app.setAllRowsSpare()"
                          title="Mark all rows as Spare Parts (green tick)"
                          style="background:${this.allRowsSpareMode ? 'linear-gradient(135deg,#16a34a,#15803d)' : 'linear-gradient(135deg,#22c55e,#16a34a)'}; color:#fff; border:${this.allRowsSpareMode ? '2px solid #bbf7d0' : 'none'}; border-radius:5px; padding:2px 6px; font-size:10px; font-weight:700; cursor:pointer; white-space:nowrap; margin-top:2px;">
                          ${this.allRowsSpareMode ? '✅' : '🔩'} All Spare
                        </button>
                      </div>
                    </th>
                    <th style="padding: 14px 8px; width: 92px; text-align: center;" title="Purple ✅ = Display | Green ✅ = Spare Parts">Disp / Spare</th>
                    <th style="padding: 14px 10px; min-width: 125px;">Barcode</th>
                    <th style="padding: 14px 10px; min-width: 190px;">Product Name *</th>
                    <th style="padding: 14px 10px; min-width: 110px;">Category</th>
                    <th style="padding: 14px 10px; width: 85px; text-align: center;">Qty *</th>
                    <th style="padding: 14px 10px; width: 95px; text-align: center;" title="Multiplier tallied with Qty (e.g. Qty 5 × Empty 2 = 10)">Empty</th>
                    <th style="padding: 14px 10px; width: 85px; text-align: center; color: #38bdf8;" title="Qty × Empty">Tally</th>
                    <th style="padding: 14px 10px; min-width: 130px;">Distributor Price (₹) <span style="font-size:10px; color:#64748b; text-transform:none;">(Opt.)</span></th>
                    <th style="padding: 14px 10px; min-width: 120px;">Customer Price (₹) <span style="font-size:10px; color:#64748b; text-transform:none;">(Opt.)</span></th>
                    <th style="padding: 14px 10px; min-width: 115px; text-align: right;">Item Total (₹)</th>
                    <th style="padding: 14px 10px; width: 60px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody id="distributorPurchaseTableBody">
                  ${this.renderPurchaseDraftTableRows()}
                </tbody>
              </table>
            </div>

            <!-- Grand Totals Footer Bar -->
            <div style="background: #0f172a; border-top: 2px solid #334155; padding: 20px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
              <div style="display: flex; gap: 24px; color: #cbd5e1; font-size: 15px; flex-wrap: wrap;">
                <span>Total Items: <strong id="purchaseTotalProducts" style="color: #f59e0b; font-size: 18px;">${initialValidCount}</strong></span>
                <span>Total Qty: <strong id="purchaseTotalQuantity" style="color: #a7f3d0; font-size: 18px;">${initialRawQty}</strong></span>
              </div>
              <div style="display: flex; gap: 28px; align-items: center; flex-wrap: wrap;">
                <div style="font-size: 20px; font-weight: 700; color: #38bdf8;">
                  Total Tally: <span id="purchaseTotalTally" style="font-size: 24px; color: #38bdf8;">${initialTotalTally.toLocaleString('en-IN')}</span>
                </div>
                <div style="font-size: 22px; font-weight: 700; color: #34d399;">
                  Grand Total: <span id="purchaseGrandTotal" style="font-size: 26px; color: #34d399;">₹${initialGrandTotal.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
}

_syncPurchaseInputsFromDOM() {
  const tbody = document.getElementById('distributorPurchaseTableBody');
  if (!tbody) return;
  tbody.querySelectorAll('.pur-row-input').forEach(input => {
    const idx = parseInt(input.dataset.index, 10);
    const field = input.dataset.field;
    if (!isNaN(idx) && field) {
      if (!this.purchaseDraftRows[idx]) {
        this.purchaseDraftRows[idx] = { id: Date.now() + idx, category: 'Accessories', name: '', barcode: '', qty: '', emptyQty: '', dPrice: '', oPrice: '', cPrice: '', itemTotal: 0 };
      }
      this.purchaseDraftRows[idx][field] = input.value;
    }
  });
}

_getPurchaseRowBackground(category) {
  if (category === 'Display') return 'rgba(124,58,237,0.08)';
  if (category === 'Spare Parts') return 'rgba(22,163,74,0.10)';
  return 'transparent';
}

_calcTallyDisplay(qty, emptyQty, fallbackStock = null) {
  if (fallbackStock !== null && fallbackStock !== undefined && !isNaN(Number(fallbackStock))) {
    return Number(fallbackStock) || 0;
  }
  const q = Number(qty) || 0;
  const e = Number(emptyQty) || 0;
  if (q > 0 && e > 0) return Math.round(q * e);
  return q;
}

_calcLiveQtyDisplay(inputQty, emptyQty, stock) {
  const e = Number(emptyQty) || 0;
  if (e > 0) {
    if (inputQty !== null && inputQty !== undefined && inputQty !== '' && !isNaN(Number(inputQty))) {
      const qNum = Number(inputQty);
      // Remove any legacy division decimals (e.g. 0.998 -> 0)
      return qNum % 1 !== 0 ? Math.floor(qNum) : qNum;
    }
    return 0;
  }
  const s = Number(stock);
  if (stock !== null && stock !== undefined && !isNaN(s)) return s;
  return Number(inputQty) || 0;
}

_getInventoryLiveQty(item) {
  if (!item) return 0;
  return this._calcLiveQtyDisplay(item.inputQty, item.emptyQty, item.stock);
}

_createEmptyPurchaseRow() {
  const dist = (this.distributors || []).find(d => String(d.distributorId) === String(this.selectedDistributorId));
  let barcode, category;
  if (this.allRowsDisplayMode) {
    barcode = this._generateNextDisplayBarcode();
    category = 'Display';
  } else if (this.allRowsSpareMode) {
    barcode = this._generateNextSpareBarcode();
    category = 'Spare Parts';
  } else {
    barcode = this.getNextBarcodeForDistributor(dist ? dist.name : 'PUR');
    category = 'Accessories';
  }
  return {
    id: Date.now() + Math.random(),
    category,
    name: '',
    barcode,
    _isAutoBarcode: true,
    qty: '',
    emptyQty: '',
    dPrice: '',
    oPrice: '',
    cPrice: '',
    itemTotal: 0,
    matchedInventory: null
  };
}

_normalizeInventoryBarcode(val) {
  return String(val || '').trim().toLowerCase();
}

/**
 * Collect normalized inventory items across Display, Spare Parts, Accessories/Distributor,
 * Storefront Products, Manual ShopProducts, and bill history using barcode as primary dedup key.
 */
_getAllInventoryEntries() {
  const seenBarcodes = new Set();
  const seenNoBc = new Set();
  const entries = [];

  const billCategoryByBc = new Map();
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      const bcLow = this._normalizeInventoryBarcode(item.barcode);
      const cat = (item.category || '').trim();
      if (bcLow && cat && cat !== 'Display' && cat !== 'Spare Parts') {
        billCategoryByBc.set(bcLow, cat);
      }
    });
  });

  const pushEntry = (entry) => {
    const nameClean = String(entry.name || '').trim();
    if (!nameClean) return;
    const bcClean = String(entry.barcode || '').trim();
    const bcLow = this._normalizeInventoryBarcode(bcClean);
    if (bcLow) {
      if (seenBarcodes.has(bcLow)) return;
      seenBarcodes.add(bcLow);
    } else {
      const noBcKey = `${entry.inventoryType}::${nameClean.toLowerCase()}`;
      if (seenNoBc.has(noBcKey)) return;
      seenNoBc.add(noBcKey);
    }
    entries.push({ ...entry, name: nameClean, barcode: bcClean });
  };

  (this.displayStock || []).forEach(d => {
    const bc = (d.barcode || d.displayId || '').trim();
    pushEntry({
      inventoryType: 'display',
      source: 'Display',
      category: 'Display',
      id: d.stockItemId || '',
      name: d.displayName,
      barcode: bc,
      altBarcode: (d.displayId || '').trim(),
      liveQty: this._getInventoryLiveQty(d),
      emptyQty: d.emptyQty !== undefined && d.emptyQty !== null ? Number(d.emptyQty) : null,
      tally: this._calcTallyDisplay(d.inputQty, d.emptyQty, d.stock),
      dPrice: this._getDisplayDistributorPriceRaw(d),
      oPrice: Number(d.ownerPrice) || 0,
      cPrice: Number(d.customerPrice || d.price) || 0,
      hasLiveStock: true
    });
  });

  (this.sparePartsStock || []).forEach(s => {
    const bc = (s.partId || s.barcode || '').trim();
    pushEntry({
      inventoryType: 'spare',
      source: 'Spare',
      category: 'Spare Parts',
      id: s.partItemId || '',
      name: s.partName,
      barcode: bc,
      altBarcode: '',
      liveQty: this._getInventoryLiveQty(s),
      emptyQty: s.emptyQty !== undefined && s.emptyQty !== null ? Number(s.emptyQty) : null,
      tally: this._calcTallyDisplay(s.inputQty, s.emptyQty, s.stock),
      dPrice: '',
      oPrice: Number(s.ownerPrice) || 0,
      cPrice: Number(s.customerPrice || s.price) || 0,
      hasLiveStock: true
    });
  });

  (this.distributorProducts || []).forEach(p => {
    const bc = (p.barcode || '').trim();
    const bcLow = this._normalizeInventoryBarcode(bc);
    const cat = (bcLow && billCategoryByBc.get(bcLow)) || 'Accessories';
    pushEntry({
      inventoryType: 'distributor',
      source: cat === 'Other' ? 'Other' : (cat || 'Accessories'),
      category: cat || 'Accessories',
      id: p.distributorProductId || '',
      name: p.productName,
      barcode: bc,
      altBarcode: '',
      liveQty: this._calcLiveQtyDisplay(p.lastInputQty, p.lastEmptyQty, p.currentStock),
      emptyQty: p.lastEmptyQty !== undefined && p.lastEmptyQty !== null ? Number(p.lastEmptyQty) : null,
      tally: this._calcTallyDisplay(p.lastInputQty, p.lastEmptyQty, p.currentStock),
      dPrice: p.distributorPrice !== undefined && p.distributorPrice !== null ? String(p.distributorPrice) : '',
      oPrice: Number(p.ownerPrice) || 0,
      cPrice: Number(p.customerPrice) || 0,
      hasLiveStock: true
    });
  });

  (this.products || []).forEach(p => {
    const bc = (p.barcode || p.sku || p.qrId || '').trim();
    pushEntry({
      inventoryType: 'product',
      source: 'Product',
      category: (p.category && (p.category === 'Display' || p.category === 'Spare Parts')) ? p.category : (p.category || 'Accessories'),
      id: p.productId || p.id || (p._id ? String(p._id) : ''),
      name: p.name || p.productName,
      barcode: bc,
      altBarcode: '',
      liveQty: Number(p.stock) || 0,
      emptyQty: null,
      tally: Number(p.stock) || 0,
      dPrice: '',
      oPrice: Number(p.ownerPrice) || 0,
      cPrice: Number(p.price || p.customerPrice) || 0,
      hasLiveStock: true
    });
  });

  (this.shopProducts || []).forEach(s => {
    pushEntry({
      inventoryType: 'shop',
      source: 'Manual',
      category: 'Accessories',
      id: s.shopProductId || '',
      name: s.productName,
      barcode: (s.barcode || '').trim(),
      altBarcode: '',
      liveQty: null,
      emptyQty: null,
      tally: null,
      dPrice: '',
      oPrice: 0,
      cPrice: 0,
      hasLiveStock: false
    });
  });

  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      const cat = (item.category || 'Accessories').trim();
      if (cat === 'Display' || cat === 'Spare Parts') return;
      pushEntry({
        inventoryType: 'bill',
        source: 'Bill',
        category: cat || 'Accessories',
        id: item.distributorProductId || '',
        name: item.productName,
        barcode: (item.barcode || '').trim(),
        altBarcode: '',
        liveQty: null,
        emptyQty: item.emptyQty !== undefined && item.emptyQty !== null ? Number(item.emptyQty) : null,
        tally: null,
        dPrice: item.distributorPrice !== undefined && item.distributorPrice !== null ? String(item.distributorPrice) : '',
        oPrice: Number(item.ownerPrice) || 0,
        cPrice: Number(item.customerPrice) || 0,
        hasLiveStock: false
      });
    });
  });

  return entries;
}

/** Find an existing inventory item using barcode as the strict primary key (never merges on name). */
_findExistingInventoryByBarcode(barcode) {
  const norm = this._normalizeInventoryBarcode(barcode);
  if (!norm) return null;
  const entries = this._getAllInventoryEntries();
  const exact = entries.find(e =>
    (e.barcode && e.barcode.toLowerCase() === norm) ||
    (e.altBarcode && e.altBarcode.toLowerCase() === norm)
  );
  if (exact) return exact;
  const normSpare = this._normalizeSpareBarcode(barcode);
  if (normSpare && /^SPR\d+$/i.test(normSpare)) {
    return entries.find(e => e.inventoryType === 'spare' && e.barcode.toLowerCase() === normSpare.toLowerCase()) || null;
  }
  return null;
}

_findPurchaseInventoryMatches(query, limit = 12) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const entries = this._getAllInventoryEntries();
  const scored = [];
  for (const item of entries) {
    const nameL = item.name.toLowerCase();
    const bcL = (item.barcode || '').toLowerCase();
    let rank = -1;
    if (bcL && bcL === q) rank = 0;
    else if (nameL === q) rank = 1;
    else if (nameL.startsWith(q) || (bcL && bcL.startsWith(q))) rank = 2;
    else if (nameL.includes(q) || (bcL && bcL.includes(q))) rank = 3;
    if (rank !== -1) scored.push({ item, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, limit).map(s => s.item);
}

_findExactPurchaseInventoryByName(name) {
  const q = String(name || '').trim().toLowerCase();
  if (!q) return null;
  const entries = this._getAllInventoryEntries();
  const exactAll = entries.filter(e => e.name.toLowerCase() === q);
  if (exactAll.length === 1) return exactAll[0];
  const exactWithBc = exactAll.filter(e => e.barcode);
  // Only auto-pick when unique so two different barcodes with the same name never merge ambiguously
  if (exactWithBc.length === 1) return exactWithBc[0];
  return null;
}

_buildPurchaseCategoryBadgeHTML(category) {
  const cat = category || 'Accessories';
  if (cat === 'Display') {
    return `<div style="background:rgba(124,58,237,0.15); color:#a78bfa; border:1px solid #7c3aed; border-radius:6px; padding:8px 8px; font-size:13px; font-weight:700; text-align:center;">🖥️ Display</div>`;
  }
  if (cat === 'Spare Parts') {
    return `<div style="background:rgba(22,163,74,0.18); color:#4ade80; border:1px solid #16a34a; border-radius:6px; padding:8px 8px; font-size:13px; font-weight:700; text-align:center;">✅ Spare Parts</div>`;
  }
  return `<div style="font-size:13px; font-weight:600; color:#94a3b8; padding:8px 8px; background:#0f172a; border:1px solid #475569; border-radius:6px; text-align:center;">${this.escapeHtml(cat)}</div>`;
}

_buildPurchaseTickButtonsHTML(category, idx) {
  const isDisplay = (category === 'Display');
  const isSpare = (category === 'Spare Parts');
  return `
          <div style="display:flex; gap:5px; justify-content:center; align-items:center;">
            <button type="button" tabindex="-1" onclick="app.togglePurchaseRowDisplayOnly(${idx})"
              title="${isDisplay ? 'Display selected (click for Accessories)' : 'Tick for Display'}"
              style="width:34px; height:34px; border-radius:8px; border:2px solid ${isDisplay ? '#7c3aed' : '#475569'}; background:${isDisplay ? 'linear-gradient(135deg,#7c3aed,#5b21b6)' : '#0f172a'}; color:#fff; font-size:15px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:all 0.2s;">
              ${isDisplay ? '✅' : '🖥️'}
            </button>
            <button type="button" tabindex="-1" onclick="app.togglePurchaseRowSpareOnly(${idx})"
              title="${isSpare ? 'Spare Parts selected (click for Accessories)' : 'Tick for Spare Parts (SPR)'}"
              style="width:34px; height:34px; border-radius:8px; border:2px solid ${isSpare ? '#16a34a' : '#475569'}; background:${isSpare ? 'linear-gradient(135deg,#16a34a,#15803d)' : '#0f172a'}; color:#fff; font-size:15px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:all 0.2s;">
              ${isSpare ? '✅' : '🔩'}
            </button>
          </div>
  `;
}

_buildPurchaseActionsCellHTML(row, idx) {
  const isSpare = (row.category || 'Accessories') === 'Spare Parts';
  const barVal = (row.barcode || '').trim();
  const safeBar = this._escapeJsAttr(barVal);
  const safeName = this._escapeJsAttr(row.name || '');
  const cPrice = row.cPrice !== undefined && row.cPrice !== null ? String(row.cPrice) : '';
  const safeCPrice = this._escapeJsAttr(cPrice);
  const printBrowserFn = isSpare
    ? `app.printSparePartLabel('${safeBar}', '${safeName}')`
    : `app.printDisplayStockLabelDirect('${safeBar}', '${safeName}', '${safeCPrice}')`;
  const printTscFn = isSpare
    ? `app.printSparePartTSCLabel('${safeBar}', '${safeName}')`
    : `app.printDisplayStockTSCLabelDirect('${safeBar}', '${safeName}', '${safeCPrice}')`;
  return `
          <div style="display:flex; flex-direction:column; align-items:center; gap:4px;">
            ${barVal ? `
              <div style="display:flex; gap:4px; justify-content:center; margin-bottom:2px;">
                <button type="button" tabindex="-1" onclick="${printBrowserFn}"
                  title="Print Browser Label"
                  style="background:#1e293b; color:#e2e8f0; border:1px solid #475569; border-radius:5px; padding:3px 8px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🏷️ Print
                </button>
                <button type="button" tabindex="-1" onclick="${printTscFn}"
                  title="Print TSC Label"
                  style="background:#ea580c; color:#fff; border:none; border-radius:5px; padding:3px 8px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
                  🖶 TSC
                </button>
              </div>
            ` : ''}
            <button type="button" tabindex="-1" data-action="delete-purchase-row" data-index="${idx}" style="background:transparent; border:none; color:#ef4444; cursor:pointer; font-size:16px;">🗑️</button>
          </div>
  `;
}

_formatExistingInventoryInfoHTML(row) {
  const m = row?.matchedInventory;
  if (!m) return '';
  const addQty = parseInt(row.qty, 10) || 0;
  const effectiveAdd = this.getPurchaseRowEffectiveQty(row);
  if (m.hasLiveStock === false) {
    return `<div style="margin-top:5px; padding:4px 8px; border-radius:6px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.35); color:#7dd3fc; font-size:11px; line-height:1.35;">📌 Existing Catalog <strong>${this.escapeHtml(m.source || m.category || '')}</strong> · ID: <code>${this.escapeHtml(m.barcode || '')}</code></div>`;
  }
  const curQty = Number(m.liveQty) || 0;
  const curEmpty = m.emptyQty !== null && m.emptyQty !== undefined && Number(m.emptyQty) > 0 ? m.emptyQty : '—';
  const curTally = Number(m.tally) || 0;
  const preview = addQty > 0
    ? ` &nbsp;→&nbsp; <strong style="color:#fde047;">Final Qty: ${curQty + addQty}</strong> <span style="color:#93c5fd;">(Tally: ${curTally + effectiveAdd})</span>`
    : ' &nbsp;·&nbsp; <span style="color:#fde047;">Enter add Qty</span>';
  return `<div style="margin-top:5px; padding:4px 8px; border-radius:6px; background:rgba(16,185,129,0.12); border:1px solid rgba(16,185,129,0.35); color:#6ee7b7; font-size:11px; line-height:1.35;">✅ Existing <strong>${this.escapeHtml(m.category || m.source)}</strong> · Cur Qty: <strong>${curQty}</strong> · Empty: <strong>${curEmpty}</strong> · Tally: <strong>${curTally}</strong>${preview}</div>`;
}

_refreshPurchaseRowDomInPlace(idx, trEl, sourceField = '') {
  const row = this.purchaseDraftRows[idx];
  if (!row || !trEl) return;
  const cat = row.category || 'Accessories';
  trEl.style.background = this._getPurchaseRowBackground(cat);

  const tickCell = document.getElementById(`purchaseTickCell_${idx}`) || trEl.children[1];
  if (tickCell) tickCell.innerHTML = this._buildPurchaseTickButtonsHTML(cat, idx);
  const catCell = document.getElementById(`purchaseCatCell_${idx}`) || trEl.children[4];
  if (catCell) catCell.innerHTML = this._buildPurchaseCategoryBadgeHTML(cat);
  const actionsCell = document.getElementById(`purchaseActionsCell_${idx}`) || trEl.children[11];
  if (actionsCell) actionsCell.innerHTML = this._buildPurchaseActionsCellHTML(row, idx);

  const bcEl = trEl.querySelector('.pur-row-input[data-field="barcode"]');
  const nameEl = trEl.querySelector('.pur-row-input[data-field="name"]');
  const qtyEl = trEl.querySelector('.pur-row-input[data-field="qty"]');
  const emptyEl = trEl.querySelector('.pur-row-input[data-field="emptyQty"]');
  const dPriceEl = trEl.querySelector('.pur-row-input[data-field="dPrice"]');
  const cPriceEl = trEl.querySelector('.pur-row-input[data-field="cPrice"]');

  if (bcEl && sourceField !== 'barcode') bcEl.value = row.barcode || '';
  if (nameEl) {
    if (sourceField !== 'name') nameEl.value = row.name || '';
    nameEl.style.borderColor = cat === 'Display' ? '#7c3aed' : (cat === 'Spare Parts' ? '#16a34a' : '#475569');
  }
  if (qtyEl) qtyEl.placeholder = row.matchedInventory ? 'Add Qty' : 'Qty';
  if (emptyEl && sourceField !== 'emptyQty') emptyEl.value = row.emptyQty !== undefined && row.emptyQty !== null ? String(row.emptyQty) : '';
  if (dPriceEl && sourceField !== 'dPrice') dPriceEl.value = row.dPrice !== undefined && row.dPrice !== null ? String(row.dPrice) : '';
  if (cPriceEl && sourceField !== 'cPrice') cPriceEl.value = row.cPrice !== undefined && row.cPrice !== null ? String(row.cPrice) : '';

  const infoEl = document.getElementById(`rowExistingInfo_${idx}`);
  if (infoEl) infoEl.innerHTML = this._formatExistingInventoryInfoHTML(row);

  const qtyNum = parseInt(row.qty, 10) || 0;
  const effectiveQty = this.getPurchaseRowEffectiveQty(row);
  row.itemTotal = effectiveQty * (parseFloat(row.cPrice) || 0);
  const tallyEl = document.getElementById(`rowTally_${idx}`);
  if (tallyEl) tallyEl.textContent = qtyNum > 0 ? String(effectiveQty) : '—';
  const totalSpan = document.getElementById(`itemTotal_${idx}`);
  if (totalSpan) totalSpan.textContent = `₹${row.itemTotal.toLocaleString('en-IN')}`;
}

_applyInventoryMatchToPurchaseRow(idx, match, trEl, { sourceField = '', preserveTypedQty = true, fromExactAuto = false } = {}) {
  const row = this.purchaseDraftRows[idx];
  if (!row || !match) return;

  if (fromExactAuto && !row._autoMatchedBarcode) {
    row._preAutoBarcode = row.barcode || '';
    row._preAutoCategory = row.category || 'Accessories';
    row._preAutoWasAutoBc = !!row._isAutoBarcode;
    row._preAutoEmptyQty = row.emptyQty !== undefined && row.emptyQty !== null ? row.emptyQty : '';
    row._preAutoDPrice = row.dPrice !== undefined && row.dPrice !== null ? row.dPrice : '';
    row._preAutoOPrice = row.oPrice !== undefined && row.oPrice !== null ? row.oPrice : '';
    row._preAutoCPrice = row.cPrice !== undefined && row.cPrice !== null ? row.cPrice : '';
  }

  row.name = match.name;
  if (match.barcode) {
    row.barcode = match.barcode;
    row._isAutoBarcode = false;
    row._autoMatchedBarcode = match.barcode;
    row._autoFilledBarcode = match.barcode;
  }
  if (match.category) row.category = match.category;
  row.emptyQty = (match.emptyQty !== null && match.emptyQty !== undefined && Number(match.emptyQty) > 0)
    ? String(match.emptyQty)
    : '';
  if (match.dPrice !== undefined && match.dPrice !== null && String(match.dPrice).trim() !== '') {
    row.dPrice = String(match.dPrice);
  }
  if (match.oPrice > 0) row.oPrice = match.oPrice;
  if (match.cPrice > 0) row.cPrice = match.cPrice;
  if (!preserveTypedQty) row.qty = '';

  row.matchedInventory = {
    inventoryType: match.inventoryType,
    source: match.source,
    id: match.id || '',
    name: match.name,
    barcode: match.barcode || '',
    category: row.category,
    liveQty: match.liveQty,
    emptyQty: match.emptyQty,
    tally: match.tally,
    hasLiveStock: match.hasLiveStock !== false
  };

  this._refreshPurchaseRowDomInPlace(idx, trEl, sourceField);
}

_clearAutoInventoryMatchIfStale(row, idx, trEl, sourceField) {
  if (!row || !row.matchedInventory) return;
  if (sourceField === 'barcode') {
    row.matchedInventory = null;
    delete row._autoMatchedBarcode;
    delete row._autoFilledBarcode;
    delete row._pickedFromSuggest;
    delete row._preAutoBarcode;
    delete row._preAutoCategory;
    delete row._preAutoWasAutoBc;
    delete row._preAutoEmptyQty;
    delete row._preAutoDPrice;
    delete row._preAutoOPrice;
    delete row._preAutoCPrice;
    this._refreshPurchaseRowDomInPlace(idx, trEl, 'barcode');
    return;
  }
  if (sourceField === 'name' && row._autoMatchedBarcode && !row._pickedFromSuggest) {
    const typedLower = String(row.name || '').trim().toLowerCase();
    if (typedLower !== String(row.matchedInventory.name || '').trim().toLowerCase()) {
      row.matchedInventory = null;
      if (row._preAutoWasAutoBc && row._preAutoBarcode) {
        row.barcode = row._preAutoBarcode;
        row._isAutoBarcode = true;
      }
      if (row._preAutoCategory) row.category = row._preAutoCategory;
      if (row._preAutoEmptyQty !== undefined) row.emptyQty = row._preAutoEmptyQty;
      if (row._preAutoDPrice !== undefined) row.dPrice = row._preAutoDPrice;
      if (row._preAutoOPrice !== undefined) row.oPrice = row._preAutoOPrice;
      if (row._preAutoCPrice !== undefined) row.cPrice = row._preAutoCPrice;
      delete row._autoMatchedBarcode;
      delete row._autoFilledBarcode;
      delete row._preAutoBarcode;
      delete row._preAutoCategory;
      delete row._preAutoWasAutoBc;
      delete row._preAutoEmptyQty;
      delete row._preAutoDPrice;
      delete row._preAutoOPrice;
      delete row._preAutoCPrice;
      this._refreshPurchaseRowDomInPlace(idx, trEl, 'name');
    }
  }
}

_buildPurchaseRowCellsHTML(row, idx) {
  const cat = row.category || 'Accessories';
  const isDisplay = (cat === 'Display');
  const isSpare = (cat === 'Spare Parts');
  const qtyNum = parseInt(row.qty) || 0;
  const emptyRaw = row.emptyQty !== undefined && row.emptyQty !== null ? String(row.emptyQty).trim() : '';
  const effectiveQty = this.getPurchaseRowEffectiveQty(row);
  const tallyDisplay = qtyNum > 0 ? effectiveQty : '—';
  const cPrice = row.cPrice !== undefined && row.cPrice !== null ? String(row.cPrice) : '';
  const borderColor = isDisplay ? '#7c3aed' : (isSpare ? '#16a34a' : '#475569');
  const existingInfoHtml = this._formatExistingInventoryInfoHTML(row);
  return `
        <td style="padding: 6px 8px; text-align: center; color: #64748b; font-weight: 600;">
          <div style="display:flex; flex-direction:column; align-items:center; gap:4px;">
            <span style="font-size:12px;">${idx + 1}</span>
            <button type="button" tabindex="-1" onclick="app.scanBarcodeForPurchaseRow(${idx})"
              title="Scan barcode to auto-fill this row"
              style="background:#4f46e5; color:#fff; border:none; border-radius:5px; padding:3px 7px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;">
              📷
            </button>
          </div>
        </td>
        <td id="purchaseTickCell_${idx}" style="padding: 8px 6px; text-align: center;">
          ${this._buildPurchaseTickButtonsHTML(cat, idx)}
        </td>
        <td style="padding: 8px 8px;">
          <input type="text" class="pur-row-input" data-index="${idx}" data-field="barcode" value="${this.escapeHtml(row.barcode || '')}" placeholder="Auto-generated"
            style="width:100%; padding:8px 10px; background:#0d1f0d; border:1px solid #16a34a; color:#4ade80; border-radius:6px; font-size:13px; font-family:monospace; font-weight:700;">
        </td>
        <td style="padding: 8px 8px;">
          <input type="text" class="pur-row-input" data-index="${idx}" data-field="name" value="${this.escapeHtml(row.name || '')}" placeholder="Product Name" autocomplete="off"
            style="width:100%; padding:8px 10px; background:#0f172a; border:1px solid ${borderColor}; color:#fff; border-radius:6px; font-size:14px;">
          <div id="rowExistingInfo_${idx}">${existingInfoHtml}</div>
        </td>
        <td id="purchaseCatCell_${idx}" style="padding: 8px 8px;">
          ${this._buildPurchaseCategoryBadgeHTML(cat)}
        </td>
        <td style="padding: 8px 8px;">
          <input type="number" min="1" class="pur-row-input" data-index="${idx}" data-field="qty" value="${this.escapeHtml(row.qty !== undefined && row.qty !== null ? String(row.qty) : '')}" placeholder="${row.matchedInventory ? 'Add Qty' : 'Qty'}"
            style="width:100%; padding:8px 8px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:6px; font-size:14px; text-align:center; font-weight:600;">
        </td>
        <td style="padding: 8px 8px;">
          <input type="number" min="0" step="any" class="pur-row-input" data-index="${idx}" data-field="emptyQty" value="${this.escapeHtml(emptyRaw)}" placeholder="Empty"
            style="width:100%; padding:8px 8px; background:#0f172a; border:1px solid #475569; color:#38bdf8; border-radius:6px; font-size:14px; text-align:center; font-weight:700;">
        </td>
        <td style="padding: 8px 8px; text-align: center; font-weight: 800; color: #38bdf8; font-size: 15px;">
          <span id="rowTally_${idx}" style="display:inline-block; min-width:36px; padding:6px 8px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.3); border-radius:6px;">${tallyDisplay}</span>
        </td>
        <td style="padding: 8px 8px;">
          <input type="text" class="pur-row-input" data-index="${idx}" data-field="dPrice" value="${this.escapeHtml(row.dPrice !== undefined && row.dPrice !== null ? String(row.dPrice) : '')}" placeholder="Optional (No./Code)"
            style="width:100%; padding:8px 10px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:6px; font-size:14px;">
        </td>
        <td style="padding: 8px 8px;">
          <input type="number" step="0.01" min="0" class="pur-row-input" data-index="${idx}" data-field="cPrice" value="${this.escapeHtml(cPrice)}" placeholder="₹ Cust. Price"
            style="width:100%; padding:8px 10px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:6px; font-size:14px;">
        </td>
        <td style="padding: 8px 8px; text-align: right; font-weight: 700; color: #34d399; font-size: 15px;">
          <span id="itemTotal_${idx}">₹${(row.itemTotal || 0).toLocaleString('en-IN')}</span>
        </td>
        <td id="purchaseActionsCell_${idx}" style="padding: 8px 8px; text-align: center;">
          ${this._buildPurchaseActionsCellHTML(row, idx)}
        </td>
    `;
}

// Render Rows for Purchase Form
renderPurchaseDraftTableRows() {
  // Auto-generate barcodes for all rows that don't have one yet
  const distributor = (this.distributors || []).find(d => String(d.distributorId) === String(this.selectedDistributorId));
  const dname = distributor ? distributor.name : 'PUR';
  this.purchaseDraftRows.forEach((row) => {
    if (!row.barcode) {
      row.barcode = this.allRowsSpareMode
        ? this._generateNextSpareBarcode()
        : (this.allRowsDisplayMode ? this._generateNextDisplayBarcode() : this.getNextBarcodeForDistributor(dname));
      row._isAutoBarcode = true;
    }
  });

  return this.purchaseDraftRows.map((row, idx) => `
      <tr data-row-id="${row.id}" style="border-bottom: 1px solid #334155; background: ${this._getPurchaseRowBackground(row.category)};">
        ${this._buildPurchaseRowCellsHTML(row, idx)}
      </tr>
    `).join('');
}

// Set category for a non-Display purchase row
setPurchaseRowCategory(idx, value) {
  if (!this.purchaseDraftRows[idx]) return;
  this.purchaseDraftRows[idx].category = value;
  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

// Save a newly typed custom category for a purchase row
savePurchaseRowCustomCategory(idx) {
  if (!this.purchaseDraftRows[idx]) return;
  const val = (this.purchaseDraftRows[idx].customCatDraft || '').trim();
  if (!val) return;
  // Save to global custom categories list
  if (!this.customCategories) this.customCategories = [];
  if (!this.customCategories.includes(val)) {
    this.customCategories.push(val);
    localStorage.setItem('manjula_custom_categories', JSON.stringify(this.customCategories));
  }
  this.purchaseDraftRows[idx].category = val;
  this.purchaseDraftRows[idx].showCustomCatInput = false;
  this.purchaseDraftRows[idx].customCatDraft = '';
  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

  // Scan barcode for a specific purchase row
  // On mobile: opens camera scanner
  // On PC: focuses the barcode input field so USB scanner can type directly into it
  async scanBarcodeForPurchaseRow(idx) {
  if (!this.purchaseDraftRows[idx]) return;

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isMobile && typeof this.openMobileCameraBarcodeScanner === 'function') {
    this.activeCameraContext = `purchase-row-${idx}`;
    this.openMobileCameraBarcodeScanner(`purchase-row-${idx}`);
    return;
  }

  // PC: focus the barcode input in the row so USB scanner types directly into it
  // Find the barcode input for this row in the DOM
  const rows = document.querySelectorAll('#distributorPurchaseTableBody tr');
  if (rows[idx]) {
    const barcodeInput = rows[idx].querySelector('.pur-row-input[data-field="barcode"]');
    if (barcodeInput) {
      barcodeInput.focus();
      barcodeInput.select();
      // Show a brief visual hint on the input
      barcodeInput.style.border = '2px solid #4f46e5';
      barcodeInput.style.boxShadow = '0 0 8px rgba(79,70,229,0.6)';
      setTimeout(() => {
        barcodeInput.style.border = '1px solid #16a34a';
        barcodeInput.style.boxShadow = '';
      }, 2000);
    }
  }
}

// Called by camera scanner result or barcode Enter lookup
_applyPurchaseRowScan(idx, code) {
  const row = this.purchaseDraftRows[idx];
  if (!row || !code) return;
  const cleanCode = code.trim();
  const found = this._findExistingInventoryByBarcode(cleanCode);

  row.barcode = cleanCode;
  row._isAutoBarcode = false;
  delete row._pickedFromSuggest;

  if (found) {
    this._applyInventoryMatchToPurchaseRow(idx, found, null, { sourceField: 'barcode', preserveTypedQty: true });
  } else {
    row.matchedInventory = null;
    delete row._autoMatchedBarcode;
    delete row._autoFilledBarcode;
  }

  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
  this.updatePurchaseSummaryDOM();
  if (found) {
    const qtyEl = document.querySelector(`.pur-row-input[data-index="${idx}"][data-field="qty"]`);
    if (qtyEl) { qtyEl.focus(); if (typeof qtyEl.select === 'function') qtyEl.select(); }
  }
}

  // Mark ALL current draft rows as Display category (one-click)
  async setAllRowsDisplay() {
  // Set the global flag so ALL future auto-appended rows also become Display
  this.allRowsDisplayMode = true;
  this.allRowsSpareMode = false;

  // Sync all DOM input values back to purchaseDraftRows
  this._syncPurchaseInputsFromDOM();

  // Fetch fresh display stock for accurate next barcode
  try {
    const res = await fetch(`${this.API_URL}/display-stock/next-barcode`);
    if (res.ok) {
      const data = await res.json();
      let maxNum = data.maxNum || 0;

      // Also consider rows already set to Display in this form
      this.purchaseDraftRows.forEach(row => {
        if (row.category === 'Display' && row.barcode) {
          const m = row.barcode.match(/^MMW(\d+)$/i) || row.barcode.match(/^M(\d+)$/i);
          if (m) { const n = parseInt(m[1], 10); if (!isNaN(n) && n > maxNum) maxNum = n; }
        }
      });

      // Assign sequential MMW-barcodes to ALL rows that aren't already Display
      this.purchaseDraftRows.forEach(row => {
        if (row.category !== 'Display') {
          maxNum++;
          row.category = 'Display';
          row.barcode = 'MMW' + String(maxNum).padStart(3, '0');
          row._isAutoBarcode = true;
          row.matchedInventory = null;
          delete row._autoMatchedBarcode;
        }
      });
    }
  } catch (e) {
    this.purchaseDraftRows.forEach(row => {
      if (row.category !== 'Display') {
        row.category = 'Display';
        row.matchedInventory = null;
      }
    });
  }

  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

  // Mark ALL current draft rows as Spare Parts category (one-click)
  async setAllRowsSpare() {
  // Set spare mode flag; clear display mode
  this.allRowsSpareMode = true;
  this.allRowsDisplayMode = false;

  // Sync all DOM input values back to purchaseDraftRows first
  this._syncPurchaseInputsFromDOM();

  // Assign sequential SPR001+ spare part IDs to all rows not already Spare Parts
  this.purchaseDraftRows.forEach(row => {
    if (row.category !== 'Spare Parts') {
      row.category = 'Spare Parts';
      row.barcode = this._generateNextSpareBarcode(this.purchaseDraftRows);
      row._isAutoBarcode = true;
      row.matchedInventory = null;
      delete row._autoMatchedBarcode;
    } else if (!row.barcode || !/^SPR\d+$/i.test(row.barcode.trim())) {
      row.barcode = this._generateNextSpareBarcode(this.purchaseDraftRows);
      row._isAutoBarcode = true;
    }
  });

  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

_handlePurchaseRowBarcodeInput(bcEl, idx, trEl) {
  const row = this.purchaseDraftRows[idx];
  if (!row) return;
  row._isAutoBarcode = false;
  delete row._autoFilledBarcode;
  const match = this._findExistingInventoryByBarcode(bcEl?.value || '');
  if (match) {
    this._applyInventoryMatchToPurchaseRow(idx, match, trEl, { sourceField: 'barcode', preserveTypedQty: true });
  } else {
    this._clearAutoInventoryMatchIfStale(row, idx, trEl, 'barcode');
  }
}

_handlePurchaseRowNameInput(nameEl, idx, trEl) {
  const row = this.purchaseDraftRows[idx];
  if (!row) return;
  const q = (nameEl?.value || '').trim();
  if (!q) {
    this._hideGlobalFullProductSuggestMenu();
    this._clearAutoInventoryMatchIfStale(row, idx, trEl, 'name');
    return;
  }

  // Only auto-match by exact name if barcode is still empty or auto-generated placeholder
  const allowNameAutoMatch = !row.barcode || row._isAutoBarcode || (row._autoMatchedBarcode && row._autoMatchedBarcode === row.barcode);
  if (allowNameAutoMatch) {
    const exact = this._findExactPurchaseInventoryByName(q);
    if (exact && exact.barcode) {
      if (!row.matchedInventory || row.matchedInventory.barcode !== exact.barcode) {
        this._applyInventoryMatchToPurchaseRow(idx, exact, trEl, { sourceField: 'name', preserveTypedQty: true, fromExactAuto: true });
      }
    } else {
      this._clearAutoInventoryMatchIfStale(row, idx, trEl, 'name');
    }
  } else {
    this._clearAutoInventoryMatchIfStale(row, idx, trEl, 'name');
  }

  this._showFloatingFullProductSuggestions(nameEl, (match) => {
    const curRow = this.purchaseDraftRows[idx];
    if (!curRow) return;
    curRow._pickedFromSuggest = true;
    this._applyInventoryMatchToPurchaseRow(idx, match, trEl, { sourceField: 'pick', preserveTypedQty: true });
    this._ensureTrailingEmptyPurchaseRow(idx);
    this.updatePurchaseSummaryDOM();
    this.savePurchaseDraftToStorage();
    const qtyEl = trEl?.querySelector('.pur-row-input[data-field="qty"]');
    if (qtyEl) { qtyEl.focus(); if (typeof qtyEl.select === 'function') qtyEl.select(); }
  }, {
    findMatchesFn: (query) => this._findPurchaseInventoryMatches(query, 12)
  });
}

// Auto-fill barcode when a display item is selected in purchase form
_onPurchaseDisplaySelect(idx, selectEl) {
  const selectedOption = selectEl.options[selectEl.selectedIndex];
  const barcode = selectedOption?.dataset?.barcode || '';
  const name = selectEl.value;

  if (this.purchaseDraftRows[idx]) {
    this.purchaseDraftRows[idx].name = name;
    this.purchaseDraftRows[idx].barcode = barcode;
  }

  // Update barcode input in the same row
  const tr = selectEl.closest('tr');
  if (tr) {
    const barcodeInput = tr.querySelector('.pur-row-input[data-field="barcode"]');
    if (barcodeInput) {
      barcodeInput.value = barcode;
      barcodeInput.style.background = barcode ? '#0d2a1e' : '#0f172a';
    }
  }
  this.savePurchaseDraftToStorage();
  this.updatePurchaseSummaryDOM();
}

// Handle Input Changes on Purchase Entry Table
handlePurchaseRowInput(target) {
  const idx = parseInt(target.dataset.index);
  const field = target.dataset.field;
  if (isNaN(idx) || !this.purchaseDraftRows[idx]) return;

  const tr = target.closest('tr');
  this.purchaseDraftRows[idx][field] = target.value;

  if (field === 'category') {
    this.savePurchaseDraftToStorage();
    this.renderPage('admin-add-distributor-purchase');
    return;
  }

  if (field === 'barcode') {
    this._handlePurchaseRowBarcodeInput(target, idx, tr);
  } else if (field === 'name') {
    this._handlePurchaseRowNameInput(target, idx, tr);
  }

  // Recalculate row total using tallied qty (Qty × Empty when Empty is entered) × Customer Price
  const qtyNum = parseInt(this.purchaseDraftRows[idx].qty) || 0;
  const effectiveQty = this.getPurchaseRowEffectiveQty(this.purchaseDraftRows[idx]);
  const cPrice = parseFloat(this.purchaseDraftRows[idx].cPrice) || 0;
  this.purchaseDraftRows[idx].itemTotal = effectiveQty * cPrice;

  // Update row tally indicator (e.g. Qty 5 × Empty 2 => 10)
  const tallyEl = document.getElementById(`rowTally_${idx}`);
  if (tallyEl) {
    tallyEl.textContent = qtyNum > 0 ? String(effectiveQty) : '—';
  }

  // Update inline existing-stock preview when Qty / Empty changes
  if (this.purchaseDraftRows[idx].matchedInventory) {
    const infoEl = document.getElementById(`rowExistingInfo_${idx}`);
    if (infoEl) infoEl.innerHTML = this._formatExistingInventoryInfoHTML(this.purchaseDraftRows[idx]);
  }

  // Update item total span
  const totalSpan = document.getElementById(`itemTotal_${idx}`);
  if (totalSpan) {
    totalSpan.textContent = `₹${this.purchaseDraftRows[idx].itemTotal.toLocaleString('en-IN')}`;
  }

  this.updatePurchaseSummaryDOM();

  // Auto-expanding row logic: If typing into the last row and it has any text/value, append a new row
  if (target.value.trim() !== '') {
    this._ensureTrailingEmptyPurchaseRow(idx);
  }

  this.savePurchaseDraftToStorage();
}

_ensureTrailingEmptyPurchaseRow(idx) {
  if (idx !== this.purchaseDraftRows.length - 1) return;
  const newRow = this._createEmptyPurchaseRow();
  this.purchaseDraftRows.push(newRow);
  const tbody = document.getElementById('distributorPurchaseTableBody');
  if (tbody) {
    const newIdx = this.purchaseDraftRows.length - 1;
    const tr = document.createElement('tr');
    tr.setAttribute('data-row-id', newRow.id);
    tr.style.borderBottom = '1px solid #334155';
    tr.style.background = this._getPurchaseRowBackground(newRow.category);
    tr.innerHTML = this._buildPurchaseRowCellsHTML(newRow, newIdx);
    tbody.appendChild(tr);
  }
}

// Update Summary Totals in DOM
updatePurchaseSummaryDOM() {
  let validCount = 0;
  let totalRawQty = 0;
  let totalTally = 0;
  let grandTotal = 0;

  this.purchaseDraftRows.forEach(row => {
    const rawQty = parseInt(row.qty) || 0;
    const effectiveQty = this.getPurchaseRowEffectiveQty(row);
    const cPrice = parseFloat(row.cPrice) || 0;
    if (rawQty > 0) {
      totalRawQty += rawQty;
      totalTally += effectiveQty;
    }
    if (row.name && row.name.trim() !== '' && effectiveQty > 0) {
      validCount++;
    }
    grandTotal += (effectiveQty * cPrice);
  });

  const totalProdEl = document.getElementById('purchaseTotalProducts');
  const totalQtyEl = document.getElementById('purchaseTotalQuantity');
  const totalTallyEl = document.getElementById('purchaseTotalTally');
  const grandTotalEl = document.getElementById('purchaseGrandTotal');

  if (totalProdEl) totalProdEl.textContent = validCount;
  if (totalQtyEl) totalQtyEl.textContent = totalRawQty;
  if (totalTallyEl) totalTallyEl.textContent = totalTally.toLocaleString('en-IN');
  if (grandTotalEl) grandTotalEl.textContent = `₹${grandTotal.toLocaleString('en-IN')}`;
}

// Add Manual Row to Purchase Form
addPurchaseRow() {
  this._syncPurchaseInputsFromDOM();
  this.purchaseDraftRows.push(this._createEmptyPurchaseRow());
  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

// Delete Row from Purchase Form (and remove from auto-save)
deletePurchaseRow(idx) {
  this._syncPurchaseInputsFromDOM();

  if (this.purchaseDraftRows.length <= 1) {
    this.purchaseDraftRows = [];
    this.purchaseDraftRows = [this._createEmptyPurchaseRow()];
  } else {
    this.purchaseDraftRows.splice(idx, 1);
  }
  this.savePurchaseDraftToStorage();
  this.renderPage('admin-add-distributor-purchase');
}

  // Save Purchase Transaction
  async saveDistributorPurchase() {
  const distributor = this.distributors.find(d => String(d.distributorId) === String(this.selectedDistributorId));
  if (!distributor) {
    alert("Distributor not selected!");
    return;
  }

  const dateInput = document.getElementById('purchaseEntryDate')?.value;

  // Filter valid non-empty rows (using tallied Qty × Empty when Empty is entered)
  const validItems = this.purchaseDraftRows.filter(r =>
    r.name && r.name.trim() !== '' && this.getPurchaseRowEffectiveQty(r) > 0
  ).map(r => {
    let cat = (r.category || 'Other').trim();
    // Never send internal sentinel values to the server
    if (cat === '__custom__' || cat === '') cat = 'Other';
    const effectiveQty = this.getPurchaseRowEffectiveQty(r);
    const emptyRaw = r.emptyQty !== undefined && r.emptyQty !== null ? String(r.emptyQty).trim() : '';
    const oPriceRaw = r.oPrice !== undefined && r.oPrice !== null ? String(r.oPrice).trim() : '';
    return {
      productName: r.name.trim(),
      barcode: (r.barcode || '').trim(),
      category: cat,
      quantity: effectiveQty,
      inputQty: parseInt(r.qty) || 0,
      emptyQty: emptyRaw !== '' && !isNaN(parseFloat(emptyRaw)) ? parseFloat(emptyRaw) : null,
      distributorPrice: (r.dPrice !== undefined && r.dPrice !== null) ? String(r.dPrice).trim() : '',
      ownerPrice: oPriceRaw !== '' ? (parseFloat(oPriceRaw) || 0) : 0,
      customerPrice: parseFloat(r.cPrice) || 0
    };
  });

  if (validItems.length === 0) {
    alert("Please enter at least one product with a valid Product Name and tallied Quantity > 0.");
    return;
  }

  // Validate prices
  for (const item of validItems) {
    const distNum = item.distributorPrice !== '' && /^-?\d+(\.\d+)?$/.test(item.distributorPrice) ? Number(item.distributorPrice) : 0;
    if (distNum < 0 || item.ownerPrice < 0 || item.customerPrice < 0) {
      alert(`Prices cannot be negative for product: ${item.productName}`);
      return;
    }
  }

  // Check duplicate barcodes within same form if provided (case-insensitive)
  const barcodesSeen = new Set();
  for (const item of validItems) {
    if (item.barcode) {
      const bcKey = item.barcode.toLowerCase();
      if (barcodesSeen.has(bcKey)) {
        alert(`Duplicate barcode detected in purchase entries: ${item.barcode}`);
        return;
      }
      barcodesSeen.add(bcKey);
    }
  }

  try {
    const response = await fetch(`${this.API_URL}/distributors/${distributor.distributorId}/purchases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        purchaseDate: dateInput,
        items: validItems
      })
    });

    const result = await response.json();

    if (response.ok && result.success) {
      alert(`✅ Purchase Saved Successfully!\n\nBill Number: ${result.purchase.billNumber}\nTotal Items: ${result.purchase.totalProducts}\nGrand Total: ₹${result.purchase.totalAmount.toLocaleString('en-IN')}`);

      // Auto-create or update Display Stock entries for Display-category items (barcode primary key)
      const displayItems = validItems.filter(item => item.category === 'Display');
      if (displayItems.length > 0) {
        console.log(`📱 Syncing ${displayItems.length} Display item(s) to Display Stock...`);
        await this.loadDisplayStockFromStorage().catch(() => { });
        if (!this.displayStock) this.displayStock = [];

        for (const item of displayItems) {
          try {
            let barcode = (item.barcode || '').trim();
            const bcLow = barcode.toLowerCase();
            const existingDisp = bcLow ? this.displayStock.find(d => {
              const dBc = (d.barcode || '').trim().toLowerCase();
              const dDid = (d.displayId || '').trim().toLowerCase();
              return (dBc && dBc === bcLow) || (dDid && (dDid === bcLow || dDid === 'ds-' + bcLow));
            }) : null;

            const distStr = item.distributorPrice !== undefined && item.distributorPrice !== null ? String(item.distributorPrice).trim() : '';
            const distNum = (distStr !== '' && /^-?\d+(\.\d+)?$/.test(distStr)) ? Number(distStr) : null;
            const dateLabel = new Date().toLocaleDateString('en-IN');

            if (existingDisp) {
              const curLiveQty = this._getInventoryLiveQty(existingDisp);
              const addInputQty = Number(item.inputQty) || 0;
              const addTally = Number(item.quantity) || 0;
              const finalInputQty = curLiveQty + addInputQty;
              const finalStockTally = (Number(existingDisp.stock) || 0) + addTally;
              const finalEmptyQty = (item.emptyQty !== null && item.emptyQty !== undefined)
                ? item.emptyQty
                : (existingDisp.emptyQty ?? null);

              const patchBody = {
                stock: finalStockTally,
                inputQty: finalInputQty,
                emptyQty: finalEmptyQty,
                historyEntry: {
                  change: addTally,
                  stockAfter: finalStockTally,
                  date: dateLabel,
                  note: `Added +${addInputQty} Qty (Bill ${result.purchase.billNumber})`
                }
              };
              if (distStr !== '') patchBody.distributorPrice = distStr;
              if (distNum || item.ownerPrice) patchBody.ownerPrice = distNum || item.ownerPrice;
              if (item.customerPrice > 0) {
                patchBody.customerPrice = item.customerPrice;
                patchBody.price = item.customerPrice;
              }

              const dsRes = await fetch(`${this.API_URL}/display-stock/${existingDisp.stockItemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(patchBody)
              });
              if (dsRes.ok) {
                const updated = await dsRes.json();
                Object.assign(existingDisp, updated);
                console.log(`✅ Updated existing Display Stock: ${existingDisp.displayName} (${existingDisp.barcode}) -> Qty ${finalInputQty}, Tally ${finalStockTally}`);
              } else {
                console.warn(`⚠️ Failed to update Display Stock ${existingDisp.displayName}`);
              }
            } else {
              if (!barcode) {
                barcode = this._generateNextDisplayBarcode();
              }
              const displayId = 'DS-' + barcode;
              const stockData = {
                displayName: item.productName,
                displayId: displayId,
                barcode: barcode,
                stock: item.quantity,
                inputQty: item.inputQty || item.quantity,
                emptyQty: item.emptyQty ?? null,
                distributorPrice: distStr,
                ownerPrice: distNum || item.ownerPrice || null,
                customerPrice: item.customerPrice || null,
                price: item.customerPrice || distNum || item.ownerPrice || null,
                history: [{ change: item.quantity, stockAfter: item.quantity, date: dateLabel, note: `From purchase bill ${result.purchase.billNumber}` }]
              };

              const dsRes = await fetch(`${this.API_URL}/display-stock`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(stockData)
              });

              if (dsRes.ok) {
                const saved = await dsRes.json();
                this.displayStock.push(saved);
                console.log(`✅ Added to Display Stock: ${item.productName} (${barcode})`);
              } else {
                console.warn(`⚠️ Failed to add ${item.productName} to Display Stock`);
              }
            }
          } catch (err) {
            console.error(`❌ Error syncing ${item.productName} to Display Stock:`, err);
          }
        }

        // Sort numerically by MMW barcode after all items synced
        if (this.displayStock) {
          this.displayStock.sort((a, b) => {
            const getNum = bc => { const m = (bc || '').match(/^MMW(\d+)$/i); return m ? parseInt(m[1], 10) : 9999; };
            return getNum(a.barcode) - getNum(b.barcode);
          });
        }
      }

      // Auto-create / update Spare Parts inventory entries for Spare-category items
      const spareItems = validItems.filter(item => item.category === 'Spare Parts');
      if (spareItems.length > 0) {
        await this.loadSparePartsFromStorage().catch(() => { });
        if (!this.sparePartsStock) this.sparePartsStock = [];

        for (const item of spareItems) {
          try {
            const rawBc = (item.barcode || '').trim();
            const candidateId = rawBc ? (this._normalizeSpareBarcode(rawBc) || rawBc) : this._generateNextSpareBarcode();
            const rawLow = rawBc.toLowerCase();
            const candLow = candidateId.toLowerCase();
            const existing = this.sparePartsStock.find(s => {
              const pIdLow = (s.partId || '').trim().toLowerCase();
              const sBcLow = (s.barcode || '').trim().toLowerCase();
              return (pIdLow && (pIdLow === rawLow || pIdLow === candLow)) ||
                (sBcLow && (sBcLow === rawLow || sBcLow === candLow));
            });
            const dateLabel = new Date().toLocaleDateString('en-IN');

            if (existing) {
              const curLiveQty = this._getInventoryLiveQty(existing);
              const addInputQty = Number(item.inputQty) || 0;
              const addTally = Number(item.quantity) || 0;
              const finalInputQty = curLiveQty + addInputQty;
              const newStock = (Number(existing.stock) || 0) + addTally;
              const finalEmptyQty = (item.emptyQty !== null && item.emptyQty !== undefined)
                ? item.emptyQty
                : (existing.emptyQty ?? null);

              const patchBody = {
                stock: newStock,
                inputQty: finalInputQty,
                emptyQty: finalEmptyQty,
                historyEntry: {
                  change: addTally,
                  stockAfter: newStock,
                  date: dateLabel,
                  note: `Added +${addInputQty} Qty (Bill ${result.purchase.billNumber})`
                }
              };
              if (item.ownerPrice > 0) patchBody.ownerPrice = item.ownerPrice;
              if (item.customerPrice > 0) patchBody.customerPrice = item.customerPrice;

              const spRes = await fetch(`${this.API_URL}/spare-parts/${existing.partItemId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(patchBody)
              });
              if (spRes.ok) {
                const updated = await spRes.json();
                Object.assign(existing, updated);
              }
            } else {
              const spareData = {
                partName: item.productName,
                partId: candidateId,
                stock: item.quantity,
                inputQty: item.inputQty || item.quantity,
                emptyQty: item.emptyQty ?? null,
                ownerPrice: item.ownerPrice || null,
                customerPrice: item.customerPrice || null,
                history: [{
                  change: item.quantity,
                  stockAfter: item.quantity,
                  date: dateLabel,
                  note: `From purchase bill ${result.purchase.billNumber}`
                }]
              };
              const spRes = await fetch(`${this.API_URL}/spare-parts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(spareData)
              });
              if (spRes.ok) {
                const saved = await spRes.json();
                this.sparePartsStock.unshift(saved);
              }
            }
          } catch (err) {
            console.error(`❌ Error syncing ${item.productName} to Spare Parts:`, err);
          }
        }
      }

      // Sync storefront Product stock if purchase barcode matches an existing Product barcode/sku/qrId
      let syncedStorefrontProduct = false;
      for (const item of validItems) {
        const bcLow = (item.barcode || '').trim().toLowerCase();
        if (!bcLow || item.category === 'Display' || item.category === 'Spare Parts') continue;
        const prodMatch = (this.products || []).find(p => {
          const pb = String(p.barcode || p.sku || p.qrId || '').trim().toLowerCase();
          return pb && pb === bcLow;
        });
        if (prodMatch) {
          const pid = prodMatch.id || (prodMatch._id ? String(prodMatch._id) : '');
          if (pid) {
            try {
              const newProdStock = (Number(prodMatch.stock) || 0) + (Number(item.quantity) || 0);
              const pRes = await fetch(`${this.API_URL}/products/${pid}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ stock: newProdStock, inStock: true })
              });
              if (pRes.ok) syncedStorefrontProduct = true;
            } catch (err) {
              console.warn('⚠️ Failed to sync storefront Product stock:', err);
            }
          }
        }
      }

      // Clear draft rows & auto-save storage
      this.clearPurchaseDraftStorage(distributor.distributorId);
      this.purchaseEntryDate = null;
      this.initPurchaseForm();

      // Reload fresh data from storage
      await Promise.all([
        this.loadDistributorsFromStorage(),
        this.loadDistributorProductsFromStorage(),
        this.loadPurchaseBillsFromStorage(),
        this.loadDisplayStockFromStorage(),
        this.loadSparePartsFromStorage(),
        syncedStorefrontProduct ? this.loadProductsFromStorage() : Promise.resolve()
      ]);

      // Route directly to View Bill
      this.viewingBillNumber = result.purchase.billNumber;
      await this.renderPage('admin-view-bill');
    } else {
      alert(result.error || "Failed to save purchase transaction.");
    }
  } catch (error) {
    console.error('❌ Error saving purchase:', error);
    alert("Network error. Failed to save purchase.");
  }
}

  async _setPurchaseRowCategory(idx, targetCategory) {
    this._syncPurchaseInputsFromDOM();
    if (!this.purchaseDraftRows[idx]) return;

    if (targetCategory === 'Spare Parts') {
      this.purchaseDraftRows[idx].category = 'Spare Parts';
      const others = this.purchaseDraftRows.filter((_, i) => i !== idx);
      this.purchaseDraftRows[idx].barcode = this._generateNextSpareBarcode(others);
    } else if (targetCategory === 'Display') {
      try {
        const res = await fetch(`${this.API_URL}/display-stock/next-barcode`);
        if (res.ok) {
          const data = await res.json();
          let maxNum = data.maxNum || 0;
          this.purchaseDraftRows.forEach((row, i) => {
            if (i !== idx && row.category === 'Display' && row.barcode) {
              const m = row.barcode.match(/^MMW(\d+)$/i) || row.barcode.match(/^M(\d+)$/i);
              if (m) {
                const n = parseInt(m[1], 10);
                if (!isNaN(n) && n > maxNum) maxNum = n;
              }
            }
          });
          this.purchaseDraftRows[idx].category = 'Display';
          this.purchaseDraftRows[idx].barcode = 'MMW' + String(maxNum + 1).padStart(3, '0');
        } else {
          this.purchaseDraftRows[idx].category = 'Display';
          this.purchaseDraftRows[idx].barcode = this._generateNextDisplayBarcode();
        }
      } catch (e) {
        this.purchaseDraftRows[idx].category = 'Display';
        this.purchaseDraftRows[idx].barcode = this._generateNextDisplayBarcode();
      }
    } else {
      const dist = (this.distributors || []).find(d => String(d.distributorId) === String(this.selectedDistributorId));
      this.purchaseDraftRows[idx].category = 'Accessories';
      this.purchaseDraftRows[idx].barcode = this.getNextBarcodeForDistributor(dist ? dist.name : 'PUR');
    }
    this.purchaseDraftRows[idx]._isAutoBarcode = true;
    this.purchaseDraftRows[idx].matchedInventory = null;
    delete this.purchaseDraftRows[idx]._autoMatchedBarcode;
    delete this.purchaseDraftRows[idx]._pickedFromSuggest;

    this.savePurchaseDraftToStorage();
    this.renderPage('admin-add-distributor-purchase');
  }

  async togglePurchaseRowDisplayOnly(idx) {
    if (!this.purchaseDraftRows[idx]) return;
    const nextCat = this.purchaseDraftRows[idx].category === 'Display' ? 'Accessories' : 'Display';
    return this._setPurchaseRowCategory(idx, nextCat);
  }

  async togglePurchaseRowSpareOnly(idx) {
    if (!this.purchaseDraftRows[idx]) return;
    const nextCat = this.purchaseDraftRows[idx].category === 'Spare Parts' ? 'Accessories' : 'Spare Parts';
    return this._setPurchaseRowCategory(idx, nextCat);
  }

  // Toggle Display category tick in purchase form row
  async togglePurchaseRowDisplay(idx) {
    return this.togglePurchaseRowDisplayOnly(idx);
  }

// ── Full Product of the Shop page ────────────────────────────────────────
_getFullProductCatalogEntries({ skipBillDisplay = true, includeProducts = false } = {}) {
  const seen = new Set();
  const rows = [];

  const addRow = (name, barcode, source, sourceId, extra = {}) => {
    const bcClean = (barcode || '').trim();
    const key = bcClean.toLowerCase();
    const nameClean = (name || '').trim();
    if (!nameClean) return;
    const dedupKey = key || (nameClean.toLowerCase() + '::' + source);
    if (seen.has(dedupKey)) return;
    seen.add(dedupKey);
    rows.push({
      name: nameClean,
      barcode: bcClean,
      source,
      sourceId: sourceId || '',
      category: extra.category || source,
      cPrice: Number(extra.cPrice) || 0,
      oPrice: Number(extra.oPrice) || 0,
      dPrice: extra.dPrice !== undefined && extra.dPrice !== null ? String(extra.dPrice) : ''
    });
  };

  // 1. Shop Products (manually added via Full Product of the Shop — highest priority)
  (this.shopProducts || []).forEach(p => addRow(p.productName, p.barcode, 'Manual', p.shopProductId, { category: 'Manual' }));
  // 2. Display Stock
  (this.displayStock || []).forEach(d => addRow(
    d.displayName,
    d.barcode || d.displayId,
    'Display',
    d.stockItemId,
    { category: 'Display', cPrice: d.customerPrice || d.price, dPrice: this._getDisplayDistributorPriceRaw(d) }
  ));
  // 3. Spare Parts
  (this.sparePartsStock || []).forEach(s => addRow(
    s.partName,
    s.partId,
    'Spare',
    s.partItemId,
    { category: 'Spare Part', cPrice: s.customerPrice || s.price, oPrice: s.ownerPrice }
  ));
  // 4. Distributor Products
  (this.distributorProducts || []).forEach(p => addRow(
    p.productName,
    p.barcode,
    'Purchase',
    p.distributorProductId,
    { category: 'Other', cPrice: p.customerPrice, oPrice: p.ownerPrice, dPrice: p.distributorPrice }
  ));
  // 5. Purchase bill line items (bills are immutable history — no delete from here)
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      if (skipBillDisplay && (item.category || '') === 'Display') return;
      addRow(
        item.productName,
        item.barcode,
        'Bill',
        '',
        { category: item.category || 'Other', cPrice: item.customerPrice, oPrice: item.ownerPrice, dPrice: item.distributorPrice }
      );
    });
  });
  // 6. Storefront Products (when requested, e.g. Sales Records)
  if (includeProducts) {
    (this.products || []).forEach(p => addRow(
      p.name || p.productName,
      p.barcode || p.sku || '',
      'Product',
      p.productId || p.id || '',
      { category: p.category || 'Product', cPrice: p.price || p.customerPrice, oPrice: p.ownerPrice }
    ));
  }

  return rows;
}

_findFullProductMatches(query, { includeProducts = false, limit = 12 } = {}) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const entries = this._getFullProductCatalogEntries({ skipBillDisplay: false, includeProducts });
  const scored = [];
  for (const item of entries) {
    const nameL = item.name.toLowerCase();
    const bcL = item.barcode.toLowerCase();
    let rank = -1;
    if (bcL && bcL === q) rank = 0;
    else if (nameL === q) rank = 1;
    else if (nameL.startsWith(q) || (bcL && bcL.startsWith(q))) rank = 2;
    else if (nameL.includes(q) || (bcL && bcL.includes(q))) rank = 3;
    if (rank !== -1) scored.push({ item, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name));
  return scored.slice(0, limit).map(s => s.item);
}

_findExactFullProductByName(name, { includeProducts = false } = {}) {
  const q = String(name || '').trim().toLowerCase();
  if (!q) return null;
  const entries = this._getFullProductCatalogEntries({ skipBillDisplay: false, includeProducts });
  return entries.find(e => e.name.toLowerCase() === q && e.barcode) ||
    entries.find(e => e.name.toLowerCase() === q) ||
    null;
}

_renderFullProductSuggestionListHTML(matches, pickExprFn, { lightTheme = false } = {}) {
  const srcColor = s => s === 'Manual' ? '#f59e0b' : s === 'Display' ? '#a78bfa' : s === 'Spare' ? '#34d399' : s === 'Product' ? '#f43f5e' : '#38bdf8';
  const rowBgHover = lightTheme ? '#eff6ff' : '#0f172a';
  const rowBgIdle = lightTheme ? '#ffffff' : 'transparent';
  const borderCol = lightTheme ? '#e2e8f0' : '#334155';
  const nameCol = lightTheme ? '#0f172a' : '#f8fafc';
  return matches.map((r, i) => `
    <div onmousedown="event.preventDefault(); ${pickExprFn(r, i)}"
      style="padding:8px 12px; cursor:pointer; border-bottom:1px solid ${borderCol}; display:flex; align-items:center; justify-content:space-between; gap:8px; background:${rowBgIdle};"
      onmouseover="this.style.background='${rowBgHover}'" onmouseout="this.style.background='${rowBgIdle}'">
      <div style="min-width:0;">
        <span style="color:${nameCol}; font-size:13px; font-weight:600;">${this.escapeHtml(r.name)}</span>
        <span style="background:rgba(148,163,184,0.16); color:${srcColor(r.source)}; font-size:10px; font-weight:700; padding:1px 5px; border-radius:3px; margin-left:6px;">${this.escapeHtml(r.source)}</span>
        ${r.liveQty !== undefined && r.liveQty !== null ? `<span style="color:#38bdf8; font-size:11px; font-weight:700; margin-left:6px;">Qty: ${r.liveQty}${r.emptyQty > 0 ? ` · Empty: ${r.emptyQty} · Tally: ${r.tally}` : ''}</span>` : ''}
      </div>
      ${r.barcode ? `<span style="color:#16a34a; font-size:12px; font-family:monospace; font-weight:700; white-space:nowrap;">${this.escapeHtml(r.barcode)}</span>` : ''}
    </div>
  `).join('');
}

_hideGlobalFullProductSuggestMenu() {
  const menu = document.getElementById('globalFullProductSuggestMenu');
  if (menu) menu.style.display = 'none';
}

_pickActiveFullProductSuggestion(index) {
  const match = (this._activeFullProductMatches || [])[index];
  const cb = this._activeFullProductSelectCallback;
  this._hideGlobalFullProductSuggestMenu();
  if (match && typeof cb === 'function') {
    cb(match);
  }
}

_showFloatingFullProductSuggestions(inputEl, onSelect, { includeProducts = false, findMatchesFn = null } = {}) {
  const q = (inputEl?.value || '').trim();
  if (!q) {
    this._hideGlobalFullProductSuggestMenu();
    return;
  }
  const matches = typeof findMatchesFn === 'function'
    ? findMatchesFn(q)
    : this._findFullProductMatches(q, { includeProducts, limit: 12 });
  if (matches.length === 0) {
    this._hideGlobalFullProductSuggestMenu();
    return;
  }

  let menu = document.getElementById('globalFullProductSuggestMenu');
  if (!menu) {
    menu = document.createElement('div');
    menu.id = 'globalFullProductSuggestMenu';
    menu.style.cssText = 'display:none; position:fixed; z-index:10050; background:#1e293b; border:1.5px solid #38bdf8; border-radius:8px; max-height:240px; overflow-y:auto; box-shadow:0 12px 30px rgba(0,0,0,0.45);';
    document.body.appendChild(menu);
  }

  this._activeFullProductMatches = matches;
  this._activeFullProductSelectCallback = onSelect;
  menu.innerHTML = this._renderFullProductSuggestionListHTML(matches, (_r, idx) => `app._pickActiveFullProductSuggestion(${idx})`);

  const rect = inputEl.getBoundingClientRect();
  const minW = Math.max(rect.width, 280);
  const left = Math.min(rect.left, Math.max(8, window.innerWidth - minW - 12));
  menu.style.left = `${left}px`;
  menu.style.top = `${rect.bottom + 2}px`;
  menu.style.width = `${minW}px`;
  menu.style.display = 'block';
}

_handleNamedFieldFullProductInput(nameInput, barcodeInputId, afterBarcodeSet) {
  const barcodeEl = document.getElementById(barcodeInputId);
  const exact = this._findExactFullProductByName(nameInput?.value);
  if (exact && exact.barcode && barcodeEl) {
    const curBar = (barcodeEl.value || '').trim();
    if (!curBar || barcodeEl.dataset.autoFromFullProduct === '1') {
      barcodeEl.value = exact.barcode;
      barcodeEl.dataset.autoFromFullProduct = '1';
      if (typeof afterBarcodeSet === 'function') afterBarcodeSet(exact.barcode);
    }
  }
  this._showFloatingFullProductSuggestions(nameInput, (match) => {
    if (nameInput) nameInput.value = match.name;
    if (barcodeEl && match.barcode) {
      barcodeEl.value = match.barcode;
      barcodeEl.dataset.autoFromFullProduct = '1';
      if (typeof afterBarcodeSet === 'function') afterBarcodeSet(match.barcode);
    }
  });
}

_handleTableRowNameFullProductInput(nameInput, rowObj, trEl, inputSelector, afterSelectCb) {
  const q = (nameInput?.value || '').trim();
  if (!q) {
    this._hideGlobalFullProductSuggestMenu();
    return;
  }
  const exact = this._findExactFullProductByName(q);
  if (exact && exact.barcode && rowObj) {
    const curBar = (rowObj.barcode || '').trim();
    if (!curBar || rowObj._autoFilledBarcode === curBar) {
      rowObj.barcode = exact.barcode;
      rowObj._autoFilledBarcode = exact.barcode;
      const bcEl = trEl?.querySelector(`${inputSelector}[data-field="barcode"]`);
      if (bcEl) bcEl.value = exact.barcode;
    }
  }
  this._showFloatingFullProductSuggestions(nameInput, (match) => {
    if (!rowObj) return;
    rowObj.name = match.name;
    if (match.barcode) {
      rowObj.barcode = match.barcode;
      rowObj._autoFilledBarcode = match.barcode;
    }
    if ((!rowObj.cPrice || Number(rowObj.cPrice) === 0) && match.cPrice > 0) {
      rowObj.cPrice = match.cPrice;
    }
    if ((!rowObj.dPrice || String(rowObj.dPrice).trim() === '') && match.dPrice) {
      rowObj.dPrice = match.dPrice;
    }
    if (trEl) {
      const nameEl = trEl.querySelector(`${inputSelector}[data-field="name"]`);
      const bcEl = trEl.querySelector(`${inputSelector}[data-field="barcode"]`);
      const cPriceEl = trEl.querySelector(`${inputSelector}[data-field="cPrice"]`);
      const dPriceEl = trEl.querySelector(`${inputSelector}[data-field="dPrice"]`);
      if (nameEl) nameEl.value = rowObj.name || '';
      if (bcEl && match.barcode) bcEl.value = rowObj.barcode || '';
      if (cPriceEl && rowObj.cPrice !== undefined && rowObj.cPrice !== '') cPriceEl.value = rowObj.cPrice;
      if (dPriceEl && rowObj.dPrice !== undefined && rowObj.dPrice !== '') dPriceEl.value = rowObj.dPrice;
    }
    if (typeof afterSelectCb === 'function') afterSelectCb(match);
  });
}

renderFullProductPage() {
  const search = (this._fullProductSearch || '').toLowerCase().trim();
  const rows = this._getFullProductCatalogEntries({ skipBillDisplay: true });

  const filtered = rows.filter(r =>
    !search ||
    r.name.toLowerCase().includes(search) ||
    r.barcode.toLowerCase().includes(search)
  );

  const highlight = this._fullProductHighlight || null;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  return `
      <div style="min-height:100vh; background:#0f172a; color:#f8fafc; padding-top:80px; padding-bottom:40px;">
        <div style="max-width:960px; margin:0 auto; padding:0 16px;">

          <!-- Header -->
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
            <div>
              <h1 style="font-size:22px; font-weight:800; color:#f8fafc; margin:0;">📦 Full Product of the Shop</h1>
              <p style="color:#94a3b8; font-size:13px; margin:4px 0 0 0;">${rows.length} total products &nbsp;·&nbsp; ${filtered.length} shown</p>
            </div>
            <button data-page="admin" style="background:#334155; color:#f8fafc; border:none; border-radius:8px; padding:9px 18px; font-size:13px; font-weight:600; cursor:pointer;">← Back</button>
          </div>

          <!-- Barcode Scanner Bar — USB scanner types here and presses Enter -->
          <div style="background:#1e293b; border:1.5px solid #334155; border-radius:12px; padding:18px 20px; margin-bottom:16px;">
            <label style="font-size:12px; font-weight:700; color:#38bdf8; display:block; margin-bottom:8px;">
              ${isMobile ? '📷 Camera Scan or Search' : '🔫 USB Barcode Scanner / Search'} &nbsp;
              <span style="color:#64748b; font-weight:400;">${isMobile ? 'Type or use camera' : 'Click box, scan barcode — auto-searches on Enter'}</span>
            </label>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input id="fullProductScanInput" type="search" name="full_product_scan"
                placeholder="${isMobile ? 'Type or scan barcode / product name...' : 'Click here, then scan with USB scanner...'}"
                value="${this.escapeHtml(this._fullProductSearch || '')}"
                oninput="app._fullProductSearch = this.value; app.renderPage('admin-full-products');"
                onkeydown="if(event.key==='Enter'){event.preventDefault(); app._fullProductScanEnter();}"
                style="flex:1; min-width:200px; padding:11px 14px; background:#0f172a; border:2px solid #38bdf8; color:#fff; border-radius:8px; font-size:14px; font-family:monospace; outline:none;"
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
              ${isMobile ? `
              <button type="button" onclick="app.activeCameraContext='full-products'; app.openMobileCameraBarcodeScanner('full-products');"
                style="background:#4f46e5; color:#fff; border:none; border-radius:8px; padding:11px 16px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">📷 Camera</button>
              ` : ''}
              <button type="button" onclick="app._fullProductSearch=''; app._fullProductHighlight=null; app.renderPage('admin-full-products');"
                style="background:#475569; color:#fff; border:none; border-radius:8px; padding:11px 16px; font-size:13px; font-weight:700; cursor:pointer;">✕</button>
            </div>
            ${highlight ? `
              <div style="margin-top:10px; background:rgba(16,185,129,0.12); border:1px solid #10b981; border-radius:8px; padding:10px 14px; display:flex; align-items:center; gap:10px;">
                <span style="font-size:18px;">✅</span>
                <div>
                  <div style="font-weight:800; color:#34d399; font-size:15px;">${this.escapeHtml(highlight.name)}</div>
                  <div style="color:#94a3b8; font-size:12px; font-family:monospace;">Barcode: <strong style="color:#f8fafc;">${this.escapeHtml(highlight.barcode || '—')}</strong> &nbsp;·&nbsp; ${this.escapeHtml(highlight.source)}</div>
                </div>
              </div>` : (this._fullProductNotFound ? `
              <div style="margin-top:10px; background:rgba(239,68,68,0.1); border:1px solid #ef4444; border-radius:8px; padding:10px 14px; display:flex; align-items:center; gap:10px;">
                <span>⚠️</span>
                <div style="color:#fca5a5; font-size:13px;">Not found in database: <strong>${this.escapeHtml(this._fullProductNotFound)}</strong> — add it below</div>
              </div>` : '')}
          </div>

          <!-- New Entry Form -->
          <div style="background:#1e293b; border:1px solid #334155; border-radius:12px; padding:18px 20px; margin-bottom:20px;">
            <div style="font-size:13px; font-weight:700; color:#f59e0b; margin-bottom:12px;">➕ Add New Product Entry</div>
            <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
              <div style="flex:2; min-width:160px; position:relative;">
                <label style="font-size:11px; color:#94a3b8; display:block; margin-bottom:4px;">Product Name *</label>
                <input id="newShopProductName" type="text" placeholder="e.g. Samsung A54 OLED"
                  style="width:100%; padding:9px 12px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:7px; font-size:13px;"
                  oninput="app._showShopProductSuggestions(this.value)" autocomplete="off">
                <div id="shopProductSuggestionsDropdown" style="display:none; position:absolute; left:0; right:0; top:100%; z-index:1000; background:#1e293b; border:1px solid #38bdf8; border-radius:0 0 8px 8px; max-height:200px; overflow-y:auto;"></div>
              </div>
              <div style="flex:1; min-width:130px;">
                <label style="font-size:11px; color:#94a3b8; display:block; margin-bottom:4px;">Barcode *</label>
                <input id="newShopProductBarcode" type="text" placeholder="e.g. M122"
                  style="width:100%; padding:9px 12px; background:#0f172a; border:1px solid #475569; color:#fff; border-radius:7px; font-size:13px; font-family:monospace;">
              </div>
              <button type="button" onclick="app.saveNewShopProduct()"
                style="background:#10b981; color:#fff; border:none; border-radius:7px; padding:10px 18px; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap;">
                💾 Save
              </button>
            </div>
            <p style="color:#64748b; font-size:11px; margin:8px 0 0 0;">Tip: You can also scan a barcode directly into the Barcode field above using your USB scanner.</p>
          </div>

          <!-- Product Table -->
          <div style="background:#1e293b; border:1px solid #334155; border-radius:12px; overflow:hidden;">
            <div style="overflow-x:auto;">
              <table style="width:100%; border-collapse:collapse; font-size:14px;" id="fullProductTable">
                <thead>
                  <tr style="background:#0f172a; color:#94a3b8; font-size:11px; text-transform:uppercase; letter-spacing:0.5px;">
                    <th style="padding:12px 16px; text-align:left; width:40px;">#</th>
                    <th style="padding:12px 16px; text-align:left;">Product Name</th>
                    <th style="padding:12px 16px; text-align:left; width:160px;">Barcode</th>
                    <th style="padding:12px 16px; text-align:left; width:90px;">Source</th>
                    <th style="padding:12px 16px; text-align:center; width:70px;">Delete</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered.length === 0 ? `
                    <tr><td colspan="5" style="padding:40px; text-align:center; color:#64748b;">
                      ${search ? `No products matching "<strong style="color:#f8fafc;">${this.escapeHtml(search)}</strong>"` : 'No products found.'}
                    </td></tr>
                  ` : filtered.map((r, i) => {
    const isHighlighted = highlight && r.barcode && r.barcode === highlight.barcode;
    const rowBg = isHighlighted ? 'rgba(16,185,129,0.1)' : (i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)');
    const srcColor = r.source === 'Manual' ? '#f59e0b' : r.source === 'Display' ? '#a78bfa' : r.source === 'Spare' ? '#34d399' : '#38bdf8';
    const canDelete = r.source !== 'Bill' && r.sourceId;
    const deleteBtn = canDelete
      ? `<button type="button" onclick="app.deleteFullProductRow('${this.escapeHtml(r.source)}','${this.escapeHtml(r.sourceId)}','${this.escapeHtml(r.name)}')"
             title="Delete this product"
             style="background:#ef4444; color:#fff; border:none; border-radius:6px; padding:5px 10px; font-size:12px; font-weight:700; cursor:pointer; line-height:1;">🗑️</button>`
      : `<span title="Bill line items cannot be deleted individually" style="color:#475569; font-size:11px;">—</span>`;
    return `
                      <tr style="background:${rowBg}; border-bottom:1px solid #1e293b;" id="fp-row-${i}">
                        <td style="padding:10px 16px; color:#64748b;">${i + 1}</td>
                        <td style="padding:10px 16px; font-weight:600; color:#f8fafc;">${this.escapeHtml(r.name)}</td>
                        <td style="padding:10px 16px; font-family:monospace; color:#4ade80; font-weight:700;">${this.escapeHtml(r.barcode || '—')}</td>
                        <td style="padding:10px 16px;"><span style="background:rgba(255,255,255,0.06); color:${srcColor}; font-size:11px; font-weight:700; padding:2px 7px; border-radius:4px;">${r.source}</span></td>
                        <td style="padding:10px 16px; text-align:center;">${deleteBtn}</td>
                      </tr>`;
  }).join('')}
                </tbody>
              </table>
            </div>
            <div style="padding:12px 16px; background:#0f172a; color:#64748b; font-size:12px; border-top:1px solid #334155;">
              ${filtered.length} of ${rows.length} products &nbsp;·&nbsp; Sources: Manual, Display, Spare Parts, Purchase Records
            </div>
          </div>

        </div>
      </div>
    `;
}

_fullProductScanEnter() {
  const q = (this._fullProductSearch || '').trim().toLowerCase();
  if (!q) return;

  const matches = this._findFullProductMatches(q, { limit: 1 });
  const found = matches[0] || null;

  this._fullProductHighlight = found || null;
  this._fullProductNotFound = found ? null : (this._fullProductSearch || '').trim();
  this.renderPage('admin-full-products');

  if (found) {
    setTimeout(() => {
      const rows = document.querySelectorAll('#fullProductTable tbody tr');
      for (const row of rows) {
        if ((row.children[2]?.textContent?.trim() || '') === found.barcode) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
      }
      // Re-focus scan input
      const inp = document.getElementById('fullProductScanInput');
      if (inp) { inp.focus(); inp.select(); }
    }, 100);
  }
}

  _showShopProductSuggestions(query) {
    const dropdown = document.getElementById('shopProductSuggestionsDropdown');
    if (!dropdown) return;
    const q = (query || '').trim().toLowerCase();
    if (!q) { dropdown.style.display = 'none'; return; }

    const barcodeInput = document.getElementById('newShopProductBarcode');
    const exact = this._findExactFullProductByName(query);
    if (exact && exact.barcode && barcodeInput && (!barcodeInput.value.trim() || barcodeInput.dataset.autoFromFullProduct === '1')) {
      barcodeInput.value = exact.barcode;
      barcodeInput.dataset.autoFromFullProduct = '1';
    }

    const results = this._findFullProductMatches(q, { limit: 12 });
    if (results.length === 0) { dropdown.style.display = 'none'; return; }

    dropdown.innerHTML = this._renderFullProductSuggestionListHTML(
      results,
      r => `app._selectShopProductSuggestion('${this._escapeJsAttr(r.name)}','${this._escapeJsAttr(r.barcode)}')`
    );
    dropdown.style.display = 'block';

    if (!this._shopProductDropdownListener) {
      this._shopProductDropdownListener = e => {
        if (!e.target.closest('#shopProductSuggestionsDropdown') && e.target.id !== 'newShopProductName') {
          const dd = document.getElementById('shopProductSuggestionsDropdown');
          if (dd) dd.style.display = 'none';
          document.removeEventListener('mousedown', this._shopProductDropdownListener);
          this._shopProductDropdownListener = null;
        }
      };
      document.addEventListener('mousedown', this._shopProductDropdownListener);
    }
  }

  _selectShopProductSuggestion(name, barcode) {
    const nameInput = document.getElementById('newShopProductName');
    const barcodeInput = document.getElementById('newShopProductBarcode');
    if (nameInput) nameInput.value = name;
    if (barcodeInput && barcode) {
      barcodeInput.value = barcode;
      barcodeInput.dataset.autoFromFullProduct = '1';
    }
    const dd = document.getElementById('shopProductSuggestionsDropdown');
    if (dd) dd.style.display = 'none';
  }

  async saveNewShopProduct() {
  const name = document.getElementById('newShopProductName')?.value?.trim();
  const barcode = document.getElementById('newShopProductBarcode')?.value?.trim();
  if (!name || !barcode) { alert('Please enter both Product Name and Barcode.'); return; }

  try {
    const res = await fetch(`${this.API_URL}/shop-products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productName: name, barcode })
    });
    const data = await res.json();
    if (res.ok) {
      if (!this.shopProducts) this.shopProducts = [];
      this.shopProducts.unshift(data.item);
      alert(`✅ Saved: ${name} (${barcode})`);
      this.renderPage('admin-full-products');
    } else if (res.status === 409) {
      alert(`⚠️ Barcode "${barcode}" already exists as: ${data.existing?.productName}`);
    } else {
      alert('❌ Failed: ' + (data.error || 'Unknown error'));
    }
  } catch (e) {
    alert('❌ Network error: ' + e.message);
  }
}

  async deleteFullProductRow(source, sourceId, name) {
  if (!confirm(`🗑️ Delete "${name}" from ${source}?\n\nThis will permanently remove it from the database.`)) return;

  const apiMap = {
    'Manual': `${this.API_URL}/shop-products/${encodeURIComponent(sourceId)}`,
    'Display': `${this.API_URL}/display-stock/${encodeURIComponent(sourceId)}`,
    'Spare': `${this.API_URL}/spare-parts/${encodeURIComponent(sourceId)}`,
    'Purchase': `${this.API_URL}/distributor-products/${encodeURIComponent(sourceId)}`
  };

  const url = apiMap[source];
  if (!url) { alert('⚠️ Cannot delete this type of entry from here.'); return; }

  try {
    const res = await fetch(url, { method: 'DELETE' });
    if (res.ok) {
      if (source === 'Manual') this.shopProducts = (this.shopProducts || []).filter(p => p.shopProductId !== sourceId);
      if (source === 'Display') this.displayStock = (this.displayStock || []).filter(d => d.stockItemId !== sourceId);
      if (source === 'Spare') this.sparePartsStock = (this.sparePartsStock || []).filter(s => s.partItemId !== sourceId);
      if (source === 'Purchase') this.distributorProducts = (this.distributorProducts || []).filter(p => p.distributorProductId !== sourceId);
      this.renderPage('admin-full-products');
    } else {
      const data = await res.json().catch(() => ({}));
      alert('❌ Failed to delete: ' + (data.error || 'Server error'));
    }
  } catch (e) {
    alert('❌ Network error: ' + e.message);
  }
}

  async deleteShopProduct(barcode) {
  // Legacy wrapper — find Manual entry by barcode and delegate
  const item = (this.shopProducts || []).find(p => (p.barcode || '').trim() === (barcode || '').trim());
  if (!item) { alert('⚠️ Entry not found.'); return; }
  await this.deleteFullProductRow('Manual', item.shopProductId, item.productName);
}

// Owner Products Page — all products from all purchase bills
renderOwnerProductsPage() {
  // Collect every line item from every purchase bill — EXCLUDE Display items (they go to Display Stock)
  const allItems = [];
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      if ((item.category || 'Other') === 'Display') return; // Display items → Display Stock, not here
      const qty = Number(item.quantity) || 0;
      const rawQty = Number(item.inputQty) > 0 ? Number(item.inputQty) : qty;
      const emptyQty = Number(item.emptyQty) || 0;
      const tally = Number(item.inputQty) > 0 ? qty : (qty > 0 && emptyQty > 0 ? Math.round(qty * emptyQty) : qty);
      const cPrice = Number(item.customerPrice) || 0;
      const bc = (item.barcode || '').trim();
      allItems.push({
        billNumber: bill.billNumber,
        distributorName: bill.distributorName || '',
        distributorMobile: bill.distributorMobile || '',
        purchaseDate: bill.purchaseDate || '',
        distributorProductId: item.distributorProductId || '',
        posId: item.distributorProductId || bc || item.productName || '',
        productName: item.productName || '',
        barcode: bc,
        category: item.category || 'Other',
        quantity: rawQty,
        emptyQty: emptyQty,
        tally: tally,
        distributorPrice: item.distributorPrice ?? '',
        ownerPrice: Number(item.ownerPrice) || 0,
        customerPrice: cPrice,
        itemTotal: tally * cPrice
      });
    });
  });

  const search = (this.ownerProductsSearch || '').toLowerCase();
  const catFilter = this.ownerProductsCatFilter || 'all';
  const distFilter = this.ownerProductsDistFilter || 'all';

  let filtered = allItems;
  if (search) {
    filtered = filtered.filter(i =>
      i.productName.toLowerCase().includes(search) ||
      i.barcode.toLowerCase().includes(search) ||
      i.billNumber.toLowerCase().includes(search) ||
      i.distributorName.toLowerCase().includes(search)
    );
  }
  if (catFilter !== 'all') {
    filtered = filtered.filter(i => i.category === catFilter);
  }
  if (distFilter !== 'all') {
    filtered = filtered.filter(i => i.distributorName === distFilter);
  }

  const uniqueDistributors = [...new Set(allItems.map(i => i.distributorName).filter(Boolean))];
  const grandTotal = filtered.reduce((s, i) => s + i.itemTotal, 0);
  const totalQty = filtered.reduce((s, i) => s + i.quantity, 0);
  const totalTally = filtered.reduce((s, i) => s + i.tally, 0);

  return `
      <div style="min-height: 100vh; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); color: #0f172a; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1400px; margin: 0 auto; padding: 0 20px;">

          <!-- Header -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <div>
              <button data-page="admin" style="background: transparent; border: none; color: #2563eb; cursor: pointer; font-size: 14px; font-weight: 600; margin-bottom: 8px;">← Back to Dashboard</button>
              <h1 style="font-size: 32px; font-weight: 800; color: #0f172a; margin: 0;">📋 Owner Products</h1>
              <p style="color: #64748b; font-size: 14px; margin-top: 4px;">All <strong>non-Display</strong> products from purchase transactions — ${allItems.length} total entries</p>
            </div>
            <div style="display: flex; gap: 10px; flex-wrap: wrap; align-items: center;">
              <button onclick="app.exportOwnerProductsPDF()" style="padding: 10px 18px; background: #dc2626; color: #fff; border: none; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; white-space: nowrap;">📄 Export PDF</button>
              <span style="background: #dbeafe; color: #1e40af; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 14px;">
                ${filtered.length} items shown
              </span>
            </div>
          </div>

          <!-- Filters -->
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 20px; display: flex; gap: 14px; flex-wrap: wrap; box-shadow: 0 2px 8px rgba(0,0,0,0.04);">
            <div style="flex: 1; min-width: 200px;">
              <input type="search" id="ownerProductsSearch" name="owner_products_search" placeholder="🔍 Search product name, barcode, bill#, distributor..."
                value="${this.escapeHtml(this.ownerProductsSearch || '')}"
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                oninput="app.ownerProductsSearch = this.value; app.renderPage('admin-owner-products')"
                style="width: 100%; padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; color: #0f172a; background: #f8fafc;">
            </div>
            <select onchange="app.ownerProductsCatFilter = this.value; app.renderPage('admin-owner-products')"
              style="padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #f8fafc; color: #0f172a; font-weight: 600;">
              <option value="all" ${catFilter === 'all' ? 'selected' : ''}>All Categories</option>
              <option value="Other" ${catFilter === 'Other' ? 'selected' : ''}>📦 Other Only</option>
            </select>
            <select onchange="app.ownerProductsDistFilter = this.value; app.renderPage('admin-owner-products')"
              style="padding: 10px 14px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; background: #f8fafc; color: #0f172a; font-weight: 600;">
              <option value="all" ${distFilter === 'all' ? 'selected' : ''}>All Distributors</option>
              ${uniqueDistributors.map(d => `<option value="${this.escapeHtml(d)}" ${distFilter === d ? 'selected' : ''}>${this.escapeHtml(d)}</option>`).join('')}
            </select>
          </div>

          <!-- Summary Cards -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 14px; margin-bottom: 24px;">
            <div style="background: linear-gradient(135deg, #eff6ff, #dbeafe); border: 1px solid #bfdbfe; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 28px; font-weight: 800; color: #1d4ed8;">${allItems.length}</div>
              <div style="color: #1e40af; font-size: 13px; font-weight: 600;">Total Entries</div>
            </div>
            <div style="background: linear-gradient(135deg, #f0fdf4, #dcfce7); border: 1px solid #bbf7d0; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 28px; font-weight: 800; color: #15803d;">${totalQty}</div>
              <div style="color: #166534; font-size: 13px; font-weight: 600;">Total Qty</div>
            </div>
            <div style="background: linear-gradient(135deg, #ecfeff, #cffafe); border: 1px solid #a5f3fc; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 28px; font-weight: 800; color: #0e7490;">${totalTally}</div>
              <div style="color: #155e75; font-size: 13px; font-weight: 600;">Total Tally</div>
            </div>
            <div style="background: linear-gradient(135deg, #faf5ff, #f3e8ff); border: 1px solid #e9d5ff; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 28px; font-weight: 800; color: #6b21a8;">${allItems.filter(i => i.category === 'Display').length}</div>
              <div style="color: #581c87; font-size: 13px; font-weight: 600;">Display Items</div>
            </div>
            <div style="background: linear-gradient(135deg, #fff7ed, #ffedd5); border: 1px solid #fed7aa; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 26px; font-weight: 800; color: #c2410c;">₹${grandTotal.toLocaleString('en-IN')}</div>
              <div style="color: #9a3412; font-size: 13px; font-weight: 600;">Total Value</div>
            </div>
            <div style="background: linear-gradient(135deg, #fef2f2, #ffe4e6); border: 1px solid #fecdd3; border-radius: 12px; padding: 18px; text-align: center;">
              <div style="font-size: 28px; font-weight: 800; color: #be123c;">${this.purchaseBills.length}</div>
              <div style="color: #9f1239; font-size: 13px; font-weight: 600;">Bills</div>
            </div>
          </div>

          <!-- Products Table -->
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.04);">
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left; color: #0f172a;">
                <thead>
                  <tr style="background: #0f172a; color: #ffffff; font-weight: 700; text-transform: uppercase; font-size: 11px; letter-spacing: 0.5px;">
                    <th style="padding: 14px 16px; width: 40px; text-align: center;">#</th>
                    <th style="padding: 14px 16px; min-width: 200px;">Product Name</th>
                    <th style="padding: 14px 16px; width: 110px;">Barcode</th>
                    <th style="padding: 14px 16px; width: 80px; text-align: center;">Category</th>
                    <th style="padding: 14px 16px; width: 60px; text-align: center;">Qty</th>
                    <th style="padding: 14px 16px; width: 60px; text-align: center;">Empty</th>
                    <th style="padding: 14px 16px; width: 65px; text-align: center; color: #0e7490;">Tally</th>
                    <th style="padding: 14px 16px; width: 110px; text-align: right;">Dist. Price</th>
                    <th style="padding: 14px 16px; width: 110px; text-align: right;">Owner Price</th>
                    <th style="padding: 14px 16px; width: 110px; text-align: right;">Cust. Price</th>
                    <th style="padding: 14px 16px; width: 110px; text-align: right;">Item Total</th>
                    <th style="padding: 14px 16px; min-width: 130px;">Distributor</th>
                    <th style="padding: 14px 16px; width: 120px;">Bill #</th>
                    <th style="padding: 14px 16px; width: 110px;">Date</th>
                    <th style="padding: 14px 16px; width: 110px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered.length === 0 ? `
                    <tr>
                      <td colspan="15" style="padding: 60px; text-align: center; color: #64748b;">
                        <div style="font-size: 40px; margin-bottom: 12px;">📦</div>
                        <div style="font-size: 16px; font-weight: 600;">${allItems.length === 0 ? 'No purchase transactions yet. Add a purchase to see products here.' : 'No products match the current filters.'}</div>
                      </td>
                    </tr>
                  ` : filtered.map((item, idx) => {
    const isDisplay = item.category === 'Display';
    const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    return `
                    <tr style="border-bottom: 1px solid #e2e8f0; background: ${rowBg};" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='${rowBg}'">
                      <td style="padding: 12px 16px; text-align: center; color: #94a3b8; font-weight: 600;">${idx + 1}</td>
                      <td style="padding: 12px 16px; font-weight: 700; color: #0f172a;">${this.escapeHtml(item.productName)}</td>
                      <td style="padding: 12px 16px; font-family: monospace; color: #2563eb; font-weight: 600; font-size: 12px;">${this.escapeHtml(item.barcode) || '<span style="color:#94a3b8;">—</span>'}</td>
                      <td style="padding: 12px 16px; text-align: center;">
                        <span style="background: ${isDisplay ? 'rgba(124,58,237,0.12)' : 'rgba(100,116,139,0.12)'}; color: ${isDisplay ? '#7c3aed' : '#64748b'}; border: 1px solid ${isDisplay ? '#7c3aed' : '#cbd5e1'}; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 700;">
                          ${isDisplay ? '🖥️ Display' : '📦 Other'}
                        </span>
                      </td>
                      <td style="padding: 12px 16px; text-align: center; font-weight: 700; color: #0f172a;">${item.quantity}</td>
                      <td style="padding: 12px 16px; text-align: center; color: #38bdf8; font-weight: 700;">${item.emptyQty > 0 ? item.emptyQty : '<span style="color:#94a3b8;">—</span>'}</td>
                      <td style="padding: 12px 16px; text-align: center; font-weight: 800; color: #0e7490;">${item.tally !== item.quantity ? item.tally : '<span style="color:#94a3b8;">' + item.quantity + '</span>'}</td>
                      <td style="padding: 12px 16px; text-align: right; color: #475569;">${this.formatDistributorPrice(item.distributorPrice)}</td>
                      <td style="padding: 12px 16px; text-align: right; color: #d97706; font-weight: 600;">₹${item.ownerPrice.toLocaleString('en-IN')}</td>
                      <td style="padding: 12px 16px; text-align: right; color: #059669; font-weight: 700;">₹${item.customerPrice.toLocaleString('en-IN')}</td>
                      <td style="padding: 12px 16px; text-align: right; font-weight: 800; color: #0f172a;">₹${item.itemTotal.toLocaleString('en-IN')}</td>
                      <td style="padding: 12px 16px; color: #334155; font-weight: 600;">🏢 ${this.escapeHtml(item.distributorName)}</td>
                      <td style="padding: 12px 16px; font-family: monospace; color: #2563eb; font-size: 12px;">${this.escapeHtml(item.billNumber)}</td>
                      <td style="padding: 12px 16px; color: #64748b; font-size: 12px;">${this.escapeHtml(item.purchaseDate)}</td>
                      <td style="padding: 12px 16px; text-align: center;">
                        <button data-action="bill-owner-in-pos" data-id="${this.escapeHtml(item.posId)}"
                          style="background:#dcfce7; color:#15803d; border:1px solid #86efac; border-radius:6px; padding:5px 10px; font-size:12px; font-weight:700; cursor:pointer; white-space:nowrap;" title="Bill in POS">
                          🛒 POS Bill
                        </button>
                      </td>
                    </tr>
                  `}).join('')}
                </tbody>
                ${filtered.length > 0 ? `
                <tfoot>
                  <tr style="background: #0f172a; color: #ffffff; font-weight: 800;">
                    <td colspan="4" style="padding: 14px 16px;">TOTAL (${filtered.length} items)</td>
                    <td style="padding: 14px 16px; text-align: center;">${totalQty}</td>
                    <td style="padding: 14px 16px; text-align: center; color: #38bdf8;">—</td>
                    <td style="padding: 14px 16px; text-align: center; color: #67e8f9;">${totalTally}</td>
                    <td colspan="3" style="padding: 14px 16px;"></td>
                    <td style="padding: 14px 16px; text-align: right; color: #34d399; font-size: 15px;">₹${grandTotal.toLocaleString('en-IN')}</td>
                    <td colspan="4" style="padding: 14px 16px;"></td>
                  </tr>
                </tfoot>` : ''}
              </table>
            </div>
          </div>

        </div>
      </div>
    `;
}

exportOwnerProductsPDF() {
  // Build the same data as renderOwnerProductsPage
  const allItems = [];
  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      if ((item.category || 'Other') === 'Display') return;
      const qtyStored = Number(item.quantity) || 0;
      const rawQty = Number(item.inputQty) > 0 ? Number(item.inputQty) : qtyStored;
      const emptyQty = Number(item.emptyQty) || 0;
      const tally = Number(item.inputQty) > 0 ? qtyStored : (qtyStored > 0 && emptyQty > 0 ? Math.round(qtyStored * emptyQty) : qtyStored);
      const cPrice = Number(item.customerPrice) || 0;
      const oPrice = Number(item.ownerPrice) || 0;
      allItems.push({
        billNumber: bill.billNumber,
        distributorName: bill.distributorName || '-',
        purchaseDate: bill.purchaseDate || '-',
        productName: item.productName || '-',
        barcode: (item.barcode || '').trim() || '-',
        category: item.category || 'Other',
        quantity: rawQty,
        emptyQty: emptyQty,
        tally: tally,
        distributorPrice: this.formatDistributorPrice(item.distributorPrice),
        ownerPrice: oPrice,
        customerPrice: cPrice,
        itemTotal: tally * cPrice
      });
    });
  });

  const grandTotal = allItems.reduce((s, i) => s + i.itemTotal, 0);
  const totalQty = allItems.reduce((s, i) => s + i.quantity, 0);
  const totalTally = allItems.reduce((s, i) => s + i.tally, 0);
  const totalOwnerValue = allItems.reduce((s, i) => s + (i.ownerPrice * i.tally), 0);

  const win = window.open('', '_blank', 'width=1200,height=800');
  const rows = allItems.map((item, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#f9fafb'}">
        <td style="text-align:center;">${i + 1}</td>
        <td><strong>${this.escapeHtml(item.productName)}</strong></td>
        <td style="font-family:monospace;font-size:11px;color:#2563eb;">${this.escapeHtml(item.barcode)}</td>
        <td><span style="background:${item.category === 'Display' ? '#ede9fe' : '#f1f5f9'};color:${item.category === 'Display' ? '#5b21b6' : '#475569'};padding:2px 7px;border-radius:4px;font-size:11px;font-weight:700;">${this.escapeHtml(item.category)}</span></td>
        <td style="text-align:center;font-weight:700;">${item.quantity}</td>
        <td style="text-align:center;color:#0284c7;font-weight:700;">${item.emptyQty > 0 ? item.emptyQty : '—'}</td>
        <td style="text-align:center;color:#0e7490;font-weight:800;">${item.tally}</td>
        <td style="color:#6b7280;">${item.distributorPrice}</td>
        <td style="color:#d97706;font-weight:700;">${item.ownerPrice ? '₹' + item.ownerPrice.toLocaleString('en-IN') : '-'}</td>
        <td style="color:#059669;font-weight:700;">₹${item.customerPrice.toLocaleString('en-IN')}</td>
        <td style="color:#0f172a;font-weight:800;">₹${item.itemTotal.toLocaleString('en-IN')}</td>
        <td style="color:#334155;">${this.escapeHtml(item.distributorName)}</td>
        <td style="font-family:monospace;font-size:11px;color:#2563eb;">${this.escapeHtml(item.billNumber)}</td>
        <td style="color:#64748b;font-size:12px;">${this.escapeHtml(item.purchaseDate)}</td>
      </tr>`).join('');

  win.document.write(`<!DOCTYPE html><html><head><title>Owner Products Report</title>
    <style>
      body{font-family:Arial,sans-serif;padding:20px;color:#111;}
      h2{color:#dc2626;margin-bottom:4px;}
      table{width:100%;border-collapse:collapse;font-size:11px;margin-top:16px;}
      th{background:#0f172a;color:#fff;padding:9px 10px;text-align:left;white-space:nowrap;}
      td{padding:7px 10px;border-bottom:1px solid #e5e7eb;vertical-align:middle;}
      tfoot td{background:#0f172a;color:#fff;font-weight:800;padding:10px;}
      .summary{display:flex;gap:16px;margin:12px 0;flex-wrap:wrap;}
      .badge{padding:7px 16px;border-radius:6px;font-size:13px;font-weight:700;}
      @media print{button{display:none;}body{padding:8px;}table{font-size:10px;}}
    </style></head><body>
    <h2>📋 MANJULA MOBILE WORLD — Owner Products Report</h2>
    <p style="color:#6b7280;font-size:12px;">Generated: ${new Date().toLocaleString('en-IN')} &nbsp;|&nbsp; Total Items: ${allItems.length} &nbsp;|&nbsp; Total Qty: ${totalQty} &nbsp;|&nbsp; Total Tally: ${totalTally}</p>
    <div class="summary">
      <span class="badge" style="background:#dbeafe;color:#1e40af;">📦 Total Entries: ${allItems.length}</span>
      <span class="badge" style="background:#dcfce7;color:#166534;">🔢 Total Qty: ${totalQty}</span>
      <span class="badge" style="background:#cffafe;color:#155e75;">🧮 Total Tally: ${totalTally}</span>
      <span class="badge" style="background:#fef3c7;color:#b45309;">💰 Owner Cost Value: ₹${totalOwnerValue.toLocaleString('en-IN')}</span>
      <span class="badge" style="background:#f0fdf4;color:#065f46;">💵 Customer Total Value: ₹${grandTotal.toLocaleString('en-IN')}</span>
    </div>
    <table>
      <thead><tr>
        <th>#</th><th>Product Name</th><th>Barcode</th><th>Category</th>
        <th>Qty</th><th>Empty</th><th>Tally</th><th>Dist. Price</th><th>Owner Price</th>
        <th>Cust. Price</th><th>Item Total</th>
        <th>Distributor</th><th>Bill #</th><th>Date</th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr>
          <td colspan="4">GRAND TOTAL (${allItems.length} items)</td>
          <td>${totalQty}</td>
          <td>—</td>
          <td>${totalTally}</td>
          <td></td>
          <td>₹${totalOwnerValue.toLocaleString('en-IN')}</td>
          <td></td>
          <td>₹${grandTotal.toLocaleString('en-IN')}</td>
          <td colspan="3"></td>
        </tr>
      </tfoot>
    </table>
    <br><button onclick="window.print()" style="padding:10px 24px;background:#dc2626;color:#fff;border:none;border-radius:6px;font-size:14px;cursor:pointer;">🖨️ Print / Save as PDF</button>
    </body></html>`);
  win.document.close();
}

// 4. Distributor Products Inventory Page (Completely Separate Inventory)
renderDistributorProductsPage() {
  const search = (this.distributorProductsSearch || "").toLowerCase();
  const distFilter = this.distributorProductsFilterDistributor || "all";

  let filtered = this.distributorProducts;

  if (search) {
    filtered = filtered.filter(p =>
      (p.productName && p.productName.toLowerCase().includes(search)) ||
      (p.barcode && p.barcode.toLowerCase().includes(search)) ||
      (p.distributorName && p.distributorName.toLowerCase().includes(search))
    );
  }

  if (distFilter !== "all") {
    filtered = filtered.filter(p => String(p.distributorId) === String(distFilter));
  }

  return `
      <div style="min-height: 100vh; background-color: #0f172a; color: #f8fafc; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1400px; margin: 0 auto; padding: 0 20px;">
          
          <div style="margin-bottom: 24px;">
            <h1 style="font-size: 32px; font-weight: 700; color: #ffffff; margin-bottom: 4px;">📦 Distributor Products Inventory</h1>
            <p style="color: #94a3b8; font-size: 14px;">Live inventory of items purchased through the Distributor System (Independent from main Product catalog)</p>
          </div>

          <!-- Search & Filter Controls -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin-bottom: 24px; display: flex; gap: 16px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: 250px;">
              <input type="search" id="distProductSearchInput" name="dist_product_search" class="input" placeholder="🔍 Search product name, barcode, distributor..." 
                value="${this.escapeHtml(this.distributorProductsSearch || '')}" 
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                style="width: 100%; padding: 10px 14px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
            </div>
            <div style="width: 220px;">
              <select id="distProductFilterDistributor" class="input" onchange="app.distributorProductsFilterDistributor = this.value; app.renderPage('admin-distributor-products')" style="width: 100%; padding: 10px; background: #0f172a; border: 1px solid #475569; color: #fff; border-radius: 8px; font-size: 14px;">
                <option value="all" ${distFilter === 'all' ? 'selected' : ''}>All Distributors</option>
                ${this.distributors.map(d => `
                  <option value="${d.distributorId}" ${distFilter === d.distributorId ? 'selected' : ''}>${this.escapeHtml(d.name)}</option>
                `).join('')}
              </select>
            </div>
          </div>

          <!-- Inventory Table -->
          <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.3);">
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; color: #e2e8f0; font-size: 14px;">
                <thead>
                  <tr style="background: #0f172a; border-bottom: 2px solid #334155; color: #94a3b8; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
                    <th style="padding: 16px 20px;">Product Name</th>
                    <th style="padding: 16px 20px;">Barcode</th>
                    <th style="padding: 16px 20px;">Distributor</th>
                    <th style="padding: 16px 20px; text-align: center;">Live Stock</th>
                    <th style="padding: 16px 20px; width: 80px; text-align: center; color: #38bdf8;">Empty</th>
                    <th style="padding: 16px 20px; width: 85px; text-align: center; color: #67e8f9;" title="Qty × Empty">Tally</th>
                    <th style="padding: 16px 20px; text-align: right;">Distributor Price</th>
                    <th style="padding: 16px 20px; text-align: right;">Owner Price</th>
                    <th style="padding: 16px 20px; text-align: right;">Customer Price</th>
                    <th style="padding: 16px 20px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered.length === 0 ? `
                    <tr>
                      <td colspan="10" style="padding: 40px; text-align: center; color: #94a3b8;">
                        No distributor products found in inventory. Add a distributor purchase to populate stock.
                      </td>
                    </tr>
                  ` : filtered.map(p => {
                    const invTally = this._calcTallyDisplay(p.lastInputQty, p.lastEmptyQty, p.currentStock);
                    return `
                    <tr style="border-bottom: 1px solid #334155; transition: background 0.2s;" onmouseover="this.style.background='#334155'" onmouseout="this.style.background='transparent'">
                      <td style="padding: 16px 20px; font-weight: 600; color: #ffffff; font-size: 15px;">📦 ${this.escapeHtml(p.productName)}</td>
                      <td style="padding: 16px 20px; font-family: monospace; color: #38bdf8; font-size: 14px;">${p.barcode ? this.escapeHtml(p.barcode) : '<span style="color:#64748b;">N/A</span>'}</td>
                      <td style="padding: 16px 20px; color: #cbd5e1;">🏢 ${this.escapeHtml(p.distributorName || 'Distributor')}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <span style="background: ${p.currentStock > 0 ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)'}; color: ${p.currentStock > 0 ? '#34d399' : '#f87171'}; border: 1px solid ${p.currentStock > 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}; padding: 4px 14px; border-radius: 9999px; font-weight: 700;">
                          ${p.currentStock} Units
                        </span>
                        ${p.lastEmptyQty > 0 ? `<div style="font-size:11px; color:#94a3b8; margin-top:4px;">Qty: ${this._calcLiveQtyDisplay(p.lastInputQty, p.lastEmptyQty, p.currentStock)}</div>` : ''}
                      </td>
                      <td style="padding: 16px 20px; text-align: center; color: #38bdf8; font-weight: 700;">
                        ${p.lastEmptyQty !== null && p.lastEmptyQty !== undefined && Number(p.lastEmptyQty) > 0 ? p.lastEmptyQty : '<span style="color:#475569;">—</span>'}
                      </td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 800; color: #67e8f9;">
                        <span style="display:inline-block; min-width:36px; padding:4px 8px; background:rgba(56,189,248,0.1); border:1px solid rgba(56,189,248,0.3); border-radius:6px;">${invTally}</span>
                      </td>
                      <td style="padding: 16px 20px; text-align: right; color: #cbd5e1; font-weight: 600;">${this.formatDistributorPrice(p.distributorPrice)}</td>
                      <td style="padding: 16px 20px; text-align: right; color: #f59e0b; font-weight: 600;">₹${(p.ownerPrice || 0).toLocaleString('en-IN')}</td>
                      <td style="padding: 16px 20px; text-align: right; color: #34d399; font-weight: 700; font-size: 15px;">₹${(p.customerPrice || 0).toLocaleString('en-IN')}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <button onclick="app.deleteDistributorProduct('${p.distributorProductId}')"
                          style="background:#ef4444; color:#fff; border:none; border-radius:6px; padding:6px 14px; font-size:13px; font-weight:700; cursor:pointer;">
                          🗑️ Delete
                        </button>
                      </td>
                    </tr>
                  `}).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
}

// 5. Global Purchase Bills Page
renderPurchaseBillsPage() {
  const search = (this.purchaseBillsSearch || "").toLowerCase();
  const monthFilter = this.purchaseBillsFilterMonth || "all";
  const yearFilter = this.purchaseBillsFilterYear || "all";

  let filtered = this.purchaseBills;

  if (search) {
    filtered = filtered.filter(b =>
      b.billNumber.toLowerCase().includes(search) ||
      (b.distributorName && b.distributorName.toLowerCase().includes(search)) ||
      (b.distributorMobile && b.distributorMobile.includes(search)) ||
      (b.items && b.items.some(it => it.productName.toLowerCase().includes(search) || (it.barcode && it.barcode.toLowerCase().includes(search))))
    );
  }

  if (monthFilter !== "all") {
    filtered = filtered.filter(b => b.month === monthFilter);
  }
  if (yearFilter !== "all") {
    filtered = filtered.filter(b => String(b.year) === String(yearFilter));
  }

  return `
      <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1400px; margin: 0 auto; padding: 0 20px;">
          
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <div>
              <h1 style="font-size: 32px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">🧾 Global Purchase Bills</h1>
              <p style="color: #64748b; font-size: 14px;">Complete historical repository of distributor purchase bills — view, edit & manage bills</p>
            </div>
            <button data-action="open-add-purchase" style="background: #2563eb; color: white; border: none; padding: 12px 24px; border-radius: 8px; font-weight: 700; font-size: 14px; cursor: pointer;">
              + New Purchase Bill
            </button>
          </div>

          <!-- Search & Filter Bar -->
          <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; margin-bottom: 24px; display: flex; gap: 16px; flex-wrap: wrap; box-shadow: 0 4px 16px rgba(0,0,0,0.03);">
            <div style="flex: 1; min-width: 250px;">
              <input type="search" id="purchaseBillsSearchInput" name="purchase_bills_search" class="input" placeholder="🔍 Search bill number, distributor name, mobile, product..." 
                value="${this.escapeHtml(this.purchaseBillsSearch || '')}" 
                autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                style="width: 100%; padding: 10px 14px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px;">
            </div>
            <div style="width: 150px;">
              <select id="purchaseBillsMonthFilter" class="input" onchange="app.purchaseBillsFilterMonth = this.value; app.renderPage('admin-purchase-bills')" style="width: 100%; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px;">
                <option value="all" ${monthFilter === 'all' ? 'selected' : ''}>All Months</option>
                <option value="Jan" ${monthFilter === 'Jan' ? 'selected' : ''}>January</option>
                <option value="Feb" ${monthFilter === 'Feb' ? 'selected' : ''}>February</option>
                <option value="Mar" ${monthFilter === 'Mar' ? 'selected' : ''}>March</option>
                <option value="Apr" ${monthFilter === 'Apr' ? 'selected' : ''}>April</option>
                <option value="May" ${monthFilter === 'May' ? 'selected' : ''}>May</option>
                <option value="Jun" ${monthFilter === 'Jun' ? 'selected' : ''}>June</option>
                <option value="Jul" ${monthFilter === 'Jul' ? 'selected' : ''}>July</option>
                <option value="Aug" ${monthFilter === 'Aug' ? 'selected' : ''}>August</option>
                <option value="Sep" ${monthFilter === 'Sep' ? 'selected' : ''}>September</option>
                <option value="Oct" ${monthFilter === 'Oct' ? 'selected' : ''}>October</option>
                <option value="Nov" ${monthFilter === 'Nov' ? 'selected' : ''}>November</option>
                <option value="Dec" ${monthFilter === 'Dec' ? 'selected' : ''}>December</option>
              </select>
            </div>
            <div style="width: 120px;">
              <select id="purchaseBillsYearFilter" class="input" onchange="app.purchaseBillsFilterYear = this.value; app.renderPage('admin-purchase-bills')" style="width: 100%; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px;">
                <option value="all" ${yearFilter === 'all' ? 'selected' : ''}>All Years</option>
                <option value="2026" ${yearFilter === '2026' ? 'selected' : ''}>2026</option>
                <option value="2025" ${yearFilter === '2025' ? 'selected' : ''}>2025</option>
              </select>
            </div>
          </div>

          <!-- Bills Table -->
          <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.04);">
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; color: #0f172a; font-size: 14px;">
                <thead>
                  <tr style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #475569; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; font-size: 12px;">
                    <th style="padding: 16px 20px;">Bill Number</th>
                    <th style="padding: 16px 20px;">Distributor</th>
                    <th style="padding: 16px 20px;">Mobile</th>
                    <th style="padding: 16px 20px;">Purchase Date</th>
                    <th style="padding: 16px 20px; text-align: center;">Products Count</th>
                    <th style="padding: 16px 20px; text-align: center;">Total Qty</th>
                    <th style="padding: 16px 20px; text-align: center; color: #0284c7;">Empty</th>
                    <th style="padding: 16px 20px; text-align: center; color: #0e7490;">Total Tally</th>
                    <th style="padding: 16px 20px; text-align: right;">Total Amount</th>
                    <th style="padding: 16px 20px; text-align: center; min-width: 220px;">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  ${filtered.length === 0 ? `
                    <tr>
                      <td colspan="10" style="padding: 40px; text-align: center; color: #64748b;">
                        No purchase bills generated yet.
                      </td>
                    </tr>
                  ` : filtered.map(b => {
                    const emptyTotal = (b.items || []).reduce((s, it) => s + (Number(it.emptyQty) || 0), 0);
                    const rawQtyTotal = (b.items || []).reduce((s, it) => s + (Number(it.inputQty) > 0 ? Number(it.inputQty) : Number(it.quantity) || 0), 0);
                    return `
                    <tr style="border-bottom: 1px solid #e2e8f0; transition: background 0.2s;" onmouseover="this.style.background='#f1f5f9'" onmouseout="this.style.background='transparent'">
                      <td style="padding: 16px 20px; font-weight: 700; font-family: monospace; color: #2563eb; font-size: 15px;">🧾 ${b.billNumber}</td>
                      <td style="padding: 16px 20px; font-weight: 700; color: #0f172a;">🏢 ${this.escapeHtml(b.distributorName || '')}</td>
                      <td style="padding: 16px 20px; font-family: monospace; color: #475569;">📞 ${this.escapeHtml(b.distributorMobile || '')}</td>
                      <td style="padding: 16px 20px; color: #334155;">${b.purchaseDate}</td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 700; color: #d97706;">${b.totalProducts} Items</td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 700; color: #059669;">${rawQtyTotal} Units</td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 700; color: #0284c7;">${emptyTotal > 0 ? emptyTotal : '<span style="color:#94a3b8;">—</span>'}</td>
                      <td style="padding: 16px 20px; text-align: center; font-weight: 800; color: #0e7490;">${b.totalQuantity}</td>
                      <td style="padding: 16px 20px; text-align: right; font-weight: 800; color: #059669; font-size: 16px;">₹${this.getBillCustomerTotal(b).toLocaleString('en-IN')}</td>
                      <td style="padding: 16px 20px; text-align: center;">
                        <div style="display: flex; gap: 6px; justify-content: center;">
                          <button data-action="view-purchase-bill" data-bill="${b.billNumber}" 
                            style="background: #2563eb; color: white; border: none; padding: 6px 12px; border-radius: 6px; font-weight: 700; font-size: 12px; cursor: pointer;">
                            📄 View
                          </button>
                          <button data-action="edit-purchase-bill" data-bill="${b.billNumber}" 
                            style="background: #d97706; color: white; border: none; padding: 6px 12px; border-radius: 6px; font-weight: 700; font-size: 12px; cursor: pointer;">
                            ✏️ Edit
                          </button>
                          <button data-action="delete-purchase-bill" data-bill="${b.billNumber}" 
                            style="background: #dc2626; color: white; border: none; padding: 6px 12px; border-radius: 6px; font-weight: 700; font-size: 12px; cursor: pointer;">
                            🗑️ Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  `}).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
}

// 6. View Purchase Bill Modal / Printable Page
renderViewBillPage() {
  const bill = this.purchaseBills.find(b => String(b.billNumber) === String(this.viewingBillNumber) || String(b.purchaseId) === String(this.viewingBillNumber));

  if (!bill) {
    return `
        <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; text-align: center;">
          <h2>Bill not found</h2>
          <button class="btn btn-primary" data-page="admin-purchase-bills">← Back to Purchase Bills</button>
        </div>
      `;
  }

  return `
      <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 950px; margin: 0 auto; padding: 0 20px;">
          
          <!-- Actions Header Bar -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <button data-page="admin-purchase-bills" style="background: #ffffff; border: 1px solid #cbd5e1; color: #334155; padding: 8px 16px; border-radius: 8px; cursor: pointer; font-size: 14px; font-weight: 600;">
              ← Back to Purchase Bills
            </button>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
              <button data-action="edit-purchase-bill" data-bill="${bill.billNumber}" style="background: #d97706; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                ✏️ Edit Bill
              </button>
              <button data-action="delete-purchase-bill" data-bill="${bill.billNumber}" style="background: #dc2626; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                🗑️ Delete Bill
              </button>
              <button data-action="print-purchase-bill" style="background: #2563eb; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                🖨️ Print Bill
              </button>
              <button data-action="download-purchase-bill-pdf" style="background: #059669; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                📥 Download PDF
              </button>
            </div>
          </div>

          <!-- Printable Purchase Bill Card -->
          <div id="printablePurchaseBill" style="background: #ffffff; color: #0f172a; border-radius: 12px; padding: 40px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); border: 1px solid #cbd5e1; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;">
            
            <!-- Store Header -->
            <div style="display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 24px; margin-bottom: 24px;">
              <div>
                <h1 style="font-size: 26px; font-weight: 800; color: #dc2626; margin: 0; letter-spacing: -0.5px;">MANJULA MOBILE WORLD</h1>
                <div style="font-size: 13px; color: #475569; margin-top: 4px;">Mobile Repairing, Spares & Accessories Store</div>
                <div style="font-size: 12px; color: #64748b; margin-top: 2px;">📞 +91 82484 54841 | ✉️ manjulamobiles125@gmail.com</div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 20px; font-weight: 800; color: #1e293b; text-transform: uppercase;">PURCHASE BILL</div>
                <div style="font-size: 16px; font-weight: 700; color: #2563eb; font-family: monospace; margin-top: 4px;">${bill.billNumber}</div>
              </div>
            </div>

            <!-- Bill & Distributor Meta Info -->
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px;">
              <div>
                <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Distributor Details</div>
                <div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-top: 4px;">🏢 ${this.escapeHtml(bill.distributorName || '')}</div>
                <div style="font-size: 14px; color: #334155; margin-top: 2px;">📞 Mobile: ${this.escapeHtml(bill.distributorMobile || '')}</div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">Transaction Info</div>
                <div style="font-size: 14px; font-weight: 600; color: #0f172a; margin-top: 4px;">📅 Date: ${bill.purchaseDate}</div>
                <div style="font-size: 13px; color: #475569; margin-top: 2px;">🕒 Time: ${bill.purchaseTime || ''}</div>
              </div>
            </div>

            <!-- Items Table -->
            <table style="width: 100%; border-collapse: collapse; text-align: left; margin-bottom: 24px; font-size: 13px;">
              <thead>
                <tr style="background: #0f172a; color: #ffffff; font-weight: 700; text-transform: uppercase; font-size: 11px;">
                  <th style="padding: 10px 12px; width: 40px; text-align: center;">S.No</th>
                  <th style="padding: 10px 12px;">Product Name</th>
                  <th style="padding: 10px 12px;">Barcode</th>
                  <th style="padding: 10px 12px; text-align: center;">Qty</th>
                  <th style="padding: 10px 12px; text-align: center;">Empty</th>
                  <th style="padding: 10px 12px; text-align: center;">Tally</th>
                  <th style="padding: 10px 12px; text-align: right;">Dist. Price</th>
                  <th style="padding: 10px 12px; text-align: right;">Owner Price</th>
                  <th style="padding: 10px 12px; text-align: right;">Cust. Price</th>
                  <th style="padding: 10px 12px; text-align: right;">Item Total</th>
                </tr>
              </thead>
              <tbody>
                ${bill.items.map((item, idx) => `
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 10px 12px; text-align: center; color: #64748b;">${idx + 1}</td>
                    <td style="padding: 10px 12px; font-weight: 600; color: #0f172a;">${this.escapeHtml(item.productName)}</td>
                    <td style="padding: 10px 12px; font-family: monospace; color: #2563eb;">${item.barcode ? this.escapeHtml(item.barcode) : '-'}</td>
                    <td style="padding: 10px 12px; text-align: center; font-weight: 700; color: #0f172a;">${Number(item.inputQty) > 0 ? item.inputQty : item.quantity}</td>
                    <td style="padding: 10px 12px; text-align: center; font-weight: 700; color: #0284c7;">${item.emptyQty !== null && item.emptyQty !== undefined && Number(item.emptyQty) > 0 ? item.emptyQty : '—'}</td>
                    <td style="padding: 10px 12px; text-align: center; font-weight: 800; color: #0e7490;">${item.quantity}</td>
                    <td style="padding: 10px 12px; text-align: right; color: #334155;">${this.formatDistributorPrice(item.distributorPrice)}</td>
                    <td style="padding: 10px 12px; text-align: right; color: #d97706;">₹${(item.ownerPrice || 0).toLocaleString('en-IN')}</td>
                    <td style="padding: 10px 12px; text-align: right; color: #059669;">₹${(item.customerPrice || 0).toLocaleString('en-IN')}</td>
                    <td style="padding: 10px 12px; text-align: right; font-weight: 700; color: #0f172a;">₹${((Number(item.quantity) || 0) * (Number(item.customerPrice) || 0)).toLocaleString('en-IN')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <!-- Summary Totals Footer -->
            <div style="border-top: 2px solid #0f172a; padding-top: 16px; display: flex; justify-content: space-between; align-items: center; font-size: 14px;">
              <div style="color: #475569;">
                <div>Total Purchased Products: <strong style="color: #0f172a;">${bill.totalProducts} Items</strong></div>
                <div>Total Tally: <strong style="color: #0f172a;">${bill.totalQuantity} Units</strong></div>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 12px; font-weight: 700; color: #64748b; text-transform: uppercase;">Total Purchase Amount</div>
                <div style="font-size: 24px; font-weight: 800; color: #059669;">₹${this.getBillCustomerTotal(bill).toLocaleString('en-IN')}</div>
              </div>
            </div>

            <!-- Footer Sign / Note -->
            <div style="margin-top: 40px; border-top: 1px dashed #cbd5e1; padding-top: 16px; text-align: center; color: #94a3b8; font-size: 12px;">
              Permanent Historical Purchase Bill Record • System Generated by Manjula Mobile World Owner Portal
            </div>
          </div>
        </div>
      </div>
    `;
}

// Edit Purchase Bill Form Methods
initEditPurchaseForm() {
  const bill = (this.purchaseBills || []).find(b => String(b.billNumber) === String(this.editingBillNumber));
  if (!bill) return;

  this.editPurchaseDistributorId = bill.distributorId;
  this.editPurchaseDate = bill.purchaseDate;
  this.editPurchaseInvoiceNo = bill.invoiceNumber || '';
  this.editPurchaseRows = bill.items.map((it, idx) => {
    const storedQty = parseInt(it.quantity) || 0;
    const rawQty = (it.inputQty !== undefined && it.inputQty !== null && Number(it.inputQty) > 0)
      ? parseInt(it.inputQty)
      : storedQty;
    const emptyVal = (it.emptyQty !== undefined && it.emptyQty !== null && it.emptyQty !== '' && Number(it.emptyQty) > 0)
      ? String(it.emptyQty)
      : '';
    const cPrice = parseFloat(it.customerPrice) || 0;
    const rowObj = {
      id: Date.now() + idx,
      name: it.productName,
      barcode: it.barcode || '',
      qty: rawQty,
      emptyQty: emptyVal,
      dPrice: it.distributorPrice !== undefined && it.distributorPrice !== null ? it.distributorPrice : '',
      oPrice: it.ownerPrice || 0,
      cPrice: cPrice,
      itemTotal: 0
    };
    const effectiveQty = Number(it.inputQty) > 0 ? this.getPurchaseRowEffectiveQty(rowObj) : storedQty;
    rowObj.itemTotal = effectiveQty * cPrice;
    return rowObj;
  });
}

renderEditDistributorPurchasePage() {
  const bill = (this.purchaseBills || []).find(b => String(b.billNumber) === String(this.editingBillNumber));
  if (!bill) {
    return `
        <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; text-align: center;">
          <h2>Purchase bill not found</h2>
          <button class="btn btn-primary" data-page="admin-purchase-bills">← Back to Purchase Bills</button>
        </div>
      `;
  }

  if (!this.editPurchaseRows) {
    this.initEditPurchaseForm();
  }

  let editValidCount = 0;
  let editTotalQty = 0;
  let editTotalTally = 0;
  let editGrandTotal = 0;
  (this.editPurchaseRows || []).forEach(r => {
    const rawQty = parseInt(r.qty) || 0;
    const effectiveQty = this.getPurchaseRowEffectiveQty(r);
    const cPrice = parseFloat(r.cPrice) || 0;
    r.itemTotal = effectiveQty * cPrice;
    if (rawQty > 0) {
      editTotalQty += rawQty;
      editTotalTally += effectiveQty;
    }
    if (r.name && r.name.trim() !== '' && effectiveQty > 0) {
      editValidCount++;
    }
    editGrandTotal += r.itemTotal;
  });

  return `
      <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1400px; margin: 0 auto; padding: 0 20px;">
          
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <div>
              <h1 style="font-size: 32px; font-weight: 800; color: #0f172a; margin-bottom: 4px;">✏️ Edit Purchase Bill (${bill.billNumber})</h1>
              <p style="color: #64748b; font-size: 14px;">Modify distributor purchase bill line items and update live inventory stock</p>
            </div>
            <button data-page="admin-purchase-bills" class="btn" style="background: #ffffff; color: #475569; border: 1px solid #cbd5e1; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer;">
              ← Cancel & Back
            </button>
          </div>

          <!-- Bill Header Information Card -->
          <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; box-shadow: 0 4px 16px rgba(0,0,0,0.03); margin-bottom: 24px;">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px;">
              <div>
                <label style="font-size: 12px; font-weight: 700; color: #475569; display: block; margin-bottom: 6px; text-transform: uppercase;">Distributor</label>
                <select id="editPurDistributorSelect" onchange="app.editPurchaseDistributorId = this.value" style="width: 100%; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px; font-weight: 600;">
                  ${(this.distributors || []).map(d => `
                    <option value="${d.distributorId}" ${String(d.distributorId) === String(this.editPurchaseDistributorId) ? 'selected' : ''}>
                      🏢 ${this.escapeHtml(d.name)} (${d.mobile})
                    </option>
                  `).join('')}
                </select>
              </div>
              <div>
                <label style="font-size: 12px; font-weight: 700; color: #475569; display: block; margin-bottom: 6px; text-transform: uppercase;">Purchase Date</label>
                <input type="text" id="editPurDate" value="${this.escapeHtml(this.editPurchaseDate || '')}" oninput="app.editPurchaseDate = this.value" style="width: 100%; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px;">
              </div>
              <div>
                <label style="font-size: 12px; font-weight: 700; color: #475569; display: block; margin-bottom: 6px; text-transform: uppercase;">Invoice / Ref No.</label>
                <input type="text" id="editPurInvoiceNo" value="${this.escapeHtml(this.editPurchaseInvoiceNo || '')}" oninput="app.editPurchaseInvoiceNo = this.value" style="width: 100%; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 8px; font-size: 14px;">
              </div>
            </div>
          </div>

          <!-- Matrix Table Card -->
          <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,0.03); margin-bottom: 24px;">
            <div style="padding: 16px 24px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center;">
              <h3 style="font-size: 16px; font-weight: 700; color: #0f172a; margin: 0;">📦 Purchased Line Items</h3>
              <button data-action="add-edit-purchase-row" style="background: #2563eb; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; font-size: 13px; cursor: pointer;">
                + Add Item Row
              </button>
            </div>
            <div style="overflow-x: auto;">
              <table style="width: 100%; border-collapse: collapse; text-align: left; color: #0f172a; font-size: 14px;">
                <thead style="background: #f1f5f9; border-bottom: 2px solid #cbd5e1; color: #475569; font-weight: 700; font-size: 12px; text-transform: uppercase;">
                  <tr>
                    <th style="padding: 12px 14px; width: 40px; text-align: center;">#</th>
                    <th style="padding: 12px 14px; min-width: 200px;">Product Name *</th>
                    <th style="padding: 12px 14px; min-width: 130px;">Barcode</th>
                    <th style="padding: 12px 14px; width: 80px; text-align: center;">Qty *</th>
                    <th style="padding: 12px 14px; width: 80px; text-align: center; color:#0284c7;">Empty</th>
                    <th style="padding: 12px 14px; width: 80px; text-align: center; color:#0e7490;">Tally</th>
                    <th style="padding: 12px 14px; min-width: 120px;">Dist. Price (₹)</th>
                    <th style="padding: 12px 14px; min-width: 120px;">Owner Price (₹)</th>
                    <th style="padding: 12px 14px; min-width: 120px;">Cust. Price (₹)</th>
                    <th style="padding: 12px 14px; min-width: 120px; text-align: right;">Total (₹)</th>
                    <th style="padding: 12px 14px; width: 50px; text-align: center;">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.renderEditPurchaseDraftTableRows()}
                </tbody>
              </table>
            </div>
            <div style="background: #f8fafc; border-top: 2px solid #cbd5e1; padding: 16px 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
              <div style="display: flex; gap: 24px; color: #334155; font-size: 14px; flex-wrap: wrap;">
                <span>Total Items: <strong id="editPurchaseTotalProducts" style="color: #d97706; font-size: 16px;">${editValidCount}</strong></span>
                <span>Total Qty: <strong id="editPurchaseTotalQuantity" style="color: #059669; font-size: 16px;">${editTotalQty}</strong></span>
                <span>Total Tally: <strong id="editPurchaseTotalTally" style="color: #0e7490; font-size: 17px;">${editTotalTally.toLocaleString('en-IN')}</strong></span>
              </div>
              <div style="font-size: 18px; font-weight: 800; color: #059669;">
                Grand Total: <span id="editPurchaseGrandTotal" style="font-size: 22px;">₹${editGrandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <!-- Save Button Bar -->
          <div style="display: flex; justify-content: flex-end; gap: 16px;">
            <button data-action="save-edit-distributor-purchase" style="background: linear-gradient(to right, #059669, #047857); color: white; border: none; padding: 14px 28px; border-radius: 10px; font-weight: 800; font-size: 16px; cursor: pointer; box-shadow: 0 4px 14px rgba(5, 150, 105, 0.3);">
              💾 Save Purchase Bill Edits
            </button>
          </div>

        </div>
      </div>
    `;
}

renderEditPurchaseDraftTableRows() {
  return (this.editPurchaseRows || []).map((row, idx) => {
    const rawQty = parseInt(row.qty) || 0;
    const effectiveQty = this.getPurchaseRowEffectiveQty(row);
    const tallyDisplay = rawQty > 0 ? effectiveQty : '—';
    return `
      <tr style="border-bottom: 1px solid #f1f5f9;">
        <td style="padding: 10px 14px; text-align: center; color: #64748b; font-weight: 600;">${idx + 1}</td>
        <td style="padding: 8px 10px;">
          <input type="text" class="edit-pur-row-input" data-index="${idx}" data-field="name" value="${this.escapeHtml(row.name || '')}" placeholder="Product Name" autocomplete="off"
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px; font-size: 14px;">
        </td>
        <td style="padding: 8px 10px;">
          <input type="text" class="edit-pur-row-input" data-index="${idx}" data-field="barcode" value="${this.escapeHtml(row.barcode || '')}" placeholder="Barcode"
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #2563eb; border-radius: 6px; font-size: 14px; font-family: monospace;">
        </td>
        <td style="padding: 8px 10px;">
          <input type="number" min="1" class="edit-pur-row-input" data-index="${idx}" data-field="qty" value="${row.qty || ''}" placeholder="Qty"
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px; font-size: 14px; text-align: center; font-weight: 600;">
        </td>
        <td style="padding: 8px 10px;">
          <input type="number" min="0" step="any" class="edit-pur-row-input" data-index="${idx}" data-field="emptyQty" value="${row.emptyQty !== undefined && row.emptyQty !== null ? this.escapeHtml(String(row.emptyQty)) : ''}" placeholder="Empty"
            style="width: 100%; padding: 8px 12px; background: #f0f9ff; border: 1px solid #bae6fd; color: #0284c7; border-radius: 6px; font-size: 14px; text-align: center; font-weight: 700;">
        </td>
        <td style="padding: 8px 10px; text-align:center; font-weight:800; color:#0e7490;">
          <span id="editRowTally_${idx}" style="display:inline-block; min-width:36px; padding:5px 8px; background:rgba(14,116,144,0.1); border:1px solid rgba(14,116,144,0.3); border-radius:6px;">${tallyDisplay}</span>
        </td>
        <td style="padding: 8px 10px;">
          <input type="text" class="edit-pur-row-input" data-index="${idx}" data-field="dPrice" value="${this.escapeHtml(row.dPrice !== undefined && row.dPrice !== null ? String(row.dPrice) : '')}" placeholder="Dist. Price (No./Code)"
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px; font-size: 14px;">
        </td>
        <td style="padding: 8px 10px;">
          <input type="number" step="0.01" min="0" class="edit-pur-row-input" data-index="${idx}" data-field="oPrice" value="${row.oPrice || ''}" placeholder="₹ Owner"
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px; font-size: 14px;">
        </td>
        <td style="padding: 8px 10px;">
          <input type="number" step="0.01" min="0" class="edit-pur-row-input" data-index="${idx}" data-field="cPrice" value="${row.cPrice || ''}" placeholder="₹ Cust."
            style="width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #cbd5e1; color: #0f172a; border-radius: 6px; font-size: 14px;">
        </td>
        <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: #059669; font-size: 15px;">
          <span id="editItemTotal_${idx}">₹${(row.itemTotal || 0).toLocaleString('en-IN')}</span>
        </td>
        <td style="padding: 8px 10px; text-align: center;">
          <button data-action="delete-edit-purchase-row" data-index="${idx}" style="background: transparent; border: none; color: #ef4444; cursor: pointer; font-size: 16px;">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
}

addEditPurchaseRow() {
  if (!this.editPurchaseRows) this.editPurchaseRows = [];
  this.editPurchaseRows.push({
    id: Date.now(),
    name: '',
    barcode: '',
    qty: 1,
    emptyQty: '',
    dPrice: '',
    oPrice: 0,
    cPrice: 0,
    itemTotal: 0
  });
  this.renderPage('admin-edit-distributor-purchase');
}

deleteEditPurchaseRow(idx) {
  if (!this.editPurchaseRows || !this.editPurchaseRows[idx]) return;
  this.editPurchaseRows.splice(idx, 1);
  this.renderPage('admin-edit-distributor-purchase');
}

handleEditPurchaseRowInput(target) {
  const idx = parseInt(target.dataset.index);
  const field = target.dataset.field;
  if (isNaN(idx) || !this.editPurchaseRows[idx]) return;

  const rowObj = this.editPurchaseRows[idx];
  rowObj[field] = target.value;
  if (field === 'barcode') {
    delete rowObj._autoFilledBarcode;
  }
  if (field === 'name') {
    const tr = target.closest('tr');
    this._handleTableRowNameFullProductInput(target, rowObj, tr, '.edit-pur-row-input', () => {
      const effAfter = this.getPurchaseRowEffectiveQty(rowObj);
      const cPriceAfter = parseFloat(rowObj.cPrice) || 0;
      rowObj.itemTotal = effAfter * cPriceAfter;
      const totalSpanAfter = document.getElementById(`editItemTotal_${idx}`);
      if (totalSpanAfter) totalSpanAfter.textContent = `₹${rowObj.itemTotal.toLocaleString('en-IN')}`;
      this.updateEditPurchaseSummaryDOM();
    });
  }

  const rawQty = parseInt(rowObj.qty) || 0;
  const effectiveQty = this.getPurchaseRowEffectiveQty(rowObj);
  const cPrice = parseFloat(rowObj.cPrice) || 0;
  rowObj.itemTotal = effectiveQty * cPrice;

  const tallyEl = document.getElementById(`editRowTally_${idx}`);
  if (tallyEl) {
    tallyEl.textContent = rawQty > 0 ? String(effectiveQty) : '—';
  }

  const totalSpan = document.getElementById(`editItemTotal_${idx}`);
  if (totalSpan) {
    totalSpan.textContent = `₹${rowObj.itemTotal.toLocaleString('en-IN')}`;
  }
  this.updateEditPurchaseSummaryDOM();
}

updateEditPurchaseSummaryDOM() {
  let validCount = 0;
  let totalQty = 0;
  let totalTally = 0;
  let grandTotal = 0;
  (this.editPurchaseRows || []).forEach(row => {
    const rawQty = parseInt(row.qty) || 0;
    const effectiveQty = this.getPurchaseRowEffectiveQty(row);
    const cPrice = parseFloat(row.cPrice) || 0;
    if (rawQty > 0) {
      totalQty += rawQty;
      totalTally += effectiveQty;
    }
    if (row.name && row.name.trim() !== '' && effectiveQty > 0) {
      validCount++;
    }
    grandTotal += (effectiveQty * cPrice);
  });
  const prodEl = document.getElementById('editPurchaseTotalProducts');
  const qtyEl = document.getElementById('editPurchaseTotalQuantity');
  const tallyEl = document.getElementById('editPurchaseTotalTally');
  const grandEl = document.getElementById('editPurchaseGrandTotal');
  if (prodEl) prodEl.textContent = validCount;
  if (qtyEl) qtyEl.textContent = totalQty;
  if (tallyEl) tallyEl.textContent = totalTally.toLocaleString('en-IN');
  if (grandEl) grandEl.textContent = `₹${grandTotal.toLocaleString('en-IN')}`;
}

  async saveEditDistributorPurchase() {
  if (!this.editPurchaseRows || this.editPurchaseRows.length === 0) {
    alert('Please include at least one product row in the purchase bill.');
    return;
  }

  const items = [];
  for (const r of this.editPurchaseRows) {
    const productName = (r.name || '').trim();
    const rawQty = parseInt(r.qty);
    const emptyRaw = r.emptyQty !== undefined && r.emptyQty !== null ? String(r.emptyQty).trim() : '';
    const emptyQty = emptyRaw !== '' && !isNaN(Number(emptyRaw)) ? Number(emptyRaw) : null;
    const effectiveQty = this.getPurchaseRowEffectiveQty(r);
    const distributorPrice = (r.dPrice !== undefined && r.dPrice !== null) ? String(r.dPrice).trim() : '';
    const distNum = distributorPrice !== '' && /^-?\d+(\.\d+)?$/.test(distributorPrice) ? Number(distributorPrice) : 0;
    const cPrice = parseFloat(r.cPrice) || 0;
    if (!productName || isNaN(rawQty) || rawQty <= 0 || effectiveQty <= 0 || distNum < 0) {
      alert('Please fill out Product Name and Qty (>0) for all rows, without negative prices.');
      return;
    }
    items.push({
      productName,
      barcode: (r.barcode || '').trim(),
      quantity: effectiveQty,
      inputQty: rawQty,
      emptyQty,
      distributorPrice,
      ownerPrice: parseFloat(r.oPrice) || 0,
      customerPrice: cPrice,
      itemTotal: effectiveQty * cPrice
    });
  }

  const payload = {
    distributorId: this.editPurchaseDistributorId,
    purchaseDate: this.editPurchaseDate || new Date().toLocaleDateString('en-IN'),
    invoiceNumber: this.editPurchaseInvoiceNo || '',
    items
  };

  try {
    const response = await fetch(`${this.API_URL}/purchase-bills/${this.editingBillNumber}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (response.ok && result.success) {
      alert(`✅ Purchase Bill ${this.editingBillNumber} updated successfully!`);
      await Promise.all([
        this.loadDistributorsFromStorage(),
        this.loadDistributorProductsFromStorage(),
        this.loadPurchaseBillsFromStorage()
      ]);
      this.renderPage('admin-purchase-bills');
    } else {
      alert(result.error || 'Failed to save bill edits.');
    }
  } catch (err) {
    console.error('❌ Error updating bill:', err);
    alert('Network error while saving bill edits.');
  }
}

  async confirmDeletePurchaseBill(billNumber) {
  if (!confirm(`⚠️ Are you sure you want to DELETE Purchase Bill "${billNumber}"?\n\nThis will revert distributor stock and update purchase records.`)) {
    return;
  }

  try {
    const response = await fetch(`${this.API_URL}/purchase-bills/${billNumber}`, {
      method: 'DELETE'
    });

    const result = await response.json();

    if (response.ok && result.success) {
      alert(`✅ Purchase Bill ${billNumber} deleted successfully!`);
      await Promise.all([
        this.loadDistributorsFromStorage(),
        this.loadDistributorProductsFromStorage(),
        this.loadPurchaseBillsFromStorage()
      ]);
      this.renderPage('admin-purchase-bills');
    } else {
      alert(result.error || 'Failed to delete purchase bill.');
    }
  } catch (err) {
    console.error('❌ Error deleting bill:', err);
    alert('Network error while deleting purchase bill.');
  }
}

getBillCustomerTotal(bill) {
  return (bill?.items || []).reduce((s, it) => s + ((Number(it.quantity) || 0) * (Number(it.customerPrice) || 0)), 0);
}

formatDistributorPrice(val) {
  if (val === null || val === undefined) return '—';
  const s = String(val).trim();
  if (!s) return '—';
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^0\d/.test(s)) {
    return `₹${Number(s).toLocaleString('en-IN')}`;
  }
  return this.escapeHtml(s);
}

getOwnerProductsCatalog() {
  const seen = new Map();
  const distProds = this.distributorProducts || [];
  const findDistProd = (item) => {
    const dpId = (item.distributorProductId || '').trim();
    const bc = (item.barcode || '').trim().toLowerCase();
    const nm = (item.productName || '').trim().toLowerCase();
    if (dpId) {
      const byId = distProds.find(p => String(p.distributorProductId) === dpId);
      if (byId) return byId;
    }
    if (bc) {
      const byBc = distProds.find(p => (p.barcode || '').trim().toLowerCase() === bc);
      if (byBc) return byBc;
    }
    if (nm) {
      return distProds.find(p => (p.productName || '').trim().toLowerCase() === nm);
    }
    return null;
  };

  (this.purchaseBills || []).forEach(bill => {
    (bill.items || []).forEach(item => {
      if ((item.category || '').trim().toLowerCase() === 'display') return;
      const bc = (item.barcode || '').trim();
      const name = (item.productName || '').trim();
      if (!name && !bc) return;
      const dedupKey = bc ? `bc:${bc.toLowerCase()}` : `name:${name.toLowerCase()}`;
      const qty = Number(item.quantity) || 0;
      const matchedDist = findDistProd(item);

      if (seen.has(dedupKey)) {
        const existing = seen.get(dedupKey);
        if (!matchedDist) existing.stock += qty;
        return;
      }

      const itemId = matchedDist?.distributorProductId || item.distributorProductId || bc || name;
      const liveStock = matchedDist ? Number(matchedDist.currentStock ?? 0) : qty;
      const livePrice = Number(matchedDist?.customerPrice ?? item.customerPrice) || 0;

      seen.set(dedupKey, {
        type: 'owner',
        typeName: 'Owner Product',
        typeBadgeBg: '#ecfdf5',
        typeBadgeColor: '#059669',
        id: itemId,
        distributorProductId: matchedDist?.distributorProductId || item.distributorProductId || '',
        barcode: bc,
        name: name || 'Unnamed',
        category: item.category || 'Accessories',
        price: livePrice,
        stock: liveStock
      });
    });
  });

  return Array.from(seen.values());
}

// POS Billing System (Combined Products, Display Stock, Spare Parts, Owner Products)
renderPOSPage() {
  const search = (this.posSearch || '').toLowerCase().trim();
  const activeTab = this.posTabFilter || 'all';
  const ownerCatalog = this.getOwnerProductsCatalog();

  let catalog = [];

  if (activeTab === 'all' || activeTab === 'product') {
    (this.products || []).forEach(p => {
      const pId = p.productId || p.id || (p._id ? String(p._id) : '');
      catalog.push({
        type: 'product',
        typeName: 'Product',
        typeBadgeBg: '#dbeafe',
        typeBadgeColor: '#1d4ed8',
        id: pId,
        productId: p.productId || '',
        name: p.name || p.productName || 'Unnamed Product',
        barcode: p.barcode || p.sku || '',
        category: p.category || '',
        price: Number(p.price || p.customerPrice) || 0,
        stock: Number(p.quantity ?? p.stock) || 0
      });
    });
  }

  if (activeTab === 'all' || activeTab === 'display') {
    (this.displayStock || []).forEach(d => {
      const dId = d.stockItemId || d.id || (d._id ? String(d._id) : '');
      catalog.push({
        type: 'display',
        typeName: 'Display',
        typeBadgeBg: '#fef3c7',
        typeBadgeColor: '#d97706',
        id: dId,
        displayId: d.displayId || '',
        name: d.displayName || 'Unnamed Display',
        barcode: d.barcode || '',
        price: Number(d.customerPrice || d.price) || 0,
        stock: this._getInventoryLiveQty(d)
      });
    });
  }

  if (activeTab === 'all' || activeTab === 'spare') {
    (this.sparePartsStock || []).forEach(s => {
      const sId = s.partItemId || s.id || (s._id ? String(s._id) : '');
      catalog.push({
        type: 'spare',
        typeName: 'Spare Part',
        typeBadgeBg: '#f3e8ff',
        typeBadgeColor: '#7e22ce',
        id: sId,
        partId: s.partId || '',
        name: s.partName || 'Unnamed Spare',
        barcode: s.barcode || '',
        price: Number(s.customerPrice || s.price) || 0,
        stock: this._getInventoryLiveQty(s)
      });
    });
  }

  // Owner Products — from purchase bills (Accessories/Other category items)
  if (activeTab === 'all' || activeTab === 'owner') {
    catalog.push(...ownerCatalog);
    // Also include products from the main products list (admin-added products)
    (this.products || []).forEach(p => {
      const pId = p.productId || p.id || (p._id ? String(p._id) : '');
      const bc = (p.barcode || p.sku || '').trim().toLowerCase();
      const nm = (p.name || p.productName || '').trim().toLowerCase();
      // Avoid duplicates already in ownerCatalog
      const alreadyInCatalog = catalog.some(c =>
        (bc && c.barcode && c.barcode.trim().toLowerCase() === bc) ||
        (nm && c.name && c.name.trim().toLowerCase() === nm)
      );
      if (!alreadyInCatalog && (p.name || p.productName)) {
        catalog.push({
          type: 'owner',
          typeName: 'Owner Product',
          typeBadgeBg: '#ecfdf5',
          typeBadgeColor: '#059669',
          id: pId,
          productId: pId,
          barcode: p.barcode || p.sku || '',
          name: p.name || p.productName || 'Unnamed',
          category: p.category || 'Accessories',
          price: Number(p.price || p.customerPrice) || 0,
          stock: Number(p.quantity ?? p.stock) || 0
        });
      }
    });
  }

  if (search) {
    catalog = catalog.filter(item => {
      const nameMatch = (item.name || '').toLowerCase().includes(search);
      const barcodeMatch = (item.barcode || '').toLowerCase().includes(search);
      const displayIdMatch = (item.displayId || '').toLowerCase().includes(search);
      const partIdMatch = (item.partId || '').toLowerCase().includes(search);
      const productIdMatch = (item.productId || '').toLowerCase().includes(search);
      const categoryMatch = (item.category || '').toLowerCase().includes(search);
      const typeMatch = (item.typeName || '').toLowerCase().includes(search);
      const idMatch = String(item.id || '').toLowerCase().includes(search);
      return nameMatch || barcodeMatch || displayIdMatch || partIdMatch || productIdMatch || categoryMatch || typeMatch || idMatch;
    });

    catalog.sort((a, b) => {
      const getRank = (item) => {
        const bc = (item.barcode || '').toLowerCase().trim();
        const dispId = (item.displayId || '').toLowerCase().trim();
        const partId = (item.partId || '').toLowerCase().trim();
        const prodId = (item.productId || '').toLowerCase().trim();
        const itemID = String(item.id || '').toLowerCase().trim();

        // Rank 0: Exact match on barcode or item ID
        if (bc === search || dispId === search || partId === search || prodId === search || itemID === search) return 0;

        // Rank 1: Barcode / ID starts with search string
        if (bc.startsWith(search) || dispId.startsWith(search) || partId.startsWith(search) || prodId.startsWith(search)) return 1;

        // Rank 2: Name exact match
        if ((item.name || '').toLowerCase().trim() === search) return 2;

        // Rank 3: Name starts with search string
        if ((item.name || '').toLowerCase().trim().startsWith(search)) return 3;

        // Rank 4: Other partial matches
        return 4;
      };

      return getRank(a) - getRank(b);
    });
  }

  let subtotal = 0;
  (this.posCart || []).forEach(ci => {
    subtotal += (ci.price * ci.qty);
  });
  const discount = Number(this.posDiscount) || 0;
  const grandTotal = Math.max(0, subtotal - discount);

  return `
      <div style="min-height: 100vh; background-color: #f8fafc; color: #0f172a; padding-top: 96px; padding-bottom: 80px;">
        <div class="container" style="max-width: 1500px; margin: 0 auto; padding: 0 20px;">
          
          <!-- Header -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
            <div>
              <h1 style="font-size: 32px; font-weight: 800; color: #0f172a; margin-bottom: 4px; display: flex; align-items: center; gap: 12px;">
                🛒 Unified POS Billing Center
              </h1>
              <p style="color: #64748b; font-size: 14px;">Instant Point of Sale billing across Products, Display Stock & Spare Parts with automatic inventory sync</p>
            </div>
            <div style="display: flex; gap: 12px;">
              <button data-page="admin" class="btn" style="background: #ffffff; color: #475569; border: 1px solid #cbd5e1; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer;">
                ← Dashboard
              </button>
              <button data-action="clear-pos-cart" class="btn" style="background: #fee2e2; color: #dc2626; border: 1px solid #fca5a5; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer;">
                🗑️ Clear Cart
              </button>
            </div>
          </div>

          <!-- POS Grid Layout (Catalog on Left 60%, Cart on Right 40%) -->
          <div style="display: grid; grid-template-columns: 1fr 440px; gap: 24px;">
            
            <!-- Left Side: Product / Spare / Display Search & Selection -->
            <div>
              <!-- Search & Category Tabs -->
              <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; box-shadow: 0 4px 16px rgba(0,0,0,0.03); margin-bottom: 20px;">
                <div style="display: flex; gap: 12px; margin-bottom: 16px; flex-wrap: wrap;">
                  <div style="flex: 1; min-width: 250px;">
                    <input type="search" id="posSearchInput" name="pos_product_search" placeholder="🔍 Scan barcode or search Product, Display, Spare name..."
                      value="${this.escapeHtml(this.posSearch || '')}"
                      autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                      oninput="app.posSearch = this.value; app.renderPage('admin-pos');"
                      onkeydown="if(event.key === 'Enter'){ event.preventDefault(); app.handlePOSBarcodeScan(this.value); }"
                      style="width: 100%; padding: 12px 16px; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; font-size: 15px; color: #0f172a; outline: none;"
                      autofocus>
                  </div>
                  <button type="button" onclick="app.openMobileCameraBarcodeScanner('pos')"
                    style="padding: 12px 20px; background: linear-gradient(135deg, #4f46e5, #2563eb); color: white; border: none; border-radius: 8px; font-weight: 700; font-size: 14px; cursor: pointer; display: flex; align-items: center; gap: 8px; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.3); white-space: nowrap;">
                    📷 Camera Scan
                  </button>
                </div>
                
                <!-- Category Filter Pills -->
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  <button onclick="app.posTabFilter='all'; app.renderPage('admin-pos')"
                    style="padding: 8px 16px; border-radius: 9999px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: all 0.2s; ${activeTab === 'all' ? 'background:#0f172a; color:#ffffff;' : 'background:#f1f5f9; color:#475569;'}">
                    🌐 All Items (${(this.products || []).length + (this.displayStock || []).length + (this.sparePartsStock || []).length + ownerCatalog.length})
                  </button>
                  <button onclick="app.posTabFilter='product'; app.renderPage('admin-pos')"
                    style="padding: 8px 16px; border-radius: 9999px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: all 0.2s; ${activeTab === 'product' ? 'background:#2563eb; color:#ffffff;' : 'background:#dbeafe; color:#1d4ed8;'}">
                    📱 Products (${(this.products || []).length})
                  </button>
                  <button onclick="app.posTabFilter='display'; app.renderPage('admin-pos')"
                    style="padding: 8px 16px; border-radius: 9999px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: all 0.2s; ${activeTab === 'display' ? 'background:#d97706; color:#ffffff;' : 'background:#fef3c7; color:#b45309;'}">
                    🖥️ Display Stock (${(this.displayStock || []).length})
                  </button>
                  <button onclick="app.posTabFilter='spare'; app.renderPage('admin-pos')"
                    style="padding: 8px 16px; border-radius: 9999px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: all 0.2s; ${activeTab === 'spare' ? 'background:#7e22ce; color:#ffffff;' : 'background:#f3e8ff; color:#6b21a8;'}">
                    🔧 Spare Parts (${(this.sparePartsStock || []).length})
                  </button>
                  <button onclick="app.posTabFilter='owner'; app.renderPage('admin-pos')"
                    style="padding: 8px 16px; border-radius: 9999px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: all 0.2s; ${activeTab === 'owner' ? 'background:#059669; color:#ffffff;' : 'background:#ecfdf5; color:#065f46;'}">
                    📦 Owner Products (${ownerCatalog.length})
                  </button>
                </div>
              </div>

              <!-- Item Grid -->
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; max-height: calc(100vh - 280px); overflow-y: auto; padding-right: 4px;">
                ${catalog.length === 0 ? `
                  <div style="grid-column: 1 / -1; background: #ffffff; border: 2px dashed #cbd5e1; border-radius: 12px; padding: 48px; text-align: center; color: #64748b;">
                    <div style="font-size: 40px; margin-bottom: 12px;">🔍</div>
                    <div style="font-size: 16px; font-weight: 700; color: #334155;">No items found matching search</div>
                    <p style="font-size: 13px; margin-top: 4px;">Try searching by barcode, product name, or select a different category filter.</p>
                  </div>
                ` : catalog.map(item => {
    const stockColor = item.stock === 0 ? '#ef4444' : item.stock <= 3 ? '#f59e0b' : '#10b981';
    const stockText = item.stock === 0 ? 'Out of Stock' : `${item.stock} in stock`;
    return `
                    <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; box-shadow: 0 4px 12px rgba(0,0,0,0.03); transition: transform 0.2s, box-shadow 0.2s;"
                      onmouseover="this.style.transform='translateY(-2px)'; this.style.boxShadow='0 8px 20px rgba(0,0,0,0.08)';"
                      onmouseout="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 12px rgba(0,0,0,0.03)';">
                      
                      <div>
                        <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin-bottom: 8px;">
                          <span style="background: ${item.typeBadgeBg}; color: ${item.typeBadgeColor}; font-size: 11px; font-weight: 800; padding: 3px 8px; border-radius: 6px; text-transform: uppercase;">
                            ${item.typeName}
                          </span>
                          <span style="color: ${stockColor}; font-size: 11px; font-weight: 700; background: ${stockColor}15; padding: 3px 8px; border-radius: 6px;">
                            ${stockText}
                          </span>
                        </div>

                        <div style="font-size: 15px; font-weight: 700; color: #0f172a; line-height: 1.3; margin-bottom: 4px;">
                          ${this.escapeHtml(item.name)}
                        </div>

                        <div style="font-size: 11px; font-weight: 700; color: #1e40af; background: #eff6ff; border: 1px solid #bfdbfe; padding: 4px 8px; border-radius: 6px; margin-bottom: 10px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                          ${item.barcode ? `<span>🏷️ BC: <strong>${this.escapeHtml(item.barcode)}</strong></span>` : ''}
                          ${item.displayId ? `<span>🆔 ID: <strong>${this.escapeHtml(item.displayId)}</strong></span>` : ''}
                          ${item.partId ? `<span>🆔 Part ID: <strong>${this.escapeHtml(item.partId)}</strong></span>` : ''}
                          ${item.productId ? `<span>🆔 Prod ID: <strong>${this.escapeHtml(item.productId)}</strong></span>` : ''}
                          ${!item.barcode && !item.displayId && !item.partId && !item.productId ? `<span>🆔 ${this.escapeHtml(String(item.id))}</span>` : ''}
                        </div>
                      </div>

                      <div style="border-top: 1px solid #f1f5f9; padding-top: 12px; display: flex; justify-content: space-between; align-items: center;">
                        <div style="font-size: 18px; font-weight: 800; color: #059669;">
                          ₹${item.price.toLocaleString('en-IN')}
                        </div>
                        <button data-action="add-to-pos-cart" data-type="${item.type}" data-id="${this.escapeHtml(String(item.id))}"
                          ${item.stock <= 0 ? 'disabled' : ''}
                          style="background: ${item.stock > 0 ? '#2563eb' : '#cbd5e1'}; color: #ffffff; border: none; padding: 8px 14px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: ${item.stock > 0 ? 'pointer' : 'not-allowed'}; display: flex; align-items: center; gap: 6px;">
                          🛒 Add
                        </button>
                      </div>
                    </div>
                  `;
  }).join('')}
              </div>
            </div>

            <!-- Right Side: Live Bill / Cart Panel -->
            <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 14px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,0.06); display: flex; flex-direction: column; justify-content: space-between; height: calc(100vh - 140px); position: sticky; top: 96px;">
              
              <div>
                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #f1f5f9; padding-bottom: 14px; margin-bottom: 16px;">
                  <h2 style="font-size: 18px; font-weight: 800; color: #0f172a; margin: 0; display: flex; align-items: center; gap: 8px;">
                    📄 Live Bill Cart
                  </h2>
                  <span style="background: #eff6ff; color: #2563eb; font-weight: 800; font-size: 13px; padding: 4px 10px; border-radius: 9999px;">
                    ${(this.posCart || []).length} Items
                  </span>
                </div>

                <!-- Customer Info -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0;">
                  <div>
                    <label style="font-size: 11px; font-weight: 700; color: #475569; display: block; margin-bottom: 4px; text-transform: uppercase;">Customer Name</label>
                    <input type="text" id="posCustomerName" placeholder="Walk-in Customer" value="${this.escapeHtml(this.posCustomerName || '')}"
                      oninput="app.posCustomerName = this.value"
                      style="width: 100%; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; color: #0f172a;">
                  </div>
                  <div>
                    <label style="font-size: 11px; font-weight: 700; color: #475569; display: block; margin-bottom: 4px; text-transform: uppercase;">Phone Number</label>
                    <input type="text" id="posCustomerPhone" placeholder="Mobile No." value="${this.escapeHtml(this.posCustomerPhone || '')}"
                      oninput="app.posCustomerPhone = this.value"
                      style="width: 100%; padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; color: #0f172a;">
                  </div>
                </div>

                <!-- Cart Items List Table -->
                <div style="max-height: calc(100vh - 460px); overflow-y: auto; margin-bottom: 16px; border: 1px solid #e2e8f0; border-radius: 8px;">
                  ${(this.posCart || []).length === 0 ? `
                    <div style="padding: 32px 16px; text-align: center; color: #94a3b8;">
                      <div style="font-size: 32px; margin-bottom: 8px;">🛒</div>
                      <div style="font-size: 14px; font-weight: 600; color: #64748b;">POS Cart is Empty</div>
                      <p style="font-size: 12px; margin-top: 2px;">Click "+ Add" on items to create bill</p>
                    </div>
                  ` : `
                    <table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left;">
                      <thead>
                        <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 700; font-size: 11px; text-transform: uppercase;">
                          <th style="padding: 8px 10px;">Item</th>
                          <th style="padding: 8px 10px; text-align: center;">Price</th>
                          <th style="padding: 8px 10px; text-align: center;">Qty</th>
                          <th style="padding: 8px 10px; text-align: right;">Total</th>
                          <th style="padding: 8px 6px; text-align: center;"></th>
                        </tr>
                      </thead>
                      <tbody>
                        ${(this.posCart || []).map((ci, idx) => `
                          <tr style="border-bottom: 1px solid #f1f5f9;">
                            <td style="padding: 8px 10px; font-weight: 600; color: #0f172a; font-size: 12px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                              ${this.escapeHtml(ci.name)}
                              <div style="font-size: 10px; color: #64748b; font-weight: normal;">${ci.typeName}</div>
                            </td>
                            <td style="padding: 8px 6px; text-align: center;">
                              <input type="number" value="${ci.price}" min="0" onchange="app.setPOSCartPrice(${idx}, this.value)"
                                style="width: 54px; padding: 4px; border: 1px solid #cbd5e1; border-radius: 4px; font-size: 12px; text-align: center; color: #0f172a; font-weight: 600;">
                            </td>
                            <td style="padding: 8px 6px; text-align: center;">
                              <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                                <button data-action="update-pos-cart-qty" data-index="${idx}" data-delta="-1"
                                  style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; width: 22px; height: 22px; cursor: pointer; font-weight: 800; font-size: 12px; display: flex; align-items: center; justify-content: center;">-</button>
                                <span style="font-weight: 700; min-width: 18px; text-align: center;">${ci.qty}</span>
                                <button data-action="update-pos-cart-qty" data-index="${idx}" data-delta="1"
                                  style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; width: 22px; height: 22px; cursor: pointer; font-weight: 800; font-size: 12px; display: flex; align-items: center; justify-content: center;">+</button>
                              </div>
                            </td>
                            <td style="padding: 8px 10px; text-align: right; font-weight: 700; color: #059669;">
                              ₹${(ci.price * ci.qty).toLocaleString('en-IN')}
                            </td>
                            <td style="padding: 8px 6px; text-align: center;">
                              <button data-action="remove-from-pos-cart" data-index="${idx}"
                                style="background: transparent; border: none; color: #ef4444; cursor: pointer; font-size: 14px;">✕</button>
                            </td>
                          </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  `}
                </div>
              </div>

              <!-- Payment & Checkout Summary -->
              <div style="border-top: 2px solid #f1f5f9; padding-top: 14px;">
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px;">
                  <div>
                    <label style="font-size: 11px; font-weight: 700; color: #475569; display: block; margin-bottom: 4px; text-transform: uppercase;">Payment Mode</label>
                    <select id="posPaymentMethod" onchange="app.posPaymentMethod = this.value"
                      style="width: 100%; padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; background: #ffffff; color: #0f172a; font-weight: 600;">
                      <option value="Cash" ${this.posPaymentMethod === 'Cash' ? 'selected' : ''}>💵 Cash</option>
                      <option value="UPI" ${this.posPaymentMethod === 'UPI' ? 'selected' : ''}>📱 UPI / GPay / PhonePe</option>
                      <option value="Card" ${this.posPaymentMethod === 'Card' ? 'selected' : ''}>💳 Card</option>
                      <option value="NetBanking" ${this.posPaymentMethod === 'NetBanking' ? 'selected' : ''}>🏦 Net Banking</option>
                    </select>
                  </div>
                  <div>
                    <label style="font-size: 11px; font-weight: 700; color: #475569; display: block; margin-bottom: 4px; text-transform: uppercase;">Discount (₹)</label>
                    <input type="number" id="posDiscountInput" min="0" placeholder="0" value="${this.posDiscount || ''}"
                      oninput="app.posDiscount = parseFloat(this.value) || 0; app.renderPage('admin-pos')"
                      style="width: 100%; padding: 7px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; color: #0f172a; font-weight: 600;">
                  </div>
                </div>

                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
                  <div style="display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 4px;">
                    <span>Subtotal:</span>
                    <strong style="color: #0f172a;">₹${subtotal.toLocaleString('en-IN')}</strong>
                  </div>
                  ${discount > 0 ? `
                    <div style="display: flex; justify-content: space-between; font-size: 13px; color: #dc2626; margin-bottom: 4px;">
                      <span>Discount:</span>
                      <strong>- ₹${discount.toLocaleString('en-IN')}</strong>
                    </div>
                  ` : ''}
                  <div style="display: flex; justify-content: space-between; font-size: 18px; font-weight: 800; color: #059669; border-top: 1px dashed #cbd5e1; padding-top: 6px; margin-top: 6px;">
                    <span>Grand Total:</span>
                    <span>₹${grandTotal.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                <button data-action="submit-pos-checkout"
                  ${(this.posCart || []).length === 0 ? 'disabled' : ''}
                  style="width: 100%; background: ${(this.posCart || []).length > 0 ? 'linear-gradient(to right, #059669, #047857)' : '#cbd5e1'}; color: white; border: none; padding: 14px; border-radius: 10px; font-size: 16px; font-weight: 800; cursor: ${(this.posCart || []).length > 0 ? 'pointer' : 'not-allowed'}; box-shadow: 0 4px 14px rgba(5, 150, 105, 0.3); display: flex; align-items: center; justify-content: center; gap: 8px;">
                  🚀 Complete Sale & Print Bill
                </button>
              </div>
            </div>

          </div>
        </div>
      </div>
    `;
}

billItemInPOS(type, id) {
  this.addToPOSCart(type, id);
  this.renderPage('admin-pos');
}

handlePOSBarcodeScan(code) {
  const term = (code || '').trim().toLowerCase();
  if (!term) return;

  let matched = null;

  // 1. Check exact barcode or ID match in Display Stock
  const dispMatch = (this.displayStock || []).find(d =>
    (d.barcode && String(d.barcode).trim().toLowerCase() === term) ||
    (d.displayId && String(d.displayId).trim().toLowerCase() === term) ||
    (d.stockItemId && String(d.stockItemId).trim().toLowerCase() === term)
  );
  if (dispMatch) matched = { type: 'display', id: dispMatch.stockItemId || dispMatch.id || (dispMatch._id ? String(dispMatch._id) : '') };

  // 2. Check exact barcode or ID match in Spare Parts
  if (!matched) {
    const spareMatch = (this.sparePartsStock || []).find(s =>
      (s.barcode && String(s.barcode).trim().toLowerCase() === term) ||
      (s.partId && String(s.partId).trim().toLowerCase() === term) ||
      (s.partItemId && String(s.partItemId).trim().toLowerCase() === term)
    );
    if (spareMatch) matched = { type: 'spare', id: spareMatch.partItemId || spareMatch.id || (spareMatch._id ? String(spareMatch._id) : '') };
  }

  // 3. Check exact barcode or ID match in Products
  if (!matched) {
    const prodMatch = (this.products || []).find(p =>
      (p.barcode && String(p.barcode).trim().toLowerCase() === term) ||
      (p.productId && String(p.productId).trim().toLowerCase() === term) ||
      (p.sku && String(p.sku).trim().toLowerCase() === term) ||
      (p.id && String(p.id).trim().toLowerCase() === term)
    );
    if (prodMatch) matched = { type: 'product', id: prodMatch.productId || prodMatch.id || (prodMatch._id ? String(prodMatch._id) : '') };
  }

  // 3b. Check exact barcode or ID match in Owner Products
  const ownerCatalog = this.getOwnerProductsCatalog();
  if (!matched) {
    const ownerMatch = ownerCatalog.find(o =>
      (o.barcode && String(o.barcode).trim().toLowerCase() === term) ||
      (o.distributorProductId && String(o.distributorProductId).trim().toLowerCase() === term) ||
      (o.id && String(o.id).trim().toLowerCase() === term)
    );
    if (ownerMatch) matched = { type: 'owner', id: ownerMatch.id };
  }

  // 4. Substring barcode match fallback
  if (!matched) {
    const dispSub = (this.displayStock || []).find(d =>
      (d.barcode && String(d.barcode).toLowerCase().includes(term)) ||
      (d.displayId && String(d.displayId).toLowerCase().includes(term)) ||
      (d.displayName && String(d.displayName).toLowerCase().includes(term))
    );
    if (dispSub) matched = { type: 'display', id: dispSub.stockItemId || dispSub.id || (dispSub._id ? String(dispSub._id) : '') };
  }
  if (!matched) {
    const spareSub = (this.sparePartsStock || []).find(s =>
      (s.barcode && String(s.barcode).toLowerCase().includes(term)) ||
      (s.partId && String(s.partId).toLowerCase().includes(term)) ||
      (s.partName && String(s.partName).toLowerCase().includes(term))
    );
    if (spareSub) matched = { type: 'spare', id: spareSub.partItemId || spareSub.id || (spareSub._id ? String(spareSub._id) : '') };
  }
  if (!matched) {
    const prodSub = (this.products || []).find(p =>
      (p.barcode && String(p.barcode).toLowerCase().includes(term)) ||
      (p.productId && String(p.productId).toLowerCase().includes(term)) ||
      (p.name && String(p.name).toLowerCase().includes(term))
    );
    if (prodSub) matched = { type: 'product', id: prodSub.productId || prodSub.id || (prodSub._id ? String(prodSub._id) : '') };
  }
  if (!matched) {
    const ownerSub = ownerCatalog.find(o =>
      (o.barcode && String(o.barcode).toLowerCase().includes(term)) ||
      (o.name && String(o.name).toLowerCase().includes(term))
    );
    if (ownerSub) matched = { type: 'owner', id: ownerSub.id };
  }

  if (matched) {
    this.addToPOSCart(matched.type, matched.id);
    this.posSearch = '';
    setTimeout(() => {
      const input = document.getElementById('posSearchInput');
      if (input) {
        input.value = '';
        input.focus();
      }
    }, 100);
  } else {
    alert(`❌ No item found matching barcode "${code}"`);
  }
}

addToPOSCart(type, id) {
  if (!this.posCart) this.posCart = [];

  let item = null;
  if (type === 'product') {
    const p = (this.products || []).find(x => x.productId === id || x.id === id || (x._id && String(x._id) === String(id)));
    if (p) {
      const pId = p.productId || p.id || (p._id ? String(p._id) : '');
      item = {
        type: 'product',
        typeName: 'Product',
        id: pId,
        name: p.name || p.productName || 'Unnamed Product',
        barcode: p.barcode || p.sku || pId,
        price: Number(p.price || p.customerPrice) || 0,
        stock: Number(p.quantity ?? p.stock) || 0
      };
    }
  } else if (type === 'display') {
    const d = (this.displayStock || []).find(x => x.stockItemId === id || x.id === id || (x._id && String(x._id) === String(id)));
    if (d) {
      const dId = d.stockItemId || d.id || (d._id ? String(d._id) : '');
      item = {
        type: 'display',
        typeName: 'Display',
        id: dId,
        name: d.displayName || 'Unnamed Display',
        barcode: d.barcode || d.displayId || dId,
        price: Number(d.customerPrice || d.price) || 0,
        stock: Number(d.stock) || 0
      };
    }
  } else if (type === 'spare') {
    const s = (this.sparePartsStock || []).find(x => x.partItemId === id || x.id === id || (x._id && String(x._id) === String(id)));
    if (s) {
      const sId = s.partItemId || s.id || (s._id ? String(s._id) : '');
      item = {
        type: 'spare',
        typeName: 'Spare Part',
        id: sId,
        name: s.partName || 'Unnamed Spare',
        barcode: s.barcode || s.partId || sId,
        price: Number(s.customerPrice || s.price) || 0,
        stock: Number(s.stock) || 0
      };
    }
  } else if (type === 'owner') {
    const ownerCatalog = this.getOwnerProductsCatalog();
    const targetId = String(id || '');
    const o = ownerCatalog.find(x =>
      String(x.id) === targetId ||
      (x.distributorProductId && String(x.distributorProductId) === targetId) ||
      (x.barcode && String(x.barcode) === targetId) ||
      x.name === targetId
    );
    if (o) {
      item = {
        type: 'owner',
        typeName: 'Owner Product',
        id: o.id,
        name: o.name,
        barcode: o.barcode || o.id,
        price: Number(o.price) || 0,
        stock: Number(o.stock) || 0
      };
    }
  }

  if (!item) return;

  const existingIdx = this.posCart.findIndex(ci => ci.type === item.type && String(ci.id) === String(item.id));
  if (existingIdx !== -1) {
    if (this.posCart[existingIdx].qty < item.stock) {
      this.posCart[existingIdx].qty += 1;
    } else {
      alert(`Cannot add more. Only ${item.stock} units in stock.`);
    }
  } else {
    if (item.stock > 0) {
      this.posCart.push({ ...item, qty: 1 });
    } else {
      alert('Item is out of stock.');
    }
  }
  this.renderPage('admin-pos');
}

updatePOSCartQty(index, delta) {
  if (!this.posCart || !this.posCart[index]) return;
  const item = this.posCart[index];
  const newQty = item.qty + delta;
  if (newQty <= 0) {
    this.removeFromPOSCart(index);
  } else if (newQty > item.stock) {
    alert(`Only ${item.stock} units available in stock.`);
  } else {
    item.qty = newQty;
    this.renderPage('admin-pos');
  }
}

setPOSCartPrice(index, price) {
  if (!this.posCart || !this.posCart[index]) return;
  this.posCart[index].price = Math.max(0, parseFloat(price) || 0);
  this.renderPage('admin-pos');
}

removeFromPOSCart(index) {
  if (!this.posCart) return;
  this.posCart.splice(index, 1);
  this.renderPage('admin-pos');
}

clearPOSCart() {
  this.posCart = [];
  this.posDiscount = 0;
  this.renderPage('admin-pos');
}

  async submitPOSCheckout() {
  if (!this.posCart || this.posCart.length === 0) {
    alert('Cart is empty. Please add items to checkout.');
    return;
  }

  let subtotal = 0;
  const items = this.posCart.map(ci => {
    const itemTotal = ci.price * ci.qty;
    subtotal += itemTotal;
    return {
      type: ci.type,
      itemId: ci.id,
      name: ci.name,
      barcode: ci.barcode,
      price: ci.price,
      quantity: ci.qty,
      itemTotal
    };
  });

  const discount = Number(this.posDiscount) || 0;
  const totalAmount = Math.max(0, subtotal - discount);

  const payload = {
    customerName: (this.posCustomerName || 'Walk-in Customer').trim(),
    customerPhone: (this.posCustomerPhone || 'N/A').trim(),
    paymentMethod: this.posPaymentMethod || 'Cash',
    items,
    subtotal,
    discount,
    totalAmount
  };

  try {
    const response = await fetch(`${this.API_URL}/pos/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    let result;
    try {
      result = await response.json();
    } catch (parseErr) {
      throw new Error(`Server returned non-JSON response (status ${response.status})`);
    }

    if (response.ok && result.success) {
      this.posReceipt = result.sale;

      await Promise.all([
        this.loadProductsFromStorage ? this.loadProductsFromStorage() : Promise.resolve(),
        this.loadDisplayStockFromStorage ? this.loadDisplayStockFromStorage() : Promise.resolve(),
        this.loadSparePartsFromStorage ? this.loadSparePartsFromStorage() : Promise.resolve(),
        this.loadDistributorProductsFromStorage ? this.loadDistributorProductsFromStorage() : Promise.resolve(),
        this.loadSalesRecordsFromStorage ? this.loadSalesRecordsFromStorage() : Promise.resolve()
      ]);

      this.clearPOSCart();
      this.showPOSReceiptModal();
    } else {
      alert(result.error || `Failed to complete POS checkout (HTTP ${response.status}).`);
    }
  } catch (err) {
    console.error('❌ POS Checkout Error:', err);
    const isOffline = !navigator.onLine;
    const msg = isOffline
      ? 'No internet connection. Please check your network and try again.'
      : `POS checkout failed: ${err.message || 'Unknown error. Check the server console.'}`;
    alert(msg);
  }
}

showPOSReceiptModal() {
  const r = this.posReceipt;
  if (!r) return;

  const existing = document.getElementById('posReceiptModal');
  if (existing) existing.remove();

  const modalHTML = `
      <div id="posReceiptModal" style="position:fixed; inset:0; background:rgba(0,0,0,0.65); z-index:9999; display:flex; align-items:center; justify-content:center; padding:16px;">
        <div style="background:#ffffff; border-radius:14px; padding:32px; width:100%; max-width:550px; box-shadow:0 20px 60px rgba(0,0,0,0.4); max-height: 90vh; overflow-y: auto;">
          
          <div id="printablePOSReceipt" style="font-family: Arial, sans-serif; color: #0f172a;">
            <div style="text-align: center; border-bottom: 2px dashed #cbd5e1; padding-bottom: 16px; margin-bottom: 16px;">
              <h2 style="font-size: 22px; font-weight: 800; color: #dc2626; margin: 0;">MANJULA MOBILE WORLD</h2>
              <div style="font-size: 12px; color: #475569; margin-top: 2px;">Mobile Repairing, Spares & Accessories</div>
              <div style="font-size: 11px; color: #64748b; margin-top: 2px;">📞 +91 82484 54841 | Ramapuram</div>
              <div style="margin-top: 8px; font-size: 13px; font-weight: 700; background: #f1f5f9; padding: 4px 10px; border-radius: 4px; display: inline-block;">
                SALE RECEIPT: ${r.receiptNo || r.saleId}
              </div>
            </div>

            <div style="font-size: 12px; color: #334155; margin-bottom: 14px; display: flex; justify-content: space-between;">
              <div>
                <div>Customer: <strong>${this.escapeHtml(r.customerName || 'Walk-in')}</strong></div>
                <div>Phone: <strong>${this.escapeHtml(r.customerPhone || 'N/A')}</strong></div>
              </div>
              <div style="text-align: right;">
                <div>Date: <strong>${r.saleDate}</strong></div>
                <div>Mode: <strong>${r.paymentMethod}</strong></div>
              </div>
            </div>

            <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px;">
              <thead>
                <tr style="border-bottom: 1.5px solid #0f172a; text-align: left;">
                  <th style="padding: 6px 0;">Item</th>
                  <th style="padding: 6px 0; text-align: center;">Qty</th>
                  <th style="padding: 6px 0; text-align: right;">Rate</th>
                  <th style="padding: 6px 0; text-align: right;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${r.items.map(it => `
                  <tr style="border-bottom: 1px solid #f1f5f9;">
                    <td style="padding: 6px 0; font-weight: 600;">${this.escapeHtml(it.name)}</td>
                    <td style="padding: 6px 0; text-align: center;">${it.quantity}</td>
                    <td style="padding: 6px 0; text-align: right;">₹${(it.price || 0).toLocaleString('en-IN')}</td>
                    <td style="padding: 6px 0; text-align: right; font-weight: 700;">₹${(it.itemTotal || 0).toLocaleString('en-IN')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div style="border-top: 1.5px dashed #0f172a; padding-top: 10px; font-size: 13px;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                <span>Subtotal:</span>
                <strong>₹${(r.subtotal || r.totalAmount).toLocaleString('en-IN')}</strong>
              </div>
              ${r.discount > 0 ? `
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #dc2626;">
                  <span>Discount:</span>
                  <strong>- ₹${r.discount.toLocaleString('en-IN')}</strong>
                </div>
              ` : ''}
              <div style="display: flex; justify-content: space-between; font-size: 18px; font-weight: 800; color: #059669; border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 4px;">
                <span>Net Total:</span>
                <span>₹${(r.totalAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div style="text-align: center; margin-top: 20px; font-size: 11px; color: #64748b; border-top: 1px dashed #cbd5e1; padding-top: 12px;">
              Thank you for shopping at Manjula Mobile World! Visit Again!
            </div>
          </div>

          <div style="display: flex; gap: 12px; margin-top: 24px;">
            <button data-action="print-pos-receipt" style="flex: 1; background: #2563eb; color: white; border: none; padding: 12px; border-radius: 8px; font-size: 14px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
              🖨️ Print Receipt
            </button>
            <button data-action="close-pos-receipt-modal" style="flex: 1; background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; padding: 12px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer;">
              Done / Close
            </button>
          </div>
        </div>
      </div>
    `;
  document.body.insertAdjacentHTML('beforeend', modalHTML);
}

printPOSReceipt() {
  const el = document.getElementById('printablePOSReceipt');
  if (!el) return;
  const win = window.open('', '', 'width=450,height=650');
  win.document.write(`
      <html>
        <head>
          <title>POS Receipt</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 16px; margin: 0; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 4px 0; }
          </style>
        </head>
        <body>
          ${el.innerHTML}
        </body>
      </html>
    `);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 300);
}

// Print Bill
printPurchaseBill() {
  const el = document.getElementById('printablePurchaseBill');
  if (!el) {
    window.print();
    return;
  }
  const win = window.open('', '', 'width=900,height=700');
  win.document.write(`
      <html>
        <head>
          <title>Purchase Bill - ${this.viewingBillNumber}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; background: #fff; color: #000; }
            table { width: 100%; border-collapse: collapse; }
            th, td { padding: 8px; border-bottom: 1px solid #ccc; text-align: left; }
            th { background: #f1f5f9; }
          </style>
        </head>
        <body>
          ${el.innerHTML}
        </body>
      </html>
    `);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}

// Download Bill PDF
downloadPurchaseBillPdf() {
  if (typeof window.jspdf !== 'undefined' || typeof jsPDF !== 'undefined') {
    const { jsPDF } = window.jspdf || window;
    const bill = this.purchaseBills.find(b => String(b.billNumber) === String(this.viewingBillNumber));
    if (!bill) return;

    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.setTextColor(220, 38, 38);
    doc.text("MANJULA MOBILE WORLD", 14, 20);
    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text("Mobile Repairing, Spares & Accessories Store", 14, 26);

    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text(`PURCHASE BILL: ${bill.billNumber}`, 140, 20);
    doc.setFontSize(10);
    doc.text(`Date: ${bill.purchaseDate}`, 140, 26);

    doc.setLineWidth(0.5);
    doc.line(14, 32, 196, 32);

    doc.setFontSize(11);
    doc.text(`Distributor: ${bill.distributorName}`, 14, 40);
    doc.text(`Mobile: ${bill.distributorMobile}`, 14, 46);

    let y = 58;
    doc.setFontSize(10);
    doc.setFillColor(240, 240, 240);
    doc.rect(14, y - 6, 182, 8, 'F');
    doc.text("#", 14, y);
    doc.text("Product Name", 22, y);
    doc.text("Barcode", 74, y);
    doc.text("Qty", 108, y);
    doc.text("Empty", 122, y);
    doc.text("Tally", 138, y);
    doc.text("Price", 154, y);
    doc.text("Total", 176, y);

    y += 8;
    let pdfGrandTotal = 0;
    bill.items.forEach((item, idx) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      const cPrice = Number(item.customerPrice) || 0;
      const tallyQty = Number(item.quantity) || 0;
      const rawQty = Number(item.inputQty) > 0 ? Number(item.inputQty) : tallyQty;
      const emptyDisplay = item.emptyQty !== null && item.emptyQty !== undefined && Number(item.emptyQty) > 0 ? String(item.emptyQty) : '-';
      const lineTotal = tallyQty * cPrice;
      pdfGrandTotal += lineTotal;
      const dRaw = item.distributorPrice !== undefined && item.distributorPrice !== null ? String(item.distributorPrice).trim() : '';
      const dDisplay = !dRaw ? '-' : (/^-?\d+(\.\d+)?$/.test(dRaw) && !/^0\d/.test(dRaw) ? `Rs.${dRaw}` : dRaw);
      doc.text(String(idx + 1), 14, y);
      doc.text(String(item.productName || '').substring(0, 22), 22, y);
      doc.text(String(item.barcode || '-').substring(0, 14), 74, y);
      doc.text(String(rawQty), 108, y);
      doc.text(emptyDisplay, 122, y);
      doc.text(String(tallyQty), 138, y);
      doc.text(dDisplay, 154, y);
      doc.text(`Rs.${lineTotal}`, 176, y);
      y += 7;
    });

    doc.line(14, y + 2, 196, y + 2);
    y += 10;
    doc.setFontSize(12);
    doc.text(`Total Products: ${bill.totalProducts}`, 14, y);
    doc.text(`Total Tally: ${bill.totalQuantity}`, 70, y);
    doc.text(`Grand Total: Rs.${pdfGrandTotal}`, 140, y);

    doc.save(`Purchase-Bill-${bill.billNumber}.pdf`);
  } else {
    this.printPurchaseBill();
  }
}

// Add Distributor Modal Handlers
showAddDistributorModal() {
  const modal = document.getElementById('addDistributorModal');
  const err = document.getElementById('addDistributorError');
  if (err) err.style.display = 'none';
  if (modal) modal.style.display = 'flex';
}

closeAddDistributorModal() {
  const modal = document.getElementById('addDistributorModal');
  if (modal) modal.style.display = 'none';
}

  async submitAddDistributor() {
  const nameInput = document.getElementById('newDistributorName');
  const mobileInput = document.getElementById('newDistributorMobile');
  const errEl = document.getElementById('addDistributorError');

  const name = (nameInput?.value || '').trim();
  const mobile = (mobileInput?.value || '').trim();

  if (!name || !mobile) {
    if (errEl) {
      errEl.textContent = 'Please enter both Distributor Name and Mobile Number.';
      errEl.style.display = 'block';
    } else {
      alert('Please enter both Distributor Name and Mobile Number.');
    }
    return;
  }

  try {
    const response = await fetch(`${this.API_URL}/distributors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mobile })
    });

    const result = await response.json();

    if (response.ok) {
      this.closeAddDistributorModal();
      alert(`✅ Distributor "${name}" created successfully!`);
      await this.loadDistributorsFromStorage();
      await this.renderPage('admin-distributors');
    } else {
      const errorMsg = result.error || 'Failed to create distributor.';
      if (errEl) {
        errEl.textContent = errorMsg;
        errEl.style.display = 'block';
      } else {
        alert(errorMsg);
      }
    }
  } catch (error) {
    console.error('❌ Error creating distributor:', error);
    if (errEl) {
      errEl.textContent = 'Network error while creating distributor.';
      errEl.style.display = 'block';
    } else {
      alert('Network error while creating distributor.');
    }
  }
}

// ===== MOBILE CAMERA BARCODE SCANNER SYSTEM =====
_ensureZXingLoaded() {
  return new Promise((resolve) => {
    if (window.ZXing) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/@zxing/library@latest/umd/index.min.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

  async openMobileCameraBarcodeScanner(targetContext = 'pos') {
  const existing = document.getElementById('cameraScannerModal');
  if (existing) existing.remove();

  await this._ensureZXingLoaded();

  const modalHTML = `
      <div id="cameraScannerModal" style="position:fixed; inset:0; background:rgba(15,23,42,0.85); backdrop-filter:blur(8px); z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px;">
        <div style="background:#ffffff; border-radius:20px; width:100%; max-width:500px; padding:20px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.5); position:relative; overflow:hidden;">
          
          <!-- Modal Header -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
            <div>
              <h3 style="font-size:18px; font-weight:800; color:#0f172a; margin:0; display:flex; align-items:center; gap:8px;">
                📷 Mobile Barcode Scanner
              </h3>
              <p style="font-size:12px; color:#64748b; margin:2px 0 0 0;">Point mobile camera at product, display or tracking barcode</p>
            </div>
            <button onclick="app.closeMobileCameraBarcodeScanner()" style="background:#f1f5f9; color:#475569; border:none; border-radius:50%; width:36px; height:36px; font-size:18px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">✕</button>
          </div>

          <!-- Live Camera Video & Reticle -->
          <div style="position:relative; width:100%; height:280px; background:#000; border-radius:14px; overflow:hidden; display:flex; align-items:center; justify-content:center;">
            <video id="barcodeScannerVideo" autoplay playsinline style="width:100%; height:100%; object-fit:cover;"></video>
            
            <!-- Scanning Overlay Reticle -->
            <div style="position:absolute; inset:24px; border:2px dashed rgba(255,255,255,0.7); border-radius:12px; pointer-events:none; box-shadow:0 0 0 4000px rgba(0,0,0,0.4); display:flex; align-items:center; justify-content:center;">
              <div style="width:100%; height:2px; background:#ef4444; box-shadow:0 0 10px #ef4444; animation:scanLine 2s infinite ease-in-out;"></div>
            </div>

            <!-- Live Feedback Banner -->
            <div id="cameraScannerFeedback" style="display:none; position:absolute; bottom:12px; left:12px; right:12px; background:rgba(16,185,129,0.95); color:#fff; padding:10px 14px; border-radius:8px; font-size:13px; font-weight:700; text-align:center; box-shadow:0 4px 12px rgba(0,0,0,0.2);">
              ✅ Barcode Detected!
            </div>
          </div>

          <!-- Controls -->
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px; gap:10px;">
            <button id="btnToggleCamera" onclick="app.switchCameraFacingMode()" style="flex:1; background:#f8fafc; color:#334155; border:1px solid #cbd5e1; padding:10px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">
              🔄 Flip Camera
            </button>
            <button onclick="app.closeMobileCameraBarcodeScanner()" style="flex:1; background:#ef4444; color:#fff; border:none; padding:10px; border-radius:10px; font-size:13px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;">
              🛑 Stop Scanner
            </button>
          </div>
        </div>
      </div>
      <style>
        @keyframes scanLine {
          0% { transform: translateY(-100px); opacity: 0.8; }
          50% { transform: translateY(100px); opacity: 1; }
          100% { transform: translateY(-100px); opacity: 0.8; }
        }
      </style>
    `;
  document.body.insertAdjacentHTML('beforeend', modalHTML);

  this.activeCameraContext = targetContext;
  this.currentFacingMode = this.currentFacingMode || 'environment';

  this.startCameraStream();
}

  async startCameraStream() {
  const video = document.getElementById('barcodeScannerVideo');
  if (!video) return;

  try {
    if (this.cameraMediaStream) {
      this.cameraMediaStream.getTracks().forEach(t => t.stop());
    }

    this.cameraMediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: this.currentFacingMode, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    video.srcObject = this.cameraMediaStream;

    if (window.ZXing) {
      if (!this.zxingReader) {
        this.zxingReader = new ZXing.BrowserMultiFormatReader();
      }
      this.zxingReader.decodeFromVideoDevice(undefined, 'barcodeScannerVideo', (result, err) => {
        if (result && result.getText()) {
          this.handleCameraScannedCode(result.getText());
        }
      });
    } else if ('BarcodeDetector' in window) {
      const detector = new BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13', 'ean_8', 'qr_code'] });
      const scanFrame = async () => {
        if (!this.cameraMediaStream) return;
        try {
          const barcodes = await detector.detect(video);
          if (barcodes.length > 0) {
            this.handleCameraScannedCode(barcodes[0].rawValue);
          }
        } catch (e) { }
        if (document.getElementById('cameraScannerModal')) {
          requestAnimationFrame(scanFrame);
        }
      };
      requestAnimationFrame(scanFrame);
    }
  } catch (err) {
    console.error('Camera access error:', err);
    alert('⚠️ Camera access denied or camera device unavailable. Please allow camera permissions in browser settings.');
    this.closeMobileCameraBarcodeScanner();
  }
}

handleCameraScannedCode(scannedCode) {
  const code = (scannedCode || '').trim();
  if (!code) return;

  const now = Date.now();
  if (this._lastCameraScanCode === code && (now - (this._lastCameraScanTime || 0)) < 1500) {
    return;
  }
  this._lastCameraScanCode = code;
  this._lastCameraScanTime = now;

  this._playScanBeep();

  const feedback = document.getElementById('cameraScannerFeedback');
  if (feedback) {
    feedback.style.display = 'block';
    feedback.textContent = `✅ Scanned Barcode: ${code}`;
    setTimeout(() => { if (feedback) feedback.style.display = 'none'; }, 1400);
  }

  if (this.activeCameraContext === 'pos') {
    const input = document.getElementById('posSearchInput');
    if (input) input.value = code;
    this.handlePOSBarcodeScan(code);
  } else if (this.activeCameraContext === 'tracking') {
    const input = document.getElementById('globalScanInput');
    if (input) input.value = code;
    this.lookupBarcode(code);
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'tracking-form') {
    const input = document.getElementById('barcodeScanInput');
    if (input) input.value = code;
    this.lookupBarcode(code);
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'display-search') {
    this.stockSearch = code;
    this.renderPage('admin-display-stock');
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'spare-search') {
    this.searchSpareParts(code);
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'display-form') {
    const input = document.getElementById('stk_barcode');
    if (input) {
      input.value = code;
      this._renderDisplayStockFormBarcode(code);
    }
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'spare-form') {
    const input = document.getElementById('sp_partId');
    if (input) {
      input.value = code;
      this._renderSparePartsFormBarcode(code);
    }
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'sale-barcode') {
    const input = document.getElementById('sale_barcode_scan');
    if (input) input.value = code;
    this.addSaleItemByBarcode(code);
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext === 'tracking-field-scan') {
    const fieldId = this._pendingScanFieldId;
    if (fieldId) {
      const input = document.getElementById(fieldId);
      if (input) {
        input.value = code;
        input.style.background = '#d1fae5';
        setTimeout(() => { input.style.background = ''; }, 800);
      }
      this._pendingScanFieldId = null;
    }
    this.closeMobileCameraBarcodeScanner();
  } else if (this.activeCameraContext && this.activeCameraContext.startsWith('purchase-row-')) {
    const idx = parseInt(this.activeCameraContext.replace('purchase-row-', ''), 10);
    this.closeMobileCameraBarcodeScanner();
    this._applyPurchaseRowScan(idx, code);
  } else if (this.activeCameraContext === 'full-products') {
    this._fullProductSearch = code;
    this.closeMobileCameraBarcodeScanner();
    this._fullProductScanEnter();
  }
}

switchCameraFacingMode() {
  this.currentFacingMode = this.currentFacingMode === 'environment' ? 'user' : 'environment';
  this.startCameraStream();
}

closeMobileCameraBarcodeScanner() {
  if (this.zxingReader) {
    try { this.zxingReader.reset(); } catch (e) { }
  }
  if (this.cameraMediaStream) {
    this.cameraMediaStream.getTracks().forEach(t => t.stop());
    this.cameraMediaStream = null;
  }
  const modal = document.getElementById('cameraScannerModal');
  if (modal) modal.remove();
}

_playScanBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1200;
    gain.gain.value = 0.1;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
  } catch (e) { }
}

// Utility helper for safe HTML escaping
escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
}

// Initialize Owner Portal App
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initOwnerApp);
} else {
  initOwnerApp();
}

function initOwnerApp() {
  try {
    console.log('🚀 Initializing Owner Portal...');
    const app = new OwnerPortalApp();
    window.app = app; // Make app globally accessible
    console.log('✅ Owner Portal initialized successfully');
  } catch (error) {
    console.error('❌ Owner Portal initialization error:', error);
    document.getElementById('app').innerHTML = `
      <div style="padding: 40px; text-align: center; font-family: Arial, sans-serif;">
        <h1 style="color: #dc2626; margin-bottom: 20px;">⚠️ Error Loading Owner Portal</h1>
        <p style="color: #666; margin-bottom: 20px;">There was an error initializing the owner portal.</p>
        <div style="background: #fef2f2; border: 2px solid #fecaca; border-radius: 8px; padding: 20px; margin: 20px auto; max-width: 600px; text-align: left;">
          <strong>Error Details:</strong>
          <pre style="margin-top: 10px; color: #dc2626; overflow-x: auto;">${error.message}\n\n${error.stack}</pre>
        </div>
        <button onclick="location.reload()" style="margin-top: 20px; padding: 12px 24px; background: #dc2626; color: white; border: none; border-radius: 8px; cursor: pointer; font-size: 16px;">
          Retry
        </button>
      </div>
    `;
  }
}