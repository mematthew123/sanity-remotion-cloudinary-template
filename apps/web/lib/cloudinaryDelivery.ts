import {getCldVideoUrl} from 'next-cloudinary'


let cachedParam: string | null | undefined

function analyticsParam(cloudName: string): string | null {
  if (cachedParam !== undefined) return cachedParam
  try {
    const probe = getCldVideoUrl(
      {src: 'analytics-probe', format: 'mp4'},
      {cloud: {cloudName}},
    )
    const value = new URL(probe).searchParams.get('_a')
    cachedParam = value ? `_a=${value}` : null
  } catch {
    cachedParam = null
  }
  return cachedParam
}

export function withCloudinaryAnalytics(cloudName: string, url: string): string {
  const param = analyticsParam(cloudName)
  if (!param) return url
  return url.includes('?') ? `${url}&${param}` : `${url}?${param}`
}
