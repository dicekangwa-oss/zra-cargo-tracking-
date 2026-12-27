/**
 * ZRA SENTINEL - High-Performance Map Engine Module
 * Powered by MapLibre GL JS (WebGL / Hardware-Accelerated Vector GIS)
 * Centered on Republic of Zambia with designated transit corridors,
 * dynamic 3D camera pitch, directional vehicle tracking, and geofence enforcement.
 */

// Key Border Posts & Strategic Gateways across the Republic of Zambia [lng, lat]
const ZAMBIA_STRATEGIC_POSTS = [
  { name: 'Chirundu One-Stop Border Post (Zimbabwe)', coords: [28.8525, -16.0394], type: 'Border Post', code: 'ZRA-BDR-CRN' },
  { name: 'Kasumbalesa Border Post (DRC Export)', coords: [27.8014, -12.2155], type: 'Border Post', code: 'ZRA-BDR-KSM' },
  { name: 'Nakonde Border Post (Tanzania Corridor)', coords: [32.7561, -9.3242], type: 'Border Post', code: 'ZRA-BDR-NKD' },
  { name: 'Kazungula One-Stop Border (Botswana / Namibia)', coords: [25.2633, -17.7881], type: 'Border Post', code: 'ZRA-BDR-KZG' },
  { name: 'Chanida Border Post (Mozambique)', coords: [32.4826, -14.1612], type: 'Border Post', code: 'ZRA-BDR-CND' },
  { name: 'Lusaka Central Customs Command & Dry Port', coords: [28.2833, -15.4167], type: 'Customs Command', code: 'ZRA-HQ-LSK' },
  { name: 'Ndola Heavy Industrial Weighbridge', coords: [28.6366, -12.9694], type: 'Weighbridge', code: 'ZRA-CHK-NDL' },
  { name: 'Kapiri Mposhi Rail & Highway Transit Hub', coords: [28.6811, -13.9714], type: 'Transit Hub', code: 'ZRA-HUB-KPR' }
];

// Major Designated Transit Corridors (GeoJSON coordinates [lng, lat])
const TRANSIT_CORRIDORS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: {
        id: 'copperbelt',
        name: 'T2 Copperbelt Trunk Corridor (Chirundu to Kasumbalesa)',
        lengthKm: '740 km',
        speedLimit: '80 km/h'
      },
      geometry: {
        type: 'LineString',
        coordinates: [
          [28.8525, -16.0394], // Chirundu
          [28.5322, -15.7725], // Kafue Gorge turn
          [28.2833, -15.4167], // Lusaka
          [28.4501, -14.9812], // Chisamba
          [28.4514, -14.4431], // Kabwe
          [28.6811, -13.9714], // Kapiri Mposhi
          [28.6366, -12.9694], // Ndola
          [28.2412, -12.7981], // Kitwe
          [27.8488, -12.5401], // Chingola
          [27.8014, -12.2155]  // Kasumbalesa
        ]
      }
    },
    {
      type: 'Feature',
      properties: {
        id: 'great_north',
        name: 'Great North Corridor to Dar es Salaam (Kapiri to Nakonde)',
        lengthKm: '885 km',
        speedLimit: '80 km/h'
      },
      geometry: {
        type: 'LineString',
        coordinates: [
          [28.6811, -13.9714], // Kapiri Mposhi
          [30.2311, -13.2325], // Serenje
          [31.4522, -11.8341], // Mpika
          [32.0664, -10.5421], // Chinsali
          [32.7561, -9.3242]   // Nakonde
        ]
      }
    },
    {
      type: 'Feature',
      properties: {
        id: 'southern',
        name: 'T1 Southern Transit Corridor (Lusaka to Kazungula Bridge)',
        lengthKm: '480 km',
        speedLimit: '80 km/h'
      },
      geometry: {
        type: 'LineString',
        coordinates: [
          [28.2833, -15.4167], // Lusaka
          [27.7512, -15.8561], // Mazabuka
          [26.9855, -16.8081], // Choma
          [25.8544, -17.8419], // Livingstone
          [25.2633, -17.7881]  // Kazungula
        ]
      }
    }
  ]
};

// Free, Open-Source Vector & Raster Dark & Light Styles (NO API KEY REQUIRED, NO WATERMARK)
// OpenFreeMap Dark & Positron provide crisp hardware-accelerated vector rendering without keys
const TACTICAL_DARK_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const TACTICAL_LIGHT_STYLE = 'https://tiles.openfreemap.org/styles/positron';

