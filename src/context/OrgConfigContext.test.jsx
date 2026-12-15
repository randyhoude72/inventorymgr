import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { loadOrgInfo } from '../api/orgInfo';
import { OrgConfigProvider, useOrgConfig } from './OrgConfigContext';

vi.mock('../api/orgInfo', () => ({
  loadOrgInfo: vi.fn(),
}));

function ConfigLabel() {
  const { orgInfo, isLoading, error } = useOrgConfig();

  if (isLoading) {
    return <span>Loading config</span>;
  }
  if (error) {
    return <span role="alert">Config failed</span>;
  }
  return <span>{orgInfo.name}</span>;
}

describe('OrgConfigProvider', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  test('shares one loaded config with every consumer', async () => {
    vi.mocked(loadOrgInfo).mockResolvedValue({ name: 'Troop 323' });

    render(
      <OrgConfigProvider>
        <ConfigLabel />
        <ConfigLabel />
      </OrgConfigProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText('Troop 323')).toHaveLength(2);
    });
    expect(loadOrgInfo).toHaveBeenCalledTimes(1);
  });

  test('exposes config load failures to consumers', async () => {
    vi.mocked(loadOrgInfo).mockRejectedValue(new Error('config unavailable'));

    render(
      <OrgConfigProvider>
        <ConfigLabel />
      </OrgConfigProvider>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Config failed');
  });
});
