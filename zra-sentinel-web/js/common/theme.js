/**
 * ZRA SENTINEL - Theme Engine (Light & Dark Mode)
 * Persists theme preference across modules and syncs MapLibre GL GIS styles.
 */

(function() {
  // Apply saved theme immediately to prevent FOIC (Flash of Incorrect Colors)
  const savedTheme = localStorage.getItem('sentinel_theme_v2') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
})();

function getActiveTheme() {
  return document.documentElement.getAttribute('data-theme') || 'light';
}

function updateThemeUI(theme) {
  const toggleBtns = document.querySelectorAll('#btn-theme-toggle, .btn-theme-toggle');
  toggleBtns.forEach(btn => {
    const showLabel = btn.hasAttribute('data-show-label') || !!btn.querySelector('.theme-text-label');
    if (showLabel) {
      btn.setAttribute('data-show-label', 'true');
    }
    if (theme === 'light') {
      btn.innerHTML = '<i class="fa-solid fa-moon" style="color: #002b36;"></i>' + (showLabel ? '<span class="theme-text-label" style="font-size: 0.75rem; font-weight: 600; margin-left: 5px;">Dark</span>' : '');
      btn.setAttribute('title', 'Switch to Tactical Dark Mode');
    } else {
      btn.innerHTML = '<i class="fa-solid fa-sun" style="color: var(--royal-gold);"></i>' + (showLabel ? '<span class="theme-text-label" style="font-size: 0.75rem; font-weight: 600; margin-left: 5px;">Solarized White</span>' : '');
      btn.setAttribute('title', 'Switch to Solarized White Mode');
    }
  });
}

function toggleTheme() {
  const current = getActiveTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('sentinel_theme_v2', next);
  updateThemeUI(next);

  // Dispatch global theme change event
  window.dispatchEvent(new CustomEvent('sentinel-theme-change', { detail: { theme: next } }));

  // If map engine is active on Sentinel Hub, update map style
  if (window.hubController && window.hubController.mapEngine) {
    window.hubController.mapEngine.setMapTheme(next);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const current = getActiveTheme();
  updateThemeUI(current);

  const toggleBtns = document.querySelectorAll('#btn-theme-toggle, .btn-theme-toggle');
  toggleBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      toggleTheme();
    });
  });
});

window.SentinelTheme = {
  getTheme: getActiveTheme,
  toggle: toggleTheme,
  updateUI: updateThemeUI
};
