import assert from 'node:assert/strict'
import {test} from 'node:test'
import {
  canonicalPostId,
  renderFilename,
  stagedRenderPath,
  stagingPrefix,
  sweepStaleStagedRenders,
} from './render-assets'

test('draft and published requests use the same post ID', () => {
  assert.equal(canonicalPostId('drafts.news.2026'), 'news.2026')
  assert.equal(canonicalPostId('news.2026'), 'news.2026')
  for (const invalid of [undefined, 42, '', 'drafts.', 'drafts.drafts.news']) {
    assert.equal(canonicalPostId(invalid), null)
  }
})

test('Cloudinary names preserve post and composition identity across renders', () => {
  const name = renderFilename('news.2026', 'article-promo')
  assert.equal(name, renderFilename('news.2026', 'article-promo'))
  assert.notEqual(name, renderFilename('news-2026', 'article-promo'))
  assert.notEqual(name, renderFilename('news.2026', 'article-narrated'))
})

test('sweep follows cursors and deletes only expired staging MP4s for this dataset', async () => {
  const prefix = stagingPrefix('project', 'production')
  const first = stagedRenderPath(prefix)
  const second = stagedRenderPath(prefix)
  const blob = (pathname: string, time = 1) => ({pathname, uploadedAt: new Date(time)})
  const deleted: string[] = []
  const cursors: (string | undefined)[] = []
  await sweepStaleStagedRenders('token', prefix, 100, {
    async list(options) {
      assert.equal(options.prefix, 'sanity-remotion/staging/project/production/')
      cursors.push(options.cursor)
      if (options.cursor === 'next') return {blobs: [blob(second)], hasMore: false}
      assert.equal(options.cursor, undefined)
      return {
        blobs: [
          blob(first),
          blob(stagedRenderPath(prefix), 100),
          blob(stagedRenderPath(prefix), 101),
          blob(stagedRenderPath('renders/')),
          blob(stagedRenderPath(stagingPrefix('project', 'preview'))),
          blob(`${prefix}archive.mp4`),
        ],
        hasMore: true,
        cursor: 'next',
      }
    },
    async del(paths) {
      deleted.push(...paths)
    },
  })
  assert.deepEqual(cursors, [undefined, 'next'])
  assert.deepEqual(deleted, [first, second])
})
