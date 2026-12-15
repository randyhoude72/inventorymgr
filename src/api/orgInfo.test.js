import { afterEach, describe, expect, test, vi } from 'vitest';

describe('loadOrgInfo', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    vi.resetModules();
  });

  test('fetches orgConfig.json with cache: no-cache so redeployments revalidate immediately', async () => {
    const mockConfig = { name: 'Troop 323' };
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockConfig,
    });

    const { loadOrgInfo } = await import('./orgInfo');
    const result = await loadOrgInfo();

    expect(result).toEqual(mockConfig);
    expect(global.fetch).toHaveBeenCalledWith(
      '/config/orgConfig.json',
      { cache: 'no-cache' }
    );
  });

  test('clears cached promise on failure so subsequent calls retry', async () => {
    const mockConfig = { name: 'Troop 323' };
    global.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => mockConfig });

    const { loadOrgInfo } = await import('./orgInfo');
    await expect(loadOrgInfo()).rejects.toThrow('Unable to load organization configuration: 500');
    await expect(loadOrgInfo()).resolves.toEqual(mockConfig);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
