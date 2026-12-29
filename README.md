# Braise

Jeu de mots à plusieurs : trouver un mot secret en s'en approchant par le sens. Rooms par code ou lien, modes course et coop, jeu seul.

Site statique, rien à compiler. `reseau.js` gère les rooms (messages chiffrés, relais MQTT publics), `dico.js` la ressemblance, `foot.js` les thèmes Joueurs et Clubs, `jeu.js` la partie. Les mots à trouver sont dans `cibles.json`.

## Crédits

- Principe inspiré de Cémantix.
- Vecteurs de mots tirés de `fr_core_news_lg` (Explosion, spaCy ; vecteurs CC0, modèle LGPL-LR), réduits et modifiés dans `dico.bin`.
- Lexique : Lefff 3.4 (Benoît Sagot), filtré, sous licence LGPL-LR (`LICENCE-LEFFF.txt`).
- Données foot : Transfermarkt, via le dépôt `salimt/football-datasets` (arrêtées à septembre 2025).
- Police Bricolage Grotesque, licence OFL.
