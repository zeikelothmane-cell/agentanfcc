# ANCFCC Agent • iPhone

Prototype natif. L'app ouvre le service ANCFCC existant et utilise la caméra de documents VisionKit pour deux faces, puis Vision pour le texte. La prise de vue, le déchiffrement et la relecture s'effectuent sur l'appareil. La passerelle n'est disponible que dans la page principale HTTPS de l'agent ; aucune photo n'est envoyée au serveur. Si la reconnaissance Apple ne propose pas l'arabe, les champs manquants passent par le lecteur local du site.

## Essayer sur un iPhone
1. Sur un Mac avec Xcode, installer XcodeGen (`brew install xcodegen`), puis lancer `cd ios && xcodegen`.
2. Ouvrir `ANCFCC.xcodeproj`, choisir son équipe de signature dans **Signing & Capabilities** (un compte Apple personnel suffit pour un essai sur son propre appareil) et un identifiant d'app disponible.
3. Brancher l'iPhone, sélectionner l'appareil et lancer **Run**. Autoriser la caméra si demandé.
4. Se connecter au service dans l'application et ouvrir le formulaire. Appuyer sur **Scanner la CIN**, scanner le recto puis le verso, et enregistrer les deux pages dans la caméra Apple. Vérifier le résultat avant de l'appliquer au formulaire. Aucun dossier n'est envoyé automatiquement.

Le simulateur permet une compilation sans signature, pas l'essai avec la caméra. Pour distribuer une bêta via TestFlight, il faut une équipe Apple Developer Program et signer le binaire. Ne pas activer la distribution avec des photos de vraies CIN comme données de test.

La branche doit être déployée sur la cible de test pour que la page ouvre le scanner natif. Le scanner web reste disponible hors de l'app.
