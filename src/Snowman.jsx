// Little snowman mascot. Decorative only (aria-hidden).
export default function Snowman({ size = 64, className = '' }) {
  return (
    <svg className={className} width={size} height={size * 1.2} viewBox="0 0 100 120" aria-hidden="true" focusable="false">
      <ellipse cx="50" cy="115" rx="31" ry="4" fill="#bcd6ea" opacity=".6" />
      <circle cx="50" cy="87" r="27" fill="#fff" stroke="#9cc3e0" strokeWidth="2" />
      <circle cx="50" cy="54" r="20" fill="#fff" stroke="#9cc3e0" strokeWidth="2" />
      <circle cx="50" cy="27" r="14" fill="#fff" stroke="#9cc3e0" strokeWidth="2" />
      <path d="M31 52 L11 40 M18 44 L12 51 M69 52 L89 40 M82 44 L88 51" stroke="#7a5a3a" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M36 21 Q50 0 64 21 Z" fill="#2f6fa8" />
      <rect x="35" y="19" width="30" height="5" rx="2.5" fill="#1f4e78" />
      <circle cx="50" cy="4" r="3.6" fill="#fff" stroke="#9cc3e0" strokeWidth="1.5" />
      <circle cx="45" cy="26" r="2.2" fill="#12304d" /><circle cx="55" cy="26" r="2.2" fill="#12304d" /><circle cx="45.8" cy="25.2" r=".7" fill="#fff" /><circle cx="55.8" cy="25.2" r=".7" fill="#fff" /><circle cx="40" cy="32" r="2.8" fill="#ff9aa2" opacity=".6" /><circle cx="60" cy="32" r="2.8" fill="#ff9aa2" opacity=".6" /><path d="M44 35.5Q50 41 56 35.5" stroke="#12304d" strokeWidth="1.5" fill="none" strokeLinecap="round" /><circle cx="11" cy="40" r="3.6" fill="#d9534f" /><circle cx="89" cy="40" r="3.6" fill="#d9534f" />
      <path d="M50 30 L64 33 L50 35 Z" fill="#f08a24" />
      <path d="M36 40 Q50 48 64 40 L63 47 Q50 54 37 47 Z" fill="#d9534f" />
      <path d="M57 47 L61 66 L69 64 L65 45 Z" fill="#d9534f" />
      <circle cx="46" cy="60" r="2" fill="#12304d" /><circle cx="46" cy="76" r="2" fill="#12304d" /><circle cx="46" cy="88" r="2" fill="#12304d" />
    </svg>
  );
}
