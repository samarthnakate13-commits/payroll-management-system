import React from 'react';

/**
 * Shared Chip component.
 * Exact spec: inline-flex items-center h-6 px-2.5 rounded-full text-xs font-semibold
 * Zero ternary operators.
 */
export default function Chip({
  children,
  variant = 'neutral',
  className = '',
  ...rest
}) {
  let colorClasses = 'bg-[#FBEADB] text-[#B4531C]';

  if (variant === 'green' || variant === 'success' || variant === 'Approved' || variant === 'Active' || variant === 'OK' || variant === 'Low' || variant === 'Paid') {
    colorClasses = 'bg-[#DDF0DF] text-[#2E7D32]';
  } else if (variant === 'red' || variant === 'danger' || variant === 'Rejected' || variant === 'Inactive' || variant === 'High' || variant === 'Warn' || variant === 'Blocked' || variant === 'Overdue') {
    colorClasses = 'bg-[#FBE0DD] text-[#C62828]';
  } else if (variant === 'amber' || variant === 'warning' || variant === 'Dismissed' || variant === 'Medium' || variant === 'Pending' || variant === 'Processing') {
    colorClasses = 'bg-[#FFF1C2] text-[#B7791F]';
  } else if (variant === 'peach') {
    colorClasses = 'bg-[#FBEADB] text-[#B4531C]';
  } else if (variant === 'admin') {
    colorClasses = 'bg-[#2F3A45] text-[#FFFDF8]';
  } else if (variant === 'gray' || variant === 'muted') {
    colorClasses = 'bg-[#E8DCC4]/50 text-[#5B6470]';
  }

  const combinedClasses = 'inline-flex items-center justify-center h-6 px-2.5 rounded-full text-xs font-semibold whitespace-nowrap ' +
    colorClasses + ' ' + className;

  return (
    <span className={combinedClasses} {...rest}>
      {children}
    </span>
  );
}
