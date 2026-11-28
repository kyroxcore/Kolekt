/* Illustrations dessinées à la main en SVG : des personnes, des moments de vie.
   Aucune image externe, tout est vectoriel et léger. */

const SKINS = ["#6e4430", "#7a4a2e", "#8d5a3b", "#a86b45", "#7d4e33", "#c08457"];
const CLOTH = ["#f2643d", "#ffc24b", "#18a983", "#6b4f93", "#e2557a", "#2f7dd1"];

function hash(str = "") {
  return [...str].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
}

/* Motif de pagne réutilisable (losanges + points) */
export function PagneDefs({ id = "pagne", a = "#f2643d", b = "#ffc24b", c = "#2b1b3f" }) {
  return (
    <defs>
      <pattern id={id} width="24" height="24" patternUnits="userSpaceOnUse">
        <rect width="24" height="24" fill={a} />
        <path d="M12 2 L22 12 L12 22 L2 12 Z" fill={b} />
        <path d="M12 7 L17 12 L12 17 L7 12 Z" fill={c} />
        <circle cx="0" cy="0" r="2.5" fill={c} />
        <circle cx="24" cy="24" r="2.5" fill={c} />
      </pattern>
    </defs>
  );
}

/* Un personnage debout. arms: "down" | "up" | "phone" | "wave" */
function Person({ x = 0, y = 0, s = 1, skin, cloth, hair = "afro", arms = "down", pagne, flip }) {
  const t = `translate(${x} ${y}) scale(${flip ? -s : s} ${s})`;
  return (
    <g transform={t}>
      {/* corps / boubou */}
      <path d="M-26 150 Q-30 70 0 62 Q30 70 26 150 Z" fill={pagne ? `url(#${pagne})` : cloth} />
      <path d="M-10 64 Q0 76 10 64" fill="none" stroke="rgba(0,0,0,.15)" strokeWidth="3" />
      {/* bras */}
      {arms === "down" && (
        <>
          <path d="M-22 76 Q-34 105 -28 128" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <path d="M22 76 Q34 105 28 128" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <circle cx="-28" cy="131" r="7" fill={skin} />
          <circle cx="28" cy="131" r="7" fill={skin} />
        </>
      )}
      {arms === "up" && (
        <>
          <path d="M-20 76 Q-40 50 -36 22" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <path d="M20 76 Q40 50 36 22" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <circle cx="-36" cy="17" r="7.5" fill={skin} />
          <circle cx="36" cy="17" r="7.5" fill={skin} />
        </>
      )}
      {arms === "wave" && (
        <>
          <path d="M-22 76 Q-34 105 -28 128" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <path d="M20 76 Q42 56 40 28" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <circle cx="-28" cy="131" r="7" fill={skin} />
          <circle cx="40" cy="23" r="7.5" fill={skin} />
        </>
      )}
      {arms === "phone" && (
        <>
          <path d="M-22 76 Q-34 105 -28 128" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <path d="M20 78 Q34 98 16 104" stroke={cloth} strokeWidth="13" strokeLinecap="round" fill="none" />
          <circle cx="-28" cy="131" r="7" fill={skin} />
          <rect x="4" y="86" width="16" height="26" rx="4" fill="#1e1529" transform="rotate(-18 12 99)" />
          <rect x="7" y="90" width="10" height="16" rx="2" fill="#ffc24b" transform="rotate(-18 12 99)" />
          <circle cx="14" cy="104" r="7" fill={skin} />
        </>
      )}
      {/* cou + tête */}
      <rect x="-6" y="46" width="12" height="18" rx="5" fill={skin} />
      <ellipse cx="0" cy="30" rx="20" ry="23" fill={skin} />
      {/* coiffure */}
      {hair === "afro" && <ellipse cx="0" cy="14" rx="26" ry="20" fill="#1c1210" />}
      {hair === "short" && <path d="M-20 26 Q-20 4 0 4 Q20 4 20 26 Q12 14 0 14 Q-12 14 -20 26 Z" fill="#1c1210" />}
      {hair === "gele" && (
        <>
          <path d="M-26 20 Q-30 -8 0 -12 Q30 -8 26 20 Q14 8 0 10 Q-14 8 -26 20 Z" fill={pagne ? `url(#${pagne})` : cloth} />
          <path d="M14 -8 Q34 -18 30 4" fill={pagne ? `url(#${pagne})` : cloth} />
        </>
      )}
      {hair === "braids" && (
        <>
          <path d="M-20 26 Q-22 4 0 4 Q22 4 20 26 Q12 12 0 12 Q-12 12 -20 26 Z" fill="#1c1210" />
          <path d="M-18 24 Q-24 48 -18 60 M18 24 Q24 48 18 60" stroke="#1c1210" strokeWidth="6" strokeLinecap="round" fill="none" />
        </>
      )}
      {/* visage */}
      <circle cx="-7" cy="31" r="2.3" fill="#1c1210" />
      <circle cx="7" cy="31" r="2.3" fill="#1c1210" />
      <path d="M-7 40 Q0 46 7 40" stroke="#1c1210" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="-12" cy="38" r="3" fill="#f2643d" opacity=".25" />
      <circle cx="12" cy="38" r="3" fill="#f2643d" opacity=".25" />
    </g>
  );
}

