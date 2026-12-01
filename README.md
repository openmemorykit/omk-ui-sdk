# omk-ui-sdk

UI contract, validation and SDK of OMK, an open source FiveM suite written in TypeScript. Package `@openmemorykit/ui`.

## Status

Version 0.4.0. A FiveM resource can drive `omk_ui` from TypeScript through `createUiClient()` (`@openmemorykit/ui/sdk`), without writing HTML or raw export calls. Not published to npm: other OMK repositories depend on it through a Git tag.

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

Methods of `UiClient`, each returns a `CallResult` (`Done`, or `Refused` with the list of errors) unless noted:

- `openMenu(panel, handlers)`: shows a menu.
- `pushMenu(panel, parentId, handlers)`: shows a menu on top of your menu `parentId`.
- `openForm(panel, handlers)`: shows a form.
- `updatePanel(panel)`: replaces the content of an open panel with the same id.
- `closePanel(panelId)`: closes a panel of yours, and the ones above it.
- `confirm(request)`: asks a question and returns a `Promise<boolean>` (`false` if the kit refuses, or stops).
- `notify(notification)`: shows a notification.
- `addRadialEntry(entry, onSelect)`: adds an entry to the radial menu. If the kit restarts, the SDK registers it again, for a resource that does not declare `dependency 'omk_ui'`. With the dependency, FiveM stops your resource with the kit and does not start it again: type `ensure <your resource>`.
- `removeRadialEntry(entryId)`: removes your radial entry.
- `showPrompt(prompt, onComplete)`: shows a "Hold [E]" prompt; `onComplete` runs each time the prompt is completed.
- `hidePrompt(promptId)`: hides your prompt.
- `version()`: the versions of the kit, `{ kit, contract }`, or `null` if it does not answer (no `CallResult`). `contract` lists the contract versions (`ContractVersion`) that both the kit and this SDK know.

Handlers (`PanelHandlers` for menus, `FormHandlers` for forms), all optional except `onSubmit`:

- `onSelect(itemId)`: an action or a link was chosen.
- `onChange(itemId, value)`: a switch, a choice or a text field changed.
- `onSubmit(values)`: a form was submitted; returns a promise of a `FormResult` (`Accepted`, or `Rejected` with `fieldErrors` and a `message`).
- `onClose(reason)`: the panel is gone, `reason` is a `CloseReason` (`KitStopped` when the kit stops). This holds for a resource that does not declare `dependency 'omk_ui'`: with the dependency, FiveM stops the resource with the kit, and `onClose` is not called.

The Lua twin of this SDK is `lib/client.lua` in [`omk_ui`](https://github.com/openmemorykit/omk_ui#readme): same functions and same vocabularies, in the `OmkUi` table. A complete menu in both languages is in [`openmemorykit/omk-examples`](https://github.com/openmemorykit/omk-examples), with [a guide to create a menu from scratch](https://github.com/openmemorykit/omk-examples/blob/main/docs/create-a-menu.md).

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

Version 0.4.0. Une ressource FiveM peut piloter `omk_ui` en TypeScript par `createUiClient()` (`@openmemorykit/ui/sdk`), sans écrire de HTML ni d'appel brut d'export. Non publié sur npm : les autres dépôts OMK en dépendent par une étiquette Git.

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

Méthodes de `UiClient`, chacune rend un `CallResult` (`Done`, ou `Refused` avec la liste des erreurs) sauf indication :

- `openMenu(panel, handlers)` : affiche un menu.
- `pushMenu(panel, parentId, handlers)` : affiche un menu par-dessus ton menu `parentId`.
- `openForm(panel, handlers)` : affiche un formulaire.
- `updatePanel(panel)` : remplace le contenu d'un panneau ouvert de même id.
- `closePanel(panelId)` : ferme un de tes panneaux, et ceux qui sont au-dessus.
- `confirm(request)` : pose une question et rend une `Promise<boolean>` (`false` si le kit refuse, ou s'arrête).
- `notify(notification)` : affiche une notification.
- `addRadialEntry(entry, onSelect)` : ajoute une entrée au menu radial. Si le kit redémarre, le SDK l'enregistre de nouveau, pour une ressource qui ne déclare pas `dependency 'omk_ui'`. Avec la dépendance, FiveM arrête ta ressource avec le kit et ne la relance pas : tape `ensure <ta ressource>`.
- `removeRadialEntry(entryId)` : retire ton entrée radiale.
- `showPrompt(prompt, onComplete)` : affiche une invite « Maintenir [E] » ; `onComplete` s'exécute à chaque fin de maintien de l'invite.
- `hidePrompt(promptId)` : cache ton invite.
- `version()` : les versions du kit, `{ kit, contract }`, ou `null` s'il ne répond pas (pas de `CallResult`). `contract` liste les versions du contrat (`ContractVersion`) que le kit et ce SDK connaissent tous deux.

Gestionnaires (`PanelHandlers` pour les menus, `FormHandlers` pour les formulaires), tous facultatifs sauf `onSubmit` :

- `onSelect(itemId)` : une action ou un lien a été choisi.
- `onChange(itemId, value)` : un interrupteur, un choix ou un champ de texte a changé.
- `onSubmit(values)` : un formulaire a été envoyé ; rend une promesse d'un `FormResult` (`Accepted`, ou `Rejected` avec `fieldErrors` et un `message`).
- `onClose(reason)` : le panneau a disparu, `reason` est une `CloseReason` (`KitStopped` quand le kit s'arrête). Cela vaut pour une ressource qui ne déclare pas `dependency 'omk_ui'` : avec la dépendance, FiveM arrête la ressource avec le kit, et `onClose` n'est pas appelé.

Le jumeau Lua de ce SDK est `lib/client.lua` dans [`omk_ui`](https://github.com/openmemorykit/omk_ui#readme) : mêmes fonctions et mêmes vocabulaires, dans la table `OmkUi`. Un menu complet dans les deux langages se trouve dans [`openmemorykit/omk-examples`](https://github.com/openmemorykit/omk-examples), avec [un guide pour créer un menu de zéro](https://github.com/openmemorykit/omk-examples/blob/main/docs/creer-un-menu.md).

## Commandes

Node et npm ne sont pas nécessaires sur la machine hôte. Tout se lance dans Docker. npm a besoin de `git` pour récupérer la dépendance `omk-core` (dépendance GitHub étiquetée), donc on utilise l'image `node:22`, qui l'inclut. `--user` laisse `node_modules` à ton utilisateur plutôt qu'à root :

```sh
docker run --rm --user $(id -u):$(id -g) -v "$PWD":/app -w /app -e HOME=/tmp node:22 sh -c 'npx -y npm@11.21.3 ci && npm run check'
```

## Dépendances vers les autres dépôts OMK

- `omk-core`, figé sur l'étiquette `v0.2.0` (`@openmemorykit/core`).

## Licence

MIT, voir `LICENSE`. Mentions des logiciels tiers : `THIRD_PARTY.md`.