// Resilient fallback raster styles (ESRI Dark & Light Gray Canvas - 100% free, no API key, zero watermarks)
const TACTICAL_FALLBACK_STYLE = {
  version: 8,
  sources: {
    'esri-dark-gray': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      ],
      tileSize: 256,
      attribution: '&copy; Esri &copy; OpenStreetMap contributors &copy; Zambia Revenue Authority'
    }
  },
  layers: [
    {
      id: 'esri-dark-base',
      type: 'raster',
      source: 'esri-dark-gray',
      minzoom: 0,
      maxzoom: 20
    }
  ]
};

const TACTICAL_FALLBACK_LIGHT_STYLE = {
  version: 8,
  sources: {
    'esri-light-gray': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      ],
      tileSize: 256,
      attribution: '&copy; Esri &copy; OpenStreetMap contributors &copy; Zambia Revenue Authority'
    }
  },
  layers: [
    {
      id: 'esri-light-base',
      type: 'raster',
      source: 'esri-light-gray',
      minzoom: 0,
      maxzoom: 20
    }
  ]
};

class SentinelMapEngine {
  /**
   * @param {string} containerId - DOM ID of map container
   * @param {object} options - Optional configuration overrides
   */
  constructor(containerId = 'sentinel-map', options = {}) {
    this.containerId = containerId;
    this.map = null;
    this.markers = new Map(); // truckId -> maplibregl.Marker
    this.truckTrails = new Map(); // truckId -> Array<[lng, lat]>
    this.borderMarkers = [];
    this.isLoaded = false;
    this.pendingTrucks = [];
    this.is3D = true;
    this.currentTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('sentinel_theme_v2')) || 'light';

