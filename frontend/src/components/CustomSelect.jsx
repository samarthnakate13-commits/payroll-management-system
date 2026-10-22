import React from 'react';

/**
 * Aesthetic, modern CustomSelect component.
 * - Strips native OS dropdown arrows (appearance: none)
 * - Custom chevron as an inline SVG data URI background (stroke in text color #1F2933, 16px)
 * - background-position: right 16px center
 * - padding-right: 44px so text never runs under the arrow
 * - padding-left: 16px
 * - Height: 44px (min-h-[44px])
 * - border-radius: 12px (rounded-xl)
 * - cursor: pointer
 * - Focus ring: border #B4531C
 */
export default function CustomSelect({
  id,
  value,
  onChange,
  children,
  options,
  variant = 'filter',
  className = '',
  disabled = false,
  ...rest
}) {
  return (
    <div className={`relative inline-flex items-center ${variant === 'form' ? 'w-full' : ''}`}>
      <select
        id={id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={`app-select ${variant === 'form' ? 'w-full' : ''} ${className}`}
        {...rest}
      >
        {options
          ? options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))
          : children}
      </select>
    </div>
  );
}

