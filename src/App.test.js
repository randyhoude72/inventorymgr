import React, { useContext } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AuthContext, AuthProvider } from './App';

jest.mock('react-router-dom', () => ({}));
jest.mock('./pages/LoginPage', () => () => null);
jest.mock('./pages/LandingPage', () => () => null);
jest.mock('./pages/InventoryTablePage', () => () => null);
jest.mock('./pages/NotFoundPage', () => () => null);
jest.mock('./components/Navbar', () => () => null);

const HOUR = 60 * 60 * 1000;

function SessionControls() {
  const { isAuthenticated, login, logout, setUserProfile } = useContext(AuthContext);
  return (
    <>
      <div>{isAuthenticated ? 'Signed in' : 'Signed out'}</div>
      <button onClick={() => {
        login('token');
        setUserProfile({ username: 'User' });
      }}>Sign in</button>
      <button onClick={logout}>Sign out</button>
    </>
  );
}

beforeEach(() => {
  localStorage.clear();
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
});

afterEach(() => {
  jest.useRealTimers();
});

test('logs out after one hour of inactivity and clears session data', () => {
  render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));

  act(() => jest.advanceTimersByTime(HOUR - 1));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('userProfile')).toBeNull();
  expect(localStorage.getItem('lastActivity')).toBeNull();
});

test('user activity resets the inactivity deadline', () => {
  render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));
  act(() => jest.advanceTimersByTime(HOUR - 1000));
  fireEvent.keyDown(window, { key: 'a' });
  act(() => jest.advanceTimersByTime(HOUR - 1));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('does not restore a session that expired while the app was closed', () => {
  localStorage.setItem('authToken', 'token');
  localStorage.setItem('userProfile', JSON.stringify({ username: 'User' }));
  localStorage.setItem('lastActivity', String(Date.now() - HOUR));
  render(<AuthProvider><SessionControls /></AuthProvider>);
  expect(screen.getByText('Signed out')).toBeInTheDocument();
  expect(localStorage.getItem('authToken')).toBeNull();
  expect(localStorage.getItem('userProfile')).toBeNull();
});

test('preserves the original inactivity deadline after a reload', () => {
  const { unmount } = render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));
  act(() => jest.advanceTimersByTime(HOUR - 1000));
  unmount();
  render(<AuthProvider><SessionControls /></AuthProvider>);
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('checks elapsed time when a suspended tab becomes active', () => {
  render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));
  jest.setSystemTime(Date.now() + HOUR);
  fireEvent.focus(window);
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('activity after the deadline cannot revive a suspended session', () => {
  render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));
  jest.setSystemTime(Date.now() + HOUR);
  fireEvent.keyDown(window, { key: 'a' });
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('gives existing sessions without activity data an hour', () => {
  localStorage.setItem('authToken', 'token');
  render(<AuthProvider><SessionControls /></AuthProvider>);
  act(() => jest.advanceTimersByTime(HOUR - 1));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  act(() => jest.advanceTimersByTime(1));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});

test('respects activity and logout in another tab', () => {
  render(<AuthProvider><SessionControls /></AuthProvider>);
  fireEvent.click(screen.getByText('Sign in'));
  act(() => jest.advanceTimersByTime(HOUR - 1000));
  localStorage.setItem('lastActivity', String(Date.now()));
  fireEvent(window, new StorageEvent('storage', { key: 'lastActivity' }));
  act(() => jest.advanceTimersByTime(1000));
  expect(screen.getByText('Signed in')).toBeInTheDocument();
  localStorage.removeItem('authToken');
  fireEvent(window, new StorageEvent('storage', { key: 'authToken' }));
  expect(screen.getByText('Signed out')).toBeInTheDocument();
});
