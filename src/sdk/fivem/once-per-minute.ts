const ONE_MINUTE_MS = 60_000

export type OncePerMinute = (key: string) => boolean

export function createOncePerMinute(now: () => number): OncePerMinute {
  const lastAllowedAt = new Map<string, number>()
  return (key) => {
    const current = now()
    const last = lastAllowedAt.get(key)
    if (last !== undefined && current - last < ONE_MINUTE_MS) return false
    lastAllowedAt.set(key, current)
    return true
  }
}
