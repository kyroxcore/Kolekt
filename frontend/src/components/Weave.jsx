import { useEffect, useState } from "react";

/*
  La « bande de cotisation » : chaque paiement est un fil de la bande, sa largeur
  est proportionnelle au montant versé sur l'objectif. Les couleurs alternent
  comme les bandes d'un pagne tissé. La partie vide montre ce qu'il reste à réunir.
*/
const THREADS = ["var(--curcuma)", "var(--bissap)", "var(--leaf)", "var(--sky)"];

export default function Weave({ parts, value, goal, light = false, size = "lg", label }) {
  const list = parts ?? (value ? [{ amount: value }] : []);
  const total = list.reduce((a, p) => a + Number(p.amount || 0), 0);
  const base = Math.max(Number(goal) || 0, total, 1);
  // La bande se tisse une seule fois, au premier affichage ; les paiements
  // suivants s'ajoutent ensuite sans rejouer toute l'animation.
  const [woven, setWoven] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setWoven(true)));
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <div
      className={`weave weave-${size} ${light ? "weave-light" : ""} ${woven ? "is-woven" : ""}`}
      role="img"
      aria-label={label || `${Math.round((total / base) * 100)} % de l'objectif réuni`}
    >
      {list.map((p, i) => (
        <i
          key={p.id ?? i}
          title={p.label}
          style={{
            width: `${(Number(p.amount) / base) * 100}%`,
            background: parts ? THREADS[i % THREADS.length] : "var(--curcuma)",
            transitionDelay: `${Math.min(i, 24) * 35}ms`,
          }}
        />
      ))}
    </div>
  );
}
