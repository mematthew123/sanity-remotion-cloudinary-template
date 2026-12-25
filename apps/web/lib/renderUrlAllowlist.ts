type AllowlistConfig = {
  projectId: string
  dataset: string
  cloudName: string | undefined
}

type MediaProps = {
  mainImageUrl?: string
  chunks?: {audioUrl?: string}[]
  images?: {url?: string}[]
}

const EXTRA_HOSTS = (process.env.RENDER_ALLOWED_MEDIA_HOSTS ?? '')
  .split(',')
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean)

function isAllowedMediaUrl(
  value: string,
  {projectId, dataset, cloudName}: AllowlistConfig,
): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return false

  if (url.hostname === 'cdn.sanity.io') {
    return ['images', 'files'].some((kind) =>
      url.pathname.startsWith(`/${kind}/${projectId}/${dataset}/`),
    )
  }
  if (url.hostname === 'res.cloudinary.com') {
    return Boolean(cloudName) && url.pathname.startsWith(`/${cloudName}/`)
  }
  return EXTRA_HOSTS.includes(url.hostname)
}

export function findDisallowedMediaUrl(props: unknown, config: AllowlistConfig): string | null {
  const {mainImageUrl, chunks, images} = props as MediaProps

  if (mainImageUrl !== undefined && !isAllowedMediaUrl(mainImageUrl, config)) {
    return 'mainImageUrl'
  }
  for (const [i, chunk] of (chunks ?? []).entries()) {
    if (chunk.audioUrl && !isAllowedMediaUrl(chunk.audioUrl, config)) {
      return `chunks[${i}].audioUrl`
    }
  }
  for (const [i, image] of (images ?? []).entries()) {
    if (image.url === undefined || !isAllowedMediaUrl(image.url, config)) {
      return `images[${i}].url`
    }
  }
  return null
}
