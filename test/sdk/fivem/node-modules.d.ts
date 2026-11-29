declare module 'node:child_process' {
  export function execFileSync(file: string, args: readonly string[], options: { readonly encoding: 'utf8' }): string
}

declare module 'node:fs' {
  export function readdirSync(path: string): string[]
  export function readFileSync(path: string, encoding: 'utf8'): string
}
