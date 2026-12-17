# ReSale — Gestion commerciale

Web app (PWA) pour gérer **produits, achats, ventes, fournisseurs, clients et trésorerie** (encaissements / décaissements / transferts, portefeuilles). Fonctionne sur PC et téléphone, hors ligne, avec **synchronisation entre appareils**. Aucune dépendance à installer.

## Accès depuis partout (Google Drive)

Version en ligne : **https://lyamsym19.github.io/resale/** (hébergement gratuit GitHub Pages).
Les données se synchronisent via **votre Google Drive** (dossier privé de l'application) : téléphone et PC partagent les mêmes données, sans VPN, même PC éteint.
Mise en place unique : voir **[GUIDE-GOOGLE-DRIVE.md](GUIDE-GOOGLE-DRIVE.md)**.

## Raccourci Windows

Le raccourci **ReSale** du Bureau lance `start-resale.ps1` : il démarre le serveur en arrière-plan (s'il ne tourne pas déjà) puis ouvre ReSale dans sa propre fenêtre (Edge ou Chrome en mode application). Le serveur continue de tourner après la fermeture de la fenêtre, pour que le téléphone puisse se synchroniser. Pour l'arrêter : **Arrêter ReSale** dans le dossier du projet (`stop-resale.ps1`). Journaux : `data/server.log`.

## Lancer le serveur

Prérequis : Node.js 22.13 ou plus récent.

```powershell
npm start
```

Le serveur affiche ses adresses :
- PC : http://localhost:5180
- Téléphone (même Wi-Fi) : `http://<IP-du-PC>:5180` (l'adresse est affichée au démarrage). Autorisez Node.js dans le pare-feu Windows si Windows le demande.

Variables d'environnement (facultatives) :

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `5180` | Port d'écoute |
| `HOST` | `0.0.0.0` | Interface d'écoute |
| `DATA_DIR` | `./data` | Dossier de la base SQLite (`resale.db`) |
| `ALLOW_SIGNUP` | *(vide)* | `1` = autoriser la création de nouveaux comptes |

## Synchronisation

1. Sur le premier appareil : **Paramètres → Synchronisation → Créer le compte**. Seul le premier compte peut être créé (sauf `ALLOW_SIGNUP=1`).
2. Sur les autres appareils : même adresse de serveur, **Se connecter** avec le même compte. Si l'appareil a déjà des données, vous choisissez de les **fusionner** avec le compte ou de les **remplacer** par celles du compte.

Fonctionnement :
- Chaque appareil garde une copie locale et fonctionne **hors ligne**. Les modifications sont mises en file d'attente puis envoyées dès que le serveur est joignable (automatiquement toutes les 30 s, au retour du réseau, et juste après chaque modification).
- La synchronisation se fait **enregistrement par enregistrement** (un produit, une vente, un mouvement…). Si deux appareils modifient le même enregistrement, **la modification la plus récente gagne**. Les suppressions sont propagées.
- Le badge en haut à droite indique l'état : synchronisé, en attente, hors ligne, erreur. Touchez-le pour forcer une synchronisation.
- Limite connue : deux appareils **hors ligne en même temps** qui créent chacun une vente peuvent obtenir le même numéro (ex. V-2026-0012). Les deux ventes sont bien conservées, seuls les numéros sont identiques.

**Sauvegarde** : copiez le fichier `data/resale.db` (serveur arrêté), ou utilisez Paramètres → Exporter.

## Mettre en ligne (accès hors du Wi-Fi)

Hébergez `server.js` sur une machine accessible (VPS, Render, Railway, Fly.io…) avec un **disque persistant** pour `DATA_DIR`, derrière **HTTPS** (reverse proxy Caddy/Nginx ou HTTPS fourni par l'hébergeur). HTTPS est nécessaire pour installer l'app sur le téléphone et pour le mode hors ligne complet.

## Fonctions

- **Produits** : référence, catégorie, prix d'achat/vente, marge, stock calculé (initial + achats − ventes ± ajustements), alertes de seuil, fiche avec historique.
- **Mouvements de stock** : historique de toutes les entrées/sorties (achats, ventes, ajustements) avec stock après chaque mouvement ; ajustements (casse, perte, retour…) et inventaire (quantité comptée → écart calculé).
- **Ventes / Achats** : multi-lignes, remise, paiement immédiat, paiements partiels, statut (payé / partiel / non payé), impression facture / bon d'achat.
- **Import Excel / CSV** : bouton « Importer » dans Produits, Ventes, Achats, Clients et Fournisseurs (fichier .xlsx, .csv ou cellules collées depuis Excel). Colonnes reconnues automatiquement, aperçu avant import, création des produits/clients/fournisseurs inconnus, annulation possible ; tout reste modifiable ensuite.
- **Dépenses** : catégories et sous-catégories modifiables (loyer, salaires, transport…), répartition par catégorie, enregistrées comme décaissements ; bénéfice net du mois au tableau de bord.
- **Espace Ferme** : dépenses de la ferme par catégorie › sous-catégorie › sous-sous-catégorie, relevés à envoyer au caissier (IBN AOUF) — impression/PDF, Excel (CSV), partage — avec suivi brouillon / envoyé / vérifié / remboursé, dépenses refusées et remboursements partiels.
- **Plusieurs fermes** : chaque ferme a sa propre comptabilité (dépenses, relevés, caissier, remboursements) ; sélecteur de ferme, page récapitulative de toutes les fermes, déplacement d'une dépense vers une autre ferme ; catégories communes. Chaque ferme a sa couleur et un grand bandeau-titre.
- **N° interne, QR code et justificatifs (Ferme)** : chaque dépense reçoit un numéro (ex. FB-2026-0001, préfixe réglable par ferme) et un QR code qui ouvre la dépense ; étiquettes QR imprimables (une dépense ou tout un relevé) ; photos / PDF des tickets et factures joints à la dépense (gardés sur l'appareil, photos réduites) ; impression du relevé avec ses justificatifs.
- **Imprimante d'étiquettes QR** (réglage par appareil) : imprimante thermique Bluetooth ESC/POS 58 / 80 mm avec impression directe en un clic, ou imprimante du PC au format exact de l'étiquette (50×30, 40×30, 60×40, 62×29, 100×50 mm, rouleaux 58 / 80 mm, planche A4) ; copies, impression automatique à l'enregistrement, raccourci Chrome --kiosk-printing pour imprimer sans fenêtre sur PC.
- **Thèmes** (Paramètres → Apparence) : Automatique, Clair, Sombre, et trois thèmes design sombres : Graphite (anthracite et orange), Néon (bleu nuit, verre, cyan), Prune (violet-gris et corail).
- **Import / export Excel des dépenses dans tous les espaces** : ReSale (page Dépenses : boutons Importer / Excel, fichier réimportable), Personnel (mouvements : salaires, primes, paiements, avances…), Fermes et Zakat.
- **Opérations automatiques** (Trésorerie) : entrées d'argent, dépenses ou transferts récurrents (ex. salaire le 1er de chaque mois), enregistrés tout seuls à chaque échéance.
- **Clôtures & archives** : clôture des achats / ventes soldés et des mouvements jusqu'à une date ; archives en lecture seule (export Excel), les portefeuilles gardent leurs soldes ; réouverture par un administrateur.
- **Espace Stock** (scooters) : dépôts, modèles, scooters suivis au n° de série avec leur propriétaire, transferts entre dépôts (scan du n° de série), ventes aux clients et paiements (encaissés dans la trésorerie), import / export Excel.
- **Espace Devis / Prix** : liste de prix (prix d'achat, public et pro, marge, historique des prix, hausse ou baisse groupée, tarif imprimable), devis clients (articles ou lignes libres, remise, TVA, validité, statut, impression, duplication, conversion en vente ReSale), import / export Excel.
- **Espace Resale 02** : deuxième copie de ReSale (mêmes écrans : achats, ventes, stock, clients, fournisseurs, trésorerie, dépenses…) avec ses propres données, séparées de celles de ReSale.
- **Espace Logistique** : véhicules (immatriculation, chauffeur, kilométrage), frais et entretien (assurance du véhicule, assurance marchandise, contrôle technique, scanner, vignette, vidange, réparation, lavage, carburant), échéances avec alertes (expiré / bientôt, vidange au kilométrage), déplacements avec frais et statut payé / non payé, import / export Excel.
- **Espace Outils** : inventaire du matériel (bureautique, informatique, service après-vente : clés, visseuses…), quantité, état, personne et emplacement, valeur d'achat et valeur actuelle estimée du parc, import / export Excel.
- **Langue : français ou arabe** (Paramètres → Langue · اللغة, réglage par appareil) : en arabe, toute l'interface est traduite au vol (`i18n.js` + dictionnaire `i18n-ar.js`) et s'affiche de droite à gauche ; les données saisies ne changent pas.
- **Imprimante USB / Windows en direct** : lancer `imprimante-relais.cmd` (ou `installer-relais-demarrage.ps1` pour le démarrage automatique avec Windows) (relais local `print-bridge.js` + `print-bridge.ps1`, port 5181, accessible seulement depuis ce PC). Les profils d'imprimante listent alors les imprimantes Windows ; l'étiquette part en TSPL (Xprinter, TSC…), ESC/POS ou par le pilote, à la taille exacte du profil, sans fenêtre d'impression.
- **Import de dépenses (Ferme et Zakat)** : fichier Excel (.xlsx), CSV ou cellules collées ; colonnes reconnues automatiquement, catégories retrouvées ou créées, bénéficiaires et artisans créés, ferme par ligne, doublons ignorés, aperçu avant import et annulation.
- **Export Excel (.xlsx)** : bouton « Excel » sur chaque liste (exporte le tableau affiché, filtres compris, montants et dates en vrais nombres/dates) ; classeur complet Ferme / Zakat (dépenses, relevés, remboursements, par catégorie, par mois, bénéficiaires, artisans, chantiers, rénovations) par ferme et par période.
- **Espace Zakat** : même fonctionnement que la Ferme pour l'argent de zakat avancé (nécessiteux et démunis, rénovations de maisons, salaires des enseignants du Coran), avec gestion des bénéficiaires (fiches, type, historique des aides, salaire des enseignants) et relevés remboursés par TAIBA JAMIA.
- **Artisans (Zakat)** : menuisiers, plombiers, maçons… qui font les travaux chez les bénéficiaires ; chaque aide de rénovation peut indiquer l'artisan payé, avec fiche, historique et total par artisan et par bénéficiaire, récapitulatif dans les relevés.
- **Chantiers (Zakat)** : travaux d'un artisan chez un bénéficiaire avec devis, avances et paiements, reste à payer, statut en cours / terminé ; contrôle des dépassements du devis.
- **Rénovations (Zakat)** : pour chaque maison, budget, fin prévue, avancement des travaux (moyenne des chantiers pondérée par leurs devis), budget utilisé et alerte de dépassement ; page récapitulative de toutes les maisons.
- **Espaces** : l'application s'ouvre sur « Espaces » — **ReSale** (commerce) et **Personnel** (employés, salaires du mois, primes, retenues, avances / crédits, remboursements, paiements liés à la trésorerie, bulletin de paie imprimable par mois). Droits d'accès par utilisateur et par espace ; l'espace se choisit aussi à la connexion.
- **Retours clients / fournisseurs** : depuis une vente ou un achat (bouton « Retour ») ou la page Retours ; le stock, le total du document, le solde du tiers et les bénéfices sont mis à jour, avec remboursement immédiat ou avoir.
- **Sélection multiple des produits** : bouton « Sélectionner » (ou appui long sur un produit) pour supprimer plusieurs produits, changer leur catégorie, ou les **vendre** d'un coup à un client avec tout leur stock disponible (bouton « En stock » pour sélectionner tous les produits disponibles).
- **Collecte des bénéfices** : Trésorerie → « Bénéfices » transfère la marge des ventes encaissées vers le portefeuille de votre choix, sans jamais compter deux fois le même paiement.
- **Déverrouillage rapide sur téléphone** : empreinte / Face ID ou code PIN, propres à chaque téléphone (sur PC : nom d'utilisateur + mot de passe).
- **Utilisateurs** : connexion par nom d'utilisateur + mot de passe, « Se souvenir de moi » (30 jours), rôles Administrateur / Utilisateur, comptes synchronisés entre appareils, mot de passe oublié via le compte Google de la synchronisation.
- **Apparence** : thème automatique / clair / sombre et couleur d'accent.
- **Sauvegardes** : téléchargement ou envoi d'un fichier, restauration, copies automatiques quotidiennes sur l'appareil **et** dans Google Drive (dossier « ReSale - Sauvegardes », 30 jours).
- **Clients / Fournisseurs** : solde, relevé de compte, règlement réparti automatiquement sur les documents non soldés.
- **Trésorerie** : portefeuilles (caisse, banque, mobile…), encaissements, décaissements, transferts, filtres.
- **Tableau de bord** : CA, marge brute, achats, flux du mois, créances, dettes, valeur du stock.

## Fichiers

- `server.js` : serveur (API + fichiers de l'app), SQLite intégré à Node
- `index.html`, `styles.css`, `app.js` : application
- `sw.js`, `manifest.webmanifest`, `icon.svg` : PWA / hors ligne
