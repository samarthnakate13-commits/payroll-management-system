import React from 'react';

/**
 * Shared Card component.
 * Exact spec:
 * card #FFFDF8 with 1px border #E8DCC4, rounded-2xl, shadow-xs
 * Card header row: title left, controls right, min-h-9, items-center
 * Zero ternary operators.
 */
export default function Card({
  title,
  subtitle,
  actions,
  children,
  className = '',
  onClick,
  interactive = false,
  ...rest
}) {
  let headerNode = null;
  if (title || actions) {
    let titleContent = null;
    if (typeof title === 'string') {
      titleContent = (
        <div>
          <h3 className="text-base font-semibold text-[#1F2933]">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#5B6470] mt-0.5">{subtitle}</p>
          )}
        </div>
      );
    } else {
      titleContent = title;
    }

    let actionsContent = null;
    if (actions) {
      actionsContent = (
        <div className="flex items-center gap-2 flex-shrink-0">
          {actions}
        </div>
      );
    }

    headerNode = (
      <div className="flex items-center justify-between gap-3 min-h-9 mb-4">
        {titleContent}
        {actionsContent}
      </div>
    );
  }

  let interactiveClasses = '';
  if (interactive) {
    interactiveClasses = ' cursor-pointer hover:border-[#B4531C]/40 transition-colors duration-150';
  }

  const combinedClasses = 'bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-5 shadow-xs flex flex-col justify-between ' +
    interactiveClasses + ' ' + className;

  return (
    <div className={combinedClasses} onClick={onClick} {...rest}>
      <div className="flex-1 flex flex-col">
        {headerNode}
        {children}
      </div>
    </div>
  );
}
