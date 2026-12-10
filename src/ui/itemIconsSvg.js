import { getItemDefinition } from "../core/progression/itemsCatalog.js";

const SVG_OPEN = (className = "inv-item-svg") =>
  `<svg class="${className}" viewBox="0 0 64 64" fill="none" aria-hidden="true">`;

const ITEM_ARTWORK = {
  // === 1. Healing Charms ===
  "heal-lotus-s": `
    <ellipse cx="32" cy="52" rx="18" ry="4.5" fill="#0f3d33" opacity="0.55"/>
    <path d="M14 29c0 12 8 21 18 21s18-9 18-21H14z" fill="#1e7863" stroke="#9be9d2" stroke-width="2.2"/>
    <ellipse cx="32" cy="29" rx="18" ry="5" fill="#46c99d" stroke="#b9f7e1" stroke-width="1.8"/>
    <path d="M49 32c5 0 7 4 6 8-1 4-5 6-9 5" stroke="#9be9d2" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M23 20c-2-5 1-9 3-12M32 18c-2-5 1-10 3-13M41 20c-2-4 1-8 3-11" stroke="#c8fff0" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/>
    <path d="M27 38c3-4 7-4 10 0-3 3-7 3-10 0z" fill="#f9a8d4"/>
  `,
  "heal-lotus-m": `
    <circle cx="32" cy="32" r="24" fill="#113b33" stroke="#60a5fa" stroke-width="2" opacity="0.45"/>
    <path d="M32 10c6 8 9 16 0 26-9-10-6-18 0-26z" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.8"/>
    <path d="M17 20c8 2 13 8 15 17-9-2-14-8-15-17z" fill="#fb7185" stroke="#fecdd3" stroke-width="1.6"/>
    <path d="M47 20c-8 2-13 8-15 17 9-2 14-8 15-17z" fill="#fb7185" stroke="#fecdd3" stroke-width="1.6"/>
    <path d="M14 38c9-2 15 2 18 8-8 2-15-1-18-8z" fill="#34d399" stroke="#a7f3d0" stroke-width="1.6"/>
    <path d="M50 38c-9-2-15 2-18 8 8 2 15-1 18-8z" fill="#34d399" stroke="#a7f3d0" stroke-width="1.6"/>
    <circle cx="32" cy="35" r="5" fill="#fde047"/>
  `,
  "heal-royal-l": `
    <rect x="26" y="8" width="12" height="7" rx="2" fill="#d97706" stroke="#fde68a" stroke-width="1.6"/>
    <path d="M24 15h16l-2 8 10 13c3 4 2 11-3 15-4 3-22 3-26 0-5-4-6-11-3-15l10-13-2-8z" fill="#14532d" stroke="#e879f9" stroke-width="2.2"/>
    <path d="M18 39c4-3 24-3 28 0 2 5 0 9-4 11-5 2-15 2-20 0-4-2-6-6-4-11z" fill="#22c55e"/>
    <path d="M28 34h8v12h-8z" fill="#fde047" opacity="0.25"/>
    <path d="M32 33v10M27 38h10" stroke="#ecfdf5" stroke-width="3" stroke-linecap="round"/>
  `,
  "heal-elixir-xl": `
    <circle cx="32" cy="34" r="24" fill="#fbbf24" opacity="0.16"/>
    <rect x="27" y="7" width="10" height="6" rx="2" fill="#dc2626" stroke="#fef08a" stroke-width="1.6"/>
    <path d="M25 13h14c0 6-4 7-4 10 7 2 13 8 13 17 0 9-7 15-16 15s-16-6-16-15c0-9 6-15 13-17 0-3-4-4-4-10z" fill="#b45309" stroke="#fde047" stroke-width="2.2"/>
    <ellipse cx="32" cy="40" rx="10" ry="9" fill="#fef08a" opacity="0.22"/>
    <path d="M32 32v14M25 39h14" stroke="#fef9c3" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="21" cy="21" r="2.2" fill="#fef08a"/>
    <circle cx="44" cy="23" r="2.6" fill="#67e8f9"/>
  `,

  // === 2. Speed Charms ===
  "speed-10": `
    <rect x="17" y="10" width="30" height="44" rx="6" fill="#134e4a" stroke="#4ade80" stroke-width="2.2"/>
    <path d="M22 44c4-14 14-22 22-24-2 11-8 20-22 24z" fill="#4ade80" stroke="#dcfce7" stroke-width="1.6"/>
    <path d="M21 45c6-7 12-13 19-18" stroke="#14532d" stroke-width="2" stroke-linecap="round"/>
    <path d="M13 24h14M10 32h12" stroke="#86efac" stroke-width="2.4" stroke-linecap="round"/>
  `,
  "speed-20": `
    <rect x="17" y="10" width="30" height="44" rx="6" fill="#0c4a6e" stroke="#38bdf8" stroke-width="2.2"/>
    <path d="M16 27c10-6 22-6 31 0-5 5-12 7-18 6M14 37c11-4 22-4 34 2-6 5-14 6-22 5" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>
    <path d="M36 16l10 8-10 4" fill="#38bdf8"/>
  `,
  "speed-30": `
    <rect x="17" y="10" width="30" height="44" rx="6" fill="#3b0764" stroke="#c084fc" stroke-width="2.2"/>
    <polygon points="36,13 21,34 31,34 26,51 44,29 34,29" fill="#fde047" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 21l7 2M46 43l7 2" stroke="#d8b4fe" stroke-width="2.4" stroke-linecap="round"/>
  `,
  "speed-100": `
    <circle cx="32" cy="32" r="24" fill="#f59e0b" opacity="0.22"/>
    <rect x="16" y="10" width="32" height="44" rx="7" fill="#7c2d12" stroke="#fbbf24" stroke-width="2.4"/>
    <path d="M22 20h20M19 29h26M23 38h18M27 46h10" stroke="#fde047" stroke-width="3.2" stroke-linecap="round"/>
    <polygon points="34,14 25,31 33,31 28,49 43,29 35,29" fill="#fb7185" stroke="#fff7ed" stroke-width="1.5"/>
  `,

  // === 3A. Headgear ===
  "gear-head-straw": `
    <path d="M7 40L32 13l25 27c-16 6-34 6-50 0z" fill="#e7ca88" stroke="#925e23" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M16 33c10 3 22 3 32 0M22 25c6 2 14 2 20 0" stroke="#b98a47" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M21 42c6 9 16 9 22 0" stroke="#dc2626" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="32" cy="13" r="3" fill="#dc2626"/>
  `,
  "gear-head-scholar": `
    <path d="M16 38c0-14 7-23 16-23s16 9 16 23H16z" fill="#1f305e" stroke="#60a5fa" stroke-width="2"/>
    <rect x="14" y="34" width="36" height="9" rx="4" fill="#395694" stroke="#93c5fd" stroke-width="1.8"/>
    <rect x="7" y="29" width="11" height="4.5" rx="2.2" fill="#f0c654"/>
    <rect x="46" y="29" width="11" height="4.5" rx="2.2" fill="#f0c654"/>
    <circle cx="32" cy="24" r="4.5" fill="#f0c654" stroke="#fef08a" stroke-width="1.4"/>
    <circle cx="32" cy="24" r="2" fill="#34d399"/>
  `,
  "gear-head-cow-horns": `
    <path d="M18 28C9 21 10 11 16 8c-1 6 3 10 8 13zM46 28c9-7 8-17 2-20 1 6-3 10-8 13z" fill="#fff3d6" stroke="#b45309" stroke-width="2"/>
    <path d="M18 42c0-14 6-22 14-22s14 8 14 22l-5 4H23l-5-4z" fill="#9c5221" stroke="#e6a832" stroke-width="2.2"/>
    <rect x="17" y="37" width="30" height="6" rx="3" fill="#e6a832"/>
    <polygon points="32,16 36,27 28,27" fill="#fbbf24"/>
  `,
  "gear-head-bronze": `
    <path d="M17 38c0-15 6-25 15-25s15 10 15 25l3 6H14l3-6z" fill="#b67e3c" stroke="#f6cf6b" stroke-width="2.2"/>
    <path d="M29 10h6v18h-6z" fill="#f6cf6b"/>
    <path d="M16 42v10l6-3v-7zm26 0v7l6 3V42z" fill="#6b4720" stroke="#d97706" stroke-width="1.6"/>
    <circle cx="32" cy="31" r="4" fill="#fef08a"/>
  `,
  "gear-head-tiger-hood": `
    <polygon points="15,24 19,9 29,18" fill="#eb6e18" stroke="#1a1718" stroke-width="2"/>
    <polygon points="49,24 45,9 35,18" fill="#eb6e18" stroke="#1a1718" stroke-width="2"/>
    <path d="M15 44c0-16 7-26 17-26s17 10 17 26c-10 4-24 4-34 0z" fill="#eb6e18" stroke="#ffd24a" stroke-width="2.2"/>
    <path d="M24 23l8 8 8-8M32 20v14" stroke="#1a1718" stroke-width="3" stroke-linecap="round"/>
    <polygon points="22,35 27,37 23,39" fill="#fde047"/>
    <polygon points="42,35 37,37 41,39" fill="#fde047"/>
  `,
  "gear-head-lion-crown": `
    <circle cx="32" cy="34" r="22" fill="#91370e" opacity="0.5"/>
    <polygon points="12,44 15,17 24,28 32,10 40,28 49,17 52,44" fill="#f5b82e" stroke="#fef08a" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="12" y="41" width="40" height="8" rx="3" fill="#b45309" stroke="#fde047" stroke-width="1.8"/>
    <polygon points="32,27 37,34 32,40 27,34" fill="#ef4444" stroke="#fecaca" stroke-width="1.4"/>
    <circle cx="20" cy="35" r="2.5" fill="#fef08a"/>
    <circle cx="44" cy="35" r="2.5" fill="#fef08a"/>
  `,
  "gear-head-boy-crown": `
    <path d="M16 38c0-14 6-22 16-22s16 8 16 22l3 5H13l3-5z" fill="#1d4ed8" stroke="#f5c542" stroke-width="2.2"/>
    <path d="M29 9h6v18h-6z" fill="#ef4444" stroke="#fef08a" stroke-width="1.2"/>
    <path d="M14 42h36v6H14z" fill="#1e3a8a" stroke="#f5c542" stroke-width="1.8"/>
    <polygon points="32,26 37,32 32,38 27,32" fill="#60a5fa" stroke="#fff" stroke-width="1.4"/>
  `,
  "gear-head-girl-phoenix": `
    <path d="M13 38c6-12 12-18 19-18s13 6 19 18" stroke="#fbbf24" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M12 24c7-2 12 2 15 9-7 1-12-3-15-9zM52 24c-7-2-12 2-15 9 7 1 12-3 15-9z" fill="#ec4899" stroke="#fef08a" stroke-width="1.6"/>
    <circle cx="32" cy="23" r="6" fill="#f472b6" stroke="#fef08a" stroke-width="2"/>
    <path d="M32 10l4 7h-8z" fill="#fbbf24"/>
  `,
  "gear-head-aodai-lotus": `
    <path d="M14 40c2-15 9-23 18-23s16 8 18 23c-11 4-25 4-36 0z" fill="#f8fafc" stroke="#14b8a6" stroke-width="2.4"/>
    <path d="M32 11c5 7 7 13 0 21-7-8-5-14 0-21z" fill="#5eead4" stroke="#0f766e" stroke-width="1.6"/>
    <circle cx="32" cy="30" r="4.5" fill="#fde047" stroke="#0f766e" stroke-width="1.5"/>
  `,
  "gear-head-scholar-laureate": `
    <path d="M18 39c0-14 6-24 14-24s14 10 14 24H18z" fill="#1e293b" stroke="#f59e0b" stroke-width="2.2"/>
    <rect x="6" y="29" width="14" height="5" rx="2.5" fill="#f59e0b"/>
    <rect x="44" y="29" width="14" height="5" rx="2.5" fill="#f59e0b"/>
    <rect x="24" y="10" width="16" height="9" rx="2" fill="#0f172a" stroke="#f59e0b" stroke-width="1.6"/>
    <circle cx="32" cy="26" r="4" fill="#38bdf8"/>
  `,
  "gear-head-cat-mask": `
    <polygon points="15,24 19,10 29,18" fill="#f97316" stroke="#1f2937" stroke-width="2"/>
    <polygon points="49,24 45,10 35,18" fill="#f97316" stroke="#1f2937" stroke-width="2"/>
    <path d="M14 42c0-15 8-24 18-24s18 9 18 24l-8 4H22l-8-4z" fill="#1f2937" stroke="#fde047" stroke-width="2.2"/>
    <polygon points="20,31 28,33 23,36" fill="#fde047"/>
    <polygon points="44,31 36,33 41,36" fill="#fde047"/>
  `,
  "gear-head-elephant": `
    <path d="M17 42c0-15 6-24 15-24s15 9 15 24H17z" fill="#8e1e26" stroke="#f5c242" stroke-width="2.2"/>
    <path d="M18 39c-8-1-10-9-7-16 1 5 4 9 8 10zM46 39c8-1 10-9 7-16-1 5-4 9-8 10z" fill="#fff6db" stroke="#d97706" stroke-width="1.8"/>
    <polygon points="32,8 37,20 27,20" fill="#f5c242"/>
    <polygon points="32,25 36,31 32,37 28,31" fill="#38d9ff" stroke="#e0f2fe" stroke-width="1.2"/>
    <rect x="16" y="39" width="32" height="7" rx="3" fill="#f5c242"/>
  `,

  // === 3B. Armor ===
  "gear-armor-cloth": `
    <path d="M18 16l7-4h14l7 4 8 10-7 8-4-4v22H21V30l-4 4-7-8 8-10z" fill="#3f7f72" stroke="#ebd8b0" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M26 12l6 9 6-9" stroke="#ebd8b0" stroke-width="2.4"/>
    <rect x="21" y="36" width="22" height="5" rx="2" fill="#d9913b"/>
  `,
  "gear-armor-silk": `
    <path d="M19 14l6-3h14l6 3 7 11-7 7-4-4v24l-5-2-4 3-4-3-5 2V28l-4 4-7-7 7-11z" fill="#b8293d" stroke="#f4cf6e" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M25 12l7 10 7-10" stroke="#f4cf6e" stroke-width="2.2"/>
    <circle cx="32" cy="30" r="4.5" fill="#f4cf6e" opacity="0.85"/>
    <rect x="21" y="38" width="22" height="4.5" rx="2" fill="#f4cf6e"/>
  `,
  "gear-armor-indigo-robe": `
    <path d="M17 14l7-3h16l7 3 8 12-8 7-4-4v23H21V29l-4 4-8-7 8-12z" fill="#27477a" stroke="#dce8f7" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 12l8 12 8-12" stroke="#69dbff" stroke-width="2.4"/>
    <path d="M26 32c3-3 9-3 12 0M26 42c3-2 9-2 12 0" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>
  `,
  "gear-armor-buffalo": `
    <path d="M15 16l9-4h16l9 4 6 10-7 7-4-3v22H20V30l-4 3-7-7 6-10z" fill="#4c392d" stroke="#d9b36c" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="18" cy="21" rx="6" ry="4" fill="#8d6b4e" stroke="#d9b36c" stroke-width="1.6"/>
    <ellipse cx="46" cy="21" rx="6" ry="4" fill="#8d6b4e" stroke="#d9b36c" stroke-width="1.6"/>
    <rect x="21" y="34" width="22" height="6" rx="2" fill="#d9b36c"/>
    <circle cx="27" cy="24" r="2" fill="#fef08a"/>
    <circle cx="37" cy="24" r="2" fill="#fef08a"/>
  `,
  "gear-armor-tiger-cloak": `
    <path d="M12 52L18 16l14-4 14 4 6 36c-12 4-28 4-40 0z" fill="#d95f18" stroke="#ffd24a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M20 24l9 4M44 24l-9 4M18 35l10 3M46 35l-10 3M21 44l7 2M43 44l-7 2" stroke="#1a1414" stroke-width="3" stroke-linecap="round"/>
    <circle cx="32" cy="18" r="4.5" fill="#ffd24a" stroke="#7c2d12" stroke-width="1.5"/>
  `,
  "gear-armor-guardian": `
    <path d="M16 16l8-4h16l8 4 7 9-8 7-3-3v23H20V29l-3 3-8-7 7-9z" fill="#4c566a" stroke="#f0c14b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M13 18l9-3v9l-9 2zM51 18l-9-3v9l9 2z" fill="#8f212b" stroke="#f0c14b" stroke-width="1.6"/>
    <polygon points="32,20 38,27 32,34 26,27" fill="#f0c14b"/>
    <rect x="21" y="38" width="22" height="5" rx="2" fill="#8f212b" stroke="#f0c14b" stroke-width="1.4"/>
  `,
  "gear-armor-imperial-dragon": `
    <path d="M14 15l9-4h18l9 4 7 11-8 7-3-3v23H18V30l-3 3-8-7 7-11z" fill="#b31c2c" stroke="#f5c542" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M24 12l8 11 8-11" stroke="#f5c542" stroke-width="2.6"/>
    <circle cx="32" cy="31" r="7" fill="#f5c542" opacity="0.28" stroke="#fff6d1" stroke-width="1.8"/>
    <path d="M28 31c2-4 6-4 8 0-2 4-6 4-8 0z" fill="#fde047"/>
    <rect x="19" y="41" width="26" height="5.5" rx="2" fill="#f5c542"/>
  `,
  "gear-armor-girl-starlight": `
    <path d="M16 15l8-4h16l8 4 7 10-7 7-4-3v23H20V29l-4 3-7-7 7-10z" fill="#db2777" stroke="#fdf2f8" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="32" cy="28" r="5.5" fill="#fde047" stroke="#fff" stroke-width="1.4"/>
    <path d="M22 41h20" stroke="#fde047" stroke-width="4" stroke-linecap="round"/>
  `,
  "gear-armor-aodai-celestial": `
    <path d="M18 14l6-3h16l6 3 6 10-6 7-4-3v25l-10-4-10 4V28l-4 3-6-7 6-10z" fill="#0f766e" stroke="#f8fafc" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M25 12l7 10 7-10" stroke="#fde047" stroke-width="2.4"/>
    <circle cx="32" cy="31" r="5" fill="#2dd4bf" stroke="#fde047" stroke-width="1.6"/>
  `,
  "gear-armor-scholar-celestial": `
    <path d="M16 14l8-3h16l8 3 8 11-7 7-4-3v24H19V29l-4 3-7-7 8-11z" fill="#1e3a5f" stroke="#fbbf24" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 12l8 12 8-12" stroke="#38bdf8" stroke-width="2.4"/>
    <rect x="21" y="38" width="22" height="5" rx="2" fill="#fbbf24"/>
  `,
  "gear-armor-cow-molten": `
    <path d="M14 16l9-4h18l9 4 6 10-8 7-3-3v22H19V30l-3 3-8-7 6-10z" fill="#b45309" stroke="#fde047" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="32,20 38,28 32,36 26,28" fill="#f59e0b" stroke="#fff" stroke-width="1.5"/>
    <rect x="19" y="40" width="26" height="5.5" rx="2" fill="#fde047"/>
  `,
  "gear-armor-buffalo-bastion": `
    <path d="M14 15l9-4h18l9 4 6 10-8 8-3-3v22H19V30l-3 3-8-8 6-10z" fill="#334155" stroke="#38d9ff" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="32,21 39,29 32,37 25,29" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.6"/>
    <rect x="19" y="41" width="26" height="5.5" rx="2" fill="#38d9ff"/>
  `,

  // === 3C. Weapons ===
  "gear-weapon-bamboo": `
    <line x1="15" y1="51" x2="49" y2="13" stroke="#5ea844" stroke-width="6.5" stroke-linecap="round"/>
    <line x1="23" y1="42" x2="27" y2="46" stroke="#244718" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="32" y1="32" x2="36" y2="36" stroke="#244718" stroke-width="2.4" stroke-linecap="round"/>
    <line x1="41" y1="22" x2="45" y2="26" stroke="#244718" stroke-width="2.4" stroke-linecap="round"/>
    <ellipse cx="48" cy="23" rx="6" ry="3" transform="rotate(-20 48 23)" fill="#9ae36b"/>
    <ellipse cx="40" cy="14" rx="5.5" ry="2.6" transform="rotate(28 40 14)" fill="#9ae36b"/>
  `,
  "gear-weapon-fan": `
    <path d="M14 48L24 15c13-3 24 4 27 17L14 48z" fill="#d93d54" stroke="#ffd770" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M14 48l21-25M14 48l30-14" stroke="#ffd770" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M12 50l7-7" stroke="#6b3e26" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="32" cy="27" r="3.5" fill="#ffd770"/>
  `,
  "gear-weapon-nonla": `
    <path d="M10 38L32 14l22 24c-14 5-30 5-44 0z" fill="#e7ca88" stroke="#8c5a2b" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M17 31c10 3 20 3 30 0" stroke="#b98a47" stroke-width="1.8" fill="none"/>
    <path d="M12 46c8-3 14-5 20-5s12 2 20 5" stroke="#f6cf6b" stroke-width="2.2" stroke-dasharray="4 3" fill="none"/>
    <circle cx="32" cy="14" r="3" fill="#f6cf6b"/>
  `,
  "gear-weapon-beercan": `
    <rect x="21" y="13" width="22" height="38" rx="4" fill="#15803d" stroke="#e2e8f0" stroke-width="2.2"/>
    <rect x="21" y="23" width="22" height="14" fill="#facc15"/>
    <ellipse cx="32" cy="13" rx="11" ry="3.2" fill="#cbd5e1" stroke="#64748b" stroke-width="1.4"/>
    <polygon points="32,25 36,30 32,35 28,30" fill="#dc2626"/>
    <circle cx="47" cy="15" r="2.5" fill="#fde047"/>
    <circle cx="51" cy="22" r="1.8" fill="#fef08a"/>
  `,
  "gear-weapon-inkstone": `
    <rect x="14" y="18" width="36" height="28" rx="6" fill="#1e293b" stroke="#38bdf8" stroke-width="2.2"/>
    <ellipse cx="32" cy="31" rx="11" ry="8" fill="#020617" stroke="#60a5fa" stroke-width="1.6"/>
    <circle cx="30" cy="29" r="3" fill="#38bdf8" opacity="0.7"/>
    <path d="M46 12l5 5-10 10-5-5z" fill="#e2e8f0" stroke="#38bdf8" stroke-width="1.4"/>
  `,
  "gear-weapon-brush": `
    <line x1="14" y1="50" x2="41" y2="23" stroke="#3b2316" stroke-width="5.5" stroke-linecap="round"/>
    <rect x="37" y="18" width="9" height="9" rx="2" transform="rotate(45 41.5 22.5)" fill="#2c8c7c" stroke="#99f6e4" stroke-width="1.6"/>
    <path d="M41 18c6-7 13-8 14-7 1 1 0 8-7 14l-7-7z" fill="#6bf2e0" stroke="#ecfeff" stroke-width="1.6"/>
    <circle cx="14" cy="50" r="3.5" fill="#2c8c7c"/>
  `,
  "gear-weapon-bow": `
    <path d="M18 12c19 8 24 32 10 42" fill="none" stroke="#0f766e" stroke-width="4.5" stroke-linecap="round"/>
    <line x1="18" y1="12" x2="28" y2="54" stroke="#fde047" stroke-width="1.6"/>
    <line x1="12" y1="44" x2="49" y2="20" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <polygon points="44,17 54,16 49,26" fill="#2dd4bf" stroke="#fde047" stroke-width="1.4"/>
  `,
  "gear-weapon-scholar-fan": `
    <path d="M12 49L23 13c15-3 26 5 29 19L12 49z" fill="#1d4ed8" stroke="#fde047" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12 49l22-27M12 49l32-15" stroke="#60a5fa" stroke-width="1.8" stroke-linecap="round"/>
    <polygon points="32,25 36,30 32,35 28,30" fill="#fde047"/>
  `,
  "gear-weapon-scholar-inkstone": `
    <circle cx="32" cy="32" r="24" fill="#38bdf8" opacity="0.16"/>
    <rect x="13" y="17" width="38" height="30" rx="7" fill="#1e3a5f" stroke="#38bdf8" stroke-width="2.4"/>
    <ellipse cx="32" cy="31" rx="12" ry="9" fill="#020617" stroke="#fde047" stroke-width="1.8"/>
    <polygon points="32,24 37,31 32,38 27,31" fill="#38bdf8"/>
  `,
  "gear-weapon-aodai-nonla": `
    <circle cx="32" cy="32" r="24" fill="#2dd4bf" opacity="0.16"/>
    <path d="M9 39L32 13l23 26c-15 6-31 6-46 0z" fill="#0f766e" stroke="#fde047" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M17 31c10 3 20 3 30 0" stroke="#f8fafc" stroke-width="2" fill="none"/>
    <circle cx="32" cy="14" r="3.5" fill="#fde047"/>
  `,
  "gear-weapon-cow-mace": `
    <line x1="13" y1="51" x2="38" y2="26" stroke="#4f3222" stroke-width="5.5" stroke-linecap="round"/>
    <circle cx="42" cy="22" r="11" fill="#c78b2e" stroke="#ffe074" stroke-width="2.2"/>
    <polygon points="42,7 45,13 39,13" fill="#ffe074"/>
    <polygon points="57,22 51,25 51,19" fill="#ffe074"/>
    <polygon points="42,37 45,31 39,31" fill="#ffe074"/>
    <polygon points="27,22 33,25 33,19" fill="#ffe074"/>
    <circle cx="42" cy="22" r="4.5" fill="#ff9b26"/>
  `,
  "gear-weapon-horn": `
    <line x1="13" y1="52" x2="47" y2="18" stroke="#3b2820" stroke-width="5" stroke-linecap="round"/>
    <polygon points="44,14 55,9 50,20" fill="#ff6633" stroke="#fef08a" stroke-width="1.6"/>
    <path d="M35 16c9-3 15 1 17 11-7-2-12-5-17-11z" fill="#d49b38" stroke="#fef08a" stroke-width="1.8"/>
    <path d="M40 24c4 6 3 12-4 17-2-6-1-12 4-17z" fill="#d49b38" stroke="#fef08a" stroke-width="1.6"/>
  `,
  "gear-weapon-imperial-spear": `
    <line x1="12" y1="52" x2="44" y2="20" stroke="#7c1c24" stroke-width="4.8" stroke-linecap="round"/>
    <polygon points="41,17 55,9 47,23" fill="#f2c14e" stroke="#fff3cc" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M39 25c6 3 9 9 6 15-4-4-7-9-6-15z" fill="#dc2626" stroke="#fca5a5" stroke-width="1.4"/>
    <circle cx="41" cy="23" r="3" fill="#fff3cc"/>
  `,
  "gear-weapon-boy-dragon-spear": `
    <line x1="12" y1="52" x2="45" y2="19" stroke="#991b1b" stroke-width="5" stroke-linecap="round"/>
    <polygon points="41,17 55,9 47,23" fill="#fbbf24" stroke="#60a5fa" stroke-width="2"/>
    <path d="M36 16c8-1 13 4 13 13-6-3-10-7-13-13z" fill="#60a5fa" stroke="#fef08a" stroke-width="1.5"/>
    <circle cx="40" cy="24" r="3.5" fill="#dc2626" stroke="#fde047" stroke-width="1.2"/>
  `,
  "gear-weapon-girl-phoenix-fans": `
    <path d="M12 46L21 15c12-3 22 4 25 16L12 46z" fill="#ec4899" stroke="#fef08a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 52L33 21c12-3 21 4 24 16L24 52z" fill="#f472b6" opacity="0.9" stroke="#fef08a" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="30" r="3.5" fill="#fde047"/>
  `,
  "gear-weapon-scholar-divine-brush": `
    <line x1="13" y1="51" x2="40" y2="24" stroke="#1e293b" stroke-width="5.5" stroke-linecap="round"/>
    <rect x="36" y="18" width="9" height="9" rx="2" transform="rotate(45 40.5 22.5)" fill="#fde047" stroke="#38bdf8" stroke-width="1.8"/>
    <path d="M40 17c7-8 14-8 15-7 1 1 0 8-7 15l-8-8z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.8"/>
  `,
  "gear-weapon-dog-fangblade": `
    <path d="M15 47l18-26 9 4-15 24z" fill="#38bdf8" stroke="#fef08a" stroke-width="2"/>
    <path d="M26 51l21-28 8 5-17 26z" fill="#0ea5e9" stroke="#fef08a" stroke-width="2"/>
    <circle cx="21" cy="44" r="3.5" fill="#92400e" stroke="#fde047" stroke-width="1.4"/>
  `,
  "gear-weapon-cow-thunder-mace": `
    <line x1="13" y1="51" x2="36" y2="28" stroke="#451a03" stroke-width="5.8" stroke-linecap="round"/>
    <circle cx="42" cy="22" r="12" fill="#eab308" stroke="#38bdf8" stroke-width="2.4"/>
    <polygon points="44,12 37,23 43,23 39,32 49,20 43,20" fill="#38bdf8"/>
  `,
  "gear-weapon-claw": `
    <path d="M16 41l10-12 10 10-10 11z" fill="#2d1b12" stroke="#ffd447" stroke-width="2.2"/>
    <path d="M23 30L39 10M30 35L49 16M35 41L53 26" stroke="#ffd447" stroke-width="4" stroke-linecap="round"/>
    <path d="M23 30L39 10M30 35L49 16M35 41L53 26" stroke="#ff5c28" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="25" cy="40" r="3.5" fill="#ff5c28"/>
  `,
  "gear-weapon-tusk-blade": `
    <line x1="12" y1="52" x2="23" y2="41" stroke="#2b4d6e" stroke-width="5.2" stroke-linecap="round"/>
    <line x1="18" y1="36" x2="28" y2="46" stroke="#fbbf24" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M22 40C35 28 46 14 54 9c-2 13-11 26-26 35l-6-4z" fill="#fff3d6" stroke="#38d9ff" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M32 34l11-11" stroke="#38d9ff" stroke-width="2.2" stroke-linecap="round"/>
  `,

  // === 3D. Boots ===
  "gear-boots-cloth": `
    <path d="M20 20h15v17l13 5c3 1 4 4 4 7H17V23c0-2 1-3 3-3z" fill="#3b82f6" stroke="#f8fafc" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="16" y="46" width="37" height="5.5" rx="2.5" fill="#f8fafc"/>
    <path d="M31 28h6M31 33h7" stroke="#dbeafe" stroke-width="2" stroke-linecap="round"/>
  `,
  "gear-boots-wind": `
    <path d="M21 18h14v18l13 5c3 1 4 4 4 7H18V21c0-2 1-3 3-3z" fill="#14b8a6" stroke="#f8fafc" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M19 25C10 21 8 15 11 11c3 3 7 6 10 8M18 32c-7-2-9-6-8-10" stroke="#67e8f9" stroke-width="2.8" stroke-linecap="round"/>
    <rect x="17" y="45" width="36" height="5.5" rx="2.5" fill="#99f6e4"/>
  `,
  "gear-boots-iron": `
    <path d="M20 15h15v21l13 5c3 1 4 4 4 8H17V18c0-2 1-3 3-3z" fill="#5a6578" stroke="#f2cb68" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="19" y="15" width="17" height="7" rx="2.5" fill="#b8823c" stroke="#f2cb68" stroke-width="1.4"/>
    <path d="M22 30h12" stroke="#f2cb68" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="16" y="46" width="37" height="5.5" rx="2.5" fill="#334155" stroke="#94a3b8" stroke-width="1.4"/>
  `,
  "gear-boots-shadow": `
    <path d="M20 16h15v20l14 5c3 1 4 4 3 8H18V19c0-2 1-3 2-3z" fill="#221d38" stroke="#a855f7" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M18 27L9 19l8 16z" fill="#7c3aed" stroke="#e879f9" stroke-width="1.6"/>
    <path d="M24 38l15 4" stroke="#e879f9" stroke-width="2.4" stroke-linecap="round"/>
    <rect x="17" y="46" width="36" height="5" rx="2" fill="#4c1d95"/>
  `,
  "gear-boots-golden-lion": `
    <circle cx="32" cy="34" r="24" fill="#ffd447" opacity="0.16"/>
    <path d="M22 15h15v21l13 5c3 1 4 4 4 8H19V18c0-2 1-3 3-3z" fill="#f5b82e" stroke="#fff3c4" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="20" y="14" width="18" height="7" rx="2.5" fill="#911e26" stroke="#fde047" stroke-width="1.6"/>
    <path d="M20 26C10 21 7 14 11 9c5 3 8 8 11 11M18 33c-8-3-10-8-8-12 4 2 7 5 10 8" fill="#fff3c4" stroke="#f59e0b" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="18" y="46" width="37" height="5.5" rx="2.5" fill="#911e26" stroke="#ffd447" stroke-width="1.4"/>
    <circle cx="31" cy="29" r="3.2" fill="#dc2626" stroke="#fef08a" stroke-width="1.3"/>
  `,
  "gear-boots-cat-phantom": `
    <circle cx="32" cy="34" r="23" fill="#c084fc" opacity="0.18"/>
    <path d="M20 16h15v20l14 5c3 1 4 4 3 8H18V19c0-2 1-3 2-3z" fill="#312e81" stroke="#f0abfc" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M18 26L8 16l9 18z" fill="#f97316" stroke="#fde047" stroke-width="1.6"/>
    <circle cx="32" cy="33" r="3.5" fill="#f0abfc"/>
    <rect x="17" y="46" width="36" height="5" rx="2" fill="#f97316"/>
  `,

  // === 3E. Accessories ===
  "gear-acc-bell": `
    <path d="M24 14h16c0 4-3 6-8 6s-8-2-8-6z" fill="#b91c1c"/>
    <path d="M21 24c0-7 5-10 11-10s11 3 11 10l5 17H16l5-17z" fill="#e0aa3e" stroke="#fff0b3" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="32" cy="45" r="5" fill="#b91c1c" stroke="#fff0b3" stroke-width="1.6"/>
    <path d="M26 26c1-4 3-6 6-7" stroke="#fff0b3" stroke-width="2" stroke-linecap="round"/>
  `,
  "gear-acc-lotus": `
    <circle cx="32" cy="30" r="19" fill="#10b981" opacity="0.18" stroke="#34d399" stroke-width="1.8"/>
    <path d="M32 13c5 6 7 12 0 20-7-8-5-14 0-20z" fill="#f472b6" stroke="#fce7f3" stroke-width="1.6"/>
    <path d="M19 23c7 1 11 5 13 12-7-1-12-5-13-12zM45 23c-7 1-11 5-13 12 7-1 12-5 13-12z" fill="#f472b6" stroke="#fce7f3" stroke-width="1.4"/>
    <path d="M32 39v14M28 47l4 6 4-6" stroke="#10b981" stroke-width="2.5" stroke-linecap="round"/>
  `,
  "gear-acc-cow-ring": `
    <circle cx="32" cy="34" r="17" stroke="#f59e0b" stroke-width="6.5"/>
    <circle cx="32" cy="34" r="17" stroke="#fef08a" stroke-width="1.6"/>
    <polygon points="32,10 39,18 32,25 25,18" fill="#fef08a" stroke="#78350f" stroke-width="1.8"/>
    <circle cx="32" cy="18" r="2.8" fill="#ef4444"/>
  `,
  "gear-acc-tiger-fang": `
    <circle cx="32" cy="32" r="18" stroke="#fb923c" stroke-width="2" stroke-dasharray="5 4"/>
    <circle cx="32" cy="16" r="6.5" fill="#fb923c" stroke="#fef08a" stroke-width="1.8"/>
    <circle cx="18" cy="40" r="6.5" fill="#f97316" stroke="#fef08a" stroke-width="1.8"/>
    <circle cx="46" cy="40" r="6.5" fill="#fbbf24" stroke="#fef08a" stroke-width="1.8"/>
    <polygon points="32,26 35,34 29,34" fill="#fff7ed"/>
  `,
  "gear-acc-seal": `
    <polygon points="32,9 53,32 32,55 11,32" fill="#0f766e" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="32,17 45,32 32,47 19,32" fill="#38bdf8" opacity="0.28" stroke="#bae6fd" stroke-width="1.6"/>
    <circle cx="32" cy="32" r="6" fill="#bae6fd"/>
  `,
  "gear-acc-aodai-pearl": `
    <circle cx="32" cy="32" r="21" stroke="#5eead4" stroke-width="2.2" stroke-dasharray="5 3"/>
    <path d="M32 13c6 7 8 14 0 23-8-9-6-16 0-23z" fill="#f472b6" stroke="#fef08a" stroke-width="1.8"/>
    <path d="M16 25c8 1 13 6 16 14-8-1-14-6-16-14zM48 25c-8 1-13 6-16 14 8-1 14-6 16-14z" fill="#0d9488" stroke="#5eead4" stroke-width="1.5"/>
    <circle cx="32" cy="34" r="4.5" fill="#fef08a"/>
  `,
  "gear-acc-dog-collar": `
    <circle cx="32" cy="31" r="17" stroke="#f59e0b" stroke-width="6"/>
    <circle cx="32" cy="31" r="17" stroke="#fef08a" stroke-width="1.6"/>
    <circle cx="32" cy="49" r="6" fill="#38bdf8" stroke="#fef08a" stroke-width="2"/>
    <polygon points="32,10 36,17 28,17" fill="#dc2626"/>
  `,
  "gear-acc-tusk": `
    <circle cx="32" cy="32" r="21" stroke="#38d9ff" stroke-width="2.2" stroke-dasharray="6 4"/>
    <path d="M23 47c-8-10-6-23 4-31-3 10-2 20 3 27z" fill="#fff6db" stroke="#fbbf24" stroke-width="1.8"/>
    <path d="M41 47c8-10 6-23-4-31 3 10 2 20-3 27z" fill="#fff6db" stroke="#fbbf24" stroke-width="1.8"/>
    <polygon points="32,25 37,32 32,39 27,32" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.5"/>
  `,

  // === 4. Loot Materials ===
  "loot-cat-claw": `
    <path d="M16 46c3-14 10-25 22-32-5 12-9 22-14 34z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.8"/>
    <path d="M28 49c3-13 9-23 19-30-4 11-7 21-11 32z" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.8"/>
    <path d="M13 38l11 4M24 41l12 4" stroke="#f43f5e" stroke-width="2" stroke-linecap="round"/>
  `,
  "loot-dog-fang": `
    <path d="M20 14c7 8 10 21 5 36-8-10-10-22-5-36z" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>
    <path d="M40 16c6 8 8 20 4 33-7-9-9-20-4-33z" fill="#fde68a" stroke="#b45309" stroke-width="2"/>
    <rect x="16" y="16" width="29" height="6" rx="3" fill="#92400e"/>
  `,
  "loot-buffalo-horn": `
    <path d="M13 44C12 24 25 13 50 15c-11 5-17 14-18 28-6 3-13 3-19 1z" fill="#374151" stroke="#cbd5e1" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M15 39h16" stroke="#d97706" stroke-width="3.5" stroke-linecap="round"/>
  `,
  "loot-cow-emblem": `
    <path d="M18 22h28l4 24H14l4-24z" fill="#eab308" stroke="#fef08a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 14h16v8H24z" fill="#78350f"/>
    <circle cx="32" cy="48" r="4" fill="#92400e"/>
    <path d="M24 32c5-4 11-4 16 0" stroke="#78350f" stroke-width="2.4" stroke-linecap="round"/>
  `,
  "loot-tiger-pelt": `
    <rect x="14" y="16" width="36" height="32" rx="6" fill="#ea580c" stroke="#fde047" stroke-width="2.2"/>
    <path d="M18 24l10 3M46 24l-10 3M17 34l12 2M47 34l-12 2M20 42l8 2M44 42l-8 2" stroke="#1c1917" stroke-width="3" stroke-linecap="round"/>
  `,
  "loot-iron-crest": `
    <path d="M16 14h32v19c0 11-7 17-16 21-9-4-16-10-16-21V14z" fill="#475569" stroke="#cbd5e1" stroke-width="2.2"/>
    <path d="M21 23c-5-2-7-6-5-10M43 23c5-2 7-6 5-10" stroke="#f8fafc" stroke-width="3" stroke-linecap="round"/>
    <polygon points="32,22 37,31 32,40 27,31" fill="#fbbf24"/>
  `,
  "loot-lion-mane": `
    <polygon points="32,9 39,19 51,16 46,27 55,35 44,41 46,53 32,47 18,53 20,41 9,35 18,27 13,16 25,19" fill="#f59e0b" stroke="#fef08a" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="8" fill="#b45309" stroke="#ef4444" stroke-width="2"/>
  `,
  "loot-ancient-tusk": `
    <path d="M17 48C14 31 24 16 48 12c-8 14-14 25-18 37l-13-1z" fill="#fff6db" stroke="#38d9ff" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M24 37l11-11M28 42l8-8" stroke="#0ea5e9" stroke-width="2.2" stroke-linecap="round"/>
  `,
  "loot-croc-scale": `
    <path d="M16 44L22 18l10-6 10 6 6 26-16 8z" fill="#15803d" stroke="#86efac" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 26l9-5 9 5M21 36l11-5 11 5" stroke="#4ade80" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="32" cy="40" r="3" fill="#fde047"/>
  `,
  "loot-dino-fang": `
    <path d="M19 14c12 4 21 15 24 37-13-7-22-19-24-37z" fill="#fef3c7" stroke="#ef4444" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M23 20c5 5 9 12 11 20" stroke="#fca5a5" stroke-width="2" stroke-linecap="round"/>
    <rect x="15" y="12" width="16" height="6" rx="2.5" fill="#991b1b"/>
  `,
  "loot-rhino-horn": `
    <path d="M18 48C19 28 29 14 49 12c-7 13-11 25-13 37z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M22 39h13M25 30h10" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/>
  `,
  "loot-market-ledger": `
    <rect x="17" y="13" width="30" height="38" rx="4" fill="#7c2d12" stroke="#fbbf24" stroke-width="2.2"/>
    <rect x="22" y="19" width="20" height="6" rx="2" fill="#fde047"/>
    <path d="M23 31h18M23 37h14M23 43h16" stroke="#fed7aa" stroke-width="2.2" stroke-linecap="round"/>
  `,
  "loot-forge-ember": `
    <polygon points="32,11 49,24 44,47 20,47 15,24" fill="#27272a" stroke="#fb923c" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="32,20 40,30 35,42 26,40 24,29" fill="#f97316" stroke="#fde047" stroke-width="1.6"/>
  `,
  "loot-dong-ba-hairpin": `
    <line x1="15" y1="49" x2="46" y2="18" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
    <circle cx="44" cy="20" r="8" fill="#e11d48" stroke="#fde047" stroke-width="2"/>
    <circle cx="44" cy="20" r="3" fill="#fef08a"/>
    <path d="M40 28l-2 10M48 26l2 10" stroke="#fb7185" stroke-width="2" stroke-linecap="round"/>
  `,
  "loot-ngu-binh-badge": `
    <polygon points="32,10 50,20 46,44 32,54 18,44 14,20" fill="#065f46" stroke="#fbbf24" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M32 19l7 12H25z" fill="#34d399" stroke="#fde047" stroke-width="1.4"/>
    <rect x="30" y="31" width="4" height="10" rx="1.5" fill="#fde047"/>
  `,
};

