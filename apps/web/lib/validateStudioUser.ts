import {secureCompare} from './secureCompare'

const API_VERSION = 'v2021-06-07'

const PLACEHOLDER_SECRET = 'your_long_random_secret'

// Allowlist (unknown roles fail closed); `contributor` is excluded because it can't publish.
const TRIGGER_ROLES = new Set(['administrator', 'editor', 'developer'])

// Opt-in 401 diagnostics; never logs the token itself.
const DEBUG = process.env.DEBUG_RENDER_AUTH === 'true'
function debug(...args: unknown[]) {
  if (DEBUG) console.warn('[render-auth]', ...args)
}

// `roles` is current; `role` is the legacy field.
type CurrentUser = {
  id?: string
  role?: string
  roles?: {name?: string}[]
}

function roleNamesOf(user: CurrentUser): string[] {
  if (Array.isArray(user.roles) && user.roles.length > 0) {
    return user.roles.map((r) => r.name).filter((n): n is string => Boolean(n))
  }
  return user.role ? [user.role] : []
}

/** Uses project-scoped /users/me: listing /projects/<id> members is admin-only and would reject Editors. */
async function isWriteCapableMember(userToken: string): Promise<boolean> {
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID
  if (!projectId || !userToken) {
    debug('reject: missing', {hasProjectId: Boolean(projectId), hasToken: Boolean(userToken)})
    return false
  }

  let user: CurrentUser | null = null
  try {
    const res = await fetch(`https://${projectId}.api.sanity.io/${API_VERSION}/users/me`, {
      headers: {Authorization: `Bearer ${userToken}`},
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) {
      debug(`users/me → ${res.status} ${res.statusText}`, (await res.text()).slice(0, 300))
      return false
    }
    user = (await res.json()) as CurrentUser
  } catch (err) {
    debug('users/me threw', err instanceof Error ? err.message : err)
    return false
  }

  const roles = roleNamesOf(user)
  const ok = roles.some((name) => TRIGGER_ROLES.has(name))
  debug('role check', {roles, ok})
  return ok
}

export async function authorizeStudioRequest(
  authHeader: string | null,
  secret: string | undefined,
): Promise<boolean> {
  if (!authHeader) return false

  if (secret && secret !== PLACEHOLDER_SECRET && secureCompare(authHeader, `Bearer ${secret}`))
    return true

  const token = authHeader.replace(/^Bearer\s+/i, '')
  if (!token || token === authHeader) return false
  return isWriteCapableMember(token)
}
