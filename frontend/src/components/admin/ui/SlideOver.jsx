import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Shared SlideOver component (for Approvals Panel).
 * Exact spec:
 * - 400px wide (full width under 480px)
 * - slides in from the right (translateX 100% to 0, 280ms) with overlay fading in
 * - closes with the reverse (220ms), kept mounted until exit animation ends
 * - Esc and overlay click close it
 * - focus moves into panel and returns to trigger on close
 * - role="dialog" and aria-modal="true"
 * - Zero ternary operators.
 */
export default function SlideOver({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
}) {
  const [mounted, setMounted] = useState(false);
  const [animatingIn, setAnimatingIn] = useState(false);
  const panelRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      triggerRef.current = document.activeElement;
      setMounted(true);
      // Small tick to ensure element is in DOM before starting slide-in
      const timer = setTimeout(() => {
        setAnimatingIn(true);
        if (panelRef.current) {
          panelRef.current.focus();
        }
      }, 20);
      return () => clearTimeout(timer);
    } else {
      if (mounted) {
        setAnimatingIn(false);
        const timer = setTimeout(() => {
          setMounted(false);
          if (triggerRef.current && typeof triggerRef.current.focus === 'function') {
            triggerRef.current.focus();
          }
        }, 220);
        return () => clearTimeout(timer);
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
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll(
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

  if (!mounted) {
    return null;
  }

  let overlayOpacity = 'opacity-0';
  let panelTranslate = 'translate-x-full';
  if (animatingIn) {
    overlayOpacity = 'opacity-100';
    panelTranslate = 'translate-x-0';
  }

  let subtitleNode = null;
  if (subtitle) {
    subtitleNode = (
      <p className="text-xs text-[#5B6470] mt-0.5">{subtitle}</p>
    );
  }

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className={
          'fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity duration-220 ' +
          overlayOpacity
        }
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          className={
            'w-screen max-w-[400px] max-[480px]:max-w-full bg-[#FFFDF8] border-l border-[#E8DCC4] shadow-2xl flex flex-col justify-between outline-none ' +
            'transform transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)] ' +
            panelTranslate
          }
        >
          {/* Header */}
          <div className="p-5 border-b border-[#E8DCC4] flex items-center justify-between gap-3 bg-[#FBF5E6]/40">
            <div>
              <h2 className="text-lg font-bold text-[#1F2933]">{title}</h2>
              {subtitleNode}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close panel"
              className="p-2 text-[#5B6470] hover:text-[#1F2933] hover:bg-[#FBEADB] rounded-xl transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
