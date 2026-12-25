// Vite exposes only `SANITY_STUDIO_*` env vars to the Studio bundle via `import.meta.env`.
interface ImportMetaEnv {
  readonly SANITY_STUDIO_PROJECT_ID: string
  readonly SANITY_STUDIO_DATASET: string
  readonly SANITY_STUDIO_RENDER_API_URL: string
  readonly SANITY_STUDIO_NEWSLETTER_API_URL: string
  readonly SANITY_STUDIO_PREVIEW_URL?: string
  readonly SANITY_STUDIO_ENABLE_NARRATED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
