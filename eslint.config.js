import js from '@eslint/js'
import compat from 'eslint-plugin-compat'
import { defineConfig } from 'eslint/config'
import tseslint from 'typescript-eslint'

const noComments = {
  meta: { type: 'suggestion', schema: [], messages: { comment: 'Pas de commentaire : renomme plutôt.' } },
  create(context) {
    return {
      Program() {
        context.sourceCode.getAllComments().forEach((comment) => context.report({ loc: comment.loc, messageId: 'comment' }))
      },
    }
  },
}

const stringComparison = 'BinaryExpression[operator=/^[=!]==?$/]:not([left.operator="typeof"]) > Literal[raw=/^[\'"]/]'
const restrictedImports = (groups, message, ...extraPatterns) => ['error', { patterns: [{ group: groups, message }, ...extraPatterns] }]
const citizenfx = '@citizenfx/*'
const forbidden = (...names) => names.flatMap((name) => [`**/${name}`, `**/${name}/**`])
const valibotActions = (names, reason) => names.map((property) => ({ object: 'v', property, message: `v.${property} ${reason}` }))
const valibotEncoderActions = [
  ...valibotActions(['bytes', 'minBytes', 'maxBytes', 'notBytes'], 'compte avec TextEncoder, absent du V8 du jeu côté client.'),
  ...valibotActions(['graphemes', 'minGraphemes', 'maxGraphemes', 'notGraphemes', 'words', 'minWords', 'maxWords', 'notWords'], 's\'appuie sur Intl.Segmenter, non vérifié dans le V8 du jeu côté client.'),
]
const valibotNamedImport = "ImportDeclaration[source.value='valibot'][importKind!='type'] > ImportSpecifier[importKind!='type']"
const valibotDefaultImport = "ImportDeclaration[source.value='valibot'][importKind!='type'] > ImportDefaultSpecifier"
const valibotReexport = "ExportAllDeclaration[source.value='valibot'][exportKind!='type']"
const valibotRenamedNamespace = "ImportDeclaration[source.value='valibot'] > ImportNamespaceSpecifier[local.name!='v']"
const barrelOfSdk = '^\\.\\.(/index)?$'
const pureLayers = ['src/{contract,validation}/**/*.ts']
const projects = ['pure', 'test', 'sdk', 'test.sdk'].map((name) => `./tsconfig.${name}.json`)

export default defineConfig(
  { ignores: ['**/node_modules/', '**/coverage/', 'tools/', 'eslint.config.js', '**/vitest.config.ts', 'test/guards/fixtures/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    files: ['**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: projects,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { local: { rules: { 'no-comments': noComments } } },
    rules: {
      'local/no-comments': 'error',
      'no-magic-numbers': 'off',
      '@typescript-eslint/no-magic-numbers': ['error', { ignore: [0, 1, -1], ignoreEnums: true, ignoreReadonlyClassProperties: true, ignoreTypeIndexes: true, detectObjects: false }],
      'no-restricted-syntax': ['error',
        { selector: stringComparison, message: 'Compare avec un membre de vocabulaire, pas une chaîne.' },
        { selector: 'SwitchCase > Literal[raw=/^[\'"]/]', message: 'Utilise un membre de vocabulaire dans les case.' },
        { selector: 'Literal[regex.flags=/v/]', message: 'Drapeau v absent de Chromium 103' },
        { selector: valibotNamedImport, message: 'Importe valibot par import * as v : la garde des actions ne voit que v.' },
        { selector: valibotDefaultImport, message: 'Importe valibot par import * as v : la garde des actions ne voit que v.' },
        { selector: valibotReexport, message: 'Ne réexporte pas valibot : la garde des actions ne voit que v.' },
        { selector: valibotRenamedNamespace, message: 'Nomme l\'espace de noms valibot v : la garde des actions ne voit que v.' },
      ],
      'id-length': ['error', { min: 3, properties: 'never', exceptions: ['x', 'y', 'z', 'id', 'ui', 'on', 'to', 'at', 'ok', 'v', '_'] }],
      'id-denylist': ['error', 'ctx', 'idx', 'msg', 'err', 'cb', 'evt', 'tmp', 'val', 'obj', 'arr', 'str', 'num', 'res', 'req', 'fn', 'm', 'e'],
      'max-lines': ['error', { max: 250, skipBlankLines: true }],
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: true }],
      'prefer-const': 'error',
      'no-param-reassign': ['error', { props: true }],
      '@typescript-eslint/prefer-readonly': 'error',
      '@typescript-eslint/explicit-function-return-type': ['error', { allowExpressions: true, allowTypedFunctionExpressions: true }],
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['src/sdk/fivem/**'],
    rules: { 'no-restricted-imports': restrictedImports([citizenfx], 'Les natives restent dans sdk/fivem.') },
  },
  { files: ['src/**/*.ts'], rules: { 'no-restricted-properties': ['error', ...valibotEncoderActions] } },
  { files: pureLayers, rules: { 'no-restricted-imports': restrictedImports([citizenfx, ...forbidden('client', 'server', 'infrastructure', 'sdk'), '@openmemorykit/ui/sdk*'], 'Contrat et validation restent purs.') } },
  { files: ['src/sdk/core/**/*.ts'], rules: { 'no-restricted-imports': restrictedImports([citizenfx, ...forbidden('fivem', 'sdk'), '@openmemorykit/ui/sdk'], 'Le coeur du SDK n\'importe pas la couche FiveM.', { regex: barrelOfSdk, message: 'Le coeur du SDK n\'importe pas le baril du SDK.' }) } },
  { ...compat.configs['flat/recommended'], files: pureLayers, settings: { lintAllEsApis: true } },
  { files: ['test/**/*.ts'], rules: { 'max-lines-per-function': 'off' } },
)
