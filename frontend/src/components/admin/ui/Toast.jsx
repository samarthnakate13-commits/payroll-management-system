import React, { useEffect } from 'react';

/**
 * Toast component.
 * Exact spec: slides up and fade (200ms), auto-dismiss 3s.
 * Zero ternary operators.
 */
export default function Toast({ message, type = 'info', onClose }) {
  useEffect(() => {
    if (!message) {
      return;
    }
    const timer = setTimeout(() => {
      onClose();
    }, 3000);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) {
    return null;
  }

  let bgClass = 'bg-[#2F3A45] text-white';
  if (type === 'success') {
    bgClass = 'bg-[#2E7D32] text-white';
  } else if (type === 'error' || type === 'danger') {
    bgClass = 'bg-[#C62828] text-white';
  } else if (type === 'warning') {
    bgClass = 'bg-[#B7791F] text-white';
  }

  return (
    <div className="fixed bottom-6 right-6 z-50 animate-slide-up flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all duration-200">
      <div className={'px-4 py-3 rounded-xl shadow-lg ' + bgClass}>
        {message}
      </div>
    </div>
  );
}
