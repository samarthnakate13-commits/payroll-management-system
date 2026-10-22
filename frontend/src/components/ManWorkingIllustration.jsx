import React from 'react';

/**
 * Original flat vector illustration:
 * Man sitting on a grey chair, working on a laptop with a mug in his hand,
 * black sweater, dark trousers.
 */
export default function ManWorkingIllustration({ className = 'w-80 h-auto' }) {
  return (
    <svg
      viewBox="0 0 340 380"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Man working on a laptop while holding a mug"
    >
      {/* Ground soft shadow */}
      <ellipse cx="170" cy="355" rx="100" ry="12" fill="#5885C4" opacity="0.6" />

      {/* Modern Grey Chair - Rear Legs */}
      <line x1="120" y1="260" x2="105" y2="350" stroke="#334155" strokeWidth="4" strokeLinecap="round" />
      <line x1="200" y1="260" x2="215" y2="350" stroke="#334155" strokeWidth="4" strokeLinecap="round" />

      {/* Chair Backrest */}
      <rect x="92" y="145" width="22" height="110" rx="6" transform="rotate(-8 92 145)" fill="#94A3B8" />
      <rect x="96" y="147" width="16" height="106" rx="4" transform="rotate(-8 96 147)" fill="#CBD5E1" />

      {/* Chair Seat */}
      <path
        d="M100 248 C100 244 104 240 108 240 L195 240 C202 240 206 245 204 252 L198 266 C196 270 192 272 188 272 L112 272 C106 272 100 266 100 258 Z"
        fill="#94A3B8"
      />
      <path
        d="M104 244 L192 244 C198 244 200 248 198 254 L110 254 C106 254 103 250 104 244 Z"
        fill="#E2E8F0"
      />

      {/* Chair Front Legs */}
      <line x1="130" y1="266" x2="118" y2="352" stroke="#475569" strokeWidth="4.5" strokeLinecap="round" />
      <line x1="190" y1="266" x2="202" y2="352" stroke="#475569" strokeWidth="4.5" strokeLinecap="round" />

      {/* Man - Head & Hair */}
      {/* Neck */}
      <path d="M148 105 L160 105 L158 125 L146 125 Z" fill="#FCD5BD" />
      {/* Head */}
      <circle cx="152" cy="85" r="20" fill="#FCD5BD" />
      {/* Hair */}
      <path
        d="M132 80 C132 65 142 58 158 58 C172 58 176 66 174 78 C168 76 160 76 150 82 C142 86 138 90 132 94 Z"
        fill="#0F172A"
      />
      {/* Ear */}
      <circle cx="142" cy="86" r="3.5" fill="#FCD5BD" />

      {/* Man - Black Sweater Torso */}
      <path
        d="M136 122 C146 118 166 118 174 122 L182 178 L170 240 C156 244 134 244 124 240 L126 178 Z"
        fill="#111827"
      />

      {/* Dark Trousers - Seated Position */}
      {/* Thigh section */}
      <path
        d="M124 238 C124 235 130 232 140 232 L225 234 C232 234 236 240 234 248 L228 266 C224 274 216 276 208 276 L130 274 C122 274 120 268 122 258 Z"
        fill="#1E293B"
      />
      {/* Lower Legs & Shins */}
      <path
        d="M216 266 L234 266 L226 342 L210 342 Z"
        fill="#1E293B"
      />
      <path
        d="M228 268 L244 268 L238 340 L224 340 Z"
        fill="#182335"
      />

      {/* Minimalist Dark Shoes */}
      <path
        d="M208 342 L230 342 L240 348 C242 352 238 356 230 356 C216 356 204 354 206 346 Z"
        fill="#0B0B0B"
      />
      <path
        d="M224 340 L244 340 L254 346 C256 350 252 354 244 354 C232 354 220 352 222 344 Z"
        fill="#0B0B0B"
      />

      {/* Left Arm (resting/typing on laptop) */}
      <path
        d="M168 132 L196 178 L190 220 L176 220 L180 182 L158 142 Z"
        fill="#111827"
      />
      {/* Hand on laptop keyboard */}
      <path d="M190 220 L212 222 L210 227 L188 225 Z" fill="#FCD5BD" />

      {/* Laptop */}
      {/* Base / Keyboard */}
      <path
        d="M192 226 L248 226 L244 232 L188 232 Z"
        fill="#CBD5E1"
      />
      {/* Screen */}
      <path
        d="M236 176 L248 226 L244 228 L232 178 Z"
        fill="#94A3B8"
      />
      <polygon
        points="234,178 245,224 243,225 232,180"
        fill="#F8FAFC"
      />
      {/* Soft screen glow line */}
      <line x1="237" y1="185" x2="242" y2="218" stroke="#6B9BD8" strokeWidth="2" opacity="0.8" />

      {/* Right Arm (holding coffee mug) */}
      <path
        d="M142 132 L128 174 L144 196 L154 190 L140 172 L152 136 Z"
        fill="#111827"
      />
      {/* Hand holding mug */}
      <circle cx="150" cy="195" r="5" fill="#FCD5BD" />

      {/* Ceramic Coffee Mug */}
      <rect x="152" y="184" width="14" height="18" rx="3" fill="#F8FAFC" />
      <path
        d="M166 188 C170 188 171 194 166 195"
        stroke="#F8FAFC"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
      <line x1="154" y1="184" x2="164" y2="184" stroke="#E8DCC4" strokeWidth="1.5" />
      {/* Steam curves */}
      <path
        d="M156 180 C155 176 158 174 157 170"
        stroke="#E2E8F0"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M161 179 C160 175 163 173 162 168"
        stroke="#E2E8F0"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}
