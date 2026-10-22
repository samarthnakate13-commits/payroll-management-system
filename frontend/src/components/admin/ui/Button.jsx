import React from 'react';

/**
 * Shared Button component.
 * Strict rules:
 * - inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold rounded-xl
 * - Sizes: md = h-9 px-4 text-sm, sm = h-8 px-3 text-xs
 * - Variants: primary, outline, ghost, danger
 * - Motion: hover transition 150ms, active:scale-[0.98] transition-transform duration-75
 * - Zero ternary operators.
 */
export default function Button({
  children,
  size = 'md',
  variant = 'primary',
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  ...rest
}) {
  let sizeClasses = 'h-9 px-4 text-sm';
  if (size === 'sm') {
    sizeClasses = 'h-8 px-3 text-xs';
  }

  let variantClasses = 'bg-[#B4531C] text-white hover:bg-[#974214] border border-transparent shadow-xs';
  if (variant === 'outline') {
    variantClasses = 'bg-[#FFFDF8] text-[#B4531C] border border-[#B4531C] hover:bg-[#FBEADB]';
  } else if (variant === 'ghost') {
    variantClasses = 'bg-transparent text-[#5B6470] hover:text-[#1F2933] hover:bg-[#FBEADB] border border-transparent';
  } else if (variant === 'danger') {
    variantClasses = 'bg-[#C62828] text-white hover:bg-[#A82222] border border-transparent shadow-xs';
  } else if (variant === 'danger-outline') {
    variantClasses = 'bg-[#FFFDF8] text-[#C62828] border border-[#C62828] hover:bg-[#FBE0DD]';
  }

  let stateClasses = 'cursor-pointer active:scale-[0.98] transition-all duration-150';
  if (disabled) {
    stateClasses = 'opacity-50 cursor-not-allowed pointer-events-none';
  }

  const combinedClasses = 'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold rounded-xl select-none ' +
    sizeClasses + ' ' + variantClasses + ' ' + stateClasses + ' ' + className;

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={combinedClasses}
      {...rest}
    >
      {children}
    </button>
  );
}
