import { describe, expect, it } from 'vitest'
import manifest from '../../package.json'
import lock from '../../package-lock.json'

const SSH_PREFIX = 'git+ssh://'
const GIT_HTTPS_PREFIX = 'git+https://'

function resolvedUrls(): readonly string[] {
  return Object.values(lock.packages).flatMap((entry) => ('resolved' in entry ? [entry.resolved] : []))
}

describe('package manifest', () => {
  it('declares the package free of side effects so bundlers can drop unused modules', () => {
    expect(manifest.sideEffects).toBe(false)
  })

  it('describes the repository as an object with a git+https url', () => {
    expect(manifest.repository.type).toBe('git')
    expect(manifest.repository.url.startsWith(GIT_HTTPS_PREFIX)).toBe(true)
  })

  it('locks every git dependency over https, never over ssh', () => {
    const urls = resolvedUrls()
    expect(urls.some((url) => url.startsWith(GIT_HTTPS_PREFIX))).toBe(true)
    expect(urls.filter((url) => url.startsWith(SSH_PREFIX))).toEqual([])
  })
})