function Coin({ x, y, r = 14, delay = 0 }) {
  return (
    <g className="float" style={{ animationDelay: `${delay}s` }}>
      <circle cx={x} cy={y} r={r} fill="#ffc24b" stroke="#e09a12" strokeWidth="3" />
      <text x={x} y={y + 5} textAnchor="middle" fontSize={r} fontWeight="800" fill="#8a5e00" fontFamily="Bricolage Grotesque, sans-serif">F</text>
    </g>
  );
}

/* Accueil : la famille réunie autour de la caisse commune */
export function WelcomeScene({ className = "" }) {
  return (
    <svg className={`illu ${className}`} viewBox="0 0 420 260" role="img" aria-label="Une famille réunie autour de la caisse commune">
      <PagneDefs id="p1" />
      <PagneDefs id="p2" a="#18a983" b="#fff1cf" c="#2b1b3f" />
      <PagneDefs id="p3" a="#6b4f93" b="#ffc24b" c="#f2643d" />
      <ellipse cx="210" cy="244" rx="190" ry="14" fill="rgba(0,0,0,.18)" />
      {/* calebasse / caisse au centre */}
      <path d="M170 210 Q210 250 250 210 Z" fill="#c9773a" />
      <path d="M166 210 L254 210" stroke="#8a4b1f" strokeWidth="6" strokeLinecap="round" />
      <Coin x={196} y={190} delay={0} />
      <Coin x={226} y={178} r={12} delay={0.6} />
      <Coin x={212} y={150} r={10} delay={1.2} />
      <Person x={70} y={90} skin={SKINS[1]} cloth={CLOTH[0]} hair="gele" pagne="p1" arms="phone" />
      <Person x={140} y={70} s={1.05} skin={SKINS[3]} cloth={CLOTH[3]} hair="short" arms="down" pagne="p3" />
      <Person x={290} y={72} s={1.03} skin={SKINS[0]} cloth={CLOTH[2]} hair="braids" pagne="p2" arms="wave" flip />
      <Person x={360} y={96} s={0.92} skin={SKINS[2]} cloth={CLOTH[1]} hair="afro" arms="phone" flip />
    </svg>
  );
}

/* État vide : une personne qui attend, téléphone en main */
export function WaitingScene({ className = "" }) {
  return (
    <svg className={`illu ${className}`} viewBox="0 0 220 210" role="img" aria-label="Une personne avec son téléphone">
      <PagneDefs id="pw" a="#6b4f93" b="#ffc24b" c="#f2643d" />
      <circle cx="110" cy="110" r="92" fill="#fff1cf" />
      <ellipse cx="110" cy="198" rx="70" ry="8" fill="rgba(43,27,63,.12)" />
      <Person x={110} y={40} s={1} skin={SKINS[2]} cloth={CLOTH[3]} hair="gele" pagne="pw" arms="phone" />
      <g className="float">
        <rect x="148" y="34" width="54" height="34" rx="12" fill="#fff" stroke="#ece2d3" strokeWidth="2" />
        <path d="M156 68 L150 80 L166 68 Z" fill="#fff" />
        <circle cx="164" cy="51" r="4" fill="#f2643d" />
        <circle cx="175" cy="51" r="4" fill="#ffc24b" />
        <circle cx="186" cy="51" r="4" fill="#18a983" />
      </g>
    </svg>
  );
}

