# omk-ui-sdk

UI contract, validation and SDK of OMK, an open source FiveM suite written in TypeScript. Package `@openmemorykit/ui`.

## Status

Version 0.3.0. A FiveM resource can drive `omk_ui` from TypeScript through `createUiClient()` (`@openmemorykit/ui/sdk`), without writing HTML or raw export calls. Not published to npm: other OMK repositories depend on it through a Git tag.

## Layout

- `src/contract`: UI contract (panels, items, surfaces, replies, limits, vocabularies)
- `src/validation`: validation and normalization of payloads against the contract
- `src/sdk/core`: pure SDK core (client, gateway, reply queue, panel instances, stores)
- `src/sdk/fivem`: FiveM adapter (`createUiClient`, `createFivemGateway`): calls the `omk_ui` exports, receives its replies and ignores forged calls from other resources
- `fixtures/`: scenarios and vocabularies shared by the TypeScript SDK and the Lua SDK of `omk_ui`
- `test/`: unit tests, one folder per source folder
- `tools/`: typecheck script

Exports: `@openmemorykit/ui/contract`, `/validation`, `/sdk` (FiveM client: `createUiClient`, plus everything from `/sdk/core`), `/sdk/core`, all served as TypeScript sources.

In a FiveM client script:

```ts
import { createUiClient } from '@openmemorykit/ui/sdk'

const ui = createUiClient()
```

The resource declares `dependency 'omk_ui'` in its manifest. Use one SDK per resource (TypeScript or Lua, not both).

## Commands

Node and npm are not required on the host. Run everything in Docker. npm needs `git` to fetch the `omk-core` dependency (a tagged GitHub dependency), so use the `node:22` image, which ships it. `--user` keeps `node_modules` owned by you instead of root:

```sh
docker run --rm --user $(id -u):$(id -g) -v "$PWD":/app -w /app -e HOME=/tmp node:22 sh -c 'npx -y npm@11.21.3 ci && npm run check'
```

## Dependencies on other OMK repositories

- `omk-core`, pinned to the `v0.2.0` tag (`@openmemorykit/core`).

## License

MIT, see `LICENSE`. Third-party notices: `THIRD_PARTY.md`.

---

# omk-ui-sdk (français)

Contrat d'interface, validation et SDK d'OMK, une suite FiveM open source écrite en TypeScript. Paquet `@openmemorykit/ui`.

## État

Version 0.3.0. Une ressource FiveM peut piloter `omk_ui` en TypeScript par `createUiClient()` (`@openmemorykit/ui/sdk`), sans écrire de HTML ni d'appel brut d'export. Non publié sur npm : les autres dépôts OMK en dépendent par une étiquette Git.

## Arborescence

- `src/contract` : contrat d'interface (panneaux, éléments, surfaces, réponses, limites, vocabulaires)
- `src/validation` : validation et normalisation des données selon le contrat
- `src/sdk/core` : coeur pur du SDK (client, passerelle, file de réponses, instances de panneau, stockages)
- `src/sdk/fivem` : adaptateur FiveM (`createUiClient`, `createFivemGateway`) : appelle les exports d'`omk_ui`, reçoit ses réponses et ignore les appels forgés par d'autres ressources
- `fixtures/` : scénarios et vocabulaires partagés par le SDK TypeScript et le SDK Lua d'`omk_ui`
- `test/` : tests unitaires, un dossier par dossier source
- `tools/` : script de vérification des types

Exports : `@openmemorykit/ui/contract`, `/validation`, `/sdk` (client FiveM : `createUiClient`, plus tout `/sdk/core`), `/sdk/core`, tous servis en sources TypeScript.

Dans un script client FiveM :

```ts
import { createUiClient } from '@openmemorykit/ui/sdk'

const ui = createUiClient()
```

La ressource déclare `dependency 'omk_ui'` dans son manifeste. Un seul SDK par ressource (TypeScript ou Lua, pas les deux).

## Commandes

Node et npm ne sont pas nécessaires sur la machine hôte. Tout se lance dans Docker. npm a besoin de `git` pour récupérer la dépendance `omk-core` (dépendance GitHub étiquetée), donc on utilise l'image `node:22`, qui l'inclut. `--user` laisse `node_modules` à ton utilisateur plutôt qu'à root :

```sh
docker run --rm --user $(id -u):$(id -g) -v "$PWD":/app -w /app -e HOME=/tmp node:22 sh -c 'npx -y npm@11.21.3 ci && npm run check'
```

## Dépendances vers les autres dépôts OMK

- `omk-core`, figé sur l'étiquette `v0.2.0` (`@openmemorykit/core`).

## Licence

MIT, voir `LICENSE`. Mentions des logiciels tiers : `THIRD_PARTY.md`.
