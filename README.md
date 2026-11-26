# omk-ui-sdk

UI contract, validation and pure SDK core of OMK, an open source FiveM suite written in TypeScript. Package `@openmemorykit/ui`.

## Status

Version 0.1.0. Nothing is usable in game yet. Not published to npm: other OMK repositories depend on it through a Git tag.

## Layout

- `src/contract`: UI contract (panels, items, surfaces, replies, limits, vocabularies)
- `src/validation`: validation and normalization of payloads against the contract
- `src/sdk/core`: pure SDK core (client, gateway, reply queue, panel instances, stores)
- `test/`: unit tests, one folder per source folder
- `tools/`: typecheck script

Exports: `@openmemorykit/ui/contract`, `/validation`, `/sdk/core`, all served as TypeScript sources.

## Commands

Node and npm are not required on the host. Run everything in Docker. npm needs `git` to fetch the `omk-core` dependency, and the `node:22-alpine` image does not ship it:

```sh
docker run --rm -v "$PWD":/app -w /app -e HOME=/tmp node:22-alpine sh -c 'apk add --no-cache git && npx -y npm@11.21.3 ci && npm run check'
```

Or step by step inside the container: `apk add --no-cache git`, `npx -y npm@11.21.3 ci`, then `npm run check` (lint, typecheck, tests with coverage).

## Dependencies on other OMK repositories

- `omk-core`, pinned to the `v0.1.0` tag (`@openmemorykit/core`).

## License

MIT, see `LICENSE`. Third-party notices: `THIRD_PARTY.md`.

---

# omk-ui-sdk (français)

Contrat d'interface, validation et coeur pur du SDK d'OMK, une suite FiveM open source écrite en TypeScript. Paquet `@openmemorykit/ui`.

## État

Version 0.1.0. Rien n'est encore utilisable en jeu. Non publié sur npm : les autres dépôts OMK en dépendent par une étiquette Git.

## Arborescence

- `src/contract` : contrat d'interface (panneaux, éléments, surfaces, réponses, limites, vocabulaires)
- `src/validation` : validation et normalisation des données selon le contrat
- `src/sdk/core` : coeur pur du SDK (client, passerelle, file de réponses, instances de panneau, stockages)
- `test/` : tests unitaires, un dossier par dossier source
- `tools/` : script de vérification des types

Exports : `@openmemorykit/ui/contract`, `/validation`, `/sdk/core`, tous servis en sources TypeScript.

## Commandes

Node et npm ne sont pas nécessaires sur la machine hôte. Tout se lance dans Docker. npm a besoin de `git` pour récupérer la dépendance `omk-core`, et l'image `node:22-alpine` n'en contient pas :

```sh
docker run --rm -v "$PWD":/app -w /app -e HOME=/tmp node:22-alpine sh -c 'apk add --no-cache git && npx -y npm@11.21.3 ci && npm run check'
```

Ou pas à pas dans le conteneur : `apk add --no-cache git`, `npx -y npm@11.21.3 ci`, puis `npm run check` (lint, types, tests avec couverture).

## Dépendances vers les autres dépôts OMK

- `omk-core`, figé sur l'étiquette `v0.1.0` (`@openmemorykit/core`).

## Licence

MIT, voir `LICENSE`. Mentions des logiciels tiers : `THIRD_PARTY.md`.
