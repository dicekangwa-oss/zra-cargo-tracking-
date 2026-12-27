/**
 * ZRA SENTINEL - Border Gate Operations (Issue & Return Devices)
 * Manages physical device binding to cargo at border points of entry (e.g. Chirundu, Kazungula, Nakonde),
 * simulates barcode/QR optical scanning via camera viewfinder, and handles de-arming upon transit completion.
 * 
 * BACKEND INTEGRATION POINT:
 * In production:
 * 1. POST /api/v1/gate/issue -> Creates active transit manifest & arms cryptographic seal
 * 2. POST /api/v1/gate/return -> Verifies seal integrity hash, unbinds seal, releases bond
 * 3. GET /api/v1/gate/inventory -> Fetches available unassigned seals at the station
 * 4. GET /api/v1/gate/logs -> Fetches border crossing logbook
 */

// Available unassigned seals ready for deployment at Chirundu Border
let AVAILABLE_SEALS = [
  'ZRA-SEAL-8891',
  'ZRA-SEAL-6612',
  'ZRA-SEAL-4403',
  'ZRA-SEAL-1198',
  'ZRA-SEAL-7755'
];

// Active Bound Consignments currently in transit or arriving
let BOUND_CONSIGNMENTS = [
  {
    sealId: 'ZRA-SEAL-9901',
    plate: 'BAF 4920 ZM',
    driver: 'Mutale Chileshe',
    declarationNo: 'ZRA-T1-2026-09811',
    origin: 'Kasumbalesa (DRC)',
    destination: 'Chirundu Border',
    cargo: 'Refined Copper Anodes',
    status: 'TRANSIT_ACTIVE',
    issuedAt: '2026-09-24 06:30 CAT',
    issuedBy: 'Officer K. Mwansa'
  },
  {
    sealId: 'ZRA-SEAL-5519',
    plate: 'BCA 1209 ZM',
    driver: 'Gift Phiri',
    declarationNo: 'ZRA-T1-2026-09432',
    origin: 'Kazungula Border',
    destination: 'Kitwe Mining Hub',
    cargo: 'Heavy Drill Mining Machinery',
    status: 'TRANSIT_ACTIVE',
    issuedAt: '2026-09-24 07:15 CAT',
    issuedBy: 'Officer T. Zulu'
  },
  {
    sealId: 'ZRA-SEAL-7742',
    plate: 'ALE 8831 ZM',
    driver: 'Given Silwamba',
    declarationNo: 'ZRA-T1-2026-08992',
    origin: 'Nakonde Border',
    destination: 'Lusaka Fuel Depot',
    cargo: 'Refined Petroleum Fuel',
    status: 'ALERT_TAMPER',
    issuedAt: '2026-09-24 05:45 CAT',
    issuedBy: 'Officer M. Banda'
  }
];

// Border Gate Historical Inspection Log
let GATE_ACTIVITY_LOGS = [
  {
    time: '11:20 CAT',
    action: 'DEVICE_ISSUED',
    sealId: 'ZRA-SEAL-9901',
    plate: 'BAF 4920 ZM',
    officer: 'Officer T. Zulu',
    result: 'SUCCESS - ARMED'
  },
  {
    time: '10:45 CAT',
    action: 'DEVICE_RETURNED',
    sealId: 'ZRA-SEAL-2210',
    plate: 'AAL 3321 ZM',
    officer: 'Officer T. Zulu',
    result: 'CLEARED - NO TAMPER'
  },
  {
    time: '09:12 CAT',
    action: 'DEVICE_ISSUED',
    sealId: 'ZRA-SEAL-5519',
    plate: 'BCA 1209 ZM',
    officer: 'Officer T. Zulu',
    result: 'SUCCESS - ARMED'
  }
];

class SentinelGateController {
  constructor() {
    this.activeTab = 'issue'; // 'issue' | 'return'
    this.scannerTargetInput = null;
    this.isScanning = false;
  }

  /**
   * Initialize Border Gate Controller
   */
  init() {
    // 1. Session Auth Guard
    window.ZRASentinelAuth.checkAuthGuard(['border', 'police', 'engineer']);

    // 2. Populate available seal dropdown
    this.populateSealSelect();

    // 3. Render table logs
    this.renderGateActivityLogs();
    this.renderAvailableSealsList();

    // 4. Bind UI listeners
    this.bindEvents();
    this.startLiveClock();

    console.log('🛂 Sentinel Gate Operations Controller ready.');
  }

