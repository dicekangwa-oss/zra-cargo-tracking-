/**
 * ZRA SENTINEL - Command Center Hub (Police & Customs Interceptor)
 * Edge-to-edge tactical Leaflet GIS, corridor geofence enforcement, and real-time alert feed.
 */

// Initial 5 monitored cargo trucks along Zambian transit routes
const INITIAL_TRUCKS = [
  {
    id: 'TRK-ZM-101',
    plate: 'BAF 4920 ZM',
    driver: 'Mutale Chileshe',
    cargo: 'Copper Cathodes (32 Tons)',
    sealId: 'ZRA-SEAL-9901',
    corridor: 'T2 Copperbelt Corridor',
    lat: -14.4431,
    lng: 28.4514,
    speed: 68,
    heading: 350,
    battery: 92,
    status: 'safe',
    origin: 'Kasumbalesa Border',
    destination: 'Chirundu Border (Export)',
    lastPing: 'Just now'
  },
  {
    id: 'TRK-ZM-102',
    plate: 'ALE 8831 ZM',
    driver: 'Given Silwamba',
    cargo: 'Refined Fuel Tanker (45,000L)',
    sealId: 'ZRA-SEAL-7742',
    corridor: 'T2 Ndola Bypass',
    lat: -13.1200,
    lng: 28.6900,
    speed: 42,
    heading: 180,
    battery: 78,
    status: 'alert',
    origin: 'Nakonde Border',
    destination: 'Lusaka Fuel Depot',
    lastPing: '2s ago',
    alertMessage: 'CONTAINER SEAL BREAK SENSOR TRIGGERED'
  },
  {
    id: 'TRK-ZM-103',
    plate: 'BCA 1209 ZM',
    driver: 'Gift Phiri',
    cargo: 'Industrial Heavy Machinery',
    sealId: 'ZRA-SEAL-5519',
    corridor: 'T1 Southern Transit',
    lat: -16.8081,
    lng: 26.9855,
    speed: 55,
    heading: 210,
    battery: 88,
    status: 'safe',
    origin: 'Kazungula Border',
    destination: 'Kitwe Mining Hub',
    lastPing: 'Just now'
  },
  {
    id: 'TRK-ZM-104',
    plate: 'ABZ 7741 ZM',
    driver: 'Josephine Mwape',
    cargo: 'Medical & Pharmaceutical Supplies',
    sealId: 'ZRA-SEAL-3310',
    corridor: 'Chirundu Zambezi Approach',
    lat: -15.9800,
    lng: 28.7800,
    speed: 15,
    heading: 140,
    battery: 18,
    status: 'warning',
    origin: 'Lusaka Dry Port',
    destination: 'Harare via Chirundu',
    lastPing: 'Just now',
    alertMessage: 'SEAL HARDWARE BATTERY CRITICALLY LOW (18%)'
  },
  {
    id: 'TRK-ZM-105',
    plate: 'ALR 6632 ZM',
    driver: 'David Zulu',
    cargo: 'Agricultural Fertilizer (40 Tons)',
    sealId: 'ZRA-SEAL-4481',
    corridor: 'Great North Road (Mpika)',
    lat: -11.8341,
    lng: 31.4522,
    speed: 72,
    heading: 45,
    battery: 94,
    status: 'alert',
    origin: 'Nakonde Border',
    destination: 'Lusaka Farmers Agro',
    lastPing: '1s ago',
    alertMessage: 'GEOFENCE BREACH: 3.4 KM OFF DESIGNATED T2 ROUTE'
  }
];

// Active Security Alerts
let activeAlerts = [
  {
    id: 'ALT-901',
    truckId: 'TRK-ZM-102',
    plate: 'ALE 8831 ZM',
    type: 'SEAL_TAMPER',
    severity: 'critical',
    title: 'Electronic Seal Severed',
    corridor: 'Ndola Bypass · KM 42',
    timestamp: '11:42:09 CAT',
    status: 'Unresolved'
  },
  {
    id: 'ALT-902',
    truckId: 'TRK-ZM-105',
    plate: 'ALR 6632 ZM',
    type: 'GEOFENCE_BREACH',
    severity: 'critical',
    title: 'Route Deviation > 3.4km',
    corridor: 'Mpika Great North Road',
    timestamp: '11:39:15 CAT',
    status: 'Patrol Escalation'
  },
  {
    id: 'ALT-903',
    truckId: 'TRK-ZM-104',
    plate: 'ABZ 7741 ZM',
    type: 'LOW_BATTERY',
    severity: 'warning',
    title: 'Telemetry Battery < 20%',
    corridor: 'Chirundu Zambezi Approach',
    timestamp: '11:35:40 CAT',
    status: 'Engineering Alert'
  }
];

