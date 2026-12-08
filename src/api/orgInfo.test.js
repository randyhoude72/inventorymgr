describe('loadOrgInfo', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.resetModules();
  });

  test('fetches orgConfig.json with cache: no-cache so redeployments revalidate immediately', async () => {
    const mockConfig = { name: 'Troop 323' };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => mockConfig,
    });

    const { loadOrgInfo } = require('./orgInfo');
    const result = await loadOrgInfo();

    expect(result).toEqual(mockConfig);
    expect(global.fetch).toHaveBeenCalledWith(
      '/public/config/orgConfig.json',
      { cache: 'no-cache' }
    );
  });

  test('clears cached promise on failure so subsequent calls retry', async () => {
    const mockConfig = { name: 'Troop 323' };
    global.fetch = jest.fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => mockConfig });

    const { loadOrgInfo } = require('./orgInfo');
    await expect(loadOrgInfo()).rejects.toThrow('Unable to load organization configuration: 500');
    await expect(loadOrgInfo()).resolves.toEqual(mockConfig);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
});
