import { fetchWithAccessToken, quoteSheetTabName } from './googleSheets';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export const INVENTORY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

export const STATUS_AVAILABLE = 'Available';
export const STATUS_IN_USE = 'In Use';
export const STATUS_BROKEN = 'Broken';

export const CONDITION_GOOD = 'Good Condition';
export const CONDITION_BROKEN = 'Broken';
export const CONDITION_REPAIRED = 'Repaired';

const COLUMN_FIELDS = {
  id: 'ID',
  description: 'Description',
  status: 'Status',
  who: 'Who',
  date: 'Date',
  notes: 'Notes',
};

function columnLetter(index) {
  let letter = '';
  let remaining = index;

  while (remaining >= 0) {
    letter = String.fromCharCode((remaining % 26) + 65) + letter;
    remaining = Math.floor(remaining / 26) - 1;
  }

  return letter;
}

function formatDate(date = new Date()) {
  return date.toLocaleDateString();
}

function formatDateTime(date = new Date()) {
  return date.toLocaleString();
}

export const HISTORY_HEADERS = ['Date & Time', 'Description', 'Condition', 'Issues'];

function historyTabName(entry) {
  return `History-${entry.id}`;
}

/**
 * Reads and updates a single inventory spreadsheet.
 * Initialize with one of the entries from `orgInfo.inventory`.
 */
export class InventorySheet {
  /**
   * @param {{ name: string, sheetId: string, tabName: string }} inventoryInfo
   */
  constructor(inventoryInfo) {
    if (!inventoryInfo || !inventoryInfo.sheetId) {
      throw new Error('An inventory configuration with a sheetId is required.');
    }

    this.name = inventoryInfo.name;
    this.sheetId = inventoryInfo.sheetId;
    this.tabName = inventoryInfo.tabName || 'Inventory';
    this.columnIndexes = null;
  }

