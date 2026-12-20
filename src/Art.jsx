// Winter artwork: scenery, hero, category icons, badge logos. Decorative only: no logic lives here.
import Snowman from './Snowman';

const PINES = [[20, 1.7], [75, 1.2], [130, 1.9], [215, 1.3], [300, 1.8], [370, 1.1], [455, 1.6], [540, 1.2], [620, 1.9], [700, 1.3], [790, 1.7], [870, 1.2], [945, 1.9], [1030, 1.4], [1100, 1.7], [1170, 1.2]];

export function Scenery() {
  return (
    <div className="scenery" aria-hidden="true">
      <svg viewBox="0 0 1200 240" preserveAspectRatio="xMidYMax slice" width="100%" height="100%">
        <defs>
          <g id="pine">
            <rect x="-3" y="22" width="6" height="10" fill="#08192b" />
            <path d="M0-48L18-14H-18Z M0-30L24 6H-24Z M0-8L30 30H-30Z" fill="#0a2238" />
            <path d="M0-48L8-34H-8Z M0-30L11-16H-11Z M0-8L13 6H-13Z" fill="#F0F8FF" />
          </g>
        </defs>
        <path d="M0 170L120 80L210 150L330 50L450 160L560 95L690 165L810 70L930 155L1050 90L1200 160V240H0Z" fill="#1d5a86" opacity=".55" />
        <path d="M330 50L304 86L320 80L332 94L346 78L360 86Z M810 70L786 104L800 98L812 110L826 96L838 104Z M120 80L100 110L114 105L122 116L134 104L142 110Z" fill="#A8DDF5" opacity=".7" />
        <path d="M0 190L160 150L300 190L460 140L620 195L780 145L940 190L1100 150L1200 180V240H0Z" fill="#17466B" opacity=".8" />
        {PINES.map(([x, s]) => <use key={x} href="#pine" transform={`translate(${x} ${222 - s * 4}) scale(${s})`} />)}
        <path className="accum" d="M0 226Q150 208 320 224T640 222T960 224T1200 216V240H0Z" fill="#F0F8FF" />
      </svg>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero2">
      <div className="hero2-in">
        <div className="glow"><Snowman size={150} /></div>
        <div>
          <span className="pill">❄ Winter Giving Campaign</span>
          <h1>Spread warmth, one donation at a time.</h1>
          <p>Only verified homes can post here. Pledge an item and you get a code to show at handover.</p>
        </div>
      </div>
      <svg className="landscape" viewBox="0 0 800 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 150L90 70L170 125L270 35L370 130L470 75L580 135L680 60L800 130V200H0Z" fill="#1d5a86" opacity=".85" />
        <path d="M270 35L246 70L262 64L272 76L284 62L298 70Z M680 60L660 90L674 85L682 94L692 84L704 90Z M90 70L72 98L84 94L92 102L102 93L110 98Z" fill="#F0F8FF" />
        {[[520, 138], [640, 146]].map(([x, y]) => (
          <g key={x}>
            <rect x={x} y={y} width="60" height="40" fill="#0f2f4c" />
            <rect x={x + 12} y={y + 12} width="9" height="12" fill="#FFD166" /><rect x={x + 38} y={y + 12} width="9" height="12" fill="#FFD166" />
            <path d={`M${x - 8} ${y + 2}L${x + 30} ${y - 32}L${x + 68} ${y + 2}Z`} fill="#1a4a73" />
            <path className="accum" d={`M${x - 8} ${y + 2}L${x + 30} ${y - 32}L${x + 68} ${y + 2}L${x + 56} ${y + 3}L${x + 30} ${y - 22}L${x + 4} ${y + 3}Z`} fill="#F0F8FF" />
          </g>
        ))}
        {[[60, 1.3], [130, 1], [455, 1.2], [610, 1], [740, 1.5]].map(([x, s]) => <use key={x} href="#pine" transform={`translate(${x} ${178 - s * 4}) scale(${s})`} />)}
        <path className="accum" d="M0 180Q120 162 260 176T520 174T800 168V200H0Z" fill="#eef7fd" />
      </svg>
    </section>
  );
}

