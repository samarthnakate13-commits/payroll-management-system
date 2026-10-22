import React, { useState, useEffect, useCallback } from 'react';
import { getAnomalies, decideAnomaly, recalculateAnomaly } from './adminApi';
import { formatINR } from '../../utils/formatters';
import Button from '../../components/admin/ui/Button';
import Chip from '../../components/admin/ui/Chip';
import Card from '../../components/admin/ui/Card';
import PageHeader from '../../components/admin/ui/PageHeader';
import Modal from '../../components/admin/ui/Modal';
import Toast from '../../components/admin/ui/Toast';

function getPaymentStatusMeta(paymentStatus, status) {
  if (paymentStatus === 'held') {
    return { label: 'Held', variant: 'amber' };
  }
  if (paymentStatus === 'released') {
    if (status === 'paid') {
      return { label: 'Paid', variant: 'green' };
    }
    return { label: 'Awaiting payment', variant: 'peach' };
  }
  return { label: 'Pending', variant: 'gray' };
}

function getStatusChip(status) {
  const norm = String(status).toLowerCase();
  if (norm === 'pending') {
    return <Chip variant="amber">Pending</Chip>;
  } else if (norm === 'approved') {
    return <Chip variant="green">Approved</Chip>;
  } else if (norm === 'dismissed') {
    return <Chip variant="gray">Dismissed</Chip>;
  } else if (norm === 'rejected') {
    return <Chip variant="red">Rejected</Chip>;
  }
  return <Chip variant="gray">{status}</Chip>;
}

