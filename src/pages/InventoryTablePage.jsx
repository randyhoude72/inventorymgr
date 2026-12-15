import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  CONDITION_BROKEN,
  CONDITION_GOOD,
  HISTORY_HEADERS,
  InventorySheet,
  STATUS_AVAILABLE,
  STATUS_BROKEN,
  STATUS_IN_USE,
} from '../api/inventorySheet';
import { loadRoster } from '../api/roster';
import { getSafeIconClass } from '../api/configValidation';
import { AuthContext } from '../App';
import { useOrgConfig } from '../context/OrgConfigContext';

const InventoryTablePage = ({ inventoryName }) => {
  const params = useParams();
  const activeInventoryName = inventoryName || params.inventoryName;
  const { token, userProfile } = useContext(AuthContext);
  const { orgInfo, isLoading: isConfigLoading, error: configError } = useOrgConfig();
  const inventoryInfo = useMemo(() => {
    const inventories = orgInfo?.inventory || [];
    return (activeInventoryName
      ? inventories.find((item) => item.name === activeInventoryName)
      : inventories[0]) || null;
  }, [activeInventoryName, orgInfo]);
  const [data, setData] = useState([]);
  const [roster, setRoster] = useState([]);
  const [rosterError, setRosterError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedEntryId, setSelectedEntryId] = useState(null);
  const [selectedRosterName, setSelectedRosterName] = useState('');
  const [checkInCondition, setCheckInCondition] = useState('');
  const [brokenDescription, setBrokenDescription] = useState('');
  const [repairResolution, setRepairResolution] = useState('');
  const [isRepairFormOpen, setIsRepairFormOpen] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [history, setHistory] = useState(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [sorting, setSorting] = useState([]);

  const sheetRef = useRef(null);
  const authedUser = userProfile ? userProfile.username : 'Unknown user';

  useEffect(() => {
    let isMounted = true;

    const initialize = async () => {
      setIsLoading(true);
      setError(null);
      setData([]);
      setRoster([]);
      setRosterError(null);
      setSelectedEntryId(null);
      setSelectedRosterName('');
      setCheckInCondition('');
      setBrokenDescription('');
      setRepairResolution('');
      setIsRepairFormOpen(false);
      setHistory(null);
      setIsLoadingHistory(false);
      setStatusFilter('all');
      setSorting([]);
      sheetRef.current = null;

      if (isConfigLoading) {
        return;
      }

      try {
        if (configError) {
          throw configError;
        }

        if (!orgInfo) {
          throw new Error('Organization configuration is unavailable.');
        }
        if (!inventoryInfo) {
          throw new Error(`No inventory configuration found for "${activeInventoryName || 'default'}".`);
        }

        const sheet = new InventorySheet(inventoryInfo);
        sheetRef.current = sheet;

        const rosterPromise = loadRoster(token)
          .then((people) => ({ people, error: null }))
          .catch((rosterLoadError) => ({ people: [], error: rosterLoadError }));
        const [entries, rosterResult] = await Promise.all([
          sheet.load(token),
          rosterPromise,
        ]);

        if (!isMounted) {
          return;
        }

        setData(entries);
        setRoster(rosterResult.people);
        setRosterError(rosterResult.error);
      } catch (err) {
        console.error('Error fetching inventory:', err);

        if (isMounted) {
          setError(err.message || 'Failed to fetch inventory data.');
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    initialize();

    return () => {
      isMounted = false;
    };
  }, [activeInventoryName, configError, inventoryInfo, isConfigLoading, orgInfo, token]);

  const reloadInventory = async () => {
    const entries = await sheetRef.current.load(token);
    setData(entries);
    setSelectedEntryId((current) => (
      entries.some((entry) => entry.id === current) ? current : null
    ));
  };

  const selectedEntry = data.find((entry) => entry.id === selectedEntryId) || null;
  const canCheckOut = selectedEntry?.status === STATUS_AVAILABLE;
  const canCheckIn = selectedEntry?.status === STATUS_IN_USE;
  const canRepair = selectedEntry?.status === STATUS_BROKEN;
  const inventoryIconClass = getSafeIconClass(inventoryInfo?.icon);

  const handleSelectEntry = (entry) => {
    if (entry.id !== selectedEntryId) {
      setCheckInCondition('');
      setBrokenDescription('');
      setRepairResolution('');
      setIsRepairFormOpen(false);
    }
    setSelectedEntryId(entry.id);
    setHistory(null);
  };

  const handleCheckOut = async () => {
    if (!selectedEntry) {
      return;
    }

    setIsUpdating(true);
    setError(null);

    try {
      await sheetRef.current.checkOut(
        selectedEntry,
        { who: selectedRosterName, approvedBy: authedUser },
        token,
      );
      await reloadInventory();
      setSelectedRosterName('');
    } catch (err) {
      console.error('Error checking out inventory entry:', err);
      setError(err.message || 'Failed to check out the selected entry.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCheckIn = async () => {
    if (!selectedEntry) {
      return;
    }

    if (checkInCondition === CONDITION_BROKEN && !brokenDescription.trim()) {
      setError('Describe the damage before checking in a broken item.');
      return;
    }

    setIsUpdating(true);
    setError(null);

    try {
      await sheetRef.current.checkIn(
        selectedEntry,
        {
          condition: checkInCondition,
          checkedInBy: authedUser,
          brokenDescription: brokenDescription.trim(),
        },
        token,
      );
      await reloadInventory();
      setCheckInCondition('');
      setBrokenDescription('');
    } catch (err) {
      console.error('Error checking in inventory entry:', err);
      setError(err.message || 'Failed to check in the selected entry.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRepair = () => {
    if (!selectedEntry) {
      return;
    }

    setRepairResolution('');
    setIsRepairFormOpen(true);
    setError(null);
  };

  const handleSubmitRepair = async (event) => {
    event.preventDefault();
    if (!selectedEntry) {
      return;
    }

    const resolution = repairResolution.trim();
    if (!resolution) {
      setError('Describe the repair before returning the item to service.');
      return;
    }

    setIsUpdating(true);
    setError(null);

    try {
      await sheetRef.current.repair(
        selectedEntry,
        { resolution, repairedBy: authedUser },
        token,
      );
      await reloadInventory();
      setRepairResolution('');
      setIsRepairFormOpen(false);
    } catch (err) {
      console.error('Error repairing inventory entry:', err);
      setError(err.message || 'Failed to repair the selected entry.');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleShowHistory = async () => {
    if (!selectedEntry) {
      return;
    }

    setIsLoadingHistory(true);
    setError(null);

    try {
      setHistory(await sheetRef.current.loadHistory(selectedEntry, token));
    } catch (err) {
      console.error('Error loading inventory history:', err);
      setError(err.message || 'Failed to load the history for the selected entry.');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const columns = useMemo(() => [
    {
      id: 'selection',
      header: 'Select',
      enableSorting: false,
      cell: ({ row }) => (
        <input
          type="radio"
          name="selected-inventory-entry"
          aria-label={`Select item ${row.original.id} - ${row.original.description}`}
          checked={row.original.id === selectedEntryId}
          disabled={!row.original.id}
          onChange={() => handleSelectEntry(row.original)}
        />
      ),
    },
    {
      header: 'ID',
      accessorKey: 'id',
    },
    {
      header: 'Description',
      accessorKey: 'description',
    },
    {
      header: 'Who',
      accessorKey: 'who',
    },
    {
      header: 'Status',
      accessorKey: 'status',
    },
    {
      header: 'Date',
      accessorKey: 'date',
    },
    {
      header: 'Notes',
      accessorKey: 'notes',
    }
  ], [selectedEntryId]);

  const filteredData = useMemo(
    () => (statusFilter === 'all'
      ? data
      : data.filter((entry) => entry.status === statusFilter)),
    [data, statusFilter],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (entry) => entry.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (isLoading) {
    return <div className="page-content">Loading inventory data...</div>;
  }

  if (error && !inventoryInfo) {
    return <div className="page-content" role="alert">Error: {error}</div>;
  }

  return (
    <main className="page-content inventory-container" style={{ padding: '20px' }}>
      <h1>
        {inventoryIconClass && (
          <i className={`fi ${inventoryIconClass}`} aria-hidden="true" />
        )}
        {' '}
        {inventoryInfo.name} Inventory
      </h1>
      <h3>Location: {inventoryInfo.location}</h3>

      {error && <p role="alert">{error}</p>}
      {rosterError && (
        <p role="status">
          The roster could not be loaded. Checkout is unavailable: {rosterError.message}
        </p>
      )}

      <div>
        <label htmlFor="status-filter">Filter inventory by status:</label>
        <select
          id="status-filter"
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value);
            setSelectedEntryId(null);
            setHistory(null);
          }}
        >
          <option value="all">All statuses</option>
          <option value={STATUS_AVAILABLE}>{STATUS_AVAILABLE}</option>
          <option value={STATUS_IN_USE}>{STATUS_IN_USE}</option>
          <option value={STATUS_BROKEN}>{STATUS_BROKEN}</option>
        </select>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
        {selectedEntry && (
          <span style={{ fontWeight: 600 }}>
            Selected {inventoryInfo.name}: {selectedEntry.description} - {selectedEntry.id} ({selectedEntry.status})
          </span>
        )}

        <div id="checkout-container" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexBasis: '100%' }}>
          <button
            type="button"
            onClick={handleCheckOut}
            disabled={!canCheckOut || !selectedRosterName || !!rosterError || isUpdating}
          >
             Checkout
          </button>

          <label htmlFor="roster-member-select">Roster member:</label>
          <select
            id="roster-member-select"
            value={selectedRosterName}
            onChange={(event) => setSelectedRosterName(event.target.value)}
            disabled={!canCheckOut || !!rosterError || isUpdating}
          >
            <option value="">Select a roster member...</option>
            {roster.map((person) => (
              <option key={person.email || person.name} value={person.name}>
                {person.name}
              </option>
            ))}
          </select>
        </div>

        <div id="checkin-container" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexBasis: '100%' }}>
          <button
            type="button"
            onClick={handleCheckIn}
            disabled={
              !canCheckIn ||
              !checkInCondition ||
              (checkInCondition === CONDITION_BROKEN && !brokenDescription.trim()) ||
              isUpdating
            }
          >
             Checkin
          </button>
          <label htmlFor="check-in-condition">Condition:</label>
          <select
            id="check-in-condition"
            value={checkInCondition}
            onChange={(event) => {
              setCheckInCondition(event.target.value);
              setBrokenDescription('');
            }}
            disabled={!canCheckIn || isUpdating}
          >
            <option value="">Select a condition...</option>
            <option value={CONDITION_GOOD}>{CONDITION_GOOD}</option>
            <option value={CONDITION_BROKEN}>{CONDITION_BROKEN}</option>
          </select>
        </div>
        {canCheckIn && checkInCondition === CONDITION_BROKEN && (
          <div>
            <label htmlFor="broken-description">Describe the damage:</label>
            <textarea
              id="broken-description"
              value={brokenDescription}
              onChange={(event) => setBrokenDescription(event.target.value)}
              required
              disabled={isUpdating}
            />
          </div>
        )}
        <div id="repair-container" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexBasis: '100%' }}>
          <button
            type="button"
            onClick={handleRepair}
            disabled={!canRepair || isRepairFormOpen || isUpdating}
          >
            Repair
          </button>
        </div>
        {canRepair && isRepairFormOpen && (
          <form onSubmit={handleSubmitRepair}>
            <label htmlFor="repair-resolution">Describe the repair:</label>
            <textarea
              id="repair-resolution"
              value={repairResolution}
              onChange={(event) => setRepairResolution(event.target.value)}
              required
              disabled={isUpdating}
            />
            <button type="submit" disabled={!repairResolution.trim() || isUpdating}>
              Save repair
            </button>
            <button
              type="button"
              onClick={() => {
                setIsRepairFormOpen(false);
                setRepairResolution('');
              }}
              disabled={isUpdating}
            >
              Cancel
            </button>
          </form>
        )}

        <div id="history-container" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexBasis: '100%' }}>
          <button
            type="button"
            onClick={handleShowHistory}
            disabled={!selectedEntry || isLoadingHistory || isUpdating}
          >
            History
          </button>
        </div>
      </div>

      {history && (
        <div className="table-scroll">
          <h3>History for {selectedEntry ? `${selectedEntry.id} - ${selectedEntry.description}` : ''}</h3>
          {history.length === 0 ? (
            <p>No history recorded for this entry yet.</p>
          ) : (
            <table className="inventory-table" aria-label="Selected inventory item history">
              <thead>
                <tr>
                  {HISTORY_HEADERS.map((header) => (
                    <th key={header} scope="col">{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {history.map((row, index) => (
                  <tr key={`${row.dateTime}-${index}`}>
                    <td>{row.dateTime}</td>
                    <td>{row.description}</td>
                    <td>{row.condition}</td>
                    <td>{row.issues}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <div className="table-scroll">
        <table className="inventory-table" aria-label={`${inventoryInfo.name} inventory`}>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      header.column.getIsSorted() === 'asc'
                        ? 'ascending'
                        : header.column.getIsSorted() === 'desc'
                          ? 'descending'
                          : undefined
                    }
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        aria-label={`Sort by ${header.column.columnDef.header}`}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === 'asc'
                          ? ' (ascending)'
                          : header.column.getIsSorted() === 'desc'
                            ? ' (descending)'
                            : ''}
                      </button>
                    ) : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>No inventory entries match this filter.</td>
              </tr>
            ) : table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => handleSelectEntry(row.original)}
                className={row.original.id === selectedEntryId ? 'is-selected' : undefined}
                aria-selected={row.original.id === selectedEntryId}
                style={{ cursor: 'pointer' }}
              >
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
};

export default InventoryTablePage;
