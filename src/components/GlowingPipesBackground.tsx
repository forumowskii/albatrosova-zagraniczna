import React, { useState, useEffect } from 'react';

export const GlowingPipesBackground: React.FC = () => {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const userAgentMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const screenMobile = window.innerWidth <= 768;
    const touchPointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return userAgentMobile || screenMobile || touchPointer;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkMobile = () => {
      const userAgentMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      const screenMobile = window.innerWidth <= 768;
      const touchPointer = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      setIsMobile(userAgentMobile || screenMobile || touchPointer);
    };

    window.addEventListener('resize', checkMobile);
    window.addEventListener('orientationchange', checkMobile);
    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('orientationchange', checkMobile);
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
      {/* SVG Canvas containing glowing transit pipe lines, bus stops, and static/animated vehicles */}
      <svg
        className="w-full h-full min-w-[1000px] min-h-[700px] object-cover"
        viewBox="0 0 1000 700"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* Neon Glow Filters - Disabled or bypassed on mobile to optimize performance */}
          <filter id="glow-red" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="glow-green" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="glow-blue" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
          <filter id="glow-yellow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>

          {/* Gradients for metallic 3D pipe effect */}
          <linearGradient id="pipe-grad-green" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="50%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
          <linearGradient id="pipe-grad-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1d4ed8" />
            <stop offset="50%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#60a5fa" />
          </linearGradient>
          <linearGradient id="pipe-grad-yellow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="50%" stopColor="#eab308" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
          <linearGradient id="pipe-grad-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#be123c" />
            <stop offset="50%" stopColor="#f43f5e" />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
        </defs>

        {/* ========================================================
            PIPE 1: GREEN LINE (Zielona Rura) - Top Left to Mid Right
           ======================================================== */}
        <g id="pipe-green">
          {/* Base Ambient Glow Shadow */}
          <path
            d="M 120,-10 L 120,110 L 320,110 L 320,200 L 610,200 L 610,240 L 670,240 L 670,380 L 870,380 L 870,520 L 1010,520"
            stroke="#10b981"
            strokeWidth="28"
            strokeOpacity="0.18"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={isMobile ? undefined : "url(#glow-green)"}
          />
          {/* Main Solid Pipe Body */}
          <path
            d="M 120,-10 L 120,110 L 320,110 L 320,200 L 610,200 L 610,240 L 670,240 L 670,380 L 870,380 L 870,520 L 1010,520"
            stroke="url(#pipe-grad-green)"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.9"
          />
          {/* Dark Inner Core Channel */}
          <path
            d="M 120,-10 L 120,110 L 320,110 L 320,200 L 610,200 L 610,240 L 670,240 L 670,380 L 870,380 L 870,520 L 1010,520"
            stroke="#064e3b"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />

          {/* BUS STOPS ON GREEN LINE (PRAHA) */}
          {/* Stop 1: (465, 200) - Praha Hlavní nádraží */}
          <g transform="translate(465, 200)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#10b981" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#065f46" />
            <g transform="translate(0, -28)">
              <rect x="-65" y="-12" width="130" height="22" rx="11" fill="#064e3b" stroke="#34d399" strokeWidth="1.5" opacity="0.95" />
              <rect x="-59" y="-8" width="24" height="14" rx="4" fill="#10b981" />
              <text x="-47" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">22</text>
              <text x="7" y="2" fontSize="9" fontWeight="bold" fill="#e6f4ea" textAnchor="middle">Hlavní nádraží</text>
            </g>
          </g>

          {/* Stop 2: (770, 380) - Praha Florenc */}
          <g transform="translate(770, 380)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#10b981" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#065f46" />
            <g transform="translate(0, -28)">
              <rect x="-60" y="-12" width="120" height="22" rx="11" fill="#064e3b" stroke="#34d399" strokeWidth="1.5" opacity="0.95" />
              <rect x="-54" y="-8" width="24" height="14" rx="4" fill="#10b981" />
              <text x="-42" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">22</text>
              <text x="8" y="2" fontSize="9.5" fontWeight="bold" fill="#e6f4ea" textAnchor="middle">Florenc</text>
            </g>
          </g>

          {/* STATIC ARTICULATED BUS ON GREEN LINE (NO MOVEMENT) */}
          <g>
            <g transform="translate(520, 200)">
              {/* Main Extended Body */}
              <rect x="-35" y="-11" width="70" height="22" rx="8" fill="#065f46" stroke="#34d399" strokeWidth="2" style={isMobile ? undefined : { filter: 'drop-shadow(0 0 10px #10b981)' }} />
              {/* Articulation Bellows Divider */}
              <line x1="0" y1="-10" x2="0" y2="10" stroke="#022c22" strokeWidth="2.5" />
              {/* Windows Sections */}
              <rect x="-30" y="-7" width="26" height="14" rx="3" fill="#10b981" opacity="0.85" />
              <rect x="4" y="-7" width="26" height="14" rx="3" fill="#10b981" opacity="0.85" />
              {/* Line Badge */}
              <rect x="20" y="-6" width="12" height="12" rx="3" fill="#064e3b" />
              <text x="26" y="3" fontSize="8" fontWeight="900" fill="#ffffff" textAnchor="middle">22</text>
              {/* Headlights Light Beam */}
              <polygon points="35,-7 52,-13 52,13 35,7" fill="#fef08a" opacity="0.8" />
            </g>
          </g>
        </g>

        {/* ========================================================
            PIPE 2: BLUE LINE (Niebieska Rura) - Upper Left to Lower Right
           ======================================================== */}
        <g id="pipe-blue">
          {/* Base Ambient Glow */}
          <path
            d="M -10,120 L 80,120 L 80,210 L 340,210 L 340,310 L 630,310 L 630,460 L 670,460 L 670,540 L 740,540 L 740,600 L 860,600 L 860,710"
            stroke="#3b82f6"
            strokeWidth="28"
            strokeOpacity="0.18"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={isMobile ? undefined : "url(#glow-blue)"}
          />
          {/* Main Solid Pipe */}
          <path
            d="M -10,120 L 80,120 L 80,210 L 340,210 L 340,310 L 630,310 L 630,460 L 670,460 L 670,540 L 740,540 L 740,600 L 860,600 L 860,710"
            stroke="url(#pipe-grad-blue)"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.9"
          />
          {/* Inner Core */}
          <path
            d="M -10,120 L 80,120 L 80,210 L 340,210 L 340,310 L 630,310 L 630,460 L 670,460 L 670,540 L 740,540 L 740,600 L 860,600 L 860,710"
            stroke="#1e3a8a"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />

          {/* BUS STOPS ON BLUE LINE (ROMA) */}
          {/* Stop 1: (210, 210) - Roma Termini */}
          <g transform="translate(210, 210)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#2563eb" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#1e3a8a" />
            <g transform="translate(0, -28)">
              <rect x="-55" y="-12" width="110" height="22" rx="11" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" opacity="0.95" />
              <rect x="-49" y="-8" width="20" height="14" rx="4" fill="#3b82f6" />
              <text x="-39" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">64</text>
              <text x="7" y="2" fontSize="9" fontWeight="bold" fill="#e0f2fe" textAnchor="middle">Roma Termini</text>
            </g>
          </g>

          {/* Stop 2: (485, 310) - Colosseo */}
          <g transform="translate(485, 310)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#2563eb" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#1e3a8a" />
            <g transform="translate(0, -28)">
              <rect x="-55" y="-12" width="110" height="22" rx="11" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" opacity="0.95" />
              <rect x="-49" y="-8" width="20" height="14" rx="4" fill="#3b82f6" />
              <text x="-39" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">64</text>
              <text x="6" y="2" fontSize="9.5" fontWeight="bold" fill="#e0f2fe" textAnchor="middle">Colosseo</text>
            </g>
          </g>

          {/* STATIC TRAM ON BLUE LINE (NO MOVEMENT) */}
          <g>
            <g transform="translate(280, 210)">
              {/* Extended Tram Body */}
              <rect x="-35" y="-11" width="70" height="22" rx="8" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2" style={isMobile ? undefined : { filter: 'drop-shadow(0 0 10px #3b82f6)' }} />
              {/* Tram Accordion / Couplers */}
              <line x1="-10" y1="-10" x2="-10" y2="10" stroke="#0f172a" strokeWidth="2" />
              <line x1="12" y1="-10" x2="12" y2="10" stroke="#0f172a" strokeWidth="2" />
              {/* Windows */}
              <rect x="-30" y="-7" width="17" height="14" rx="2" fill="#3b82f6" opacity="0.85" />
              <rect x="-7" y="-7" width="16" height="14" rx="2" fill="#3b82f6" opacity="0.85" />
              <rect x="15" y="-7" width="15" height="14" rx="2" fill="#3b82f6" opacity="0.85" />
              {/* Badge */}
              <rect x="18" y="-6" width="11" height="12" rx="3" fill="#1d4ed8" />
              <text x="23.5" y="3" fontSize="8" fontWeight="900" fill="#ffffff" textAnchor="middle">64</text>
              {/* Headlights Light Cone */}
              <polygon points="35,-7 52,-13 52,13 35,7" fill="#fef08a" opacity="0.8" />
            </g>
          </g>
        </g>

        {/* ========================================================
            PIPE 3: YELLOW LINE (MILANO)
           ======================================================== */}
        <g id="pipe-yellow">
          {/* Base Glow */}
          <path
            d="M -10,350 L 60,350 L 60,270 L 340,270 L 340,290 L 580,290 L 580,140 L 770,140 L 770,220 L 790,220 L 790,290 L 960,290 L 960,420 L 1010,420"
            stroke="#eab308"
            strokeWidth="28"
            strokeOpacity="0.18"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={isMobile ? undefined : "url(#glow-yellow)"}
          />
          {/* Pipe Body */}
          <path
            d="M -10,350 L 60,350 L 60,270 L 340,270 L 340,290 L 580,290 L 580,140 L 770,140 L 770,220 L 790,220 L 790,290 L 960,290 L 960,420 L 1010,420"
            stroke="url(#pipe-grad-yellow)"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.9"
          />
          {/* Core */}
          <path
            d="M -10,350 L 60,350 L 60,270 L 340,270 L 340,290 L 580,290 L 580,140 L 770,140 L 770,220 L 790,220 L 790,290 L 960,290 L 960,420 L 1010,420"
            stroke="#78350f"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />

          {/* BUS STOPS ON YELLOW LINE (MILANO) */}
          {/* Stop 1: (200, 270) - Milano Centrale */}
          <g transform="translate(200, 270)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#d97706" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#78350f" />
            <g transform="translate(0, -28)">
              <rect x="-65" y="-12" width="130" height="22" rx="11" fill="#78350f" stroke="#fde047" strokeWidth="1.5" opacity="0.95" />
              <rect x="-59" y="-8" width="24" height="14" rx="4" fill="#eab308" />
              <text x="-47" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">M2</text>
              <text x="7" y="2" fontSize="9" fontWeight="bold" fill="#fef3c7" textAnchor="middle">Milano Centrale</text>
            </g>
          </g>

          {/* Stop 2: (675, 140) - Duomo M1 */}
          <g transform="translate(675, 140)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#d97706" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#78350f" />
            <g transform="translate(0, -28)">
              <rect x="-60" y="-12" width="120" height="22" rx="11" fill="#78350f" stroke="#fde047" strokeWidth="1.5" opacity="0.95" />
              <rect x="-54" y="-8" width="24" height="14" rx="4" fill="#eab308" />
              <text x="-42" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">M1</text>
              <text x="7" y="2" fontSize="9.5" fontWeight="bold" fill="#fef3c7" textAnchor="middle">Duomo M1</text>
            </g>
          </g>

          {/* STATIC BUS ON YELLOW LINE (NO MOVEMENT) */}
          <g>
            <g transform="translate(130, 270)">
              {/* Main Extended Body */}
              <rect x="-35" y="-11" width="70" height="22" rx="8" fill="#78350f" stroke="#fde047" strokeWidth="2" style={isMobile ? undefined : { filter: 'drop-shadow(0 0 10px #eab308)' }} />
              <line x1="0" y1="-10" x2="0" y2="10" stroke="#451a03" strokeWidth="2.5" />
              <rect x="-30" y="-7" width="26" height="14" rx="3" fill="#eab308" opacity="0.85" />
              <rect x="4" y="-7" width="26" height="14" rx="3" fill="#eab308" opacity="0.85" />
              <rect x="18" y="-6" width="13" height="12" rx="3" fill="#92400e" />
              <text x="24.5" y="3" fontSize="8" fontWeight="900" fill="#ffffff" textAnchor="middle">M1</text>
              <polygon points="35,-7 52,-13 52,13 35,7" fill="#ffffff" opacity="0.85" />
            </g>
          </g>
        </g>

        {/* ========================================================
            PIPE 4: RED LINE BOTTOM-LEFT (WIEN)
           ======================================================== */}
        <g id="pipe-red-bottom">
          {/* Base Glow */}
          <path
            d="M -10,400 L 70,400 L 70,410 L 180,410 L 180,630 L 370,630 L 370,580 L 510,580 L 510,710"
            stroke="#f43f5e"
            strokeWidth="28"
            strokeOpacity="0.18"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={isMobile ? undefined : "url(#glow-red)"}
          />
          {/* Pipe Body */}
          <path
            d="M -10,400 L 70,400 L 70,410 L 180,410 L 180,630 L 370,630 L 370,580 L 510,580 L 510,710"
            stroke="url(#pipe-grad-red)"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.9"
          />
          {/* Core */}
          <path
            d="M -10,400 L 70,400 L 70,410 L 180,410 L 180,630 L 370,630 L 370,580 L 510,580 L 510,710"
            stroke="#881337"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />

          {/* BUS STOPS ON RED BOTTOM LINE (WIEN) */}
          {/* Stop 1: (180, 520) - Wien Stephansplatz */}
          <g transform="translate(180, 520)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#be123c" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#881337" />
            <g transform="translate(0, -28)">
              <rect x="-65" y="-12" width="130" height="22" rx="11" fill="#881337" stroke="#fb7185" strokeWidth="1.5" opacity="0.95" />
              <rect x="-59" y="-8" width="24" height="14" rx="4" fill="#f43f5e" />
              <text x="-47" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">U1</text>
              <text x="6" y="2" fontSize="8.5" fontWeight="bold" fill="#ffe4e6" textAnchor="middle">Stephansplatz</text>
            </g>
          </g>

          {/* Stop 2: (275, 630) - Wien Karlsplatz */}
          <g transform="translate(275, 630)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#be123c" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#881337" />
            <g transform="translate(0, -28)">
              <rect x="-60" y="-12" width="120" height="22" rx="11" fill="#881337" stroke="#fb7185" strokeWidth="1.5" opacity="0.95" />
              <rect x="-54" y="-8" width="24" height="14" rx="4" fill="#f43f5e" />
              <text x="-42" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">U1</text>
              <text x="5" y="2" fontSize="9" fontWeight="bold" fill="#ffe4e6" textAnchor="middle">Karlsplatz</text>
            </g>
          </g>

          {/* STATIC BUS ON RED BOTTOM LINE (NO MOVEMENT) */}
          <g>
            <g transform="translate(275, 630)">
              {/* Main Extended Body */}
              <rect x="-35" y="-11" width="70" height="22" rx="8" fill="#881337" stroke="#fb7185" strokeWidth="2" style={isMobile ? undefined : { filter: 'drop-shadow(0 0 10px #f43f5e)' }} />
              <line x1="0" y1="-10" x2="0" y2="10" stroke="#4c0519" strokeWidth="2.5" />
              <rect x="-30" y="-7" width="26" height="14" rx="3" fill="#f43f5e" opacity="0.85" />
              <rect x="4" y="-7" width="26" height="14" rx="3" fill="#f43f5e" opacity="0.85" />
              <rect x="18" y="-6" width="13" height="12" rx="3" fill="#9f1239" />
              <text x="24.5" y="3" fontSize="8" fontWeight="900" fill="#ffffff" textAnchor="middle">U1</text>
              <polygon points="35,-7 52,-13 52,13 35,7" fill="#fef08a" opacity="0.8" />
            </g>
          </g>
        </g>

        {/* ========================================================
            PIPE 5: RED LINE TOP-RIGHT (OSTRAVA)
           ======================================================== */}
        <g id="pipe-red-top">
          {/* Base Glow */}
          <path
            d="M 520,-10 L 520,70 L 780,70 L 780,110 L 880,110 L 880,150 L 1010,150"
            stroke="#f43f5e"
            strokeWidth="28"
            strokeOpacity="0.18"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={isMobile ? undefined : "url(#glow-red)"}
          />
          {/* Pipe Body */}
          <path
            d="M 520,-10 L 520,70 L 780,70 L 780,110 L 880,110 L 880,150 L 1010,150"
            stroke="url(#pipe-grad-red)"
            strokeWidth="20"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.9"
          />
          {/* Core */}
          <path
            d="M 520,-10 L 520,70 L 780,70 L 780,110 L 880,110 L 880,150 L 1010,150"
            stroke="#881337"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.6"
          />

          {/* STOPS ON RED TOP LINE (OSTRAVA) */}
          {/* Stop 1: (650, 70) - Ostrava Svinov */}
          <g transform="translate(650, 70)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#be123c" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#881337" />
            <g transform="translate(0, -28)">
              <rect x="-55" y="-12" width="110" height="22" rx="11" fill="#881337" stroke="#fb7185" strokeWidth="1.5" opacity="0.95" />
              <rect x="-49" y="-8" width="20" height="14" rx="4" fill="#f43f5e" />
              <text x="-39" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">8</text>
              <text x="6" y="2" fontSize="9" fontWeight="bold" fill="#ffe4e6" textAnchor="middle">Ostrava Svinov</text>
            </g>
          </g>

          {/* Stop 2: (830, 110) - Stodolní */}
          <g transform="translate(830, 110)">
            <circle cx="0" cy="0" r="12" fill="#ffffff" stroke="#be123c" strokeWidth="3.5" />
            <circle cx="0" cy="0" r="4.5" fill="#881337" />
            <g transform="translate(0, -28)">
              <rect x="-50" y="-12" width="100" height="22" rx="11" fill="#881337" stroke="#fb7185" strokeWidth="1.5" opacity="0.95" />
              <rect x="-44" y="-8" width="20" height="14" rx="4" fill="#f43f5e" />
              <text x="-34" y="2" fontSize="8.5" fontWeight="bold" fill="#ffffff" textAnchor="middle">8</text>
              <text x="6" y="2" fontSize="9.5" fontWeight="bold" fill="#ffe4e6" textAnchor="middle">Stodolní</text>
            </g>
          </g>

          {/* STATIC TRAM ON RED TOP LINE (NO MOVEMENT) */}
          <g>
            <g transform="translate(650, 70)">
              {/* Extended Tram Body */}
              <rect x="-35" y="-11" width="70" height="22" rx="8" fill="#881337" stroke="#fb7185" strokeWidth="2" style={isMobile ? undefined : { filter: 'drop-shadow(0 0 10px #f43f5e)' }} />
              <line x1="-10" y1="-10" x2="-10" y2="10" stroke="#4c0519" strokeWidth="2" />
              <line x1="12" y1="-10" x2="12" y2="10" stroke="#4c0519" strokeWidth="2" />
              <rect x="-30" y="-7" width="17" height="14" rx="2" fill="#f43f5e" opacity="0.85" />
              <rect x="-7" y="-7" width="16" height="14" rx="2" fill="#f43f5e" opacity="0.85" />
              <rect x="15" y="-7" width="15" height="14" rx="2" fill="#f43f5e" opacity="0.85" />
              <rect x="18" y="-6" width="11" height="12" rx="3" fill="#be123c" />
              <text x="23.5" y="3" fontSize="8" fontWeight="900" fill="#ffffff" textAnchor="middle">8</text>
              <polygon points="35,-7 52,-13 52,13 35,7" fill="#fef08a" opacity="0.8" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};