  /**
   * Bind event listeners
   */
  bindEvents() {
    // Tab buttons
    const tabBtns = document.querySelectorAll('.gate-tab-btn');
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeTab = btn.getAttribute('data-tab');

        const issueSection = document.getElementById('section-issue');
        const returnSection = document.getElementById('section-return');

        if (this.activeTab === 'issue') {
          issueSection.style.display = 'block';
          returnSection.style.display = 'none';
        } else {
          issueSection.style.display = 'none';
          returnSection.style.display = 'block';
        }
      });
    });

    // Form: Issue Device
    const issueForm = document.getElementById('form-issue-device');
    if (issueForm) {
      issueForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleIssueSubmit();
      });
    }

    // Form: Return Device
    const returnForm = document.getElementById('form-return-device');
    if (returnForm) {
      returnForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleReturnSubmit();
      });
    }

    // Mock Camera Scanner triggers
    const scanPlateBtn = document.getElementById('btn-scan-plate');
    if (scanPlateBtn) {
      scanPlateBtn.addEventListener('click', () => this.triggerCameraScan('issue-plate', 'TRUCK_PLATE'));
    }

    const scanSealBtn = document.getElementById('btn-scan-seal');
    if (scanSealBtn) {
      scanSealBtn.addEventListener('click', () => this.triggerCameraScan('issue-seal-select', 'SEAL_BARCODE'));
    }

    const scanReturnBtn = document.getElementById('btn-scan-return-seal');
    if (scanReturnBtn) {
      scanReturnBtn.addEventListener('click', () => this.triggerCameraScan('return-seal-id', 'RETURN_LOOKUP'));
    }

    // Quick fill lookup for Return tab
    const returnSealInput = document.getElementById('return-seal-id');
    if (returnSealInput) {
      returnSealInput.addEventListener('change', () => {
        this.lookupBoundConsignment(returnSealInput.value.trim());
      });
    }

    // Mobile sidebar toggle
    const toggleBtn = document.getElementById('btn-toggle-sidebar');
    const sidebar = document.querySelector('.sidebar');
    if (toggleBtn && sidebar) {
      toggleBtn.addEventListener('click', () => sidebar.classList.toggle('open'));
    }
  }

  /**
   * Populate available e-seals in dropdown
   */
  populateSealSelect() {
    const select = document.getElementById('issue-seal-select');
    if (!select) return;

    select.innerHTML = '<option value="">-- Choose Ready E-Seal from Depot Inventory --</option>' +
      AVAILABLE_SEALS.map(seal => `<option value="${seal}">${seal} (100% Battery - Standby)</option>`).join('');
  }

  /**
   * Render side panel available seals badge list
   */
  renderAvailableSealsList() {
    const container = document.getElementById('available-seals-chip-list');
    if (!container) return;

    if (AVAILABLE_SEALS.length === 0) {
      container.innerHTML = '<span style="color: var(--crimson-alert); font-size: 0.8rem;">Warning: All local seals deployed. Request replenishment from Chilanga HQ.</span>';
      return;
    }

    container.innerHTML = AVAILABLE_SEALS.map(s => `
      <div style="background: #eef2f6; border: 1px solid #cfd8dc; padding: 4px 8px; border-radius: 4px; font-family: monospace; font-size: 0.75rem; display: flex; align-items: center; justify-content: space-between;">
        <span><i class="fa-solid fa-lock text-green"></i> ${s}</span>
        <span class="badge badge-success" style="font-size: 0.65rem; padding: 1px 4px;">OK</span>
      </div>
    `).join('');
  }

  /**
   * Simulate Camera / Optical QR & Barcode Capture
   */
  triggerCameraScan(targetInputId, mode) {
    const scannerOverlay = document.getElementById('camera-scanner-modal');
    const scannerStatus = document.getElementById('scanner-feedback-text');

    if (!scannerOverlay) return;

    scannerOverlay.style.display = 'flex';
    scannerStatus.textContent = 'Acquiring optical focus on container barcode...';

    // Simulate shutter & optical detection
    setTimeout(() => {
      scannerStatus.textContent = 'Optical alignment verified. Decoding ZRA cryptographic hash...';
    }, 1000);

    setTimeout(() => {
      // Simulate camera flash effect
      const frame = document.querySelector('.camera-scanner-frame');
      if (frame) {
        frame.style.backgroundColor = '#FFF';
        setTimeout(() => { frame.style.backgroundColor = '#0b1724'; }, 150);
      }

      let detectedValue = '';
      if (mode === 'TRUCK_PLATE') {
        const plates = ['BAZ 8812 ZM', 'BCF 9021 ZM', 'AEL 4410 ZM', 'ALX 7701 ZM'];
        detectedValue = plates[Math.floor(Math.random() * plates.length)];
        const input = document.getElementById(targetInputId);
        if (input) input.value = detectedValue;
      } else if (mode === 'SEAL_BARCODE') {
        if (AVAILABLE_SEALS.length > 0) {
          detectedValue = AVAILABLE_SEALS[0];
          const select = document.getElementById(targetInputId);
          if (select) select.value = detectedValue;
        }
      } else if (mode === 'RETURN_LOOKUP') {
        detectedValue = BOUND_CONSIGNMENTS[0].sealId;
        const input = document.getElementById(targetInputId);
        if (input) {
          input.value = detectedValue;
          this.lookupBoundConsignment(detectedValue);
        }
      }

      scannerOverlay.style.display = 'none';
      showGateToast(`📸 Optical Capture Success: Identified [${detectedValue}] via ZRA AI Optical Scanner.`, 'success');
    }, 2200);
  }

  /**
   * Lookup consignment for Return de-arming
   */
  lookupBoundConsignment(sealId) {
    const card = document.getElementById('return-preview-card');
    const detailsContainer = document.getElementById('return-consign-details');
    if (!card || !detailsContainer) return;

    const matched = BOUND_CONSIGNMENTS.find(c => c.sealId.toUpperCase() === sealId.toUpperCase());
    if (!matched) {
      card.style.display = 'none';
      showGateToast(`Seal [${sealId}] not currently found in active transit database.`, 'warning');
      return;
    }

    card.style.display = 'block';
    detailsContainer.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.75rem; font-size: 0.85rem;">
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Vehicle Plate:</span>
          <div><strong>${matched.plate}</strong></div>
        </div>
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Declaration (T1):</span>
          <div style="font-family: monospace; color: var(--sentinel-navy); font-weight: 700;">${matched.declarationNo}</div>
        </div>
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Driver in Charge:</span>
          <div><strong>${matched.driver}</strong></div>
        </div>
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Manifest Cargo:</span>
          <div><strong>${matched.cargo}</strong></div>
        </div>
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Transit Route:</span>
          <div>${matched.origin} &rarr; ${matched.destination}</div>
        </div>
        <div>
          <span style="color: var(--text-muted); font-size: 0.75rem;">Issued By / Time:</span>
          <div>${matched.issuedBy} (${matched.issuedAt})</div>
        </div>
      </div>
    `;
  }

  /**
   * Handle: Issue Device & Arm Transit
   */
  handleIssueSubmit() {
    const plate = document.getElementById('issue-plate').value.trim();
    const sealId = document.getElementById('issue-seal-select').value;
    const driver = document.getElementById('issue-driver').value.trim();
    const declarationNo = document.getElementById('issue-decl-no').value.trim();
    const origin = document.getElementById('issue-origin').value;
    const destination = document.getElementById('issue-destination').value;
    const cargo = document.getElementById('issue-cargo').value.trim();

    if (!plate || !sealId || !driver || !declarationNo) {
      showGateToast('Please fill out all mandatory clearance fields.', 'danger');
      return;
    }

    // Simulate binding operation
    const newConsignment = {
      sealId,
      plate,
      driver,
      declarationNo,
      origin,
      destination,
      cargo: cargo || 'General Bonded Merchandise',
      status: 'TRANSIT_ACTIVE',
      issuedAt: new Date().toLocaleTimeString('en-GB') + ' CAT',
      issuedBy: 'Officer T. Zulu (Chirundu)'
    };

    BOUND_CONSIGNMENTS.push(newConsignment);

    // Remove seal from available inventory
    AVAILABLE_SEALS = AVAILABLE_SEALS.filter(s => s !== sealId);
    this.populateSealSelect();
    this.renderAvailableSealsList();

    // Log action
    this.addGateLog('DEVICE_ISSUED', sealId, plate, 'SUCCESS - ARMED & SEALED');

    // Visual feedback
    document.getElementById('form-issue-device').reset();
    showGateToast(`🔒 SEAL BOUND SUCCESSFULLY: [${sealId}] locked to [${plate}]. Departure transit authorized.`, 'success');
  }

  /**
   * Handle: Return Device & Final Exit Clearance
   */
  handleReturnSubmit() {
    const sealId = document.getElementById('return-seal-id').value.trim();
    const condition = document.getElementById('return-condition').value;
    const notes = document.getElementById('return-notes').value.trim();

    if (!sealId) {
      showGateToast('Please provide or scan an Electronic Seal ID to return.', 'danger');
      return;
    }

    const matchedIdx = BOUND_CONSIGNMENTS.findIndex(c => c.sealId.toUpperCase() === sealId.toUpperCase());
    const matched = matchedIdx >= 0 ? BOUND_CONSIGNMENTS[matchedIdx] : null;

    if (condition === 'TAMPERED') {
      showGateToast(`🚨 ESCALATION: Tamper flagged on ${sealId}! Container diverted to Secondary Physical Inspection Bay.`, 'danger');
      this.addGateLog('SEAL_VIOLATION', sealId, matched ? matched.plate : 'UNKNOWN', 'TAMPER FLAG - INVESTIGATING');
    } else {
      showGateToast(`✅ DE-ARMED: Seal [${sealId}] returned to Chirundu inventory. Truck cleared for final exit.`, 'success');
      this.addGateLog('DEVICE_RETURNED', sealId, matched ? matched.plate : 'CLEARED', 'INTEGRITY VERIFIED - DISARMED');

      // Return seal to available pool
      if (!AVAILABLE_SEALS.includes(sealId)) {
        AVAILABLE_SEALS.push(sealId);
      }
      this.populateSealSelect();
      this.renderAvailableSealsList();
    }

    // Remove from active bound list
    if (matchedIdx >= 0) {
      BOUND_CONSIGNMENTS.splice(matchedIdx, 1);
    }

    document.getElementById('form-return-device').reset();
    document.getElementById('return-preview-card').style.display = 'none';
  }

  /**
   * Add activity log
   */
  addGateLog(action, sealId, plate, result) {
    const time = new Date().toLocaleTimeString('en-GB') + ' CAT';
    GATE_ACTIVITY_LOGS.unshift({
      time,
      action,
      sealId,
      plate,
      officer: 'Officer T. Zulu',
      result
    });
    if (GATE_ACTIVITY_LOGS.length > 10) GATE_ACTIVITY_LOGS.pop();
    this.renderGateActivityLogs();
  }

  /**
   * Render Gate Activity logs
   */
  renderGateActivityLogs() {
    const tbody = document.getElementById('gate-log-tbody');
    if (!tbody) return;

    tbody.innerHTML = GATE_ACTIVITY_LOGS.map(log => `
      <tr>
        <td style="font-family: monospace; font-size: 0.8rem; color: #555;">${log.time}</td>
        <td>
          <span class="badge ${log.action === 'DEVICE_ISSUED' ? 'badge-navy' : (log.action === 'SEAL_VIOLATION' ? 'badge-danger' : 'badge-success')}">
            ${log.action}
          </span>
        </td>
        <td><strong style="font-family: monospace; color: var(--sentinel-navy);">${log.sealId}</strong></td>
        <td><strong>${log.plate}</strong></td>
        <td style="font-size: 0.8rem; color: #666;">${log.officer}</td>
        <td>
          <span style="font-weight: 600; font-size: 0.8rem; color: ${log.result.includes('TAMPER') ? 'var(--crimson-alert)' : 'var(--frosted-grass)'};">
            ${log.result}
          </span>
        </td>
      </tr>
    `).join('');
  }

  /**
   * Live Clock (Lusaka UTC+2 CAT)
   */
  startLiveClock() {
    const clockEl = document.getElementById('live-clock-text');
    if (!clockEl) return;
    const update = () => {
      const now = new Date();
      clockEl.innerHTML = `<i class="fa-regular fa-clock text-gold"></i> ${now.toLocaleTimeString('en-GB')} CAT &bull; ${now.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    };
    update();
    setInterval(update, 1000);
  }
}

/**
 * Toast helper for gate
 */
function showGateToast(message, type = 'gold') {
  let container = document.getElementById('sentinel-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'sentinel-toast-container';
    container.className = 'sentinel-toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `sentinel-toast toast-${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${type === 'danger' ? 'fa-triangle-exclamation text-red' : (type === 'success' ? 'fa-circle-check text-green' : 'fa-bell text-gold')}"></i>
    <div style="flex: 1;">${message}</div>
    <button style="background: none; border: none; color: #aaa; cursor: pointer;" onclick="this.parentElement.remove()">&times;</button>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

// Global bootstrap
document.addEventListener('DOMContentLoaded', () => {
  window.gateController = new SentinelGateController();
  window.gateController.init();
});
