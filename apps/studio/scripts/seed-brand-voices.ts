/** Run: cd apps/studio && npx sanity exec ./scripts/seed-brand-voices.ts --with-user-token (see docs/assist.md) */
import {getCliClient} from 'sanity/cli'
import {readFileSync, readdirSync} from 'node:fs'
import {dirname, resolve, basename, extname} from 'node:path'
import {fileURLToPath} from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const voicesDir = resolve(scriptDir, '../voices')

function titleCase(slug: string): string {
  return slug
    .split(/[-_]/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ')
}

function deriveName(slug: string, contents: string): string {
  const heading = contents.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim()
  if (heading) return heading.replace(/\s+(voice\s*&\s*tone|voice|tone)\s*$/i, '').trim() || heading
  return titleCase(slug)
}

const client = getCliClient({apiVersion: '2024-01-01'})

async function main() {
  const files = readdirSync(voicesDir).filter((f) => f.endsWith('.md'))
  if (files.length === 0) {
    console.warn(`No voice markdown files found in ${voicesDir}.`)
    return
  }

  for (const file of files) {
    const slug = basename(file, extname(file))
    const instructions = readFileSync(resolve(voicesDir, file), 'utf8')
    const name = deriveName(slug, instructions)

    await client.createIfNotExists({
      _id: slug,
      _type: 'brandVoice',
      name,
      slug: {_type: 'slug', current: slug},
      instructions,
    })

    console.log(`Ensured brand voice "${name}" (id: ${slug}).`)
  }

  console.log(
    `\nEdit voices in the Studio under "Brand Voices" to tune them. ` +
      `Seeding will not overwrite documents that already exist.`,
  )
}

main().catch((err) => {
  console.error('Seed failed:', err)
  process.exit(1)
})
