import type {DefaultDocumentNodeResolver, StructureBuilder} from 'sanity/structure'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'
import {EnvelopeIcon} from '@sanity/icons/Envelope'
import {ImagesIcon} from '@sanity/icons/Images'
import {PlayIcon} from '@sanity/icons/Play'
import {RocketIcon} from '@sanity/icons/Rocket'
import {SparklesIcon} from '@sanity/icons/Sparkles'
import {UserIcon} from '@sanity/icons/User'
import {VariantViewer} from '../components/VariantViewer'
import {VideoPreview} from '../components/VideoPreview'

export const structure = (S: StructureBuilder) =>
  S.list()
    .title('Video Template Studio')
    .items([
      S.documentTypeListItem('post').title('Posts').icon(DocumentTextIcon),
      S.documentTypeListItem('author').title('Authors').icon(UserIcon),
      S.divider(),
      S.documentTypeListItem('video').title('Videos').icon(PlayIcon),
      S.documentTypeListItem('newsletter').title('Newsletters').icon(EnvelopeIcon),
      // Singleton with a fixed id so the subscribe/confirm routes can read it by id.
      S.listItem()
        .id('welcomeEmail')
        .title('Welcome Email')
        .icon(RocketIcon)
        .child(S.document().schemaType('welcomeEmail').documentId('welcomeEmail')),
      S.divider(),
      S.documentTypeListItem('brandVoice').title('Brand Voices').icon(SparklesIcon),
    ])

export const getDefaultDocumentNode: DefaultDocumentNodeResolver = (S, {schemaType}) =>
  schemaType === 'video'
    ? S.document().views([
        S.view.form(),
        S.view.component(VideoPreview).id('preview').title('Preview').icon(PlayIcon),
        S.view.component(VariantViewer).id('variants').title('Variants').icon(ImagesIcon),
      ])
    : S.document().views([S.view.form()])
