import React from 'react';

/**
 * Shared PageHeader component.
 * Exact spec:
 * title and subtitle on the left, action buttons on the right,
 * "flex items-start justify-between gap-4", actions in "flex items-center gap-2".
 * Header to content gap is identical on every page (mb-6).
 * Zero ternary operators.
 */
export default function PageHeader({
  title,
  subtitle,
  actions,
  badge,
  className = '',
}) {
  let badgeNode = null;
  if (badge) {
    badgeNode = <div className="inline-flex items-center">{badge}</div>;
  }

  let subtitleNode = null;
  if (subtitle) {
    subtitleNode = (
      <p className="mt-1 text-sm text-[#5B6470]">
        {subtitle}
      </p>
    );
  }

  let actionsNode = null;
  if (actions) {
    actionsNode = (
      <div className="flex items-center gap-2 flex-shrink-0">
        {actions}
      </div>
    );
  }

  return (
    <header className={'flex items-start justify-between gap-4 mb-6 ' + className}>
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2933]">
            {title}
          </h1>
          {badgeNode}
        </div>
        {subtitleNode}
      </div>
      {actionsNode}
    </header>
  );
}
