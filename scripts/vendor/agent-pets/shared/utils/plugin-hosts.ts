/** `*.example.com` 涵蓋它的所有子網域，但不含 example.com 本身。 */
export function coversHost(allowed: string, host: string): boolean {
  return allowed === host || (allowed.startsWith('*.') && host.endsWith(allowed.slice(1)))
}