class SentinelHubController {
  constructor() {
    this.mapEngine = null;
    this.trucks = [...INITIAL_TRUCKS];
    this.pingInterval = null;
    this.activeFilter = 'all'; // 'all' | 'alerts' | 'safe'
    this.activeDockTab = 'alerts'; // 'alerts' | 'manifest'
    this.selectedTruckId = null;
  }

  init() {
    if (window.ZRASentinelAuth) {
      window.ZRASentinelAuth.checkAuthGuard(['police', 'engineer', 'border']);
    }

    // Initialize Leaflet Map Engine
    this.mapEngine = new window.SentinelMapEngine('sentinel-map');
    this.mapEngine.init();

    // Render trucks on map
    this.trucks.forEach(t => this.mapEngine.upsertTruckMarker(t));

    // Render Dock & Metrics
    this.renderDockContent();
    this.renderMetrics();

    // Start Live GPS telemetry generator (3s pings)
    this.startMockTelemetryPings();

    // Bind Controls
    this.bindEvents();
    this.startLiveClock();

    window.focusTruck = (id) => this.focusTruck(id);
    console.log('🛰️ Sentinel Hub Tactical Controller active.');
  }

  bindEvents() {
    const btnResetView = document.getElementById('btn-reset-map');
    if (btnResetView) {
      btnResetView.addEventListener('click', () => this.zoomToCorridor('zambia'));
    }

    const btnToggle3D = document.getElementById('btn-toggle-3d');
    if (btnToggle3D) {
      btnToggle3D.addEventListener('click', () => {
        const is3D = this.mapEngine.toggle3DPerspective();
        btnToggle3D.innerHTML = is3D 
          ? '<i class="fa-solid fa-cube" style="color: var(--royal-gold);"></i> 3D View'
          : '<i class="fa-regular fa-square" style="color: var(--frosted-grass);"></i> 2D Ortho';
      });
    }

    const filterBtns = document.querySelectorAll('.fleet-filter-btn');
    filterBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        filterBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeFilter = btn.getAttribute('data-filter');
        this.applyFilter();
      });
    });

    const btnSimulateTamper = document.getElementById('btn-simulate-tamper');
    if (btnSimulateTamper) {
      btnSimulateTamper.addEventListener('click', () => this.simulateRandomTamper());
    }
  }

  switchDockTab(tab) {
    this.activeDockTab = tab;
    const btnAlerts = document.getElementById('dock-btn-alerts');
    const btnManifest = document.getElementById('dock-btn-manifest');

    if (tab === 'alerts') {
      btnAlerts?.classList.add('active');
      btnManifest?.classList.remove('active');
    } else {
      btnAlerts?.classList.remove('active');
      btnManifest?.classList.add('active');
    }
    this.renderDockContent();
  }

  renderDockContent() {
    const container = document.getElementById('dock-content-area');
    if (!container) return;

    if (this.activeDockTab === 'alerts') {
      if (activeAlerts.length === 0) {
        container.innerHTML = `
          <div style="text-align: center; padding: 2rem; color: var(--text-muted);">
            <i class="fa-solid fa-circle-check" style="font-size: 2rem; color: var(--frosted-grass); margin-bottom: 0.5rem; display: block;"></i>
            <p>No active breaches or alerts along transit corridors.</p>
          </div>
        `;
        return;
      }

      container.innerHTML = activeAlerts.map(alert => `
        <div class="tactical-alert-card ${alert.severity === 'warning' ? 'warning-type' : ''}" onclick="window.hubController.focusTruck('${alert.truckId}')">
          <div class="alert-top">
            <span class="alert-plate">
              <i class="fa-solid ${alert.severity === 'warning' ? 'fa-triangle-exclamation' : 'fa-skull-crossbones'}" style="margin-right: 4px;"></i>
              ${alert.plate}
            </span>
            <span class="alert-timestamp">${alert.timestamp}</span>
          </div>
          <div class="alert-headline">${alert.title}</div>
          <div class="alert-location">
            <i class="fa-solid fa-location-dot"></i> ${alert.corridor}
          </div>
          <div class="alert-actions">
            <span class="clean-meta">
              <span class="status-bulb ${alert.severity === 'warning' ? 'warn' : 'breach'}"></span>
              <span>${alert.status}</span>
            </span>
            <button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); window.hubController.dispatchIntercept('${alert.id}', '${alert.truckId}')">
              <i class="fa-solid fa-person-military-pointing"></i> Intercept
            </button>
          </div>
        </div>
      `).join('');
    } else {
      // Manifest Tab
      container.innerHTML = this.trucks.map(truck => {
        let statusClass = '';
        if (truck.status === 'alert') statusClass = 'status-alert';
        else if (truck.status === 'warning') statusClass = 'status-warning';

        return `
          <div class="vehicle-card ${statusClass}" onclick="window.hubController.focusTruck('${truck.id}')">
            <div class="vehicle-row-1">
              <span class="vehicle-plate-text">${truck.plate}</span>
              <span class="vehicle-seal-id">${truck.sealId}</span>
            </div>
            <div class="vehicle-row-2">${truck.cargo}</div>
            <div class="vehicle-meta-strip">
              <span><i class="fa-solid fa-route"></i> ${truck.corridor}</span>
              <span>·</span>
              <span><i class="fa-solid fa-gauge-high"></i> ${truck.speed} km/h</span>
              <span>·</span>
              <span><i class="fa-solid fa-battery-half"></i> ${truck.battery}%</span>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  renderMetrics() {
    const totalEl = document.getElementById('metric-total-trucks');
    const alertsEl = document.getElementById('metric-active-alerts');
    const complianceEl = document.getElementById('metric-compliance');
    const speedEl = document.getElementById('metric-avg-speed');
    const dockAlertCount = document.getElementById('dock-alert-count');
    const dockBadgeAlerts = document.getElementById('dock-badge-alerts');
    const dockBadgeFleet = document.getElementById('dock-badge-fleet');

    const breachCount = activeAlerts.filter(a => a.severity === 'critical').length;

    if (totalEl) totalEl.textContent = this.trucks.length;
    if (alertsEl) alertsEl.textContent = activeAlerts.length;
    if (dockAlertCount) dockAlertCount.textContent = `${activeAlerts.length} ACTIVE`;
    if (dockBadgeAlerts) dockBadgeAlerts.textContent = activeAlerts.length;
    if (dockBadgeFleet) dockBadgeFleet.textContent = this.trucks.length;

    if (complianceEl) {
      const compliant = this.trucks.filter(t => t.status === 'safe').length;
      const rate = Math.round((compliant / this.trucks.length) * 100);
      complianceEl.textContent = `${rate}%`;
    }
    if (speedEl) {
      const avg = Math.round(this.trucks.reduce((acc, t) => acc + t.speed, 0) / this.trucks.length);
      speedEl.textContent = `${avg} km/h`;
    }
  }

  zoomToCorridor(corridorKey) {
    if (!this.mapEngine || !this.mapEngine.map) return;

    // Remove active state on pills
    document.querySelectorAll('.corridor-pill-btn').forEach(btn => btn.classList.remove('active'));
    const clickedBtn = Array.from(document.querySelectorAll('.corridor-pill-btn')).find(b => 
      b.getAttribute('onclick')?.includes(corridorKey)
    );
    if (clickedBtn) clickedBtn.classList.add('active');

    this.mapEngine.zoomToCorridor(corridorKey);
  }

  focusTruck(truckId) {
    this.selectedTruckId = truckId;
    const truck = this.trucks.find(t => t.id === truckId);
    if (!truck) return;

    this.mapEngine.focusOnTruck(truckId);
    this.updateHudPanel(truck);
  }

  updateHudPanel(truck) {
    const hud = document.getElementById('target-hud-bar');
    if (!hud) return;

    hud.style.display = 'flex';
    hud.innerHTML = `
      <div class="hud-target-main">
        <div class="hud-block">
          <span class="hud-label">Vehicle Registration</span>
          <span class="hud-val" style="color: var(--royal-gold);">${truck.plate}</span>
        </div>
        <div class="hud-block">
          <span class="hud-label">E-Seal Barcode</span>
          <span class="hud-val font-mono">${truck.sealId}</span>
        </div>
        <div class="hud-block">
          <span class="hud-label">Transit Cargo</span>
          <span class="hud-val">${truck.cargo}</span>
        </div>
        <div class="hud-block">
          <span class="hud-label">Driver / Operator</span>
          <span class="hud-val">${truck.driver}</span>
        </div>
        <div class="hud-block">
          <span class="hud-label">Speed & Battery</span>
          <span class="hud-val font-mono">${truck.speed} km/h · ${truck.battery}%</span>
        </div>
      </div>

      <div style="display: flex; align-items: center; gap: 0.5rem;">
        <button class="btn btn-sm btn-danger" onclick="window.hubController.triggerEmergencyAlert('${truck.id}')">
          <i class="fa-solid fa-power-off"></i> Issue Halt Order
        </button>
        <button class="btn btn-sm btn-ghost" onclick="document.getElementById('target-hud-bar').style.display='none'">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
    `;
  }

  dispatchIntercept(alertId, truckId) {
    const truck = this.trucks.find(t => t.id === truckId);
    showSentinelToast(`🚨 Fast-response Interceptor Unit dispatched to ${truck ? truck.plate : truckId} at ${truck ? truck.corridor : 'corridor'}!`, 'danger');

    const alert = activeAlerts.find(a => a.id === alertId);
    if (alert) {
      alert.status = 'Patrol Unit En Route (ETA 7m)';
      this.renderDockContent();
    }
  }

  triggerEmergencyAlert(truckId) {
    const truck = this.trucks.find(t => t.id === truckId);
    if (!truck) return;

    truck.status = 'alert';
    truck.speed = 0;
    this.mapEngine.upsertTruckMarker(truck);

    showSentinelToast(`⚠️ Emergency Order Transmitted: Immobilization signal sent to Seal Unit on ${truck.plate}. Vehicle halted.`, 'danger');
    this.renderMetrics();
    this.renderDockContent();
    this.updateHudPanel(truck);
  }

  simulateRandomTamper() {
    const safeTrucks = this.trucks.filter(t => t.status === 'safe');
    if (safeTrucks.length === 0) {
      showSentinelToast('All monitored vehicles have active alerts.', 'warning');
      return;
    }
    const target = safeTrucks[Math.floor(Math.random() * safeTrucks.length)];
    target.status = 'alert';

    const newAlert = {
      id: `ALT-${Math.floor(1000 + Math.random() * 9000)}`,
      truckId: target.id,
      plate: target.plate,
      type: 'SEAL_TAMPER',
      severity: 'critical',
      title: 'Sudden Wire Loop Severed',
      corridor: target.corridor,
      timestamp: new Date().toLocaleTimeString('en-GB') + ' CAT',
      status: 'Emergency Intercept Needed'
    };

    activeAlerts.unshift(newAlert);
    this.mapEngine.upsertTruckMarker(target);
    this.renderDockContent();
    this.renderMetrics();
    this.focusTruck(target.id);

    showSentinelToast(`🚨 NEW ALARM: Electronic seal severed on ${target.plate} along ${target.corridor}!`, 'danger');
  }

  applyFilter() {
    this.trucks.forEach(t => {
      const show = this.activeFilter === 'all' || 
                   (this.activeFilter === 'alerts' && t.status === 'alert') ||
                   (this.activeFilter === 'safe' && t.status === 'safe');
      this.mapEngine.setTruckVisibility(t.id, show);
    });
  }

  startMockTelemetryPings() {
    this.pingInterval = setInterval(() => {
      this.trucks = this.trucks.map(truck => {
        const deltaLat = (Math.random() - 0.48) * 0.0035;
        const deltaLng = (Math.random() - 0.48) * 0.0035;

        let newLat = truck.lat + deltaLat;
        let newLng = truck.lng + deltaLng;
        let newSpeed = Math.max(0, Math.min(85, truck.speed + Math.floor((Math.random() - 0.5) * 6)));
        let newBattery = Math.max(5, truck.battery - (Math.random() > 0.85 ? 1 : 0));

        const updated = {
          ...truck,
          lat: newLat,
          lng: newLng,
          speed: newSpeed,
          battery: newBattery,
          lastPing: 'Just now'
        };

        this.mapEngine.upsertTruckMarker(updated);
        return updated;
      });

      if (this.selectedTruckId) {
        const found = this.trucks.find(t => t.id === this.selectedTruckId);
        if (found) this.updateHudPanel(found);
      }
    }, 3000);
  }

  startLiveClock() {
    const clockEl = document.getElementById('live-clock-text');
    if (!clockEl) return;
    const update = () => {
      const now = new Date();
      clockEl.innerHTML = `<i class="fa-regular fa-clock" style="color: var(--royal-gold);"></i> ${now.toLocaleTimeString('en-GB')} CAT`;
    };
    update();
    setInterval(update, 1000);
  }
}

function showSentinelToast(message, type = 'gold') {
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
    <i class="fa-solid ${type === 'danger' ? 'fa-triangle-exclamation' : (type === 'success' ? 'fa-circle-check' : 'fa-bell')}"></i>
    <div style="flex: 1;">${message}</div>
    <button style="background: none; border: none; color: #888; cursor: pointer; font-size: 1.1rem;" onclick="this.parentElement.remove()">&times;</button>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

document.addEventListener('DOMContentLoaded', () => {
  window.hubController = new SentinelHubController();
  window.hubController.init();
});
