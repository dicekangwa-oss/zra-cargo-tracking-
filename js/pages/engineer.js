/**
 * ZRA SENTINEL - Engineer & Device Health Console (IoT Fleet MDM)
 * Monitors hardware diagnostics, battery health, cellular/satellite signal levels,
 * and issues remote over-the-air commands (Reboot, Wipe, Firmware Push).
 * 
 * BACKEND INTEGRATION POINT:
 * In production:
 * 1. GET /api/v1/devices -> Fetches live device telemetry registry
 * 2. POST /api/v1/devices/:id/restart -> Dispatches MQTT reboot command via broker
 * 3. POST /api/v1/devices/:id/wipe -> Dispatches cryptographic zeroization command
 * 4. WebSockets: socket.on('device:health', (update) => updateDeviceRow(update))
 */

// Simulated Fleet of ZRA GPS Electronic Seals & Tracking Units
let DEVICE_FLEET = [
  {
    id: 'ZRA-SEAL-9901',
    model: 'Sentinel-Seal Rugged V3.2',
    firmware: 'v3.2.4-prod',
    boundVehicle: 'BAF 4920 ZM',
    corridor: 'T2 Copperbelt (Ndola)',
    battery: 92,
    signalBars: 4,
    signalDbm: -64,
    signalType: '4G LTE (Airtel ZM)',
    status: 'good',
    statusLabel: 'Operational / Secure',
    tamperSensor: 'LOCKED_OK',
    lastPing: '4s ago',
    temperature: '26.4°C'
  },
  {
    id: 'ZRA-SEAL-7742',
    model: 'Sentinel-Seal Rugged V3.2',
    firmware: 'v3.2.4-prod',
    boundVehicle: 'ALE 8831 ZM',
    corridor: 'T2 Ndola Bypass',
    battery: 78,
    signalBars: 3,
    signalDbm: -82,
    signalType: '4G LTE (MTN ZM)',
    status: 'critical',
    statusLabel: 'CRITICAL: Seal Wire Tampered',
    tamperSensor: 'LOOP_SEVERED',
    lastPing: '2s ago',
    temperature: '31.2°C'
  },
  {
    id: 'ZRA-SEAL-5519',
    model: 'Sentinel-Lock Heavy V2.8',
    firmware: 'v3.2.1-lts',
    boundVehicle: 'BCA 1209 ZM',
    corridor: 'T1 Southern (Choma)',
    battery: 88,
    signalBars: 4,
    signalDbm: -68,
    signalType: '4G LTE (Zamtel)',
    status: 'good',
    statusLabel: 'Operational / Secure',
    tamperSensor: 'LOCKED_OK',
    lastPing: '11s ago',
    temperature: '24.8°C'
  },
  {
    id: 'ZRA-SEAL-3310',
    model: 'Sentinel-Seal Compact V3.0',
    firmware: 'v3.1.9',
    boundVehicle: 'ABZ 7741 ZM',
    corridor: 'Chirundu Zambezi Approach',
    battery: 18,
    signalBars: 2,
    signalDbm: -98,
    signalType: '3G / EDGE (Roaming)',
    status: 'warning',
    statusLabel: 'WARNING: Low Battery (18%)',
    tamperSensor: 'LOCKED_OK',
    lastPing: '1m ago',
    temperature: '34.0°C'
  },
  {
    id: 'ZRA-SEAL-4481',
    model: 'Sentinel-Seal Rugged V3.2',
    firmware: 'v3.2.4-prod',
    boundVehicle: 'ALR 6632 ZM',
    corridor: 'Great North Road (Mpika)',
    battery: 94,
    signalBars: 3,
    signalDbm: -76,
    signalType: '4G LTE (Airtel ZM)',
    status: 'critical',
    statusLabel: 'CRITICAL: Route Deviation',
    tamperSensor: 'CORRIDOR_BREACH',
    lastPing: '8s ago',
    temperature: '25.1°C'
  },
  {
    id: 'ZRA-SEAL-1104',
    model: 'Sentinel-Lock Heavy V2.8',
    firmware: 'v3.2.4-prod',
    boundVehicle: 'Unassigned (Reserve)',
    corridor: 'Chilanga Tech Depot',
    battery: 100,
    signalBars: 4,
    signalDbm: -55,
    signalType: 'Dedicated Base Station',
    status: 'good',
    statusLabel: 'Ready for Deployment',
    tamperSensor: 'STANDBY',
    lastPing: '30s ago',
    temperature: '21.0°C'
  },
  {
    id: 'ZRA-SEAL-2299',
    model: 'Sentinel-Seal Rugged V3.2',
    firmware: 'v3.0.1-old',
    boundVehicle: 'Unassigned (Maintenance)',
    corridor: 'Nakonde Inspection Bay',
    battery: 6,
    signalBars: 1,
    signalDbm: -112,
    signalType: 'No Carrier / Offline',
    status: 'critical',
    statusLabel: 'CRITICAL: Hardware Offline',
    tamperSensor: 'NO_PING_24H',
    lastPing: '26h ago',
    temperature: 'N/A'
  }
];