const ICONS = {
  blankets: <><rect x="4" y="8" width="24" height="16" rx="3" fill="#4DA8DA" /><path d="M4 13H28M4 18H28" stroke="#A8DDF5" strokeWidth="2" /><path d="M8 24v3M13 24v3M19 24v3M24 24v3" stroke="#17466B" strokeWidth="1.6" strokeLinecap="round" /></>,
  clothes: <path d="M11 5L3 11L7 17L10 15V27H22V15L25 17L29 11L21 5Q16 10 11 5Z" fill="#e5534b" />,
  food: <><path d="M4 15H28Q28 27 16 27Q4 27 4 15Z" fill="#FFD166" /><path d="M10 5Q12 8 10 11M16 4Q18 7 16 11M22 5Q24 8 22 11" stroke="#A8DDF5" strokeWidth="1.8" fill="none" strokeLinecap="round" /></>,
  essentials: <><rect x="4" y="9" width="24" height="18" rx="2" fill="#4DA8DA" /><path d="M4 14H28" stroke="#17466B" strokeWidth="2" /><path d="M16 24C11 21 11 17 14 17C15.3 17 16 18 16 18S16.7 17 18 17C21 17 21 21 16 24Z" fill="#fff" /></>,
};
export function CatIcon({ c }) {
  const k = ICONS[c] ? c : 'essentials';
  return <span className="cat"><svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">{ICONS[k]}</svg></span>;
}

const BADGES = {
  'first-gift': <><rect x="8" y="22" width="32" height="20" rx="2" fill="#e5534b" /><rect x="6" y="16" width="36" height="8" rx="2" fill="#f0716a" /><rect x="21" y="16" width="6" height="26" fill="#FFD166" /><path d="M24 16C17 5 9 9 13 14C16 18 22 17 24 16Z M24 16C31 5 39 9 35 14C32 18 26 17 24 16Z" fill="#FFD166" /></>,
  'warm-hands': <><path d="M5 42V24Q5 12 13 12Q21 12 21 24V42Z" fill="#4DA8DA" /><path d="M5 30Q-1 28 0 22Q1 18 5 22Z" fill="#4DA8DA" /><rect x="4" y="38" width="18" height="7" rx="2" fill="#F0F8FF" /><path d="M27 42V24Q27 12 35 12Q43 12 43 24V42Z" fill="#e5534b" /><path d="M43 30Q49 28 48 22Q47 18 43 22Z" fill="#e5534b" /><rect x="26" y="38" width="18" height="7" rx="2" fill="#F0F8FF" /></>,
  'full-circle': <><rect x="5" y="14" width="38" height="26" rx="5" fill="#3b5b7a" /><rect x="16" y="9" width="14" height="7" rx="2" fill="#3b5b7a" /><circle cx="24" cy="27" r="9" fill="#A8DDF5" /><circle cx="24" cy="27" r="5" fill="#17466B" /><path d="M15 24A9.5 9.5 0 0 1 31 20M33 30A9.5 9.5 0 0 1 17 34" stroke="#FFD166" strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d="M32 14L33 21L26 20Z M16 40L15 33L22 34Z" fill="#FFD166" /></>,
  'many-doors': <><rect x="5" y="12" width="22" height="31" fill="#4DA8DA" /><rect x="27" y="22" width="17" height="21" fill="#17466B" /><g fill="#FFD166"><rect x="10" y="17" width="4" height="5" /><rect x="18" y="17" width="4" height="5" /><rect x="10" y="26" width="4" height="5" /><rect x="18" y="26" width="4" height="5" /><rect x="32" y="27" width="4" height="5" /><rect x="38" y="27" width="3" height="5" /></g><rect x="12" y="35" width="8" height="8" fill="#F0F8FF" /></>,
  'steady-giver': <><path d="M14 7H34V20Q34 31 24 31Q14 31 14 20Z" fill="#FFD166" /><path d="M14 10H8Q8 21 15 22M34 10H40Q40 21 33 22" stroke="#e0a82e" strokeWidth="2.5" fill="none" /><rect x="21" y="31" width="6" height="7" fill="#e0a82e" /><rect x="14" y="38" width="20" height="6" rx="1.5" fill="#c9891a" /><path d="M24 11l2 4.5 5 .5-3.7 3.3 1 4.9-4.3-2.5-4.3 2.5 1-4.9L17 16l5-.5z" fill="#fff6d6" /></>,
};
export function BadgeIcon({ id }) {
  return <svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true">{BADGES[id] || BADGES['steady-giver']}</svg>;
}
