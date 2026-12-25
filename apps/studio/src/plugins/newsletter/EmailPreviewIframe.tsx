import {useEffect, useState} from 'react'
import {Box, Flex, Spinner, Text} from '@sanity/ui'

// Fetches with the token in a header and injects via `srcDoc`, so the token never appears in a URL.
export function EmailPreviewIframe({
  url,
  token,
  title,
}: {
  url: string
  token: string | undefined
  title: string
}) {
  const [html, setHtml] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setError('No Sanity session token available — sign in again.')
      return
    }
    let cancelled = false
    setHtml(null)
    setError(null)
    fetch(url, {headers: {Authorization: `Bearer ${token}`}})
      .then(async (res) => {
        const text = await res.text()
        if (cancelled) return
        if (res.ok) {
          setHtml(text)
          return
        }
        let message = res.statusText
        try {
          message = (JSON.parse(text) as {error?: string}).error ?? text
        } catch {
          if (text) message = text
        }
        setError(message)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Network error')
      })
    return () => {
      cancelled = true
    }
  }, [url, token])

  if (error) {
    return (
      <Box padding={4}>
        <Text>{error}</Text>
      </Box>
    )
  }

  if (html === null) {
    return (
      <Flex align="center" justify="center" style={{height: '70vh'}}>
        <Spinner muted />
      </Flex>
    )
  }

  return (
    <Box style={{height: '70vh'}}>
      <iframe srcDoc={html} style={{width: '100%', height: '100%', border: 0}} title={title} />
    </Box>
  )
}
