import React from 'react';

/**
 * Original flat vector illustration:
 * Woman standing, holding a tablet, fully visible head-to-toe.
 * Black top, dark trousers, flat vector aesthetic.
 */
export default function WomanIllustration({ className = 'w-44 h-auto' }) {
  return (
    <svg
      viewBox="0 0 200 480"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Professional woman standing holding a tablet"
    >
      {/* Soft ground shadow */}
      <ellipse cx="100" cy="466" rx="55" ry="6" fill="#E8DCC4" opacity="0.7" />

      {/* Hair back */}
      <path
        d="M82 65 C72 85 70 120 72 135 C75 142 85 145 90 135 C92 115 95 85 92 65 Z"
        fill="#1E293B"
      />

      {/* Neck */}
      <path d="M94 88 L106 88 L105 106 L95 106 Z" fill="#FCD5BD" />

      {/* Head & Face */}
      <circle cx="100" cy="68" r="18" fill="#FCD5BD" />

      {/* Hair front / stylish bun/cut */}
      <path
        d="M82 64 C82 50 90 42 104 42 C116 42 122 50 121 62 C116 61 108 61 100 66 C93 70 88 74 82 78 Z"
        fill="#0F172A"
      />
      <circle cx="102" cy="40" r="10" fill="#0F172A" />

      {/* Ear & Earring */}
      <circle cx="91" cy="69" r="3" fill="#FCD5BD" />
      <circle cx="91" cy="72" r="1" fill="#B4531C" />

      {/* Black Top / Blouse */}
      <path
        d="M85 106 C92 103 108 103 115 106 L124 135 L120 205 C112 208 88 208 80 205 L76 135 Z"
        fill="#111827"
      />

      {/* Left Arm & Sleeve (holding tablet) */}
      <path
        d="M115 108 L128 135 L120 170 L108 168 L116 138 Z"
        fill="#111827"
      />
      <path
        d="M120 170 L106 175 L96 166 L98 160 L110 166 Z"
        fill="#FCD5BD"
      />

      {/* Right Arm & Sleeve */}
      <path
        d="M85 108 L72 136 L70 168 L78 168 L80 138 Z"
        fill="#111827"
      />
      <path
        d="M70 168 L70 178 L78 178 L78 168 Z"
        fill="#FCD5BD"
      />

      {/* Tablet Device */}
      <rect
        x="98"
        y="146"
        width="44"
        height="32"
        rx="3"
        transform="rotate(-15 98 146)"
        fill="#B4531C"
      />
      <rect
        x="100"
        y="148"
        width="40"
        height="28"
        rx="2"
        transform="rotate(-15 98 146)"
        fill="#E2E8F0"
      />
      {/* Tablet UI preview lines */}
      <line
        x1="106"
        y1="156"
        x2="124"
        y2="151"
        stroke="#B4531C"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="108"
        y1="163"
        x2="120"
        y2="160"
        stroke="#94A3B8"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Hand gripping tablet */}
      <ellipse cx="132" cy="158" rx="4" ry="3" fill="#FCD5BD" />

      {/* Dark Trousers / Slacks */}
      {/* Waistband */}
      <path
        d="M80 205 C90 208 110 208 120 205 L121 216 L79 216 Z"
        fill="#1E293B"
      />
      {/* Left leg (viewer perspective) */}
      <path
        d="M79 216 L98 218 L96 425 L82 425 L78 300 Z"
        fill="#1E293B"
      />
      {/* Right leg (viewer perspective) */}
      <path
        d="M101 218 L121 216 L122 300 L118 425 L104 425 Z"
        fill="#182335"
      />
      {/* Trouser fold crease */}
      <line x1="89" y1="230" x2="89" y2="415" stroke="#111827" strokeWidth="0.8" opacity="0.4" />
      <line x1="111" y1="230" x2="111" y2="415" stroke="#111827" strokeWidth="0.8" opacity="0.4" />

      {/* Minimalist Flat Shoes */}
      {/* Left Shoe */}
      <path
        d="M80 425 L96 425 L98 438 C98 442 90 444 82 444 C76 444 76 438 78 432 Z"
        fill="#0B0B0B"
      />
      {/* Right Shoe */}
      <path
        d="M104 425 L119 425 L122 432 C124 438 124 444 118 444 C110 444 102 442 102 438 Z"
        fill="#0B0B0B"
      />
    </svg>
  );
}
