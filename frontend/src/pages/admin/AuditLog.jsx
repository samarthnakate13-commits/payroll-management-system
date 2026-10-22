import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getAuditLogs, exportAuditCsv } from './adminApi';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';
import Toast from '../../components/admin/ui/Toast';

function getWindowDates(windowChoice) {
  let from = '';
  let to = '';
  const now = new Date();
  const toStr = now.toISOString().slice(0, 10);

  if (windowChoice === 'Today') {
    from = toStr;
    to = toStr;
  } else if (windowChoice === 'Last 7 days') {
    const d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    from = d.toISOString().slice(0, 10);
    to = toStr;
  } else if (windowChoice === 'Last 30 days') {
    const d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    from = d.toISOString().slice(0, 10);
    to = toStr;
  } else {
    // All time
    from = '';
    to = '';
  }
  return { from: from, to: to };
}

export default function AdminAuditLog() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  });

  // Filter selects
  const [sourceFilter, setSourceFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [windowFilter, setWindowFilter] = useState('Last 30 days');
  const [page, setPage] = useState(1);

  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Debounce search input by 300ms
  const searchTimeoutRef = useRef(null);
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchInput(val);
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    searchTimeoutRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      setPage(1);
    }, 300);
  };

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { from, to } = getWindowDates(windowFilter);
      let srcVal = '';
      if (sourceFilter !== 'all') {
        srcVal = sourceFilter;
      }
      const params = {
        page: page,
        limit: 25,
        from: from,
        to: to,
        source: srcVal,
        search: debouncedSearch,
      };
      const res = await getAuditLogs(params);
      if (res && res.data) {
        let rows = [];
        if (res.data.rows) {
          rows = res.data.rows;
        } else if (res.data.logs) {
          rows = res.data.logs;
        } else if (Array.isArray(res.data)) {
          rows = res.data;
        }
        setLogs(rows);
        setPagination({
          total: res.data.total || rows.length,
          page: res.data.page || page,
          limit: res.data.limit || 25,
          totalPages: res.data.totalPages || 1,
        });
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      let errMsg = 'Could not load audit log entries';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, windowFilter, debouncedSearch, page]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleExportCSV = async () => {
    try {
      setIsExporting(true);
      const { from, to } = getWindowDates(windowFilter);
      let srcVal = '';
      if (sourceFilter !== 'all') {
        srcVal = sourceFilter;
      }
      await exportAuditCsv({
        from: from,
        to: to,
        source: srcVal,
        search: debouncedSearch,
      });
      setToastMessage('Audit log exported successfully');
    } catch (err) {
      console.error('Export failed:', err);
      let msg = 'Failed to export CSV';
      if (err && err.message) {
        msg = err.message;
      }
      setToastMessage(msg);
    } finally {
      setIsExporting(false);
    }
  };

  const handleResetFilters = () => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    setSearchInput('');
    setDebouncedSearch('');
    setSourceFilter('all');
    setWindowFilter('Last 30 days');
    setPage(1);
  };

  // Pagination calculation
  let startRange = 0;
  let endRange = 0;
  if (pagination.total > 0) {
    startRange = (pagination.page - 1) * pagination.limit + 1;
    endRange = Math.min(pagination.page * pagination.limit, pagination.total);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Log"
        subtitle="Immutable chronicle of administrative actions, compliance triggers, and mutations"
        actions={
          <div className="flex flex-col items-end gap-1">
            <Button
              onClick={handleExportCSV}
              variant="outline"
              disabled={isExporting}
            >
              Export CSV
            </Button>
            <span className="text-[11px] text-[#5B6470]">
              Export is capped at 5,000 rows
            </span>
          </div>
        }
      />

      {/* FILTERS TOOLBAR */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Source / Type filter */}
          <div>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="all">All sources</option>
              <option value="employee">Employee changes</option>
              <option value="attendance">Attendance</option>
              <option value="salary">Salary</option>
              <option value="payroll">Payroll</option>
              <option value="anomaly">Anomaly</option>
            </select>
          </div>

          {/* Debounced Search Input */}
          <div className="lg:col-span-2">
            <input
              type="text"
              placeholder="Search actor, subject, action, detail..."
              value={searchInput}
              onChange={handleSearchChange}
              className="w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            />
          </div>

          {/* Window Select */}
          <div>
            <select
              value={windowFilter}
              onChange={(e) => {
                setWindowFilter(e.target.value);
                setPage(1);
              }}
              className="app-select w-full h-9 px-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] outline-none"
            >
              <option value="All time">All time</option>
              <option value="Today">Today</option>
              <option value="Last 7 days">Last 7 days</option>
              <option value="Last 30 days">Last 30 days</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between mt-3 pt-3 border-t border-[#E8DCC4]/50">
          <span className="text-xs text-[#5B6470]">
            Showing {startRange}-{endRange} of {pagination.total} entries
          </span>
          <Button onClick={handleResetFilters} variant="ghost" size="sm">
            Reset
          </Button>
        </div>
      </Card>

      {/* SKELETON / ERROR / TABLE */}
      {loading && (
        <div className="space-y-4">
          <div className="h-64 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        </div>
      )}

      {error && !loading && (
        <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-6 shadow-xs">
          <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
          <Button onClick={fetchLogs} variant="primary">
            Retry
          </Button>
        </div>
      )}

      {!loading && !error && (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider bg-[#FBF5E6]/40">
                  <th className="py-3 px-4">When</th>
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DCC4]">
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[#5B6470]">
                      No audit records match the current filter criteria.
                    </td>
                  </tr>
                )}
                {logs.map((log) => {
                  let chipVariant = 'gray';
                  if (log.source === 'anomaly') {
                    chipVariant = 'amber';
                  } else if (log.source === 'payroll' || log.source === 'salary') {
                    chipVariant = 'peach';
                  }

                  let whenLabel = '';
                  if (log.when) {
                    whenLabel = String(log.when).replace('T', ' ').substring(0, 19);
                  }

                  let subjectLabel = '-';
                  if (log.subject) {
                    subjectLabel = log.subject;
                  }

                  let actorLabel = 'System';
                  if (log.who) {
                    actorLabel = log.who;
                  }

                  return (
                    <tr
                      key={log.key}
                      className="hover:bg-[#FBF5E6]/30 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-[#5B6470] whitespace-nowrap">
                        {whenLabel}
                      </td>
                      <td className="py-3 px-4">
                        <Chip variant={chipVariant}>{log.source}</Chip>
                      </td>
                      <td className="py-3 px-4 font-bold text-[#1F2933]">
                        {log.action}
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-semibold text-[#1F2933]">
                          {actorLabel}
                        </div>
                        {log.actorRole && (
                          <div className="text-[11px] text-[#5B6470]">
                            {log.actorRole}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#1F2933]">
                        {subjectLabel}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5B6470] max-w-md truncate">
                        {log.detail}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* PAGINATION CONTROLS */}
          <div className="flex items-center justify-between p-4 border-t border-[#E8DCC4]">
            <span className="text-xs text-[#5B6470]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page <= 1}
                onClick={() => setPage(pagination.page - 1)}
              >
                Prev
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPage(pagination.page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
