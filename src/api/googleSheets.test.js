import { describe, expect, test, vi } from 'vitest';
import { AUTH_UNAUTHORIZED_EVENT, fetchWithAccessToken, quoteSheetTabName } from './googleSheets';

describe('Google Sheets helpers', () => {
  test('quotes tab names containing spaces and apostrophes', () => {
    expect(quoteSheetTabName("Camp Leaders' Roster")).toBe("'Camp Leaders'' Roster'");
  });

  test('emits an authorization event when Google returns 401', async () => {
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({ status: 401 });
    const listener = vi.fn();
    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, listener);

    try {
      await fetchWithAccessToken('/api', {}, 'expired-token');
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ detail: { token: 'expired-token' } }),
      );
    } finally {
      window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, listener);
      global.fetch = originalFetch;
    }
  });
});
