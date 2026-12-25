import {definePlugin} from 'sanity'
import {PreviewNewsletterAction} from './PreviewNewsletterAction'
import {SendNewsletterAction} from './SendNewsletterAction'
import {PreviewWelcomeEmailAction} from './PreviewWelcomeEmailAction'

export const newsletterPlugin = definePlugin({
  name: 'newsletter',
  document: {
    actions: (prev, context) => {
      if (context.schemaType === 'newsletter') {
        return [
          PreviewNewsletterAction,
          SendNewsletterAction,
          ...prev.filter((action) => action.action !== 'publish'),
        ]
      }
      if (context.schemaType === 'welcomeEmail') {
        return [
          PreviewWelcomeEmailAction,
          ...prev.filter(
            (action) => action.action !== 'duplicate' && action.action !== 'delete',
          ),
        ]
      }
      return prev
    },
  },
})