// Audit trail for remote commands executed
let COMMAND_AUDIT_LOG = [
  { time: '11:15:20', deviceId: 'ZRA-SEAL-5519', command: 'DIAGNOSTIC_PING', status: 'ACK_SUCCESS (42ms)' },
  { time: '10:48:12', deviceId: 'ZRA-SEAL-1104', command: 'FIRMWARE_CHECK', status: 'HASH_VERIFIED' }
];

class EngineerConsoleController {
  constructor() {
    this.devices = [...DEVICE_FLEET];
    this.filterStatus = 'all'; // 'all' | 'good' | 'critical' | 'warning'
    this.searchTerm = '';
  }

  /**
   * Initialize Engineer Control Dashboard
   */
  init() {
    // 1. Authenticate Guard
    window.ZRASentinelAuth.checkAuthGuard(['engineer', 'police', 'border']);

    // 2. Render UI Components
    this.renderMetrics();
    this.renderDeviceTable();
    this.renderAuditLogs();

    // 3. Bind events
    this.bindEvents();
    this.startLiveClock();

    console.log('🔧 ZRA Sentinel Engineer Console initialized.');
  }

  /**
   * Bind event listeners
   */
  bindEvents() {
    // Search input
    const searchInput = document.getElementById('device-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchTerm = e.target.value.toLowerCase();
        this.renderDeviceTable();
      });
    }

    // Status filter buttons
    const filterBtns = document.querySelectorAll('.eng-filter-btn');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.filterStatus = btn.getAttribute('data-status');
        this.renderDeviceTable();
      });
    });

    // Refresh telemetry button
    const refreshBtn = document.getElementById('btn-refresh-telemetry');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        this.refreshDeviceStats();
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
   * Render metrics overview cards
   */
  renderMetrics() {
    const totalEl = document.getElementById('metric-total-devices');
    const onlineEl = document.getElementById('metric-online-devices');
    const criticalEl = document.getElementById('metric-critical-devices');
    const avgBattEl = document.getElementById('metric-avg-battery');

    if (totalEl) totalEl.textContent = this.devices.length;
    
    const onlineCount = this.devices.filter(d => d.status === 'good').length;
    if (onlineEl) onlineEl.textContent = onlineCount;

    const criticalCount = this.devices.filter(d => d.status === 'critical').length;
    if (criticalEl) criticalEl.textContent = criticalCount;

    if (avgBattEl) {
      const avg = Math.round(this.devices.reduce((sum, d) => sum + d.battery, 0) / this.devices.length);
      avgBattEl.textContent = `${avg}%`;
    }
  }

  /**
   * Render the Device Health Data Table with color coding
   */
  renderDeviceTable() {
    const tbody = document.getElementById('device-table-body');
    if (!tbody) return;

    // Filter list
    const filtered = this.devices.filter(dev => {
      const matchStatus = this.filterStatus === 'all' || dev.status === this.filterStatus;
      const matchSearch = dev.id.toLowerCase().includes(this.searchTerm) ||
                          dev.boundVehicle.toLowerCase().includes(this.searchTerm) ||
                          dev.corridor.toLowerCase().includes(this.searchTerm);
      return matchStatus && matchSearch;
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 2rem; color: var(--text-muted);">
            <i class="fa-solid fa-circle-nodes" style="font-size: 1.8rem; margin-bottom: 0.5rem;"></i>
            <p>No matching devices found in registry.</p>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map(dev => {
      // Row Status Class: Green=Good, Red=Critical, Amber=Warning
      let rowClass = 'row-status-good';
      let badgeClass = 'badge-success';
      if (dev.status === 'critical') {
        rowClass = 'row-status-critical';
        badgeClass = 'badge-danger';
      } else if (dev.status === 'warning') {
        rowClass = 'row-status-warning';
        badgeClass = 'badge-warning';
      }

      // Battery color
      let battColor = 'var(--frosted-grass)';
      if (dev.battery < 25) battColor = 'var(--crimson-alert)';
      else if (dev.battery < 60) battColor = 'var(--amber-warning)';

      // Signal bars
      const signalHtml = this.renderSignalBars(dev.signalBars, dev.status);

      return `
        <tr class="${rowClass}">
          <td>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              <span class="status-dot ${dev.status === 'good' ? 'online' : (dev.status === 'critical' ? 'offline pulse' : 'warning')}"></span>
              <div>
                <strong style="color: var(--sentinel-navy); font-family: monospace; font-size: 0.95rem;">${dev.id}</strong>
                <div style="font-size: 0.72rem; color: var(--text-muted);">${dev.model}</div>
              </div>
            </div>
          </td>
          <td>
            <strong>${dev.boundVehicle}</strong>
            <div style="font-size: 0.72rem; color: var(--text-muted);">${dev.corridor}</div>
          </td>
          <td>
            <div class="meter-wrapper">
              <div class="meter-bar-container">
                <div class="meter-bar-fill" style="width: ${dev.battery}%; background-color: ${battColor};"></div>
              </div>
              <span style="font-weight: 700; font-size: 0.85rem; color: ${battColor};">${dev.battery}%</span>
            </div>
          </td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.5rem;">
              ${signalHtml}
              <div style="font-size: 0.75rem; color: #555;">
                <div>${dev.signalDbm} dBm</div>
                <small style="color: var(--text-muted);">${dev.signalType}</small>
              </div>
            </div>
          </td>
          <td>
            <span class="badge ${badgeClass}">${dev.statusLabel}</span>
            <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 2px;">
              Ping: ${dev.lastPing} &bull; Temp: ${dev.temperature}
            </div>
          </td>
          <td>
            <span style="font-family: monospace; font-size: 0.8rem; background: #eef1f4; padding: 2px 6px; border-radius: 3px;">
              ${dev.firmware}
            </span>
          </td>
          <td>
            <div style="display: flex; gap: 0.35rem; align-items: center;">
              <!-- Remote Restart Action -->
              <button class="btn btn-sm btn-outline-navy" title="Remote Device Soft Reboot" onclick="window.engineerConsole.remoteRestart('${dev.id}')">
                <i class="fa-solid fa-arrows-rotate"></i> Restart
              </button>
              <!-- Wipe Crypto Key Action -->
              <button class="btn btn-sm btn-danger" title="Zeroize / Wipe Encryption Keys" onclick="window.engineerConsole.remoteWipe('${dev.id}')">
                <i class="fa-solid fa-trash-can"></i> Wipe
              </button>
              <!-- Diagnostic Ping -->
              <button class="btn btn-sm btn-primary" title="Execute Ping Test" onclick="window.engineerConsole.diagnosticPing('${dev.id}')">
                <i class="fa-solid fa-wave-square"></i> Ping
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  /**
   * Helper to render cellular signal bars
   */
  renderSignalBars(bars, status) {
    let colorClass = 'active-green';
    if (status === 'critical' || bars <= 1) colorClass = 'active-red';
    else if (status === 'warning' || bars === 2) colorClass = 'active-amber';

    return `
      <div class="signal-strength">
        <div class="signal-bar bar-1 ${bars >= 1 ? colorClass : ''}"></div>
        <div class="signal-bar bar-2 ${bars >= 2 ? colorClass : ''}"></div>
        <div class="signal-bar bar-3 ${bars >= 3 ? colorClass : ''}"></div>
        <div class="signal-bar bar-4 ${bars >= 4 ? colorClass : ''}"></div>
      </div>
    `;
  }

  /**
   * Action: Remote Restart Command
   * In production: Calls POST /api/v1/devices/:id/restart
   */
  remoteRestart(deviceId) {
    console.log(`[MDM Command] Remote Restart initiated for device: ${deviceId}`);
    
    // Simulate gateway command transmission
    this.addAuditLog(deviceId, 'REMOTE_RESTART', 'DISPATCHED_TO_GATEWAY');
    showEngineerToast(`⚡ Command Dispatched: Remote reboot signal transmitted to ${deviceId} via Encrypted APN.`, 'warning');

    setTimeout(() => {
      console.log(`[MDM Command] Device ${deviceId} acknowledged RESTART_SUCCESS.`);
      this.addAuditLog(deviceId, 'REMOTE_RESTART', 'ACK_SUCCESS (Rebooted in 3.4s)');
      showEngineerToast(`✅ Device ${deviceId} successfully restarted and reconnected to ZRA Sentinel Gateway.`, 'success');
      
      // Update device state
      const target = this.devices.find(d => d.id === deviceId);
      if (target && target.status === 'warning') {
        target.status = 'good';
        target.statusLabel = 'Operational / Secure';
        this.renderDeviceTable();
        this.renderMetrics();
      }
    }, 2500);
  }

  /**
   * Action: Remote Wipe Command (Cryptographic Zeroization)
   * In production: Calls POST /api/v1/devices/:id/wipe
   */
  remoteWipe(deviceId) {
    console.log(`[MDM Command] Remote Wipe (Zeroize Keys) requested for: ${deviceId}`);

    const confirmed = window.confirm(
      `⚠️ WARNING: HIGH SECURITY ACTION!\n\nAre you sure you want to WIPE and ZEROIZE encryption keys on [${deviceId}]?\n\nThis will terminate active cargo tracking and render the unit sterile until re-flashed at a ZRA Border Gate.`
    );

    if (!confirmed) {
      console.log(`[MDM Command] Wipe cancelled by user for: ${deviceId}`);
      return;
    }

    this.addAuditLog(deviceId, 'REMOTE_WIPE_CRYPTO', 'SENTINEL_ZEROIZE_EXECUTED');
    console.log(`[MDM Command] Remote Wipe command sent to device ${deviceId}. Payload: ZERO_ALL_SEAL_KEYS`);
    
    // Modify device status
    const target = this.devices.find(d => d.id === deviceId);
    if (target) {
      target.status = 'critical';
      target.statusLabel = 'STERILIZED / WIPED (Zeroized)';
      target.battery = Math.max(0, target.battery - 5);
      target.lastPing = 'Wiped at ' + new Date().toLocaleTimeString('en-GB');
    }

    this.renderDeviceTable();
    this.renderMetrics();
    showEngineerToast(`🔒 ZEROIZE COMPLETED: All cryptographic credentials and offline transit cache on ${deviceId} destroyed.`, 'danger');
  }

  /**
   * Action: Diagnostic Ping
   */
  diagnosticPing(deviceId) {
    console.log(`[MDM Command] Executing Diagnostic Ping for: ${deviceId}`);
    const latency = Math.floor(35 + Math.random() * 45);
    this.addAuditLog(deviceId, 'PING_TEST', `ROUNDTRIP_OK (${latency}ms)`);
    showEngineerToast(`📡 Diagnostic Ping response from ${deviceId}: Roundtrip ${latency}ms via Airtel/MTN APN.`, 'success');
  }

  /**
   * Add entry to command audit log
   */
  addAuditLog(deviceId, command, status) {
    const time = new Date().toLocaleTimeString('en-GB');
    COMMAND_AUDIT_LOG.unshift({ time, deviceId, command, status });
    if (COMMAND_AUDIT_LOG.length > 15) COMMAND_AUDIT_LOG.pop();
    this.renderAuditLogs();
  }

  /**
   * Render audit log UI
   */
  renderAuditLogs() {
    const logContainer = document.getElementById('audit-log-body');
    if (!logContainer) return;

    logContainer.innerHTML = COMMAND_AUDIT_LOG.map(log => `
      <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid var(--command-border-subtle); font-size: 0.8rem;">
        <div>
          <span style="color: var(--royal-gold); font-family: monospace;">[${log.time}]</span>
          <strong style="color: var(--text-main); margin-left: 0.35rem;">${log.deviceId}</strong>: 
          <span style="color: var(--text-muted);">${log.command}</span>
        </div>
        <span style="font-family: monospace; color: var(--frosted-grass); font-size: 0.75rem;">${log.status}</span>
      </div>
    `).join('');
  }

  /**
   * Refresh device readings
   */
  refreshDeviceStats() {
    this.devices = this.devices.map(d => ({
      ...d,
      battery: Math.max(1, d.battery - (Math.random() > 0.9 ? 1 : 0)),
      signalDbm: d.status === 'critical' && d.signalBars === 1 ? -112 : -60 - Math.floor(Math.random() * 30),
      lastPing: 'Just now'
    }));
    this.renderDeviceTable();
    this.renderMetrics();
    showEngineerToast('🔄 Telemetry buffer refreshed from National IoT Broker.', 'success');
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
 * Toast notification for engineer console
 */
function showEngineerToast(message, type = 'gold') {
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

// Global hook
document.addEventListener('DOMContentLoaded', () => {
  window.engineerConsole = new EngineerConsoleController();
  window.engineerConsole.init();
});
