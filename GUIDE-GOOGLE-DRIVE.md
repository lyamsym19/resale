# Synchronisation Google Drive — mise en place (une seule fois, ~10 min)

ReSale enregistre vos données dans **votre** Google Drive, dans un dossier privé réservé à l'application (invisible dans « Mon Drive », personne d'autre n'y a accès). Le téléphone et le PC se synchronisent via ce fichier, **sans VPN et même si le PC est éteint**.

Pour que Google autorise ReSale à utiliser votre Drive, il faut créer un « identifiant client » gratuit.

## 1. Créer le projet

1. Ouvrez https://console.cloud.google.com/ avec votre compte Google.
2. En haut, menu des projets → **Nouveau projet** → nom : `ReSale` → **Créer**, puis sélectionnez ce projet.

## 2. Activer l'API Google Drive

1. Menu ☰ → **API et services** → **Bibliothèque**.
2. Cherchez **Google Drive API** → **Activer**.

## 3. Écran de consentement

1. Menu ☰ → **Google Auth Platform** (ou « API et services → Écran de consentement OAuth ») → **Commencer**.
2. Nom de l'application : `ReSale` · e-mail d'assistance : votre e-mail → **Suivant**.
3. Audience : **Externe** → **Suivant** → coordonnées : votre e-mail → accepter → **Créer**.
4. Onglet **Audience** → **Utilisateurs test** → **Add users** → ajoutez **votre adresse Gmail** (et celles des personnes qui utiliseront l'application) → **Enregistrer**.

## 4. Créer l'identifiant client

1. Onglet **Clients** → **Créer un client**.
2. Type d'application : **Application Web** · nom : `ReSale`.
3. **Origines JavaScript autorisées** → ajoutez :
   - `https://lyamsym19.github.io`
   - `http://localhost:5180`
4. **Créer** → copiez l'**ID client** (il se termine par `.apps.googleusercontent.com`).

> L'ID client n'est pas un secret : il identifie l'application, pas votre compte.

## 5. L'ajouter à ReSale

Donnez l'ID client à Claude, ou collez-le dans `config.js` :

```js
window.RESALE_CONFIG = {
  googleClientId: 'xxxxxxxx.apps.googleusercontent.com',
};
```

puis republiez l'application.

## 6. Se connecter sur chaque appareil

1. Ouvrez **https://lyamsym19.github.io/resale/** (sur le téléphone : Chrome → ⋮ → **Ajouter à l'écran d'accueil**).
2. **Paramètres → Synchronisation → Se connecter avec Google**, avec le **même compte Google** sur tous les appareils.
3. Google affiche « Google n'a pas validé cette application » (normal pour une application personnelle) → **Continuer**, puis autorisez l'accès.
4. Si l'appareil contient déjà des données, choisissez **OK** pour les fusionner avec Drive, ou **Annuler** pour les remplacer par celles de Drive.

## Bon à savoir

- **Toutes les heures**, Google demande de renouveler l'autorisation : le badge en haut devient rouge « Toucher pour synchroniser ». Touchez-le, la fenêtre Google se ferme toute seule. En attendant, vos saisies sont gardées sur l'appareil et envoyées ensuite.
- L'application fonctionne **hors ligne** ; la synchronisation reprend dès le retour du réseau.
- Si deux appareils modifient la même fiche, **la modification la plus récente gagne**.
- Sauvegarde supplémentaire : Paramètres → **Exporter**.
- Pour supprimer les données de Drive : https://drive.google.com → ⚙ Paramètres → **Gérer les applications** → ReSale → **Supprimer les données d'application masquées**.
