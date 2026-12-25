import React from 'react'
import {Composition} from 'remotion'
// The only file allowed to import the barrel; everything else uses the React-free `/registry` entry.
import {COMPOSITIONS, COMPOSITION_COMPONENTS} from '@template/video-core'

export const Root: React.FC = () => (
  <>
    {COMPOSITIONS.map((c) => (
      <Composition
        key={c.id}
        id={c.id}
        component={COMPOSITION_COMPONENTS[c.id]}
        durationInFrames={c.defaultDurationFrames}
        fps={c.fps}
        width={c.width}
        height={c.height}
        schema={c.schema}
        defaultProps={c.defaultProps}
        calculateMetadata={c.calculateMetadata}
      />
    ))}
  </>
)
