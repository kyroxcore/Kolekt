"""Rapport final PDF : qui a donné, où est parti l'argent."""
from io import BytesIO

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from .ai import fmt, summary

PLUM = colors.HexColor("#2B1B3F")
CORAL = colors.HexColor("#F2643D")


def _table(rows, widths):
    t = Table(rows, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), PLUM),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FBF4EA")]),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#E4D9C8")),
        ("ALIGN", (-1, 1), (-1, -1), "RIGHT"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    return t


def build_pdf(c):
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2 * cm, bottomMargin=2 * cm,
                            title=f"Rapport — {c.title}")
    st = getSampleStyleSheet()
    st["Title"].textColor = PLUM
    st["Heading2"].textColor = CORAL
    el = [
        Paragraph(f"Kolekt · Rapport de collecte", st["Normal"]),
        Paragraph(c.title, st["Title"]),
        Paragraph(f"{c.event_type} · organisée par {c.organizer.full_name} · "
                  f"{'clôturée' if c.status == 'closed' else 'en cours'} · édité le {timezone.localtime():%d/%m/%Y %H:%M}", st["Normal"]),
        Spacer(1, 12),
        _table([["Objectif", "Collecté", "Payé aux prestataires", "Solde"],
                [fmt(c.goal), fmt(c.collected), fmt(c.paid_out), fmt(c.available)]], [4.2 * cm] * 4),
        Spacer(1, 10),
        Paragraph(f"<b>Résumé :</b> {summary(c)['text']}", st["Normal"]),
        Paragraph("Où est parti l'argent", st["Heading2"]),
    ]
    rows = [["Poste", "Bénéficiaire", "Mode", "Réf.", "Montant"]]
    for p in c.payouts.filter(status__in=("transferred", "confirmed", "manual")).select_related("vendor"):
        rows.append([p.vendor.service, f"{p.vendor.holder_name} · {p.operator} {p.vendor.phone}",
                     "Transfert" if p.mode == "transfer" else "Hors appli", p.reference, fmt(p.amount)])
    el.append(_table(rows, [3.2 * cm, 6 * cm, 2.2 * cm, 2.4 * cm, 2.6 * cm]) if len(rows) > 1 else Paragraph("Aucun paiement.", st["Normal"]))
    el.append(Paragraph("Qui a donné", st["Heading2"]))
    rows = [["Date", "Contributeur", "Réf.", "Montant"]]
    for k in c.contributions.filter(status="success").select_related("user").order_by("created_at"):
        rows.append([timezone.localtime(k.created_at).strftime("%d/%m %H:%M"), "Anonyme" if k.anonymous else k.user.full_name,
                     k.reference, fmt(k.amount)])
    el.append(_table(rows, [3 * cm, 7 * cm, 3 * cm, 3.4 * cm]) if len(rows) > 1 else Paragraph("Aucune contribution.", st["Normal"]))
    if c.surplus_action:
        el += [Spacer(1, 10), Paragraph(f"<b>Surplus :</b> {dict(c.SURPLUS_CHOICES)[c.surplus_action]}", st["Normal"])]
    el += [Spacer(1, 16), Paragraph("Document généré automatiquement — mode test (sandbox), aucun vrai argent.", st["Italic"])]
    doc.build(el)
    return buf.getvalue()