    // Tactical defaults centered on Zambia
    this.defaultCenter = [28.8, -14.4]; // [lng, lat]
    this.defaultZoom = 6.2;
    this.defaultPitch = 38; // 3D drone angle
    this.defaultBearing = -8;
    this.options = options;
  }

  /**
   * Initialize MapLibre GL JS map instance
   */
  init() {
    const el = document.getElementById(this.containerId);
    if (!el) {
      console.error(`SentinelMapEngine: Container #${this.containerId} not found.`);
      return this;
    }

    if (typeof window.maplibregl === 'undefined') {
      console.error('SentinelMapEngine: MapLibre GL JS library not loaded on page.');
      return this;
    }

    const initialStyle = this.currentTheme === 'light' ? TACTICAL_LIGHT_STYLE : TACTICAL_DARK_STYLE;

    this.map = new window.maplibregl.Map({
      container: this.containerId,
      style: initialStyle,
      center: this.defaultCenter,
      zoom: this.defaultZoom,
      pitch: this.defaultPitch,
      bearing: this.defaultBearing,
      minZoom: 4.8,
      maxZoom: 18,
      attributionControl: false
    });

    // Add Navigation and Scale Controls
    this.map.addControl(
      new window.maplibregl.NavigationControl({
        visualizePitch: true,
        showCompass: true
      }),
      'top-right'
    );

    this.map.addControl(
      new window.maplibregl.ScaleControl({
        maxWidth: 120,
        unit: 'metric'
      }),
      'bottom-left'
    );

    // Error handling: gracefully switch to ESRI canvas if OpenFreeMap is blocked
    this.map.on('error', (e) => {
      if (e && e.error && e.error.status === 404 && !this._hasFallenBack) {
        this._hasFallenBack = true;
        console.warn('MapLibre GL: Falling back to tactical raster canvas.');
        try {
          const fallback = this.currentTheme === 'light' ? TACTICAL_FALLBACK_LIGHT_STYLE : TACTICAL_FALLBACK_STYLE;
          this.map.setStyle(fallback);
        } catch (_) {}
      }
    });

    // When vector styles & raster tiles finish loading
    this.map.on('load', () => {
      this.isLoaded = true;
      this.setupCorridorsVectorLayers();
      this.setupBreadcrumbsSource();
      this.renderStrategicPosts();

      // Process any trucks queued prior to load event
      if (this.pendingTrucks.length > 0) {
        this.pendingTrucks.forEach(t => this.upsertTruckMarker(t));
        this.pendingTrucks = [];
      }

      console.log('✅ ZRA Sentinel MapLibre GL JS Map Engine loaded (WebGL Active).');
    });

    return this;
  }

  /**
   * Switch tactical map theme dynamically between Dark and Light Positron
   * @param {string} theme - 'dark' | 'light'
   */
  setMapTheme(theme) {
    if (!this.map) return;
    this.currentTheme = theme;
    const targetStyle = theme === 'light' ? TACTICAL_LIGHT_STYLE : TACTICAL_DARK_STYLE;
    this.map.setStyle(targetStyle);
    this.map.once('style.load', () => {
      this.setupCorridorsVectorLayers();
      this.setupBreadcrumbsSource();
      console.log(`🗺️ Sentinel Map theme updated: ${theme}`);
    });
  }

  /**
   * Set up GeoJSON layers for Zambian transit corridors
   */
  setupCorridorsVectorLayers() {
    if (!this.map.getSource('transit-corridors')) {
      this.map.addSource('transit-corridors', {
        type: 'geojson',
        data: TRANSIT_CORRIDORS_GEOJSON
      });

      // 1. Wide Glowing Geofence Buffer (Safety envelope)
      this.map.addLayer({
        id: 'corridors-buffer-glow',
        type: 'line',
        source: 'transit-corridors',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#FFD700',
          'line-width': 18,
          'line-opacity': 0.16,
          'line-blur': 6
        }
      });

      // 2. High-contrast route casing
      this.map.addLayer({
        id: 'corridors-casing',
        type: 'line',
        source: 'transit-corridors',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#FFD700',
          'line-width': 4.5,
          'line-opacity': 0.45
        }
      });

      // 3. Inner Pulsing Core Line (Cyan transit vector)
      this.map.addLayer({
        id: 'corridors-core',
        type: 'line',
        source: 'transit-corridors',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': '#00e5ff',
          'line-width': 2.5,
          'line-dasharray': [4, 2],
          'line-opacity': 0.95
        }
      });
    }
  }

  /**
   * Set up historical breadcrumbs trail GeoJSON source
   */
  setupBreadcrumbsSource() {
    if (!this.map.getSource('truck-trails')) {
      this.map.addSource('truck-trails', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: []
        }
      });

      this.map.addLayer({
        id: 'truck-trails-layer',
        type: 'line',
        source: 'truck-trails',
        layout: {
          'line-join': 'round',
          'line-cap': 'round'
        },
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'status'], 'alert'],
            '#ff5252',
            ['==', ['get', 'status'], 'warning'],
            '#ffb74d',
            '#4CAF50'
          ],
          'line-width': 2.5,
          'line-opacity': 0.7,
          'line-dasharray': [2, 1]
        }
      });
    }
  }

  /**
   * Render border posts and customs hubs on map using MapLibre Markers
   */
  renderStrategicPosts() {
    ZAMBIA_STRATEGIC_POSTS.forEach(post => {
      const isCustomsHQ = post.type === 'Customs Command';
      const el = document.createElement('div');
      el.className = 'border-post-marker';
      el.innerHTML = `
        <div class="border-post-badge" style="
          width: ${isCustomsHQ ? '28px' : '20px'};
          height: ${isCustomsHQ ? '28px' : '20px'};
          background: ${isCustomsHQ ? 'var(--royal-gold)' : 'var(--sentinel-navy)'};
          border: 2px solid ${isCustomsHQ ? 'var(--sentinel-navy)' : 'var(--royal-gold)'};
          color: ${isCustomsHQ ? 'var(--sentinel-navy)' : 'var(--royal-gold)'};
          font-size: ${isCustomsHQ ? '12px' : '10px'};
        ">
          <i class="fa-solid ${isCustomsHQ ? 'fa-building-shield' : 'fa-flag'}"></i>
        </div>
        <div class="border-post-label">${post.name.split(' (')[0]}</div>
      `;

      const popup = new window.maplibregl.Popup({
        offset: 18,
        closeButton: true,
        closeOnClick: false,
        className: 'sentinel-tactical-popup'
      }).setHTML(`
        <div class="map-popup-header">
          <i class="fa-solid fa-building-shield"></i> ${post.name}
        </div>
        <div class="map-popup-row">
          <span>Facility Code:</span>
          <strong style="color: var(--royal-gold); font-family: monospace;">${post.code}</strong>
        </div>
        <div class="map-popup-row">
          <span>Facility Type:</span>
          <strong>${post.type}</strong>
        </div>
        <div class="map-popup-row">
          <span>Geofence Gate:</span>
          <span style="color: var(--frosted-grass); font-weight: 700;">ACTIVE RFID & ANPR</span>
        </div>
        <div class="map-popup-row">
          <span>Clearance Bay:</span>
          <span>Inbound & Outbound Gates Online</span>
        </div>
      `);

      const marker = new window.maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat(post.coords)
        .setPopup(popup)
        .addTo(this.map);

      this.borderMarkers.push(marker);
    });
  }

  /**
   * Create or update a custom HTML vehicle marker on MapLibre
   * @param {object} truckData 
   */
  upsertTruckMarker(truckData) {
    if (!this.isLoaded) {
      this.pendingTrucks.push(truckData);
      return;
    }

    const { id, plate, lat, lng, status, speed, heading } = truckData;
    const coords = [lng, lat]; // MapLibre takes [lng, lat]

    // Track breadcrumbs
    if (!this.truckTrails.has(id)) {
      this.truckTrails.set(id, [coords]);
    } else {
      const trail = this.truckTrails.get(id);
      trail.push(coords);
      if (trail.length > 25) trail.shift();
    }
    this.refreshTrailsSource();

    if (this.markers.has(id)) {
      const marker = this.markers.get(id);
      marker.setLngLat(coords);

      const el = marker.getElement();
      if (el) {
        // Update pin status
        const pin = el.querySelector('.truck-marker-pin');
        if (pin) {
          pin.className = `truck-marker-pin ${status}`;
          pin.style.transform = `rotate(${heading || 0}deg)`;
        }

        // Update popup HTML
        const popup = marker.getPopup();
        if (popup) {
          popup.setHTML(this.buildPopupHtml(truckData));
        }
      }
    } else {
      // Create New Marker Element
      const el = document.createElement('div');
      el.className = 'sentinel-marker-wrapper';
      el.id = `marker-${id}`;

      let iconClass = 'fa-truck-moving';
      if (status === 'alert') iconClass = 'fa-triangle-exclamation';
      else if (status === 'warning') iconClass = 'fa-truck-fast';

      el.innerHTML = `
        <div class="truck-marker-pin ${status}" style="transform: rotate(${heading || 0}deg);" title="${plate}">
          <i class="fa-solid ${iconClass}"></i>
        </div>
        <div class="truck-plate-label">
          <span>${plate}</span>
          <span style="color: var(--royal-gold); font-size: 8px;">${speed}k</span>
        </div>
      `;

      // Click to focus truck in hub controller
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.hubController) {
          window.hubController.focusTruck(id);
        }
      });

      const popup = new window.maplibregl.Popup({
        offset: 25,
        closeButton: true,
        className: 'sentinel-tactical-popup'
      }).setHTML(this.buildPopupHtml(truckData));

      const marker = new window.maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat(coords)
        .setPopup(popup)
        .addTo(this.map);

      this.markers.set(id, marker);
    }
  }

  /**
   * Update all vehicle breadcrumb trails on the GeoJSON source
   */
  refreshTrailsSource() {
    if (!this.map || !this.map.getSource('truck-trails')) return;

    const features = [];
    this.truckTrails.forEach((coords, truckId) => {
      if (coords.length > 1) {
        features.push({
          type: 'Feature',
          properties: {
            truckId,
            status: 'safe'
          },
          geometry: {
            type: 'LineString',
            coordinates: coords
          }
        });
      }
    });

    this.map.getSource('truck-trails').setData({
      type: 'FeatureCollection',
      features
    });
  }

  /**
   * Set display visibility for a specific truck
   * @param {string} truckId 
   * @param {boolean} isVisible 
   */
  setTruckVisibility(truckId, isVisible) {
    if (this.markers.has(truckId)) {
      const marker = this.markers.get(truckId);
      const el = marker.getElement();
      if (el) {
        el.style.display = isVisible ? 'flex' : 'none';
      }
    }
  }

  /**
   * Tactical info popup template
   */
  buildPopupHtml(data) {
    const statusColor = data.status === 'alert' ? '#ff5252' : (data.status === 'warning' ? '#ffb74d' : '#4CAF50');
    return `
      <div style="min-width: 220px;">
        <div class="map-popup-header">
          <i class="fa-solid fa-truck"></i> ${data.plate}
        </div>
        <div class="map-popup-row">
          <span>Tracking ID:</span>
          <strong style="color: var(--royal-gold); font-family: monospace;">${data.id}</strong>
        </div>
        <div class="map-popup-row">
          <span>E-Seal Barcode:</span>
          <strong style="color: var(--royal-gold); font-family: monospace;">${data.sealId || 'ZRA-SEAL-9901'}</strong>
        </div>
        <div class="map-popup-row">
          <span>Consignment:</span>
          <strong>${data.cargo || 'Refined Copper Anodes'}</strong>
        </div>
        <div class="map-popup-row">
          <span>Commercial Driver:</span>
          <strong>${data.driver || 'Moses Tembo'}</strong>
        </div>
        <div class="map-popup-row">
          <span>Speed & Telemetry:</span>
          <strong>${data.speed || 0} km/h · ${data.battery || 95}% Batt</strong>
        </div>
        <div class="map-popup-row">
          <span>Transit Corridor:</span>
          <strong>${data.corridor || 'Copperbelt Transit T2'}</strong>
        </div>
        <div class="map-popup-row">
          <span>Security Status:</span>
          <strong style="color: ${statusColor}; text-transform: uppercase;">${data.status}</strong>
        </div>
        <div style="margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); display: flex; gap: 6px;">
          <button onclick="window.hubController && window.hubController.focusTruck('${data.id}')" style="
            background: var(--royal-gold);
            color: var(--sentinel-navy);
            border: none;
            padding: 5px 10px;
            font-size: 11px;
            font-weight: 700;
            border-radius: 3px;
            cursor: pointer;
            flex: 1;
          ">
            <i class="fa-solid fa-crosshairs"></i> Target HUD
          </button>
          <button onclick="window.hubController && window.hubController.triggerEmergencyAlert('${data.id}')" style="
            background: var(--crimson-alert);
            color: #fff;
            border: none;
            padding: 5px 10px;
            font-size: 11px;
            font-weight: 700;
            border-radius: 3px;
            cursor: pointer;
          ">
            <i class="fa-solid fa-power-off"></i> Halt
          </button>
        </div>
      </div>
    `;
  }

  /**
   * Pan and zoom camera with 3D tactical angle directly to a vehicle
   * @param {string} truckId 
   */
  focusOnTruck(truckId) {
    if (this.markers.has(truckId)) {
      const marker = this.markers.get(truckId);
      const lngLat = marker.getLngLat();
      
      this.map.flyTo({
        center: [lngLat.lng, lngLat.lat],
        zoom: 12.5,
        pitch: 52,
        bearing: -15,
        duration: 1600,
        essential: true
      });

      marker.togglePopup();
    }
  }

  /**
   * Zoom to predefined Zambian transit corridors with 3D camera angles
   * @param {string} corridorKey 
   */
  zoomToCorridor(corridorKey) {
    if (!this.map) return;

    switch (corridorKey) {
      case 'copperbelt':
        this.map.flyTo({
          center: [28.45, -13.2],
          zoom: 8.6,
          pitch: 48,
          bearing: -14,
          duration: 1500
        });
        break;
      case 'chirundu':
        this.map.flyTo({
          center: [28.8525, -16.0394],
          zoom: 12.0,
          pitch: 55,
          bearing: -22,
          duration: 1500
        });
        break;
      case 'great_north':
        this.map.flyTo({
          center: [31.2, -11.6],
          zoom: 7.8,
          pitch: 45,
          bearing: 15,
          duration: 1500
        });
        break;
      case 'southern':
        this.map.flyTo({
          center: [26.6, -16.8],
          zoom: 8.4,
          pitch: 44,
          bearing: -18,
          duration: 1500
        });
        break;
      case 'zambia':
      default:
        this.resetView();
        break;
    }
  }

  /**
   * Reset view to entire Zambia overview
   */
  resetView() {
    if (!this.map) return;
    this.map.flyTo({
      center: this.defaultCenter,
      zoom: this.defaultZoom,
      pitch: this.defaultPitch,
      bearing: this.defaultBearing,
      duration: 1400
    });
  }

  /**
   * Toggle between 3D Drone Perspective and 2D Orthogonal View
   */
  toggle3DPerspective() {
    if (!this.map) return this.is3D;
    this.is3D = !this.is3D;

    if (this.is3D) {
      this.map.easeTo({
        pitch: 54,
        bearing: -18,
        duration: 1000
      });
    } else {
      this.map.easeTo({
        pitch: 0,
        bearing: 0,
        duration: 1000
      });
    }
    return this.is3D;
  }
}

// Global hook
window.SentinelMapEngine = SentinelMapEngine;