export default function AdminAnomalies() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [anomalies, setAnomalies] = useState([]);

  // Modal decision state
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);
  const [targetDecision, setTargetDecision] = useState(null); // 'approve', 'dismiss', 'reject'
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Recalculate modal state
  const [selectedRecalculate, setSelectedRecalculate] = useState(null);
  const [recalculating, setRecalculating] = useState(false);

  const fetchAnomalies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await getAnomalies();
      if (res && res.data) {
        setAnomalies(res.data);
      }
    } catch (err) {
      console.error('Failed to load anomalies:', err);
      let errMsg = 'Could not load payroll anomalies';
      if (err && err.message) {
        errMsg = err.message;
      }
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnomalies();
  }, [fetchAnomalies]);

  const openDecisionModal = (anomaly, decision) => {
    setSelectedAnomaly(anomaly);
    setTargetDecision(decision);
    setNote('');
    setNoteError(null);
  };

  const closeDecisionModal = () => {
    setSelectedAnomaly(null);
    setTargetDecision(null);
    setNote('');
    setNoteError(null);
  };

  const handleSubmitDecision = async (e) => {
    e.preventDefault();
    if (!note || note.trim().length === 0) {
      setNoteError('A note explaining your decision is required before submitting.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await decideAnomaly(selectedAnomaly.id, targetDecision, note.trim());
      if (res && res.success) {
        setToastMessage('Anomaly decision recorded: ' + targetDecision);
        closeDecisionModal();
        fetchAnomalies();
      }
    } catch (err) {
      console.error('Failed to decide anomaly:', err);
      let errMsg = 'Failed to record decision';
      if (err && err.message) {
        errMsg = err.message;
      }
      setNoteError(errMsg);
      setToastMessage(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenRecalculate = (anom) => {
    setSelectedRecalculate(anom);
  };

  const handleCloseRecalculate = () => {
    setSelectedRecalculate(null);
  };

  const handleConfirmRecalculate = async () => {
    if (!selectedRecalculate) {
      return;
    }

    try {
      setRecalculating(true);
      const res = await recalculateAnomaly(selectedRecalculate.payrollId);
      if (res && res.success) {
        setToastMessage('Payroll recalculated successfully. Flag returned to pending.');
        handleCloseRecalculate();
        fetchAnomalies();
      }
    } catch (err) {
      console.error('Failed to recalculate payroll:', err);
      let errMsg = 'Failed to recalculate payroll';
      if (err && err.message) {
        errMsg = err.message;
      }
      setToastMessage(errMsg);
    } finally {
      setRecalculating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-14 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
        <div className="h-96 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-xs">
        <p className="text-base text-[#C62828] font-medium mb-4">{error}</p>
        <Button onClick={fetchAnomalies} variant="primary">
          Retry
        </Button>
      </div>
    );
  }

  let pendingCount = 0;
  let i = 0;
  while (i < anomalies.length) {
    if (anomalies[i].status === 'pending') {
      pendingCount += 1;
    }
    i += 1;
  }

  let badgeNode = null;
  if (pendingCount > 0) {
    badgeNode = (
      <Chip variant="red">
        {pendingCount} Pending Hold
      </Chip>
    );
  } else {
    badgeNode = (
      <Chip variant="green">
        All Clear
      </Chip>
    );
  }

  let modalTitle = '';
  let decisionExplanation = '';
  if (selectedAnomaly && targetDecision) {
    modalTitle = selectedAnomaly.employeeName + ' - ' + targetDecision.toUpperCase();
    if (targetDecision === 'approve') {
      decisionExplanation = 'Approve = number looks odd but is real, payment released.';
    } else if (targetDecision === 'dismiss') {
      decisionExplanation = 'Dismiss = false alarm, payment released.';
    } else if (targetDecision === 'reject') {
      decisionExplanation = 'Reject = payment stays on hold.';
    }
  }

  let tableContent = null;
  if (anomalies.length === 0) {
    tableContent = (
      <div className="p-12 text-center bg-[#FFFDF8]">
        <div className="w-12 h-12 rounded-full bg-[#DDF0DF] text-[#2E7D32] flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-base font-bold text-[#1F2933]">All Clear</h3>
        <p className="text-xs text-[#5B6470] mt-1">
          No flagged payroll anomalies requiring review.
        </p>
      </div>
    );
  } else {
    tableContent = (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E8DCC4] text-xs font-semibold text-[#5B6470] uppercase tracking-wider">
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Month</th>
              <th className="py-3 px-4">Gross</th>
              <th className="py-3 px-4">Deviation</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Payment</th>
              <th className="py-3 px-4">Why It Was Held</th>
              <th className="py-3 px-4 text-right min-w-[200px]">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8DCC4]">
            {anomalies.map((anom) => {
              let devChip = null;
              if (anom.deviation !== null && anom.deviation !== undefined) {
                if (anom.deviation > 0) {
                  devChip = (
                    <Chip variant="red">
                      +{anom.deviation}%
                    </Chip>
                  );
                } else {
                  devChip = (
                    <Chip variant="amber">
                      {anom.deviation}%
                    </Chip>
                  );
                }
              } else {
                devChip = <span className="text-xs text-[#5B6470]">-</span>;
              }

              const statusChip = getStatusChip(anom.status);
              const paymentMeta = getPaymentStatusMeta(anom.paymentStatus, anom.status);
              const paymentChip = (
                <Chip variant={paymentMeta.variant}>
                  {paymentMeta.label}
                </Chip>
              );

              let actionsNode = null;
              if (anom.status === 'pending') {
                actionsNode = (
                  <div className="flex items-center justify-end gap-2 flex-nowrap">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => openDecisionModal(anom, 'approve')}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openDecisionModal(anom, 'dismiss')}
                    >
                      Dismiss
                    </Button>
                    <Button
                      size="sm"
                      variant="danger-outline"
                      onClick={() => openDecisionModal(anom, 'reject')}
                    >
                      Reject
                    </Button>
                  </div>
                );
              } else if (anom.status === 'rejected') {
                actionsNode = (
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenRecalculate(anom)}
                    >
                      Recalculate
                    </Button>
                  </div>
                );
              } else {
                actionsNode = (
                  <div className="flex items-center justify-end gap-2">
                    <span className="text-xs text-[#5B6470] italic">Decided</span>
                  </div>
                );
              }

              let noteNode = null;
              if (anom.note && anom.note.length > 0) {
                noteNode = (
                  <span className="block text-[11px] text-[#5B6470] mt-1 italic">
                    Note: &ldquo;{anom.note}&rdquo;
                  </span>
                );
              }

              return (
                <tr key={anom.id} className="hover:bg-[#FBF5E6]/40 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-bold text-[#1F2933] block">
                      {anom.employeeName}
                    </span>
                    <span className="text-xs text-[#5B6470] block">
                      ID: #{anom.employeeId}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-[#1F2933]">
                    {anom.month}
                  </td>
                  <td className="py-3 px-4 font-bold text-[#1F2933]">
                    {formatINR(anom.gross)}
                  </td>
                  <td className="py-3 px-4">
                    {devChip}
                  </td>
                  <td className="py-3 px-4">
                    {statusChip}
                  </td>
                  <td className="py-3 px-4">
                    {paymentChip}
                  </td>
                  <td className="py-3 px-4 text-xs max-w-xs">
                    <p className="text-[#1F2933] leading-relaxed">
                      {anom.whyHeld}
                    </p>
                    {noteNode}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {actionsNode}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll Anomalies"
        subtitle="AI detected statistical variations flagged for executive review"
        badge={badgeNode}
      />

      <Card
        title="Flagged Payroll Records"
        subtitle="Disbursements suspended pending supervisor or owner validation"
      >
        {tableContent}

        {/* Footer line */}
        <div className="mt-5 pt-4 border-t border-[#E8DCC4] flex items-center justify-between text-xs text-[#5B6470] flex-wrap gap-2">
          <p>
            <span className="font-bold text-[#1F2933]">Approve</span> = verified, release. <span className="font-bold text-[#1F2933]">Dismiss</span> = false alarm, release. <span className="font-bold text-[#1F2933]">Reject</span> = blocked, stays held.
          </p>
          <span className="text-[11px]">Synced with backend database</span>
        </div>
      </Card>

      {/* Decision Modal (requires note) */}
      <Modal
        isOpen={Boolean(selectedAnomaly)}
        onClose={closeDecisionModal}
        title={modalTitle}
        subtitle="A mandatory justification note is required to complete this action."
      >
        <form onSubmit={handleSubmitDecision} className="space-y-4">
          {decisionExplanation && (
            <div className="p-3 bg-[#FFF1C2] border border-[#B7791F]/30 rounded-xl text-xs font-medium text-[#1F2933]">
              {decisionExplanation}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-[#1F2933] uppercase tracking-wider mb-1">
              Decision Justification Note *
            </label>
            <textarea
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setNoteError(null);
              }}
              placeholder="Explain rationale for this decision..."
              className="w-full p-3 text-sm rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] focus:border-[#B4531C] outline-none"
            />
            {noteError && (
              <p className="text-xs text-[#C62828] font-medium mt-1">
                {noteError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              onClick={closeDecisionModal}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              size="md"
              variant="primary"
              type="submit"
              disabled={submitting}
            >
              Confirm Decision
            </Button>
          </div>
        </form>
      </Modal>

      {/* Recalculate Modal for Rejected Anomaly */}
      <Modal
        isOpen={Boolean(selectedRecalculate)}
        onClose={handleCloseRecalculate}
        title="Recalculate Payslip"
        subtitle="Recalculate payslip from updated salary and attendance"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#1F2933] leading-relaxed">
            Recalculates this payslip from the current salary and attendance. The flag returns to pending and payment stays on hold until you decide again.
          </p>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E8DCC4]">
            <Button
              size="md"
              variant="outline"
              onClick={handleCloseRecalculate}
              disabled={recalculating}
            >
              Cancel
            </Button>
            <Button
              size="md"
              variant="primary"
              onClick={handleConfirmRecalculate}
              disabled={recalculating}
            >
              Recalculate
            </Button>
          </div>
        </div>
      </Modal>

      <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
    </div>
  );
}
