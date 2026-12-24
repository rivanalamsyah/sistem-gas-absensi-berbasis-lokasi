/**
 * State Store Frontend Terpusat
 */
window.AppState = (function () {
  const STORAGE_KEY = 'ems_attendance_session_token';

  const state = {
    token: sessionStorage.getItem(STORAGE_KEY) || null,
    session: null, // { userId, employeeId, username, fullName, employeeCode, roleCode, departmentName, permissions[] }
    currentRoute: 'login',
    pendingCounts: {
      leaves: 0,
      corrections: 0
    },
    mobileDrawerOpen: false
  };

  function setToken(token) {
    state.token = token;
    if (token) {
      sessionStorage.setItem(STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  function setSession(session) {
    state.session = session;
  }

  function clearAuth() {
    setToken(null);
    state.session = null;
    state.currentRoute = 'login';
  }

  function isAdmin() {
    return state.session && state.session.roleCode === 'ADMIN';
  }

  function isEmployee() {
    return state.session && state.session.roleCode === 'EMPLOYEE';
  }

  return {
    state,
    setToken,
    setSession,
    clearAuth,
    isAdmin,
    isEmployee
  };
})();
