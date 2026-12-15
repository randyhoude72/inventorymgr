import { beforeEach, describe, expect, test, vi } from 'vitest';
import { loadRoster } from './roster';

const mocks = vi.hoisted(() => ({
  loadOrgInfo: vi.fn(),
  fetchWithAccessToken: vi.fn(),
}));

vi.mock('./orgInfo', () => ({
  loadOrgInfo: mocks.loadOrgInfo,
}));

vi.mock('./googleSheets', () => ({
  fetchWithAccessToken: mocks.fetchWithAccessToken,
  quoteSheetTabName: (tabName) => `'${tabName.replace(/'/g, "''")}'`,
}));

describe('loadRoster', () => {
  beforeEach(() => {
    mocks.loadOrgInfo.mockReset().mockResolvedValue({
      rosterSheetId: 'roster-sheet-id',
      rosterTabName: "Camp Leaders' Roster",
    });
    mocks.fetchWithAccessToken.mockReset().mockResolvedValue({
      ok: true,
      json: async () => ({
        values: [
          ['Name', 'Email'],
          ['  Alex Scout  ', ' alex@example.com '],
          ['', 'guardian@example.com'],
          ['', ''],
        ],
      }),
    });
  });

  test('quotes the tab name and parses non-empty roster rows', async () => {
    await expect(loadRoster('access-token')).resolves.toEqual([
      { name: 'Alex Scout', email: 'alex@example.com' },
      { name: '', email: 'guardian@example.com' },
    ]);

    const [url, options, accessToken] = mocks.fetchWithAccessToken.mock.calls[0];
    expect(decodeURIComponent(url)).toContain("'Camp Leaders'' Roster'!A:B");
    expect(options).toEqual({});
    expect(accessToken).toBe('access-token');
  });

  test('rejects when the organization config has no roster sheet ID', async () => {
    mocks.loadOrgInfo.mockResolvedValue({ rosterTabName: 'Roster' });

    await expect(loadRoster('access-token')).rejects.toThrow(
      'Organization configuration does not include a roster sheet ID.',
    );
    expect(mocks.fetchWithAccessToken).not.toHaveBeenCalled();
  });

  test('surfaces Google Sheets response errors', async () => {
    mocks.fetchWithAccessToken.mockResolvedValue({
      ok: false,
      status: 403,
      text: async () => 'permission denied',
    });

    await expect(loadRoster('access-token')).rejects.toThrow(
      'Unable to load roster (403): permission denied',
    );
  });
});
