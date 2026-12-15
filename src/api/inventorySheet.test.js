import { InventorySheet } from './inventorySheet';

describe('InventorySheet', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  test('writes user-provided strings as raw values, not formulas', async () => {
    global.fetch = jest.fn()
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
      data: [{
        range: "'Inventory'!F2",
        values: [['=IMPORTXML("https://example.com")']],
      }],
    });
  });

  test('refuses to write when the entry status changed since it was loaded', async () => {
    global.fetch = jest.fn()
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

    await expect(
      sheet.checkOut(staleEntry, { who: 'Borrower' }, 'access-token')
    ).rejects.toThrow('is now "In Use"');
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
    const updateRowFields = jest.spyOn(sheet, 'updateRowFields').mockResolvedValue({});
    jest.spyOn(sheet, 'load').mockResolvedValue([currentEntry]);
    jest.spyOn(sheet, 'appendHistory').mockResolvedValue({});

    await sheet.checkOut(
      { ...currentEntry, rowNumber: 2 },
      { who: 'Borrower' },
      'access-token',
    );

    expect(updateRowFields).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ status: 'In Use' }),
      'access-token',
    );
  });
});