const EMPTY_SLOT_ART = {
  head: `<path d="M12 41L32 16l20 25c-13 5-27 5-40 0z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M22 42c5 7 15 7 20 0" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  armor: `<path d="M19 16l6-4h14l6 4 7 9-6 6-4-3v22H22V28l-4 3-6-6 7-9z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>`,
  weapon: `<line x1="15" y1="49" x2="47" y2="17" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M35 17l13-4-4 13" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><line x1="20" y1="36" x2="28" y2="44" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,
  boots: `<path d="M21 18h14v18l12 4c3 1 4 4 4 7H18V21c0-2 1-3 3-3z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><line x1="17" y1="47" x2="51" y2="47" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
  accessory: `<circle cx="32" cy="32" r="15" stroke="currentColor" stroke-width="2.4"/><polygon points="32,20 39,32 32,44 25,32" stroke="currentColor" stroke-width="2"/>`,
};

function renderDynamicEquipmentSvg(def) {
  if (!def || def.category !== "equipment" || !def.skin) return null;
  const skin = def.skin;
  const styleKey = skin.baseStyle || skin.style || "";
  const p = skin.primary || "#60a5fa";
  const s = skin.secondary || "#1e293b";
  const a = skin.accent || "#fde047";
  const glow = skin.glow || (def.rarity === "legendary" ? "#fbbf24" : def.rarity === "epic" ? "#c084fc" : null);
  const tier = Math.max(1, Number(skin.tier) || 1);
  const aura = glow
    ? `<circle cx="32" cy="32" r="26" fill="${glow}" opacity="${tier >= 6 ? 0.22 : 0.14}"${def.rarity === "legendary" ? ` stroke="${glow}" stroke-width="1.4" stroke-dasharray="4 3"` : ""}/>`
    : "";

  let shape = "";
  if (def.slot === "head") {
    switch (styleKey) {
      case "boy-captain-helm":
        shape = `<path d="M16 39c0-14 6-22 16-22s16 8 16 22l3 5H13l3-5z" fill="${p}" stroke="${a}" stroke-width="2.2"/><path d="M29 9h6v18h-6z" fill="${s}" stroke="${a}" stroke-width="1.2"/><path d="M14 42h36v6H14z" fill="${s}" stroke="${a}" stroke-width="1.8"/><polygon points="32,26 37,32 32,38 27,32" fill="${a}" stroke="#fff" stroke-width="1.2"/>`;
        break;
      case "phoenix-hairpin":
        shape = `<path d="M12 38c6-12 13-18 20-18s14 6 20 18" stroke="${a}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M11 24c7-2 13 2 16 9-7 1-13-3-16-9zM53 24c-7-2-13 2-16 9 7 1 13-3 16-9z" fill="${p}" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="23" r="6" fill="${s}" stroke="${a}" stroke-width="2"/><polygon points="32,9 36,17 28,17" fill="${a}"/>`;
        break;
      case "lotus-coronet":
        shape = `<path d="M14 40c2-15 9-23 18-23s16 8 18 23c-11 4-25 4-36 0z" fill="${s}" stroke="${p}" stroke-width="2.4"/><path d="M32 10c5 7 7 13 0 21-7-8-5-14 0-21z" fill="${p}" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="30" r="4.5" fill="${a}"/>`;
        break;
      case "laureate-hat":
        shape = `<path d="M18 39c0-14 6-24 14-24s14 10 14 24H18z" fill="${p}" stroke="${a}" stroke-width="2.2"/><rect x="6" y="29" width="14" height="5" rx="2.5" fill="${s}"/><rect x="44" y="29" width="14" height="5" rx="2.5" fill="${s}"/><rect x="24" y="10" width="16" height="9" rx="2" fill="${s}" stroke="${a}" stroke-width="1.5"/><circle cx="32" cy="26" r="4" fill="${a}"/>`;
        break;
      case "lion-crown":
        shape = `<polygon points="12,44 15,17 24,28 32,10 40,28 49,17 52,44" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><rect x="12" y="41" width="40" height="8" rx="3" fill="${s}" stroke="${a}" stroke-width="1.8"/><polygon points="32,27 37,34 32,40 27,34" fill="${a}" stroke="#fff" stroke-width="1.2"/>`;
        break;
      case "lynx-shadow-mask":
        shape = `<polygon points="15,24 19,10 29,18" fill="${p}" stroke="${s}" stroke-width="2"/><polygon points="49,24 45,10 35,18" fill="${p}" stroke="${s}" stroke-width="2"/><path d="M14 42c0-15 8-24 18-24s18 9 18 24l-8 4H22l-8-4z" fill="${s}" stroke="${a}" stroke-width="2.2"/><polygon points="20,31 28,33 23,36" fill="${a}"/><polygon points="44,31 36,33 41,36" fill="${a}"/>`;
        break;
      case "molten-bull-helm":
      case "bull-helm":
        shape = `<path d="M18 28C9 21 10 11 16 8c-1 6 3 10 8 13zM46 28c9-7 8-17 2-20 1 6-3 10-8 13z" fill="${a}" stroke="${s}" stroke-width="2"/><path d="M18 42c0-14 6-22 14-22s14 8 14 22l-5 4H23l-5-4z" fill="${p}" stroke="${a}" stroke-width="2.2"/><rect x="17" y="37" width="30" height="6" rx="3" fill="${s}"/><polygon points="32,16 36,27 28,27" fill="${a}"/>`;
        break;
      case "elephant-helm":
        shape = `<path d="M17 42c0-15 6-24 15-24s15 9 15 24H17z" fill="${p}" stroke="${a}" stroke-width="2.2"/><path d="M18 39c-8-1-10-9-7-16 1 5 4 9 8 10zM46 39c8-1 10-9 7-16-1 5-4 9-8 10z" fill="#fff6db" stroke="${s}" stroke-width="1.8"/><polygon points="32,8 37,20 27,20" fill="${a}"/><rect x="16" y="39" width="32" height="7" rx="3" fill="${a}"/>`;
        break;
      default:
        shape = `<path d="M17 39c0-15 6-24 15-24s15 9 15 24l3 6H14l3-6z" fill="${p}" stroke="${a}" stroke-width="2.2"/><rect x="29" y="10" width="6" height="16" rx="2" fill="${a}"/><circle cx="32" cy="31" r="4" fill="${s}" stroke="${a}" stroke-width="1.5"/>`;
        break;
    }
  } else if (def.slot === "armor") {
    switch (styleKey) {
      case "tiger-cloak":
        shape = `<path d="M12 52L18 16l14-4 14 4 6 36c-12 4-28 4-40 0z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><path d="M20 24l9 4M44 24l-9 4M18 35l10 3M46 35l-10 3" stroke="${s}" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="18" r="4.5" fill="${a}"/>`;
        break;
      case "wind-scout-coat":
        shape = `<path d="M17 15l7-4h16l7 4 7 10-7 7-3-3v23H20V29l-3 3-7-7 7-10z" fill="${p}" stroke="${a}" stroke-width="2.2"/><path d="M14 23l8-5v8l-8 3zM50 23l-8-5v8l8 3z" fill="${s}" stroke="${a}" stroke-width="1.5"/><path d="M23 36h18" stroke="${a}" stroke-width="4" stroke-linecap="round"/>`;
        break;
      case "celestial-aodai":
        shape = `<path d="M18 14l6-3h16l6 3 6 10-6 7-4-3v25l-10-4-10 4V28l-4 3-6-7 6-10z" fill="${p}" stroke="${s}" stroke-width="2.2"/><path d="M25 12l7 10 7-10" stroke="${a}" stroke-width="2.4"/><circle cx="32" cy="31" r="5" fill="${a}" stroke="${s}" stroke-width="1.5"/>`;
        break;
      case "starlight-silk":
        shape = `<path d="M16 15l8-4h16l8 4 7 10-7 7-4-3v23H20V29l-4 3-7-7 7-10z" fill="${p}" stroke="${a}" stroke-width="2.2"/><circle cx="32" cy="28" r="5.5" fill="${a}" stroke="#fff" stroke-width="1.4"/><path d="M22 41h20" stroke="${a}" stroke-width="3.6" stroke-linecap="round"/>`;
        break;
      default:
        shape = `<path d="M14 15l9-4h18l9 4 7 11-8 7-3-3v23H18V30l-3 3-8-7 7-11z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 12l8 11 8-11" stroke="${a}" stroke-width="2.4"/><polygon points="32,23 38,30 32,37 26,30" fill="${s}" stroke="${a}" stroke-width="1.5"/><rect x="19" y="40" width="26" height="5" rx="2" fill="${a}"/>`;
        break;
    }
  } else if (def.slot === "weapon") {
    switch (styleKey) {
      case "dragon-halberd":
        shape = `<line x1="12" y1="52" x2="45" y2="19" stroke="${s}" stroke-width="5" stroke-linecap="round"/><polygon points="41,17 55,9 47,23" fill="${p}" stroke="${a}" stroke-width="2"/><path d="M36 16c8-1 13 4 13 13-6-3-10-7-13-13z" fill="${a}"/><circle cx="40" cy="24" r="3.5" fill="${p}" stroke="${a}" stroke-width="1.2"/>`;
        break;
      case "phoenix-fan":
      case "scholar-fan":
        shape = `<path d="M12 46L21 15c12-3 22 4 25 16L12 46z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 52L33 21c12-3 21 4 24 16L24 52z" fill="${s}" opacity="0.9" stroke="${a}" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="30" r="3.5" fill="${a}"/>`;
        break;
      case "nonla-weapon":
      case "gilded-nonla-weapon":
        shape = `<path d="M9 39L32 13l23 26c-15 6-31 6-46 0z" fill="${p}" stroke="${a}" stroke-width="2.4" stroke-linejoin="round"/><path d="M17 31c10 3 20 3 30 0" stroke="${s}" stroke-width="2" fill="none"/><circle cx="32" cy="14" r="3.5" fill="${a}"/>`;
        break;
      case "beercan-weapon":
        shape = `<rect x="21" y="13" width="22" height="38" rx="4" fill="${p}" stroke="${s}" stroke-width="2.2"/><rect x="21" y="23" width="22" height="14" fill="${a}"/><ellipse cx="32" cy="13" rx="11" ry="3.2" fill="${s}"/>`;
        break;
      case "inkstone":
      case "imperial-inkstone":
        shape = `<rect x="13" y="17" width="38" height="30" rx="7" fill="${p}" stroke="${a}" stroke-width="2.4"/><ellipse cx="32" cy="31" rx="12" ry="9" fill="#020617" stroke="${a}" stroke-width="1.8"/><polygon points="32,24 37,31 32,38 27,31" fill="${a}"/>`;
        break;
      case "bamboo-bow":
      case "lotus-bow":
        shape = `<path d="M17 11c20 8 25 33 11 43" fill="none" stroke="${p}" stroke-width="4.8" stroke-linecap="round"/><line x1="17" y1="11" x2="28" y2="54" stroke="${a}" stroke-width="1.8"/><line x1="12" y1="45" x2="50" y2="19" stroke="${s}" stroke-width="3.2" stroke-linecap="round"/><polygon points="44,16 55,15 49,26" fill="${a}" stroke="${p}" stroke-width="1.4"/>`;
        break;
      case "celestial-silk-ribbon":
        shape = `<path d="M14 48C14 26 28 16 49 14c-4 14-14 20-26 22 10 4 19 3 27-3-7 11-18 16-36 15z" fill="${p}" stroke="${a}" stroke-width="2" stroke-linejoin="round"/><circle cx="15" cy="48" r="4" fill="${a}"/>`;
        break;
      case "divine-brush":
        shape = `<line x1="13" y1="51" x2="40" y2="24" stroke="${s}" stroke-width="5.5" stroke-linecap="round"/><rect x="36" y="18" width="9" height="9" rx="2" transform="rotate(45 40.5 22.5)" fill="${a}" stroke="${p}" stroke-width="1.6"/><path d="M40 17c7-8 14-8 15-7 1 1 0 8-7 15l-8-8z" fill="${p}" stroke="${a}" stroke-width="1.8"/>`;
        break;
      case "wind-fang-blade":
        shape = `<path d="M15 47l18-26 9 4-15 24z" fill="${p}" stroke="${a}" stroke-width="2"/><path d="M26 51l21-28 8 5-17 26z" fill="${s}" stroke="${a}" stroke-width="2"/><circle cx="21" cy="44" r="3.5" fill="${a}"/>`;
        break;
      case "golden-claws":
        shape = `<path d="M16 41l10-12 10 10-10 11z" fill="${s}" stroke="${a}" stroke-width="2.2"/><path d="M23 30L39 10M30 35L49 16M35 41L53 26" stroke="${a}" stroke-width="4" stroke-linecap="round"/><path d="M23 30L39 10M30 35L49 16M35 41L53 26" stroke="${p}" stroke-width="1.6" stroke-linecap="round"/>`;
        break;
      case "thunder-cow-mace":
      case "brass-mace":
        shape = `<line x1="13" y1="51" x2="36" y2="28" stroke="${s}" stroke-width="5.8" stroke-linecap="round"/><circle cx="42" cy="22" r="12" fill="${p}" stroke="${a}" stroke-width="2.4"/><polygon points="44,12 37,23 43,23 39,32 49,20 43,20" fill="${a}"/>`;
        break;
      case "tusk-blade":
        shape = `<line x1="12" y1="52" x2="23" y2="41" stroke="${s}" stroke-width="5.2" stroke-linecap="round"/><line x1="18" y1="36" x2="28" y2="46" stroke="${a}" stroke-width="4.5" stroke-linecap="round"/><path d="M22 40C35 28 46 14 54 9c-2 13-11 26-26 35l-6-4z" fill="#fff3d6" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/>`;
        break;
      default:
        shape = `<line x1="12" y1="52" x2="45" y2="19" stroke="${s}" stroke-width="5" stroke-linecap="round"/><polygon points="41,17 55,9 47,23" fill="${p}" stroke="${a}" stroke-width="2"/>`;
        break;
    }
  } else if (def.slot === "boots") {
    switch (styleKey) {
      case "blossom-slippers":
      case "jade-lotus-heels":
        shape = `<path d="M20 22h13v16l15 4c3 1 4 4 3 7H17V25c0-2 1-3 3-3z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="42" cy="40" r="4" fill="${a}" stroke="${s}" stroke-width="1.3"/><rect x="17" y="46" width="35" height="5" rx="2.5" fill="${s}"/>`;
        break;
      case "phantom-paws":
      case "lion-boots":
        shape = `<path d="M20 15h15v21l14 5c3 1 4 4 3 8H18V18c0-2 1-3 2-3z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><path d="M18 26L8 16l9 18z" fill="${a}" stroke="${s}" stroke-width="1.5"/><rect x="17" y="46" width="36" height="5" rx="2" fill="${s}"/>`;
        break;
      default:
        shape = `<path d="M20 16h15v20l13 5c3 1 4 4 4 8H17V19c0-2 1-3 3-3z" fill="${p}" stroke="${a}" stroke-width="2.2" stroke-linejoin="round"/><rect x="19" y="16" width="17" height="6" rx="2" fill="${s}" stroke="${a}" stroke-width="1.4"/><rect x="16" y="46" width="37" height="5.5" rx="2.5" fill="${s}" stroke="${a}" stroke-width="1.2"/>`;
        break;
    }
  } else {
    switch (styleKey) {
      case "dragon-banner-halo":
        shape = `<circle cx="32" cy="32" r="20" stroke="${a}" stroke-width="2.2" stroke-dasharray="6 3"/><polygon points="24,14 44,24 24,34" fill="${p}" stroke="${a}" stroke-width="2"/><line x1="24" y1="12" x2="24" y2="52" stroke="${a}" stroke-width="3" stroke-linecap="round"/>`;
        break;
      case "phoenix-plumage-halo":
        shape = `<circle cx="32" cy="32" r="20" stroke="${a}" stroke-width="2.2"/><path d="M16 36c4-14 14-22 16-24 2 2 12 10 16 24-7-5-12-7-16-7s-9 2-16 7z" fill="${p}" stroke="${a}" stroke-width="1.8"/><circle cx="32" cy="34" r="5" fill="${a}"/>`;
        break;
      case "celestial-lotus-halo":
      case "lotus-pendant":
        shape = `<circle cx="32" cy="32" r="21" stroke="${a}" stroke-width="2.2" stroke-dasharray="5 3"/><path d="M32 13c6 7 8 14 0 23-8-9-6-16 0-23z" fill="${p}" stroke="${a}" stroke-width="1.8"/><circle cx="32" cy="34" r="4.5" fill="${a}"/>`;
        break;
      case "imperial-seal":
        shape = `<polygon points="32,9 53,32 32,55 11,32" fill="${p}" stroke="${a}" stroke-width="2.4" stroke-linejoin="round"/><polygon points="32,17 45,32 32,47 19,32" fill="${s}" opacity="0.4" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="32" r="6" fill="${a}"/>`;
        break;
      case "tiger-charm":
        shape = `<circle cx="32" cy="32" r="18" stroke="${a}" stroke-width="2" stroke-dasharray="5 4"/><circle cx="32" cy="16" r="6" fill="${p}" stroke="${a}" stroke-width="1.8"/><circle cx="18" cy="40" r="6" fill="${s}" stroke="${a}" stroke-width="1.8"/><circle cx="46" cy="40" r="6" fill="${p}" stroke="${a}" stroke-width="1.8"/><polygon points="32,26 35,34 29,34" fill="#fff7ed"/>`;
        break;
      case "ancient-tusk":
        shape = `<circle cx="32" cy="32" r="21" stroke="${a}" stroke-width="2.2" stroke-dasharray="6 4"/><path d="M23 47c-8-10-6-23 4-31-3 10-2 20 3 27zM41 47c8-10 6-23-4-31 3 10 2 20-3 27z" fill="#fff6db" stroke="${p}" stroke-width="1.8"/><polygon points="32,25 37,32 32,39 27,32" fill="${a}"/>`;
        break;
      case "citadel-totem-ring":
        shape = `<polygon points="32,10 50,21 50,43 32,54 14,43 14,21" fill="${s}" stroke="${a}" stroke-width="2.4"/><polygon points="32,19 42,32 32,45 22,32" fill="${p}" stroke="${a}" stroke-width="1.8"/><circle cx="32" cy="32" r="4" fill="${a}"/>`;
        break;
      default:
        shape = `<circle cx="32" cy="31" r="17" stroke="${p}" stroke-width="6"/><circle cx="32" cy="31" r="17" stroke="${a}" stroke-width="1.6"/><circle cx="32" cy="49" r="5.5" fill="${a}" stroke="${s}" stroke-width="1.8"/>`;
        break;
    }
  }
  return `${aura}${shape}`;
}

