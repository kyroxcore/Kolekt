# Architecture — Kolekt

Conforme à la section 9 (« Architecture et technologies ») et à la section 10 (« Modèle de données ») du
[cahier des charges](specs/Cahier_des_charges_Tresorerie_Collecte_ABIFA_2026.pdf).

## Vue d'ensemble

```
 Navigateur (mobile d'abord)
 ┌──────────────────────────┐        HTTPS / JSON (jeton)        ┌────────────────────────────────┐
 │  React (Vite)            │  ───────────────────────────────▶  │  Django REST Framework          │
 │  écrans, tableau de bord │  ◀───────────────────────────────  │  logique métier, droits serveur │
 │  sondage toutes les 5 s  │                                    └──────┬─────────┬────────────────┘
 └──────────────────────────┘                                           │         │
                                                       ┌────────────────┘         └──────────────────┐
                                                       ▼                                             ▼
                                          ┌───────────────────────┐              ┌──────────────────────────────┐
                                          │ PostgreSQL            │              │ Services externes (serveur)   │
                                          │ collectes, membres,   │              │ • Agrégateur mobile money     │
                                          │ contributions,        │              │   (sandbox ; FedaPay/KkiaPay) │
                                          │ prestataires, sorties,│              │ • API IA Claude (facultative) │
                                          │ validations, audit    │              └──────────────────────────────┘
                                          └───────────────────────┘
```

| Couche | Technologie | Où dans le code |
|---|---|---|
| Interface | React 18 + Vite + React Router | `frontend/src/pages`, `frontend/src/components` |
| Backend / API | Django 5/6 + Django REST Framework | `backend/core/views.py`, `urls.py`, `serializers.py` |
| Logique métier | Services Python | `backend/core/services.py` |
| Base de données | PostgreSQL 16 | `backend/core/models.py` |
| Paiement | Passerelle interchangeable (sandbox fournie) | `backend/core/payments.py` |
| IA | Claude via SDK `anthropic`, repli par règles | `backend/core/ai.py` |
| Rapport final | PDF (ReportLab) | `backend/core/report.py` |

Les clés de l'agrégateur et de l'IA sont lues dans `backend/.env` et ne sont jamais envoyées au navigateur.

## Modèle de données

| Entité (cahier) | Modèle Django | Champs principaux |
|---|---|---|
| Utilisateur | `User` | nom, téléphone, e-mail, numéro mobile money, opérateur par défaut, code PIN (haché) |
| — rôle par collecte | `Membership` | organisateur / validateur / membre |
| Collecte | `Collecte` | titre, type, objectif, date limite, mode (simple/événement), part (suggérée/fixe/libre), validations requises (2 ou 3), statut, surplus |
| Contribution | `Contribution` | collecte, participant, montant, opérateur, anonyme, statut, référence `PAY-…` |
| Prestataire | `Vendor` | poste, titulaire, numéro, opérateur, montant réservé, approuvé |
| Paiement sortant | `Payout` | collecte, prestataire, montant, mode (transfert / hors appli + justificatif), statut, référence `COL-…` |
| Validation | `Validation` | paiement, validateur, décision, date |
| Journal d'audit | `AuditLog` | auteur, action, objet, montant, date — **non modifiable** |
| (Plus) Notifications | `Notification` | reçu, paiement reçu, objectif atteint, relance, validation, remerciements |
| (Plus) Signalements | `Report` | collecte, auteur, motif, traité |

## Flux de paiement (section 6)

1. Le participant paie : `POST /api/collectes/:id/contributions` → `gateway.collect()` → contribution `success`, reçu et notification.
2. La caisse est calculée à partir du registre : collecté − payé = disponible ; les demandes en cours sont réservées.
3. Les postes sont financés dans l'ordre (salle, traiteur, déco…) → état *payé / prêt à payer / en validation / en attente*.
4. L'organisateur demande : `POST /api/collectes/:id/payouts` (montant ≤ reste du poste et ≤ caisse libre).
5. Les validateurs décident : `POST /api/payouts/:id/decide`. À *N* approbations, `gateway.transfer()` part vers le numéro du prestataire.
6. Le prestataire confirme la réception via un lien à jeton : `POST /api/public/prestataire/:token`.

## Gouvernance et sécurité (section 7)

- Aucun retrait par une seule personne ; l'organisateur ne peut pas être validateur.
- Destinataires verrouillés : un prestataire ajouté après la création doit être approuvé par les validateurs.
- Nom du titulaire affiché avant validation (`POST /api/momo/lookup`).
- Toutes les sorties sont visibles par tous les membres (onglet « Sorties »), avec motif et justificatif.
- Journal d'audit : `save()`/`delete()` refusés sur une entrée existante ; lecture seule dans l'admin Django.
- Contrôle des droits côté serveur : seuls les membres voient une collecte ; seules les bonnes personnes peuvent agir.

## Composante IA (section 8)

| Rôle | Endpoint |
|---|---|
| Assistant budget | `POST /api/ai/budget` |
| Relances | `POST /api/collectes/:id/ai/reminder` (+ envoi `POST …/remind`) |
| Résumé de la caisse | `POST /api/collectes/:id/ai/summary` |
| Remerciements | `POST /api/collectes/:id/ai/thanks` (+ envoi `POST …/thanks`) |
| Questions | `POST /api/collectes/:id/ai/ask` |

Sans clé API, chaque fonction renvoie un texte calculé à partir des vrais chiffres, pour que la démo marche hors ligne.

## API REST (résumé)

```
POST /api/auth/register | /auth/login | /auth/logout
GET|PATCH /api/me        POST /api/me/pin | /me/password
GET /api/users/search?q=
GET|POST /api/collectes?status=&q=&role=
GET /api/collectes/:id
POST /api/collectes/:id/{contributions,vendors,payouts,remind,close,surplus,thanks,signal}
GET  /api/collectes/:id/{report.pdf,audit}
GET /api/public/c/:slug     POST /api/join/:slug
GET /api/payouts/:id        POST /api/payouts/:id/decide
POST /api/vendors/:id/approve
GET /api/receipts/:ref      GET /api/notifications  POST /api/notifications/read
GET /api/admin/overview | /admin/reports   POST /api/admin/reports/:id/resolve
```