/* Célébration : paiement reçu, collecte réussie */
export function CelebrationScene({ className = "" }) {
  return (
    <svg className={`illu ${className}`} viewBox="0 0 320 220" role="img" aria-label="Des amis qui célèbrent">
      <PagneDefs id="pc1" />
      <PagneDefs id="pc2" a="#18a983" b="#fff1cf" c="#2b1b3f" />
      <ellipse cx="160" cy="210" rx="140" ry="10" fill="rgba(43,27,63,.12)" />
      {[...Array(14)].map((_, i) => (
        <rect key={i} x={20 + i * 21} y={10 + (i % 4) * 14} width="7" height="12" rx="2"
          fill={CLOTH[i % CLOTH.length]} transform={`rotate(${i * 37} ${23 + i * 21} ${16 + (i % 4) * 14})`} className="float"
          style={{ animationDelay: `${(i % 5) * 0.3}s` }} />
      ))}
      <Person x={80} y={62} s={0.95} skin={SKINS[0]} cloth={CLOTH[1]} hair="afro" arms="up" />
      <Person x={160} y={50} s={1.02} skin={SKINS[3]} cloth={CLOTH[0]} hair="gele" pagne="pc1" arms="up" />
      <Person x={240} y={62} s={0.95} skin={SKINS[1]} cloth={CLOTH[2]} hair="braids" pagne="pc2" arms="up" flip />
    </svg>
  );
}

/* Avatar dessiné : visage unique et stable pour chaque nom */
export function FaceAvatar({ name = "?", size = 40 }) {
  const h = hash(name);
  const skin = SKINS[h % SKINS.length];
  const bg = ["#ffe3d8", "#fff1cf", "#d8f4ea", "#ece4f6"][(h >>> 3) % 4];
  const hairType = ["afro", "short", "gele", "braids"][(h >>> 5) % 4];
  const cloth = CLOTH[(h >>> 7) % CLOTH.length];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="face-avatar" role="img" aria-label={name}>
      <circle cx="32" cy="32" r="32" fill={bg} />
      <clipPath id={`c${h}`}><circle cx="32" cy="32" r="32" /></clipPath>
      <g clipPath={`url(#c${h})`}>
        <path d="M6 70 Q8 48 32 46 Q56 48 58 70 Z" fill={cloth} />
        <rect x="27" y="38" width="10" height="10" rx="4" fill={skin} />
        {hairType === "afro" && <ellipse cx="32" cy="19" rx="18" ry="13" fill="#2a1a14" />}
        <ellipse cx="32" cy="30" rx="13" ry="15" fill={skin} />
        {hairType === "short" && <path d="M18 26 Q18 10 32 10 Q46 10 46 26 Q40 17 32 17 Q24 17 18 26 Z" fill="#1c1210" />}
        {hairType === "gele" && <path d="M14 22 Q12 2 32 2 Q52 2 50 22 Q42 13 32 14 Q22 13 14 22 Z" fill={cloth} />}
        {hairType === "braids" && (
          <>
            <path d="M18 26 Q18 10 32 10 Q46 10 46 26 Q40 16 32 16 Q24 16 18 26 Z" fill="#1c1210" />
            <path d="M19 24 Q15 38 19 46 M45 24 Q49 38 45 46" stroke="#1c1210" strokeWidth="4" strokeLinecap="round" fill="none" />
          </>
        )}
        <circle cx="27" cy="30" r="1.8" fill="#1c1210" />
        <circle cx="37" cy="30" r="1.8" fill="#1c1210" />
        <path d="M27 36 Q32 40 37 36" stroke="#1c1210" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}
