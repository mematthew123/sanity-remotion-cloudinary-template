import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {ensureBrowser, selectComposition, renderMedia, type CancelSignal} from '@remotion/renderer'

// `pnpm exec` because `node-linker=hoisted` puts the remotion binary only in the workspace-root node_modules/.bin.
export function bundleRemotionProject(bundleDir: string): Promise<void> {
  return new Promise((done, fail) => {
    const child = spawn(
      'pnpm',
      [
        'exec',
        'remotion',
        'bundle',
        'remotion/index.ts',
        '--out-dir',
        resolve(process.cwd(), bundleDir),
      ],
      {cwd: process.cwd(), stdio: 'inherit'},
    )
    child.on('error', (e) => fail(new Error(`Remotion bundle failed: ${e.message}`)))
    child.on('exit', (code) =>
      code === 0 ? done() : fail(new Error(`Remotion bundle failed (exit code ${code})`)),
    )
  })
}

export async function renderLocally(opts: {
  bundleDir: string
  compositionId: string
  inputProps: Record<string, unknown>
  outputLocation: string
  cancelSignal?: CancelSignal
  onProgress?: (p: {renderedFrames: number; encodedFrames: number}) => void
}): Promise<void> {
  const {bundleDir, compositionId, inputProps, outputLocation, cancelSignal, onProgress} = opts

  await bundleRemotionProject(bundleDir)
  const serveUrl = resolve(process.cwd(), bundleDir)

  await ensureBrowser()

  const composition = await selectComposition({serveUrl, id: compositionId, inputProps})

  await renderMedia({
    serveUrl,
    composition,
    codec: 'h264',
    outputLocation,
    inputProps,
    cancelSignal,
    onProgress: ({renderedFrames, encodedFrames}) => onProgress?.({renderedFrames, encodedFrames}),
  })
}
