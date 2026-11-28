"""Assistant IA : budget, relances, résumé de caisse, remerciements, questions.

Si ANTHROPIC_API_KEY est défini, les textes sont rédigés par Claude à partir des
chiffres réels de la collecte. Sinon (ou en cas d'erreur), des textes générés par
règles sont renvoyés, pour que la démo fonctionne toujours hors ligne.
"""
import logging

from django.conf import settings
from django.utils import timezone

log = logging.getLogger(__name__)

BUDGET_TEMPLATES = {
    "mariage": [("Salle de fête", 40), ("Traiteur", 30), ("Décoration", 16), ("Divers", 14)],
    "funérailles": [("Location bâches & chaises", 25), ("Traiteur", 35), ("Fanfare / animation", 15), ("Transport", 10), ("Divers", 15)],
    "baptême": [("Traiteur", 45), ("Boissons", 25), ("Décoration", 15), ("Divers", 15)],
    "anniversaire": [("Gâteau & traiteur", 45), ("Salle / lieu", 25), ("Décoration", 15), ("Cadeau", 15)],
    "sport": [("Location du terrain", 80), ("Boissons", 20)],
    "réunion": [("Salle", 50), ("Pause-café", 35), ("Divers", 15)],
}

FALLBACK_TEMPLATE = [("Poste principal", 60), ("Logistique", 25), ("Divers", 15)]


def fmt(n):
    return f"{int(n):,}".replace(",", " ") + " FCFA"


def _template_for(event_type):
    key = (event_type or "").lower()
    for k, tpl in BUDGET_TEMPLATES.items():
        if k in key or key in k:
            return tpl
    if "match" in key or "terrain" in key or "foot" in key:
        return BUDGET_TEMPLATES["sport"]
    return FALLBACK_TEMPLATE


def _claude(system, prompt, max_tokens=600):
    """Appel à Claude ; renvoie None si l'IA n'est pas configurée ou indisponible."""
    if not settings.ANTHROPIC_API_KEY:
        return None
    try:
        import anthropic

        client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY, timeout=30.0)
        response = client.beta.messages.create(
            model=settings.AI_MODEL,
            max_tokens=max_tokens,
            system=system,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": prompt}],
        )
        if response.stop_reason == "refusal":
            return None
        text = "".join(b.text for b in response.content if b.type == "text").strip()
        return text or None
    except Exception as exc:  # l'IA ne doit jamais casser le parcours
        log.warning("IA indisponible : %s", exc)
        return None


SYSTEM = (
    "Tu es l'assistant de Kolekt, une application béninoise de cotisations de groupe par mobile money. "
    "Tu écris en français simple, chaleureux et poli, adapté au Bénin. Montants en francs CFA notés « F ». "
    "Réponds uniquement avec le texte demandé, sans titre ni guillemets, en 1 à 3 phrases."
)


def facts(collecte):
    from .models import Membership

    members = Membership.objects.filter(collecte=collecte).select_related("user")
    paid_ids = set(collecte.contributions.filter(status="success").values_list("user_id", flat=True))
    expected = max(collecte.expected_participants or 0, members.count())
    unpaid = [m.user.full_name for m in members if m.user_id not in paid_ids and m.role != "organizer"]
    days_left = (collecte.deadline - timezone.localdate()).days
    return {
        "title": collecte.title,
        "type": collecte.event_type,
        "goal": collecte.goal,
        "collected": collecte.collected,
        "paid_out": collecte.paid_out,
        "available": collecte.available,
        "payers": len(paid_ids),
        "expected": expected,
        "unpaid": unpaid,
        "days_left": days_left,
        "share": collecte.share_amount,
    }


def budget(event_type, participants=None, goal=None):
    tpl = _template_for(event_type)
    rows = [{"service": s, "percent": p, "amount": round((goal or 0) * p / 100 / 500) * 500} for s, p in tpl]
    who = f" {participants} pers." if participants else ""
    text = f"{event_type or 'Événement'}{who} → " + ", ".join(f"{s.lower()} {p}%" for s, p in tpl) + "."
    return {"rows": rows, "text": text}


def reminder(collecte, tone="amical"):
    f = facts(collecte)
    share = f" Ta part : {fmt(f['share'])}." if f["share"] else ""
    default = (
        f"Bonjour ! Petit rappel pour « {f['title']} » : nous avons réuni {fmt(f['collected'])} sur {fmt(f['goal'])}. "
        f"Il reste {max(f['days_left'], 0)} jour(s) pour participer.{share} Tu peux payer en 1 minute par mobile money. Merci !"
    )
    text = _claude(
        SYSTEM,
        f"Rédige une relance au ton {tone} pour les participants qui n'ont pas encore payé. Données : {f}. "
        "N'inclus pas de lien, il sera ajouté automatiquement.",
    )
    return {"text": text or default, "unpaid": f["unpaid"], "ai": bool(text)}


def summary(collecte):
    f = facts(collecte)
    reste = max(f["goal"] - f["collected"], 0)
    default = (
        f"{fmt(f['collected'])} réunis sur {fmt(f['goal'])}. {f['payers']} personnes ont contribué sur {f['expected']}. "
        + (f"Il reste {fmt(reste)} à collecter. " if reste else "")
        + f"{fmt(f['paid_out'])} déjà versés aux prestataires, {fmt(f['available'])} disponibles en caisse."
    )
    if collecte.status == "closed" or f["collected"] >= f["goal"]:
        surplus = f["collected"] - f["paid_out"] if collecte.status == "closed" else f["collected"] - f["goal"]
        default = f"Objectif {'atteint' if f['collected'] >= f['goal'] else 'non atteint'}, {f['payers']} participants. " + (
            f"Surplus {fmt(surplus)} — que faire ?" if surplus > 0 else "Aucun surplus."
        )
    text = _claude(SYSTEM, f"Résume l'état de la caisse en une ou deux phrases chiffrées. Données : {f}.")
    return {"text": text or default, "ai": bool(text), "facts": f}


def thanks(collecte):
    f = facts(collecte)
    default = f"Grâce à vous, « {f['title']} » est financé. Merci aux {f['payers']} contributeurs pour leur générosité !"
    text = _claude(SYSTEM, f"Rédige un message de remerciement collectif à la clôture. Données : {f}.")
    return {"text": text or default, "ai": bool(text)}


def ask(collecte, question):
    f = facts(collecte)
    q = (question or "").lower()
    if "qui" in q and ("pas" in q or "manque" in q):
        default = ("Pas encore payé : " + ", ".join(f["unpaid"]) + ".") if f["unpaid"] else "Tout le monde a payé 🎉"
    elif "reste" in q or "manque" in q:
        default = f"Il manque {fmt(max(f['goal'] - f['collected'], 0))} pour atteindre l'objectif. {fmt(f['available'])} sont disponibles en caisse."
    else:
        default = summary(collecte)["text"]
    text = _claude(SYSTEM, f"Question d'un membre : « {question} ». Réponds à partir de ces données uniquement : {f}.")
    return {"text": text or default, "ai": bool(text)}
