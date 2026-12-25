import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {presentationTool, defineLocations} from 'sanity/presentation'
import {visionTool} from '@sanity/vision'
import {schemaTypes} from './src/schemaTypes'
import {getDefaultDocumentNode, structure} from './src/structure'
import {
  GenerateVoiceover,
  RenderArticleNarrated,
  RenderArticlePromo,
  RenderArticleTeaser,
} from './src/actions/renderVideo'
import {withAutoPromoOnPublish} from './src/actions/autoPromoOnPublish'
import {newsletterPlugin} from './src/plugins/newsletter'
import {brandVoicePlugin} from './src/plugins/brandVoice'

const narratedEnabled = import.meta.env.SANITY_STUDIO_ENABLE_NARRATED === 'true'

export default defineConfig({
  name: 'default',
  title: 'Video Template Studio',
  basePath: '/',

  projectId: import.meta.env.SANITY_STUDIO_PROJECT_ID,
  dataset: import.meta.env.SANITY_STUDIO_DATASET,

  // Token login keeps the session token in localStorage for useStudioUserToken; see docs/configuration.md.
  auth: {
    loginMethod: 'token',
  },

  plugins: [
    structureTool({structure, defaultDocumentNode: getDefaultDocumentNode}),
    // Needs SANITY_API_READ_TOKEN on the web app.
    presentationTool({
      previewUrl: {
        origin: import.meta.env.SANITY_STUDIO_PREVIEW_URL ?? 'http://localhost:3000',
        previewMode: {enable: '/api/draft-mode/enable'},
      },
      resolve: {
        locations: {
          post: defineLocations({
            select: {title: 'title', slug: 'slug.current'},
            resolve: (doc) => ({
              locations: [
                {title: doc?.title || 'Untitled', href: `/posts/${doc?.slug}`},
                {title: 'Home', href: '/'},
              ],
            }),
          }),
        },
      },
    }),
    visionTool(),
    newsletterPlugin(),
    brandVoicePlugin(),
  ],

  schema: {
    types: schemaTypes,
  },

  document: {
    actions: (prev, ctx) =>
      ctx.schemaType === 'post'
        ? [
            ...prev.map((action) =>
              action.action === 'publish' ? withAutoPromoOnPublish(action) : action,
            ),
            ...(narratedEnabled ? [GenerateVoiceover] : []),
            RenderArticlePromo,
            RenderArticleTeaser,
            ...(narratedEnabled ? [RenderArticleNarrated] : []),
          ]
        : prev,
    newDocumentOptions: (prev, {creationContext}) =>
      creationContext.type === 'global'
        ? prev.filter((template) => !['welcomeEmail', 'video'].includes(template.templateId))
        : prev,
  },
})
