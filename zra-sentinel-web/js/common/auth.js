/**
 * ZRA SENTINEL - Authentication & Session Guard Module
 * Simulates role-based access control for:
 * 1. Customs / Police ('police') -> dashboard-hub.html
 * 2. Systems Engineer ('engineer') -> dashboard-engineer.html
 * 3. Border Ops Officer ('border') -> dashboard-gate.html
 */

const AUTH_STORAGE_KEY = 'zra_sentinel_session';

const DEMO_USERS = {
  police: {
    username: 'police',
    role: 'Customs & Police Interceptor',
    roleKey: 'police',
    name: 'Insp. Mwamba Chilufya',
    badgeId: 'ZP-8842',
    station: 'Lusaka Central Command',
    redirectUrl: 'dashboard-hub.html'
  },
  engineer: {
    username: 'engineer',
    role: 'Hardware & IoT Engineer',
    roleKey: 'engineer',
    name: 'Eng. Kondwani Banda',
    badgeId: 'ZRA-ENG-049',
    station: 'Tech Ops HQ (Chilanga)',
    redirectUrl: 'dashboard-engineer.html'
  },
  border: {
    username: 'border',
    role: 'Border Operations Officer',
    roleKey: 'border',
    name: 'Officer Thandiwe Zulu',
    badgeId: 'ZRA-BDR-112',
    station: 'Chirundu One-Stop Border Post',
    redirectUrl: 'dashboard-gate.html'
  }
};

const REGISTERED_USERS_KEY = 'zra_sentinel_registered_users';

function getRegisteredUsers() {
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function saveRegisteredUser(user) {
  const users = getRegisteredUsers();
  users.push(user);
  localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(users));
}

/**
 * Register a new officer account dynamically
 */
function registerUser(userData) {
  const roleKey = userData.roleKey || 'police';
  let redirectUrl = 'dashboard-hub.html';
  let roleTitle = 'Customs & Police Interceptor';

  if (roleKey === 'engineer') {
    redirectUrl = 'dashboard-engineer.html';
    roleTitle = 'Hardware & IoT Diagnostic Engineer';
  } else if (roleKey === 'border') {
    redirectUrl = 'dashboard-gate.html';
    roleTitle = 'Border Operations Clearance Officer';
  }

  const newOfficer = {
    username: userData.email.split('@')[0].toLowerCase(),
    email: userData.email,
    password: userData.password,
    name: userData.name,
    role: roleTitle,
    roleKey: roleKey,
    badgeId: userData.badgeId || (roleKey === 'police' ? 'ZP-9042' : (roleKey === 'engineer' ? 'ZRA-ENG-108' : 'ZRA-BDR-220')),
    station: userData.station || (roleKey === 'police' ? 'Lusaka Highway Patrol' : (roleKey === 'engineer' ? 'Central Diagnostics Lab' : 'Chirundu Border Bay')),
    details: userData.details || {},
    redirectUrl: redirectUrl,
    loginTimestamp: new Date().toISOString()
  };

  saveRegisteredUser(newOfficer);
  sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newOfficer));
  return newOfficer;
}

/**
 * Direct synchronous mock login for 1-click clearance
 */
function mockLogin(role) {
  const cleanRole = (role || '').trim().toLowerCase();
  const user = DEMO_USERS[cleanRole];
  if (user) {
    const sessionPayload = {
      ...user,
      loginTimestamp: new Date().toISOString()
    };
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionPayload));
    window.location.href = user.redirectUrl;
    return true;
  }
  return false;
}

/**
 * Perform login simulation against Demo Users and Registered Officers
 */
function handleLogin(identifier, password) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const cleanId = (identifier || '').trim().toLowerCase();
      if (!cleanId) {
        return resolve({ success: false, message: 'Please enter your Service ID, Email, or Role.' });
      }

      // Check Demo Users first
      if (DEMO_USERS[cleanId]) {
        const matched = DEMO_USERS[cleanId];
        const sessionPayload = {
          ...matched,
          loginTimestamp: new Date().toISOString()
        };
        sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionPayload));
        return resolve({ success: true, user: sessionPayload });
      }

      // Check registered users in local storage
      const registered = getRegisteredUsers();
      const found = registered.find(u => 
        (u.username && u.username.toLowerCase() === cleanId) ||
        (u.email && u.email.toLowerCase() === cleanId) ||
        (u.badgeId && u.badgeId.toLowerCase() === cleanId)
      );

      if (found) {
        if (password && found.password && found.password !== password) {
          return resolve({ success: false, message: 'Authentication failed. Incorrect passcode entered.' });
        }
        const sessionPayload = {
          ...found,
          loginTimestamp: new Date().toISOString()
        };
        sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionPayload));
        return resolve({ success: true, user: sessionPayload });
      }

      return resolve({
        success: false,
        message: 'Officer credentials not recognized. Enter "police", "engineer", "border", or your registered email.'
      });
    }, 250);
  });
}

/**
 * Retrieve active session user (or auto-provision police as safe fallback)
 */
function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
    
    // Auto provision default user so pages load without forced bounce if opened directly
    const defaultUser = {
      ...DEMO_USERS.police,
      loginTimestamp: new Date().toISOString()
    };
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(defaultUser));
    return defaultUser;
  } catch (err) {
    console.error('Failed to parse session:', err);
    return null;
  }
}

/**
 * Logout and clear session
 */
function handleLogout() {
  sessionStorage.removeItem(AUTH_STORAGE_KEY);
  window.location.href = 'index.html';
}

/**
 * Route guard to check user and update UI elements
 */
function checkAuthGuard(allowedRoles) {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = 'index.html';
    return null;
  }

  updateUserUI(user);
  return user;
}

/**
 * Update UI elements across headers and badges
 */
function updateUserUI(user) {
  const updateElements = () => {
    const nameEl = document.getElementById('session-user-name');
    const roleEl = document.getElementById('session-user-role');
    const badgeEl = document.getElementById('session-user-badge');
    const stationEl = document.getElementById('session-user-station');

    if (nameEl) nameEl.textContent = user.name;
    if (roleEl) roleEl.textContent = user.role;
    if (badgeEl) badgeEl.textContent = user.badgeId;
    if (stationEl) stationEl.textContent = user.station;

    const logoutBtns = document.querySelectorAll('#btn-logout, .btn-logout');
    logoutBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        handleLogout();
      });
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateElements);
  } else {
    updateElements();
  }
}

const authModule = {
  login: handleLogin,
  mockLogin: mockLogin,
  registerUser: registerUser,
  getRegisteredUsers: getRegisteredUsers,
  logout: handleLogout,
  getCurrentUser: getCurrentUser,
  checkAuthGuard: checkAuthGuard,
  DEMO_USERS: DEMO_USERS
};

window.SentinelAuth = authModule;
window.ZRASentinelAuth = authModule;
