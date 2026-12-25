import type React from 'react'
import {ArticlePromo} from './compositions/ArticlePromo'
import {ArticleTeaser} from './compositions/ArticleTeaser'
import {ArticleNarrated} from './compositions/ArticleNarrated'
import type {CompositionId} from './registry'

// Kept out of `registry.ts` so metadata-only consumers (Studio schema, render route) don't pull in React/Remotion.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const COMPOSITION_COMPONENTS: Record<CompositionId, React.FC<any>> = {
  'article-promo': ArticlePromo,
  'article-teaser': ArticleTeaser,
  'article-narrated': ArticleNarrated,
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getComponent(id: CompositionId): React.FC<any> {
  const component = COMPOSITION_COMPONENTS[id]
  if (!component) throw new Error(`No component registered for composition: ${id}`)
  return component
}
