import React from 'react';

/**
 * Reusable StatusChip component matching the strict design specs:
 * - Green (Present / approved / active / Released): bg #DDF0DF, border #2E7D32, text #2E7D32
 * - Red (Absent / rejected / On hold / inactive / held): bg #FBE0DD, border #C62828, text #C62828
 * - Yellow (Half-day / half_day): bg #FFF1C2, border #B7791F, text #B7791F
 * - Peach (pending / on-leave / leave): bg #FDE8D7, border #B4531C, text #B4531C
 * - Grey (Not logged in / default): bg #F1F3F5, border #D0D7DE, text #5B6470
 */
export default function StatusChip({ status, label, className = '' }) {
  const s = String(status || '').toLowerCase().trim();

  let bg = '#F1F3F5';
  let border = '#D0D7DE';
  let text = '#5B6470';
  let displayLabel = label;

  if (['present', 'approved', 'active', 'released'].includes(s)) {
    bg = '#DDF0DF';
    border = '#2E7D32';
    text = '#2E7D32';
    if (!displayLabel) {
      if (s === 'present') displayLabel = 'Present';
      else if (s === 'approved') displayLabel = 'Approved';
      else if (s === 'active') displayLabel = 'Active';
      else if (s === 'released') displayLabel = 'Released';
    }
  } else if (['absent', 'rejected', 'held', 'on_hold', 'on hold', 'inactive'].includes(s)) {
    bg = '#FBE0DD';
    border = '#C62828';
    text = '#C62828';
    if (!displayLabel) {
      if (s === 'absent') displayLabel = 'Absent';
      else if (s === 'rejected') displayLabel = 'Rejected';
      else if (['held', 'on_hold', 'on hold'].includes(s)) displayLabel = 'On hold';
      else if (s === 'inactive') displayLabel = 'Inactive';
    }
  } else if (['half-day', 'half_day', 'halfday'].includes(s)) {
    bg = '#FFF1C2';
    border = '#B7791F';
    text = '#B7791F';
    if (!displayLabel) displayLabel = 'Half-day';
  } else if (['pending', 'on-leave', 'on_leave', 'leave'].includes(s)) {
    bg = '#FDE8D7';
    border = '#B4531C';
    text = '#B4531C';
    if (!displayLabel) {
      if (s === 'pending') displayLabel = 'Pending';
      else if (['on-leave', 'on_leave'].includes(s)) displayLabel = 'On-leave';
      else if (s === 'leave') displayLabel = 'Leave';
    }
  } else if (['not_logged_in', 'not logged in'].includes(s)) {
    bg = '#F1F3F5';
    border = '#D0D7DE';
    text = '#5B6470';
    if (!displayLabel) displayLabel = 'Not logged in';
  }

  if (!displayLabel) {
    displayLabel = status || '—';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-full border ${className}`}
      style={{
        backgroundColor: bg,
        borderColor: border,
        color: text,
      }}
    >
      {displayLabel}
    </span>
  );
}
