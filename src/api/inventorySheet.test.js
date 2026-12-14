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
        range: 'Inventory!F2',
        values: [['=IMPORTXML("https://example.com")']],
      }],
    });
  });
});
