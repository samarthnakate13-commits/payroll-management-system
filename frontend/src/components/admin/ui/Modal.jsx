import React, { useEffect, useRef } from 'react';

/**
 * Shared Modal component.
 * Exact spec:
 * - overlay fade 180ms
 * - dialog scale 0.97 to 1 plus fade 220ms, exit reversed
 * - Esc and overlay click close
 * - focus trap & focus returns to trigger
 * - role="dialog" and aria-modal="true"
 * - Zero ternary operators.
 */
export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-md',
}) {
  const dialogRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement;
      // Focus the dialog
      if (dialogRef.current) {
        dialogRef.current.focus();
      }
    } else {
      if (triggerRef.current && typeof triggerRef.current.focus === 'function') {
        triggerRef.current.focus();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (!isOpen) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
      // Simple focus trap
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey) {
            if (document.activeElement === first) {
              e.preventDefault();
              last.focus();
            }
          } else {
            if (document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  let titleNode = null;
  if (title) {
    let subNode = null;
    if (subtitle) {
      subNode = <p className="text-xs text-[#5B6470] mt-1">{subtitle}</p>;
    }
    titleNode = (
      <div className="mb-4">
        <h2 className="text-lg font-bold text-[#1F2933]">{title}</h2>
        {subNode}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs transition-opacity duration-180 animate-fade-in"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={
          'w-full bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 shadow-xl ' +
          'transform transition-all duration-220 animate-scale-in outline-none ' +
          maxWidth
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">{titleNode}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="text-[#5B6470] hover:text-[#1F2933] p-1.5 rounded-lg hover:bg-[#FBEADB] transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
        <div>{children}</div>
      </div>
    </div>
  );
}