  async request(path, options = {}, accessToken) {
    if (!accessToken) {
      throw new Error('A Google access token is required to access the inventory sheet.');
    }

    const response = await fetchWithAccessToken(
      `${SHEETS_API_BASE}/${encodeURIComponent(this.sheetId)}${path}`,
      {
        ...options,
        headers: {
          ...(options.headers || {}),
          'Content-Type': 'application/json',
        },
      },
      accessToken,
    );

    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Google Sheets request failed (${response.status}): ${details}`);
    }

    return response.json();
  }

  /**
   * @returns {Promise<Array<{ rowNumber: number, id: string, description: string, status: string, who: string, date: string, notes: string }>>}
   */
  async load(accessToken) {
    const range = `${quoteSheetTabName(this.tabName)}!A:Z`;
    const data = await this.request(
      `/values/${encodeURIComponent(range)}`,
      { method: 'GET' },
      accessToken,
    );

    const rows = data.values || [];

    if (rows.length === 0) {
      this.columnIndexes = null;
      return [];
    }

    const headers = rows[0].map((header) => (header || '').trim().toLowerCase());
    this.columnIndexes = {};

    Object.entries(COLUMN_FIELDS).forEach(([field, header]) => {
      const index = headers.indexOf(header.toLowerCase());

      if (index === -1) {
        throw new Error(`The "${this.name}" inventory sheet is missing the "${header}" column.`);
      }

      this.columnIndexes[field] = index;
    });

    return rows.slice(1).reduce((entries, row, offset) => {
      const entry = { rowNumber: offset + 2 };

      Object.keys(COLUMN_FIELDS).forEach((field) => {
        entry[field] = (row[this.columnIndexes[field]] || '').trim();
      });

      if (entry.id || entry.description) {
        entries.push(entry);
      }

      return entries;
    }, []);
  }

  async getCurrentEntry(entry, expectedStatus, accessToken) {
    if (!entry || !entry.id) {
      throw new Error('An inventory entry with an ID is required.');
    }

    // Refresh and resolve by ID immediately before writing; row numbers may have shifted.
    const matches = (await this.load(accessToken)).filter((current) => current.id === entry.id);

    if (matches.length !== 1) {
      throw new Error(
        `Expected one inventory entry with ID "${entry.id}", found ${matches.length}.`,
      );
    }

    const current = matches[0];
    if (current.status !== expectedStatus) {
      throw new Error(
        `Entry "${entry.id}" is now "${current.status}" and cannot be changed as requested. Refresh and try again.`,
      );
    }

    return current;
  }

  /**
   * Adds a dated entry to the per-item "History-<ID>" tab, creating the tab if needed.
   */
  async appendHistory(entry, { description, condition = '', issues = '' }, accessToken) {
    const tabName = historyTabName(entry);
    const metadata = await this.request(
      '?fields=sheets.properties(title,sheetId)',
      { method: 'GET' },
      accessToken,
    );

    const existing = (metadata.sheets || []).find(
      (sheet) => sheet.properties && sheet.properties.title === tabName,
    );

    let tabId;

    if (existing) {
      tabId = existing.properties.sheetId;
    } else {
      const created = await this.request(
        ':batchUpdate',
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [{ addSheet: { properties: { title: tabName } } }],
          }),
        },
        accessToken,
      );

      tabId = created.replies[0].addSheet.properties.sheetId;

      await this.request(
        `/values/${encodeURIComponent(`${quoteSheetTabName(tabName)}!A1:D1`)}?valueInputOption=RAW`,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [HISTORY_HEADERS] }),
        },
        accessToken,
      );
    }

    // Open a blank row directly beneath the header so the newest entry stays on row 2.
    await this.request(
      ':batchUpdate',
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              insertDimension: {
                range: { sheetId: tabId, dimension: 'ROWS', startIndex: 1, endIndex: 2 },
                inheritFromBefore: false,
              },
            },
          ],
        }),
      },
      accessToken,
    );

    return this.request(
      `/values/${encodeURIComponent(`${quoteSheetTabName(tabName)}!A2:D2`)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [[formatDateTime(), description, condition, issues]] }),
      },
      accessToken,
    );
  }

  /**
   * Reads the per-item history rows, newest first. Returns an empty list when the tab does not exist.
   * @returns {Promise<Array<{ dateTime: string, description: string, condition: string, issues: string }>>}
   */
  async loadHistory(entry, accessToken) {
    const tabName = historyTabName(entry);
    const metadata = await this.request(
      '?fields=sheets.properties.title',
      { method: 'GET' },
      accessToken,
    );

    const exists = (metadata.sheets || []).some(
      (sheet) => sheet.properties && sheet.properties.title === tabName,
    );

    if (!exists) {
      return [];
    }

    const data = await this.request(
      `/values/${encodeURIComponent(`${quoteSheetTabName(tabName)}!A2:D`)}`,
      { method: 'GET' },
      accessToken,
    );

    return (data.values || [])
      .map((row) => ({
        dateTime: (row[0] || '').trim(),
        description: (row[1] || '').trim(),
        condition: (row[2] || '').trim(),
        issues: (row[3] || '').trim(),
      }))
      .filter((row) => row.dateTime || row.description);
  }

  async updateRowFields(rowNumber, fields, accessToken) {
    if (!this.columnIndexes) {
      throw new Error('The inventory sheet must be loaded before it can be updated.');
    }

    const data = Object.entries(fields).map(([field, value]) => {
      const index = this.columnIndexes[field];

      if (index === undefined) {
        throw new Error(`Unknown inventory column: ${field}`);
      }

      return {
        range: `${quoteSheetTabName(this.tabName)}!${columnLetter(index)}${rowNumber}`,
        values: [[value]],
      };
    });

    return this.request(
      '/values:batchUpdate',
      {
        method: 'POST',
        body: JSON.stringify({ valueInputOption: 'RAW', data }),
      },
      accessToken,
    );
  }

  /**
   * Marks an available entry as in use by the selected roster member.
   */
  async checkOut(entry, { who, approvedBy }, accessToken) {
    if (!who) {
      throw new Error('A roster member must be selected before checking out.');
    }

    const current = await this.getCurrentEntry(entry, STATUS_AVAILABLE, accessToken);
    const result = await this.updateRowFields(
      current.rowNumber,
      {
        who,
        status: STATUS_IN_USE,
        date: formatDate(),
        notes: `Checkout approved by: ${approvedBy || 'Unknown user'}`,
      },
      accessToken,
    );

    await this.appendHistory(
      current,
      {
        description: `${who} checked out ${current.id} - ${current.description} by ${approvedBy || 'Unknown user'}`,
      },
      accessToken,
    );

    return result;
  }

  /**
   * Returns an in-use entry to the inventory, either available again or flagged as broken.
   */
  async checkIn(entry, { condition, checkedInBy, brokenDescription }, accessToken) {
    if (condition !== CONDITION_BROKEN && condition !== CONDITION_GOOD) {
      throw new Error(`Unknown check in condition: ${condition}`);
    }

    if (condition === CONDITION_BROKEN && !brokenDescription) {
      throw new Error('A description of the damage is required when checking in a broken item.');
    }

    const current = await this.getCurrentEntry(entry, STATUS_IN_USE, accessToken);
    const historyDescription = `${current.who || 'Unknown'} checked in ${current.id} - ${current.description} by ${checkedInBy || 'Unknown user'}, Condition: ${condition}`;

    if (condition === CONDITION_BROKEN) {
      const brokenResult = await this.updateRowFields(
        current.rowNumber,
        {
          status: STATUS_BROKEN,
          notes: brokenDescription,
        },
        accessToken,
      );

      await this.appendHistory(
        current,
        { description: historyDescription, condition, issues: brokenDescription },
        accessToken,
      );

      return brokenResult;
    }

    const result = await this.updateRowFields(
      current.rowNumber,
      {
        status: STATUS_AVAILABLE,
        who: '',
        date: formatDate(),
        notes: `Last used by: ${current.who || 'Unknown'} and checked in by ${checkedInBy || 'Unknown user'}.`,
      },
      accessToken,
    );

    await this.appendHistory(current, { description: historyDescription, condition }, accessToken);

    return result;
  }

  /**
   * Returns a broken entry to service once the reported damage has been resolved.
   */
  async repair(entry, { resolution, repairedBy }, accessToken) {
    if (!resolution) {
      throw new Error('A resolution is required when repairing an item.');
    }

    const current = await this.getCurrentEntry(entry, STATUS_BROKEN, accessToken);
    const user = repairedBy || 'Unknown user';

    const result = await this.updateRowFields(
      current.rowNumber,
      {
        status: STATUS_AVAILABLE,
        date: formatDate(),
        notes: `${user} repaired: ${resolution}`,
      },
      accessToken,
    );

    await this.appendHistory(
      current,
      {
        description: `${user} repaired ${current.id} - ${current.description}`,
        condition: CONDITION_REPAIRED,
        issues: resolution,
      },
      accessToken,
    );

    return result;
  }
}

export function createInventorySheet(inventoryInfo) {
  return new InventorySheet(inventoryInfo);
}
