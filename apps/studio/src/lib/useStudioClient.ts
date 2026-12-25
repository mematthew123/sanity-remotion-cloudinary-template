import * as sanity from 'sanity'

const STUDIO_API_VERSION = '2024-12-27'

/** Namespace import: a named `{useClient}` import is flagged deprecated (its zero-arg overload is). */
export function useStudioClient() {
  return sanity.useClient({apiVersion: STUDIO_API_VERSION})
}

export function useStudioUserToken(): string | undefined {
  const {token, projectId} = useStudioClient().config()
  if (token) return token
  if (typeof localStorage === 'undefined' || !projectId) return undefined
  try {
    const raw = localStorage.getItem(`__studio_auth_token_${projectId}`)
    return raw ? (JSON.parse(raw)?.token as string | undefined) : undefined
  } catch {
    return undefined
  }
}
