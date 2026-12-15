// App.js 
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AUTH_UNAUTHORIZED_EVENT } from './api/googleSheets';
// Import your components/pages
import LoginPage from './pages/LoginPage';
import LandingPage from './pages/LandingPage';
import InventoryTablePage from './pages/InventoryTablePage';
import NotFoundPage from './pages/NotFoundPage';
import Navbar from './components/Navbar'; 

// --- Context for Global State Management ---
export const AuthContext = React.createContext();
const LAST_ACTIVITY_STORAGE_KEY = 'lastActivity';
const INACTIVITY_TIMEOUT = 60 * 60 * 1000;
const ACTIVITY_SYNC_INTERVAL = 30 * 1000;

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const tokenRef = useRef(token);
  tokenRef.current = token;

  const logout = useCallback(() => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('userProfile');
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
    setToken(null);
    setTokenExpiresAt(null);
    setUserProfile(null);
  }, []);

  useEffect(() => {
    // Remove credentials left by older versions that persisted them in localStorage.
    localStorage.removeItem('authToken');
    localStorage.removeItem('userProfile');
  }, []);

  useEffect(() => {
    if (!token) return;

    let timer;
    const checkInactivity = () => {
      clearTimeout(timer);
      const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
      const inactivityRemaining = INACTIVITY_TIMEOUT - (Date.now() - lastActivity);
      const tokenRemaining = tokenExpiresAt ? tokenExpiresAt - Date.now() : Infinity;
      const remaining = Math.min(inactivityRemaining, tokenRemaining);

      if (!lastActivity || remaining <= 0) {
        logout();
        return;
      }
      timer = setTimeout(checkInactivity, remaining);
    };
    const recordActivity = () => {
      const now = Date.now();
      const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
      if (!lastActivity || now - lastActivity >= INACTIVITY_TIMEOUT ||
          (tokenExpiresAt && now >= tokenExpiresAt)) {
        logout();
        return;
      }

      if (now - lastActivity < ACTIVITY_SYNC_INTERVAL) {
        return;
      }

      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now));
      checkInactivity();
    };
    const handleStorage = (event) => {
      if (event.key === LAST_ACTIVITY_STORAGE_KEY || event.key === null) {
        checkInactivity();
      }
    };
    const activityEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart'];
    activityEvents.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }));
    window.addEventListener('focus', checkInactivity);
    document.addEventListener('visibilitychange', checkInactivity);
    window.addEventListener('storage', handleStorage);
    checkInactivity();

    return () => {
      clearTimeout(timer);
      activityEvents.forEach((event) => window.removeEventListener(event, recordActivity));
      window.removeEventListener('focus', checkInactivity);
      document.removeEventListener('visibilitychange', checkInactivity);
      window.removeEventListener('storage', handleStorage);
    };
  }, [token, tokenExpiresAt, logout]);

  useEffect(() => {
    const handleUnauthorized = (event) => {
      if (event.detail?.token === tokenRef.current) {
        logout();
      }
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [logout]);

  const value = useMemo(() => ({
    isAuthenticated: !!token,
    token,
    userProfile,
    login: (newToken, expiresInSeconds) => {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
      setToken(newToken);
      const expiresIn = Number(expiresInSeconds);
      setTokenExpiresAt(
        Number.isFinite(expiresIn) && expiresIn > 0
          ? Date.now() + expiresIn * 1000
          : null,
      );
    },
    setUserProfile: (profile) => {
      setUserProfile(profile);
    },
    logout,
  }), [token, userProfile, logout]);

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}


// --- Protected Route Component (The Gatekeeper) ---
const ProtectedRoute = ({ element }) => {
    const { isAuthenticated } = useContext(AuthContext);

    // If not authenticated, redirect them to the login page
    if (!isAuthenticated) {
        return <Navigate to="/login" />;
    }

    // Otherwise, render the intended element
    return element; 
};


function App() {
  return (
    <AuthProvider>
      {/* Use BrowserRouter to enable routing */}
      <BrowserRouter>
        <Navbar /> {/* Navbar is visible on all pages */}
        <Routes>
          {/* Public Route: Accessible by anyone */}
          <Route path="/login" element={<LoginPage />} /> 

          {/* One page per entry in orgInfo.inventory */}
          <Route
            path="/inventory/:inventoryName"
            element={<ProtectedRoute element={<InventoryTablePage />} />}
          />

          {/* Default/Home Route */}
          <Route path="/" element={<LandingPage />} />

          <Route path="*" element={<NotFoundPage />} />

        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
