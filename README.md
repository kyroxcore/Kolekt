# Kolekt — collecte de groupe par mobile money

Application web complète construite à partir du cahier des charges (Hackathon ABIFA 2026) et des 22 maquettes MVP :
**React** (Vite) · **Django REST Framework** · **PostgreSQL**.

Mêmes fonctionnalités que les maquettes (mêmes champs à remplir, mêmes informations affichées), avec un nouveau design
(prune / corail / soleil, anneaux de progression, mise en page bureau + mobile) et des données réelles venant de l'API.

## Lancement rapide avec Docker

```bash
docker compose up --build
```

Ouvre http://localhost:8080 (base, API et interface démarrent ensemble, données de démo incluses).

## Installation locale (développement)

Prérequis : Python 3.12+, Node 18+, PostgreSQL 14+ (ou Docker).

### 1. Base de données

```bash
docker compose up -d db       # ou, avec un Postgres déjà installé :
# psql -U postgres -c "CREATE USER kolekt WITH PASSWORD 'kolekt' CREATEDB;"
# psql -U postgres -c "CREATE DATABASE kolekt OWNER kolekt;"
```

### 2. Backend Django (port 8000)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows : .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # Windows : copy .env.example .env
python manage.py migrate
python manage.py seed_demo         # données de démo « Mariage de Chantal »
python manage.py runserver
```

### 3. Frontend React (port 5173)

```bash
cd frontend
npm install
npm run dev
```

Ouvre http://localhost:5173. Vite redirige `/api` vers Django.

### Comptes de démo (mot de passe `demo1234`, code PIN `1234`)

| Compte | Téléphone | Rôle dans la démo |
|---|---|---|
| Chantal A. | 01 66 00 00 00 | Organise « Mariage de Chantal », participe à d'autres |
| Tante Brigitte | 01 66 00 00 01 | Validatrice du mariage |
| Tonton Félix | 01 97 00 00 02 | Validateur du mariage |
| Admin Kolekt | 01 00 00 00 00 (mdp `admin1234`) | Écran Supervision |

`python manage.py seed_demo --reset` remet la base à zéro.

## Parcours de démonstration (section 11 du cahier des charges)

1. Chantal ouvre « Mariage de Chantal » : la salle est déjà payée, le traiteur est « Prêt à payer ».
2. **Payer un prestataire** → Traiteur → **Demander la validation**.
3. Dans une autre fenêtre (navigation privée), Tante Brigitte puis Tonton Félix approuvent : le transfert part tout seul
   (2 validations sur 2), la page de Chantal se met à jour en direct.
4. Le lien « ouvrir (démo) » simule la confirmation du prestataire.
5. **Relancer** : l'IA rédige le message (ton au choix), envoi dans l'appli ou sur WhatsApp. Le panneau IA résume la caisse
   et répond à « Combien reste-t-il ? » / « Qui n'a pas payé ? ».
6. **Clôturer** → bilan, surplus (rembourser / reporter / don), remerciements IA, rapport PDF.

## Écrans (maquettes → routes)

| Maquette | Route |
|---|---|
| 01 Bienvenue · 02 Connexion · 03 Inscription | `/`, `/connexion`, `/inscription` |
| 04 Dashboard · 06 Archives | `/app`, `/archives` |
| 05 Recherche (filtres rôle, statut, date) | `/recherche` |
| 07 Profil · 08 Paramètres | `/profil`, `/parametres` |
| 09-11 Création (infos, budget + IA, membres & validateurs) | `/nouvelle` |
| 12 Lien & QR de partage | `/collectes/:id/partager` (lien public : `/c/:slug`) |
| 13 Vue participant · 16 Vue organisateur | `/collectes/:id` (selon ton rôle) |
| 14 Payer ma part · 15 Reçu | `/collectes/:id/payer`, `/recu/:ref` |
| 17 Mode de paiement prestataire | `/collectes/:id/payer-prestataire` |
| 18 Validation · 19 Transfert + confirmation | `/paiements/:id` (+ `/prestataire/:token` côté prestataire) |
| 20 Bilan · 21 Remerciements + rapport | `/collectes/:id/cloture` |
| 22 Admin — audit | `/admin` |

## Règles métier appliquées côté serveur

- Compte unique : on devient organisateur en créant une collecte ; rôle par collecte (organisateur / validateur / membre).
- Aucun retrait par une seule personne : l'organisateur demande, *N* validateurs (2 ou 3) approuvent ; l'organisateur
  ne peut pas être validateur. Un refus rend l'approbation impossible → demande refusée.
- Destinataires verrouillés : chaque prestataire, y compris ceux saisis à la création, doit être approuvé par les validateurs
  (l'organisateur ne peut pas approuver ses propres bénéficiaires). Aucun paiement vers un prestataire non approuvé.
- Code PIN personnel exigé pour toute approbation (paiement ou bénéficiaire). Après 5 codes faux : blocage de 15 minutes,
  tracé dans le journal d'audit.
- Frais de service de 1 % (`SERVICE_FEE_PERCENT`), payés par le participant en plus de sa part et affichés avant le paiement ;
  seule la part entre dans la caisse.
- Nom du titulaire du compte affiché avant validation (vérification du numéro).
- Montant ≤ reste à payer du poste et ≤ caisse disponible (moins les demandes en cours).
- Anti-fraude : un membre (organisateur, validateur ou participant) ne peut jamais être prestataire. Le numéro est comparé
  sur ses 8 derniers chiffres à la création, à l'ajout, à l'approbation et juste avant chaque paiement ; si un membre
  rejoint avec le numéro d'un prestataire, les paiements vers ce numéro sont bloqués et l'organisateur et les validateurs
  sont alertés. Chaque tentative bloquée est tracée dans l'audit.
- Protection des comptes : limitation des tentatives de connexion (20 par minute et par IP, 30 par heure et par compte), nouveau jeton à chaque connexion,
  jetons qui expirent après 7 jours, limitation des opérations d'argent, plafond de 2 000 000 F par paiement.
- Justificatifs : seulement JPG, PNG ou PDF (contenu vérifié), 5 Mo maximum, servis en téléchargement.
- En production (`DJANGO_DEBUG=0`) : clé secrète obligatoire, cookies sécurisés, HSTS, en-têtes de sécurité (Django et nginx).
- Journal d'audit non modifiable (modification et suppression bloquées dans le modèle et l'admin Django).
- Reçu numérique et notifications (paiement reçu, objectif atteint, relance, validation demandée, remerciements).
- Les clés (paiement, IA) restent dans `backend/.env`, jamais dans le navigateur.

## Ce qui est simulé

- **Assistant** : sans clé, chaque texte affiche « Texte automatique : l'IA n'est pas connectée » ; avec la clé, « Rédigé par l'IA (Claude) ». Voir aussi `docs/BILAN-MVP.md`.
- **Paiement mobile money** : `backend/core/payments.py` contient une passerelle *sandbox* (aucun vrai argent).
  Un numéro qui se termine par `13` simule un refus. Pour FedaPay/KkiaPay, ajouter une classe avec les mêmes méthodes
  (`collect`, `transfer`, `lookup_holder`).
- **IA** : sans `ANTHROPIC_API_KEY`, des textes générés par règles sont utilisés ; avec la clé, Claude rédige relances,
  résumés, remerciements et réponses à partir des chiffres réels. Le budget suggéré vient de modèles par type d'événement.
- **Contacts** : « Ajouter depuis mes contacts » cherche parmi les comptes inscrits ; les autres rejoignent via le lien/QR.
- **Langue** : l'application est en français. Le fongbè est prévu (vision), il n'apparaît pas encore dans l'interface.

## Tests

```bash
cd backend && python manage.py test core     # parcours de paiement, double validation, audit
cd frontend && npm run build
```

La CI GitHub (`.github/workflows/ci.yml`) lance les deux à chaque push.

## Documentation

- [Architecture et modèle de données](docs/ARCHITECTURE.md)
- [Script du pitch et de la démo](docs/DEMO.md)
- [Cahier des charges](docs/specs/Cahier_des_charges_Tresorerie_Collecte_ABIFA_2026.pdf) et [maquettes d'origine](docs/specs/Maquettes-MVP.html)
- Captures d'écran : `docs/captures/`

## Structure

```
backend/   config/ (paramètres)  core/ (models, services, views, serializers, ai, payments, report PDF, seed_demo)
frontend/  src/pages/ (un fichier par écran)  src/components/ (UI, layout)  src/styles.css (design)
```
