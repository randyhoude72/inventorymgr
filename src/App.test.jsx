import { useContext } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { AUTH_UNAUTHORIZED_EVENT } from './api/googleSheets';
import { AuthContext, AuthProvider } from './App';

vi.mock('react-router-dom', () => ({}));
vi.mock('./pages/LoginPage', () => ({ default: () => null }));
vi.mock('./pages/LandingPage', () => ({ default: () => null }));
vi.mock('./pages/InventoryTablePage', () => ({ default: () => null }));
vi.mock('./pages/NotFoundPage', () => ({ default: () => null }));
vi.mock('./components/Navbar', () => ({ default: () => null }));

const HOUR = 60 * 60 * 1000;

function SessionControls() {
  const { isAuthenticated, login, logout, setUserProfile } = useContext(AuthContext);
  return (
    <>
      <div>{isAuthenticated ? 'Signed in' : 'Signed out'}</div>
      <button
        onClick={() => {
          login('token');
          setUserProfile({ username: 'User' });
        }}
      >
        Sign in
      </button>
      <button onClick={() => login('short-lived-token', 1)}>Sign in briefly</button>
      <button onClick={logout}>Sign out</button>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

test('logs out after one hour of inactivity and clears session data', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));

  act(() => vi.advanceTimersByTime(HOUR - 1));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('userProfile')).toBeNull();
  expect(localStorage.getItem('lastActivity')).toBeNull();
});

test('user activity resets the inactivity deadline', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  act(() => vi.advanceTimersByTime(HOUR - 1000));
  fireEvent.keyDown(window, { key: 'a' });
  act(() => vi.advanceTimersByTime(HOUR - 1));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('logs out when the OAuth token expires before the inactivity timeout', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in briefly'));
  expect(screen.getByText('Signed in')).toBeInTheDocument();

  act(() => vi.advanceTimersByTime(1000));

  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('throttles cross-tab activity writes', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  const initialActivity = localStorage.getItem('lastActivity');

  fireEvent.mouseMove(window);
  expect(localStorage.getItem('lastActivity')).toBe(initialActivity);

  act(() => vi.advanceTimersByTime(30 * 1000));
  fireEvent.mouseMove(window);
  expect(localStorage.getItem('lastActivity')).toBe(String(Date.now()));
});

test('logs out when the active token receives a 401 response', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));

  act(() => {
    window.dispatchEvent(
      new CustomEvent(AUTH_UNAUTHORIZED_EVENT, {
        detail: { token: 'token' },
      }),
    );
  });

  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('does not restore credentials persisted by an older version', () => {
  localStorage.setItem('authToken', 'token');
  localStorage.setItem('userProfile', JSON.stringify({ username: 'User' }));
  localStorage.setItem('lastActivity', String(Date.now() - HOUR));
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  expect(screen.getByText('Signed out')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('userProfile')).toBeNull();
});

test('keeps OAuth credentials and profile data in memory only', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));

  expect(screen.getByText('Signed in')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('userProfile')).toBeNull();
});

test('does not restore an in-memory session after a reload', () => {
  const { unmount } = render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  act(() => vi.advanceTimersByTime(HOUR - 1000));
  unmount();
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('checks elapsed time when a suspended tab becomes active', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  vi.setSystemTime(Date.now() + HOUR);
  fireEvent.focus(window);
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('activity after the deadline cannot revive a suspended session', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  vi.setSystemTime(Date.now() + HOUR);
  fireEvent.keyDown(window, { key: 'a' });
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('does not restore legacy tokens without activity data', () => {
  localStorage.setItem('authToken', 'token');
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  expect(screen.getByText('Signed out')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
});

test('respects activity and logout in another tab', () => {
  render(
    <AuthProvider>
      <SessionControls />
    </AuthProvider>,
  );
  fireEvent.click(screen.getByText('Sign in'));
  act(() => vi.advanceTimersByTime(HOUR - 1000));
  localStorage.setItem('lastActivity', String(Date.now()));
  fireEvent(window, new StorageEvent('storage', { key: 'lastActivity' }));
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  localStorage.removeItem('lastActivity');
  fireEvent(window, new StorageEvent('storage', { key: 'lastActivity' }));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});
