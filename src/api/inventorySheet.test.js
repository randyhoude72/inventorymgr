import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  CONDITION_BROKEN,
  CONDITION_GOOD,
  CONDITION_REPAIRED,
  InventorySheet,
  STATUS_AVAILABLE,
  STATUS_BROKEN,
  STATUS_IN_USE,
} from './inventorySheet';

describe('InventorySheet', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('writes user-provided strings as raw values, not formulas', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          values: [
            ['ID', 'Description', 'Status', 'Who', 'Date', 'Notes'],
            ['T1', 'Tent', 'Available', '', '', ''],
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({}),
      });

    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    await sheet.load('access-token');
    await sheet.updateRowFields(2, { notes: '=IMPORTXML("https://example.com")' }, 'access-token');

    const [, options] = global.fetch.mock.calls[1];
    expect(JSON.parse(options.body)).toEqual({
      valueInputOption: 'RAW',
      data: [
        {
          range: "'Inventory'!F2",
          values: [['=IMPORTXML("https://example.com")']],
        },
      ],
    });
  });

  test('refuses to write when the entry status changed since it was loaded', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          values: [
            ['ID', 'Description', 'Status', 'Who', 'Date', 'Notes'],
            ['T1', 'Tent', 'Available', '', '', ''],
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          values: [
            ['ID', 'Description', 'Status', 'Who', 'Date', 'Notes'],
            ['T1', 'Tent', 'In Use', 'Another person', '', ''],
          ],
        }),
      });

    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const [staleEntry] = await sheet.load('access-token');

    await expect(sheet.checkOut(staleEntry, { who: 'Borrower' }, 'access-token')).rejects.toThrow(
      'is now "In Use"',
    );
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('uses the refreshed row number when an entry has moved', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const currentEntry = {
      rowNumber: 4,
      id: 'T1',
      description: 'Tent',
      status: 'Available',
      who: '',
    };
    const updateRowFields = vi.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    vi.spyOn(sheet, 'load').mockResolvedValue([currentEntry]);
    vi.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.checkOut({ ...currentEntry, rowNumber: 2 }, { who: 'Borrower' }, 'access-token');

    expect(updateRowFields).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ status: 'In Use' }),
      'access-token',
    );
  });

  test('checks out the refreshed available entry and records history', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const entry = {
      rowNumber: 4,
      id: 'T1',
      description: 'Tent',
      status: STATUS_AVAILABLE,
      who: '',
    };
    vi.spyOn(sheet, 'getCurrentEntry').mockResolvedValue(entry);
    const updateRowFields = vi.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    const appendHistory = vi.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.checkOut(entry, { who: 'Borrower', approvedBy: 'Leader' }, 'access-token');

    expect(updateRowFields).toHaveBeenCalledWith(
      4,
      expect.objectContaining({
        who: 'Borrower',
        status: STATUS_IN_USE,
        notes: 'Checkout approved by: Leader',
      }),
      'access-token',
    );
    expect(appendHistory).toHaveBeenCalledWith(
      entry,
      expect.objectContaining({ description: expect.stringContaining('Borrower checked out T1') }),
      'access-token',
    );
  });

  test('checks in a broken item with its damage in notes and history', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const entry = {
      rowNumber: 3,
      id: 'T1',
      description: 'Tent',
      status: STATUS_IN_USE,
      who: 'Borrower',
    };
    vi.spyOn(sheet, 'getCurrentEntry').mockResolvedValue(entry);
    const updateRowFields = vi.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    const appendHistory = vi.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.checkIn(
      entry,
      { condition: CONDITION_BROKEN, checkedInBy: 'Leader', brokenDescription: 'Torn seam' },
      'access-token',
    );

    expect(updateRowFields).toHaveBeenCalledWith(
      3,
      { status: STATUS_BROKEN, notes: 'Torn seam' },
      'access-token',
    );
    expect(appendHistory).toHaveBeenCalledWith(
      entry,
      expect.objectContaining({
        condition: CONDITION_BROKEN,
        issues: 'Torn seam',
      }),
      'access-token',
    );
  });

  test('checks in a good item and clears the borrower', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const entry = {
      rowNumber: 3,
      id: 'T1',
      description: 'Tent',
      status: STATUS_IN_USE,
      who: 'Borrower',
    };
    vi.spyOn(sheet, 'getCurrentEntry').mockResolvedValue(entry);
    const updateRowFields = vi.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    const appendHistory = vi.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.checkIn(
      entry,
      { condition: CONDITION_GOOD, checkedInBy: 'Leader' },
      'access-token',
    );

    expect(updateRowFields).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ status: STATUS_AVAILABLE, who: '' }),
      'access-token',
    );
    expect(appendHistory).toHaveBeenCalledWith(
      entry,
      expect.objectContaining({ condition: CONDITION_GOOD }),
      'access-token',
    );
  });

  test('repairs a broken item and records the resolution', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const entry = {
      rowNumber: 5,
      id: 'T1',
      description: 'Tent',
      status: STATUS_BROKEN,
      who: '',
    };
    vi.spyOn(sheet, 'getCurrentEntry').mockResolvedValue(entry);
    const updateRowFields = vi.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    const appendHistory = vi.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.repair(
      entry,
      { resolution: 'Replaced pole', repairedBy: 'Leader' },
      'access-token',
    );

    expect(updateRowFields).toHaveBeenCalledWith(
      5,
      expect.objectContaining({
        status: STATUS_AVAILABLE,
        notes: 'Leader repaired: Replaced pole',
      }),
      'access-token',
    );
    expect(appendHistory).toHaveBeenCalledWith(
      entry,
      expect.objectContaining({
        condition: CONDITION_REPAIRED,
        issues: 'Replaced pole',
      }),
      'access-token',
    );
  });

  test('appends history to an existing tab as raw values', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    const request = vi
      .spyOn(sheet, 'request')
      .mockResolvedValueOnce({
        sheets: [{ properties: { title: 'History-T1', sheetId: 42 } }],
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});

    await sheet.appendHistory(
      { id: 'T1' },
      { description: 'Returned item', condition: CONDITION_GOOD },
      'access-token',
    );

    expect(request).toHaveBeenCalledTimes(3);
    expect(request.mock.calls[2][0]).toContain('valueInputOption=RAW');
    expect(JSON.parse(request.mock.calls[2][1].body).values[0]).toEqual([
      expect.any(String),
      'Returned item',
      CONDITION_GOOD,
      '',
    ]);
  });

  test('returns an empty history when the item has no history tab', async () => {
    const sheet = new InventorySheet({ name: 'Tent', sheetId: 'sheet-id' });
    vi.spyOn(sheet, 'request').mockResolvedValue({ sheets: [] });

    await expect(sheet.loadHistory({ id: 'T1' }, 'access-token')).resolves.toEqual([]);
  });
});
