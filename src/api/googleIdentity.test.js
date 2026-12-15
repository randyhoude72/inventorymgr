import { beforeEach, describe, expect, test, vi } from 'vitest';

describe('loadGoogleIdentity', () => {
  beforeEach(() => {
    delete window.google;
    document
      .querySelectorAll('script[src="https://accounts.google.com/gsi/client"]')
      .forEach((script) => script.remove());
    vi.resetModules();
  });

  test('shares one script load among concurrent callers', async () => {
    const { loadGoogleIdentity: load } = await import('./googleIdentity');
    const first = load();
    const second = load();
    const scripts = document.querySelectorAll(
      'script[src="https://accounts.google.com/gsi/client"]',
    );

    expect(first).toBe(second);
    expect(scripts).toHaveLength(1);

    window.google = { accounts: { oauth2: {} } };
    scripts[0].dispatchEvent(new Event('load'));

    await expect(first).resolves.toBe(window.google);
  });
});