export function renderEmptySlotSvg(slot, className = "inv-item-svg is-slot-empty") {
  const inner = EMPTY_SLOT_ART[slot] || EMPTY_SLOT_ART.accessory;
  return `${SVG_OPEN(className)}${inner}</svg>`;
}

export function renderItemIconSvg(itemOrId, options = {}) {
  const opts =
    typeof options === "string"
      ? { className: options }
      : options && typeof options === "object"
        ? options
        : {};
  const slotHint = opts.slotHint ?? null;
  const className = opts.className || "inv-item-svg";
  const itemId = typeof itemOrId === "string" ? itemOrId : itemOrId?.id;
  const inner = itemId && ITEM_ARTWORK[itemId] ? ITEM_ARTWORK[itemId] : null;
  if (inner) {
    return `${SVG_OPEN(className)}${inner}</svg>`;
  }
  const resolvedDef =
    typeof itemOrId === "object" && itemOrId
      ? itemOrId
      : typeof itemId === "string"
        ? getItemDefinition(itemId)
        : null;
  const dynamicInner = resolvedDef ? renderDynamicEquipmentSvg(resolvedDef) : null;
  if (dynamicInner) {
    return `${SVG_OPEN(className)}${dynamicInner}</svg>`;
  }
  const slot = resolvedDef?.slot || slotHint;
  if (slot && EMPTY_SLOT_ART[slot]) {
    return renderEmptySlotSvg(slot, className);
  }
  return `${SVG_OPEN(className)}<polygon points="32,12 48,32 32,52 16,32" fill="#38bdf8" opacity="0.35" stroke="#bae6fd" stroke-width="2.2"/></svg>`;
}
