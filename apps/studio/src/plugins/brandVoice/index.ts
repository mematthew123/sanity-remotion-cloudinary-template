import {definePlugin, useClient, pathToString} from 'sanity'
import {useToast} from '@sanity/ui/toast'
import {useMemo} from 'react'
import {assist, defineAssistFieldAction} from '@sanity/assist'
import {preferredVoiceId, sortVoices, useVoices, type VoiceDoc} from './voices'

// Agent Actions need the Growth plan; on Free they 402/403, so surface an explained toast instead.
function isPlanGatedError(err: unknown): boolean {
  const status =
    (err as {statusCode?: number})?.statusCode ??
    (err as {response?: {statusCode?: number}})?.response?.statusCode
  return status === 402 || status === 403
}

async function runAssistAction(
  toast: ReturnType<typeof useToast>,
  action: () => Promise<unknown>,
): Promise<void> {
  try {
    await action()
  } catch (err) {
    if (isPlanGatedError(err)) {
      toast.push({
        status: 'warning',
        title: 'Brand AI needs a Sanity Growth plan',
        description:
          'Sanity Assist (Agent Actions) is a paid feature on the Growth plan and up. See docs/assist.md.',
      })
      return
    }
    throw err
  }
}

export const brandVoicePlugin = definePlugin({
  name: 'brand-voice',
  plugins: [
    assist({
      fieldActions: {
        title: 'Brand AI',
        useFieldActions: (props) => {
          const {
            actionType,
            schemaId,
            documentIdForAction,
            documentSchemaType,
            path,
            schemaType,
            getConditionalPaths,
            getDocumentValue,
          } = props
          // Agent Actions require the `vX` API version at this time.
          const client = useClient({apiVersion: 'vX'})
          const voices = useVoices(useClient({apiVersion: '2024-01-01'}))
          const toast = useToast()

          return useMemo(() => {
            if (actionType !== 'field') return []

            const actions: ReturnType<typeof defineAssistFieldAction>[] = []

            const isTextLike =
              schemaType.jsonType === 'string' ||
              (schemaType.jsonType === 'array' && schemaType.name === 'blockContent')

            const sortedVoices = sortVoices(voices, preferredVoiceId(getDocumentValue))
            const voiceLabel = (v: VoiceDoc) => v.name?.trim() || v._id

            if (isTextLike) {
              for (const v of sortedVoices) {
                actions.push(
                  defineAssistFieldAction({
                    title: `Rewrite as ${voiceLabel(v)}`,
                    onAction: () =>
                      runAssistAction(toast, () =>
                        client.agent.action.transform({
                          schemaId,
                          documentId: documentIdForAction,
                          instruction:
                            'Rewrite $field to follow the brand voice and tone rules in $voice. Preserve meaning; change tone only. Do not add or remove facts.',
                          instructionParams: {
                            field: {type: 'field', path},
                            voice: {type: 'document', documentId: v._id},
                          },
                          target: path.length ? {path} : undefined,
                          conditionalPaths: {paths: getConditionalPaths()},
                        }),
                      ),
                  }),
                )
              }
            }

            if (documentSchemaType.name === 'post' && pathToString(path) === 'videoCopy') {
              for (const v of sortedVoices) {
                actions.push(
                  defineAssistFieldAction({
                    title: `Generate video copy as ${voiceLabel(v)}`,
                    onAction: () =>
                      runAssistAction(toast, () =>
                        client.agent.action.generate({
                          schemaId,
                          // createIfNotExists so it works on an unsaved post; form values feed $title/$excerpt/$body.
                          targetDocument: {
                            operation: 'createIfNotExists',
                            _id: documentIdForAction,
                            _type: documentSchemaType.name,
                            initialValues: getDocumentValue(),
                          },
                          instruction: [
                            'Fill every slot of $field with short copy for a promo video about this article.',
                            'Follow the brand voice and tone rules in $voice EXACTLY.',
                            "Base the copy on the article's $title, $excerpt, and $body.",
                            '',
                            'Per-slot guidance:',
                            '- kicker: a short label, max 3 words.',
                            '- headline: punchy, max 8 words. It may differ from the article title.',
                            '- subhead: one supporting line, max 12 words.',
                            '- pullQuote: a short standout line drawn from the article, max 16 words.',
                            '- ctaPrimary: max 4 words (e.g. "Read more").',
                            '- ctaSecondary: optional, max 6 words.',
                            '',
                            'Output only the structured object — no commentary.',
                          ].join('\n'),
                          instructionParams: {
                            field: {type: 'field', path},
                            voice: {type: 'document', documentId: v._id},
                            title: {type: 'field', path: ['title']},
                            excerpt: {type: 'field', path: ['excerpt']},
                            body: {type: 'field', path: ['body']},
                          },
                          target: path.length ? {path} : undefined,
                          conditionalPaths: {paths: getConditionalPaths()},
                        }),
                      ),
                  }),
                )
              }
            }

            return actions
          }, [
            actionType,
            schemaId,
            documentIdForAction,
            documentSchemaType,
            path,
            schemaType,
            getConditionalPaths,
            getDocumentValue,
            client,
            voices,
            toast,
          ])
        },
      },
    }),
  ],
})
