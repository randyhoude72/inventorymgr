// App.js 
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
// Import your components/pages
import LoginPage from './pages/LoginPage';
import LandingPage from './pages/LandingPage';
import InventoryTablePage from './pages/InventoryTablePage';
import NotFoundPage from './pages/NotFoundPage';
import Navbar from './components/Navbar'; 

// --- Context for Global State Management ---
export const AuthContext = React.createContext();
const USER_PROFILE_STORAGE_KEY = 'userProfile';
const LAST_ACTIVITY_STORAGE_KEY = 'lastActivity';
const INACTIVITY_TIMEOUT = 60 * 60 * 1000;

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    const storedToken = localStorage.getItem('authToken');
    const lastActivity = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (storedToken && lastActivity && Date.now() - Number(lastActivity) >= INACTIVITY_TIMEOUT) {
      localStorage.removeItem('authToken');
      localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
      localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
      return null;
    }
    if (storedToken && !lastActivity) {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
    }
    return storedToken;
  });
  const [userProfile, setUserProfile] = useState(() => {
    const storedProfile = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
    return storedProfile ? JSON.parse(storedProfile) : null;
  });

  const logout = useCallback(() => {
    localStorage.removeItem('authToken');
    localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
    setToken(null);
    setUserProfile(null);
  }, []);

  useEffect(() => {
    if (!token) return;

    let timer;
    const checkInactivity = () => {
      clearTimeout(timer);
      if (!localStorage.getItem('authToken')) {
        logout();
        return;
      }
      const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
      const remaining = INACTIVITY_TIMEOUT - (Date.now() - lastActivity);
      if (!lastActivity || remaining <= 0) {
        logout();
        return;
      }
      timer = setTimeout(checkInactivity, remaining);
    };
    const recordActivity = () => {
      const lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
      if (!localStorage.getItem('authToken') || !lastActivity ||
          Date.now() - lastActivity >= INACTIVITY_TIMEOUT) {
        logout();
        return;
      }
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
      checkInactivity();
    };
    const handleStorage = (event) => {
      if (event.key === 'authToken' || event.key === LAST_ACTIVITY_STORAGE_KEY || event.key === null) {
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
  }, [token, logout]);

  const value = useMemo(() => ({
    isAuthenticated: !!token,
    token,
    userProfile,
    login: (newToken) => {
      localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
      localStorage.setItem('authToken', newToken);
      setToken(newToken);
    },
    setUserProfile: (profile) => {
      localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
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
