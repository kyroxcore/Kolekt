# Pitch (2 min 30) et démo (5 min)

## Pitch
| Temps | Bloc | Message |
|---|---|---|
| 0:00 | Accroche | « Qui a déjà cotisé pour un mariage ou des funérailles ? Et qui sait exactement où est passé l'argent ? » |
| 0:20 | Problème | WhatsApp + espèces → oublis, aucune transparence, méfiance envers celui qui garde la caisse. |
| 0:50 | Solution | « Chacun paie par mobile money, tout le monde voit la caisse, et personne ne peut détourner l'argent. » MTN/Moov/Celtiis, caisse en temps réel, paiement direct aux prestataires après 2 validations, IA. |
| 1:30 | Différence | Paiement direct multi-prestataires, journal d'audit non modifiable, pensé pour le Bénin. |
| 1:50 | Modèle & réglementation | Petite commission / frais transparents, premium. Garde des fonds BCEAO → partenaire agréé au lancement ; aujourd'hui mode test. |
| 2:15 | Équipe | Nexora, 6 profils. « Place à la démo. » |

## Démo
Avant : `python manage.py seed_demo --reset`, 3 fenêtres connectées (Chantal 01 66 00 00 00, Brigitte 01 66 00 00 01,
Félix 01 97 00 00 02 — mot de passe `demo1234`) et un téléphone.

| Temps | Écran | Action |
|---|---|---|
| 0:00 | Tableau de bord (Chantal) | Collectes + rôle sur chacune |
| 0:40 | Nouvelle collecte | 3 étapes, « Appliquer » le budget IA, vérification du titulaire, QR de partage |
| 1:40 | Mariage de Chantal | 350 000 / 500 000 F, salle payée, traiteur prêt, tableau transparent |
| 2:20 | Téléphone | Un participant paie 25 000 F → la caisse monte en direct |
| 3:00 | Payer un prestataire | Traiteur → Brigitte approuve (1/2) → Félix (2/2) → transfert → confirmation prestataire |
| 4:20 | IA | « Relancer » (message + WhatsApp), question « Qui n'a pas payé ? » |
| 5:00 | Fin | « Aucun franc ne sort sans deux validations, et chaque mouvement est tracé. » |

Plan B : captures dans `docs/captures/`.
