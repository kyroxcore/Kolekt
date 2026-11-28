# Bilan du MVP Kolekt (équipe Nexora, Hackathon ABIFA 2026)

## Choix du modèle de design

Les trois modèles proposés ont été étudiés :

- **Ant Design Pro** : il est bâti sur umi et antd, ce qui imposerait une migration complète.
- **CoreUI** : il est bâti sur Bootstrap, ce qui imposerait aussi une migration complète.
- **Shadcn Admin** : il est en React comme Kolekt. C'est celui retenu.

On n'a pas importé Shadcn Admin. On a seulement repris ses principes dans le CSS existant :

- des variables de couleur,
- des bordures de 1 px,
- des surfaces neutres,
- peu d'ombres,
- des tableaux compacts.

Le code reste du React 18, Vite et CSS pur, sans Tailwind ni migration.

## Identité visuelle

| Rôle | Couleur |
| --- | --- |
| Vert profond | `#173C35` |
| Vert secondaire | `#26745C` |
| Fond | `#F7F8F5` |
| Blanc | `#FFFFFF` |
| Or | `#D69B38` |
| Bordures | `#E7ECE8` |

- Les montants sont affichés en FCFA (XOF), au format « 350 000 FCFA ».
- La barre de progression montre chaque contribution comme un fil d'une bande, dont la largeur dépend du montant.
- L'identité s'applique aux 20 pages de l'application, sur ordinateur et sur mobile.

## Ce qui a été développé

1. **Page de collecte publique (lien partagé)**. Elle affiche :
   - le titre et la description,
   - l'objectif et le montant collecté,
   - la barre de progression et le nombre de contributeurs,
   - la date limite et un bouton « Contribuer ».
2. **Contribution**. L'utilisateur choisit :
   - un montant,
   - un opérateur : MTN MoMo, Moov Money ou Celtiis Cash.

   Il voit ensuite sa part, les frais de 1 % et le total débité, puis confirme le paiement.
3. **Reçu**. Il affiche le statut renvoyé par le serveur (Confirmé, Refusé ou En attente), le montant, la collecte, la date, la référence et les frais. Il peut être imprimé ou enregistré en PDF.
4. **Tableau de bord organisateur**.
   - Indicateurs : total collecté, objectif, montant restant, contributeurs, prestataires et paiements en attente.
   - Actions : Demander un paiement, Gérer les prestataires, Voir les contributions et Nouvelle collecte.
5. **Validation des paiements**. L'écran montre :
   - le prestataire, le montant et le motif,
   - la collecte concernée,
   - l'état des validations et l'historique daté.

   Deux actions sont proposées : Approuver (avec le code PIN) ou Refuser.
6. **Assistant**. Il propose un résumé de la trésorerie, une relance pour ceux qui n'ont pas payé et deux questions rapides. Chaque texte indique sa source.

## Ce qui fonctionne réellement (vérifié de bout en bout)

Le scénario du cahier des charges a été joué entièrement par l'API :

1. Créer la collecte.
2. Enregistrer les 3 prestataires, puis les faire approuver par les validateurs avec leur code PIN.
3. Obtenir le lien de partage public.
4. Faire 3 contributions en mode test, confirmées par le serveur, frais compris.
5. Voir le tableau de trésorerie se mettre à jour : collecté, restant, contributeurs, état des prestataires.
6. Demander le paiement de la salle.
7. Vérifier les refus attendus :
   - l'organisateur ne peut pas approuver (403),
   - une approbation sans code PIN est refusée (400),
   - un même validateur ne peut pas approuver deux fois (400).
8. Faire approuver par Brigitte puis par Félix, ce qui déclenche le transfert sandbox.
9. Consulter le journal d'audit, qui ne peut pas être modifié.
10. Générer une relance et un résumé.

Les 33 tests automatiques passent.

## Ce qui utilise le sandbox (aucun argent réel)

- **Encaissement mobile money** : la passerelle `SandboxGateway` simule le paiement. Un numéro qui se termine par 13 simule un refus.
- **Transfert aux prestataires** : il est simulé avec une référence COL-… ; aucun argent ne part.
- **Vérification du titulaire du compte** : le nom est simulé.
- **SMS au prestataire** : il est simulé ; le lien de confirmation est ouvert à la main pendant la démo.
- **Badge « Mode test »** : il est affiché sur l'écran de paiement, le reçu et la page de transfert.

## Ce qui reste simulé ou limité

- **Assistant** : aucune clé Claude n'est configurée. Les textes sont donc des modèles remplis avec les chiffres réels, et l'écran l'indique : « Texte automatique : l'IA n'est pas connectée ». Avec `ANTHROPIC_API_KEY` dans `backend/.env`, les mêmes écrans affichent « Rédigé par l'IA (Claude) ».
- **Budget suggéré** : il vient d'un modèle par type d'événement, pas de l'IA.
- **Opérateurs** : aucune intégration réelle avec MTN, Moov ou Celtiis, ni avec un agrégateur (FedaPay ou KkiaPay). Ils sont présentés comme moyens de paiement prévus, en mode test.
- **Temps réel** : la page se rafraîchit toutes les 5 secondes, sans WebSocket.

## Sécurité en place

- **Authentification** :
  - jeton renouvelé à chaque connexion, qui expire après 7 jours ;
  - essais de connexion limités (20 par minute et par IP, 30 par heure et par compte).
- **Rôles et accès** :
  - rôles contrôlés côté serveur : organisateur, validateur, participant, administrateur ;
  - seuls les membres d'une collecte peuvent la voir.
- **Montants** :
  - au moins 100 FCFA, au plus 2 000 000 FCFA par paiement ;
  - un paiement ne peut pas dépasser le reste du poste ni la caisse disponible.
- **Doubles paiements** :
  - une clé unique est envoyée par le navigateur : un double clic ou un renvoi ne débite jamais deux fois ;
  - le verrou en base empêche qu'une demande soit décidée deux fois.
- **Double validation** : deux validateurs différents, côté serveur. L'organisateur ne peut pas valider. Un code PIN est exigé, avec un blocage de 15 minutes après 5 erreurs.
- **Protection des bénéficiaires** :
  - un membre ne peut jamais être prestataire ; c'est contrôlé à la création, à l'ajout, à l'approbation et avant chaque paiement ;
  - chaque prestataire doit être approuvé par les validateurs.
- **Journal d'audit** : il ne peut pas être modifié et trace aussi les tentatives bloquées.
- **Secrets** : les clés de paiement et d'IA restent dans `backend/.env`, jamais dans le navigateur.
- **Justificatifs** : seulement JPG, PNG ou PDF, 5 Mo maximum, servis en téléchargement.
- **En-têtes de sécurité** : actifs dans Django et nginx. En production, l'application exige une vraie clé secrète.
- **Webhooks** : aucun, car le sandbox répond tout de suite. À ajouter, avec vérification de signature, lors de l'intégration d'un vrai agrégateur.

## Limites restantes et suite

- Brancher un vrai agrégateur (FedaPay ou KkiaPay) en mode test, avec ses webhooks signés.
- Remplacer l'actualisation toutes les 5 secondes par du temps réel (WebSocket).
- Ajouter un partenaire agréé BCEAO avant toute mise en production avec de l'argent réel.
- Perspectives présentées au jury sans être développées : offres premium, vote des contributeurs pour les gros retraits, fongbè, notifications avancées.
