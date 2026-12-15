import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AuthContext } from '../App';
import { loadRoster } from '../api/roster';
import InventoryTablePage from './InventoryTablePage';

const mocks = vi.hoisted(() => ({
  loadInventory: vi.fn(),
  checkIn: vi.fn(),
  repair: vi.fn(),
  orgInfo: {
    inventory: [
      {
        name: 'Tent',
        namePlural: 'Tents',
        sheetId: 'sheet-id',
        tabName: 'Inventory',
        location: 'Storage',
      },
    ],
  },
}));

vi.mock('../api/inventorySheet', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    InventorySheet: class {
      load(token) {
        return mocks.loadInventory(token);
      }

      checkIn(entry, details, token) {
        return mocks.checkIn(entry, details, token);
      }

      repair(entry, details, token) {
        return mocks.repair(entry, details, token);
      }
    },
  };
});

vi.mock('../api/roster', () => ({
  loadRoster: vi.fn().mockResolvedValue([{ name: 'Member', email: 'member@example.com' }]),
}));

vi.mock('../context/OrgConfigContext', () => ({
  OrgConfigProvider: ({ children }) => children,
  useOrgConfig: () => ({ orgInfo: mocks.orgInfo, isLoading: false, error: null }),
}));

const entries = [
  {
    rowNumber: 2,
    id: 'T1',
    description: 'Z tent',
    status: 'Available',
    who: '',
    date: '',
    notes: '',
  },
  {
    rowNumber: 3,
    id: 'T2',
    description: 'A tent',
    status: 'Broken',
    who: 'Member',
    date: '',
    notes: '',
  },
  {
    rowNumber: 4,
    id: 'T3',
    description: 'Used tent',
    status: 'In Use',
    who: 'Member',
    date: '',
    notes: '',
  },
];

function renderInventoryPage() {
  return render(
    <AuthContext.Provider value={{ token: 'access-token', userProfile: { username: 'User' } }}>
      <MemoryRouter initialEntries={['/inventory/Tent']}>
        <Routes>
          <Route path="/inventory/:inventoryName" element={<InventoryTablePage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('InventoryTablePage', () => {
  beforeEach(() => {
    mocks.loadInventory.mockResolvedValue(entries);
    mocks.checkIn.mockResolvedValue();
    mocks.repair.mockResolvedValue();
    vi.mocked(loadRoster).mockResolvedValue([{ name: 'Member', email: 'member@example.com' }]);
  });

  test('filters by status and sorts columns', async () => {
    const user = userEvent.setup();
    renderInventoryPage();

    const table = await screen.findByRole('table', { name: 'Tent inventory' });
    const statusFilter = screen.getByLabelText(/Filter inventory by status/);
    await user.selectOptions(statusFilter, 'Broken');

    expect(within(table).getByText('A tent')).toBeInTheDocument();
    expect(within(table).queryByText('Z tent')).not.toBeInTheDocument();

    await user.selectOptions(statusFilter, 'all');
    await user.click(screen.getByRole('button', { name: 'Sort by Description' }));

    const rows = within(table).getAllByRole('row');
    expect(within(rows[1]).getByText('A tent')).toBeInTheDocument();
    expect(within(rows[2]).getByText('Used tent')).toBeInTheDocument();
    expect(within(rows[3]).getByText('Z tent')).toBeInTheDocument();
  });

  test('allows keyboard selection through the item radio control', async () => {
    const user = userEvent.setup();
    renderInventoryPage();

    const radio = await screen.findByRole('radio', { name: 'Select item T1 - Z tent' });
    radio.focus();
    await user.keyboard(' ');

    expect(radio).toBeChecked();
    expect(screen.getByText(/Selected Tent: Z tent - T1/)).toBeInTheDocument();
  });

  test('provides labels for checkout and check-in controls', async () => {
    renderInventoryPage();

    expect(await screen.findByLabelText(/Roster member/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Condition/)).toBeInTheDocument();
  });

  test('requires damage and repair descriptions in inline forms', async () => {
    const user = userEvent.setup();
    renderInventoryPage();

    await user.click(await screen.findByRole('radio', { name: 'Select item T3 - Used tent' }));
    await user.selectOptions(screen.getByLabelText(/Condition/), 'Broken');

    const damageField = screen.getByLabelText(/Describe the damage/);
    const checkInButton = screen.getByRole('button', { name: 'Checkin' });
    expect(checkInButton).toBeDisabled();
    await user.type(damageField, 'Torn seam');
    await user.click(checkInButton);

    await vi.waitFor(() => {
      expect(mocks.checkIn).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'T3' }),
        { condition: 'Broken', checkedInBy: 'User', brokenDescription: 'Torn seam' },
        'access-token',
      );
    });

    await user.click(screen.getByRole('radio', { name: 'Select item T2 - A tent' }));
    await user.click(screen.getByRole('button', { name: 'Repair' }));
    const repairField = screen.getByLabelText(/Describe the repair/);
    await user.type(repairField, 'Replaced tent pole');
    await user.click(screen.getByRole('button', { name: 'Save repair' }));

    await vi.waitFor(() => {
      expect(mocks.repair).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'T2' }),
        { resolution: 'Replaced tent pole', repairedBy: 'User' },
        'access-token',
      );
    });
  });

  test('surfaces roster loading failures and disables checkout selection', async () => {
    vi.mocked(loadRoster).mockRejectedValue(new Error('roster unavailable'));
    renderInventoryPage();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The roster could not be loaded. Checkout is unavailable: roster unavailable',
    );
    expect(screen.getByLabelText(/Roster member/)).toBeDisabled();
  });
});
