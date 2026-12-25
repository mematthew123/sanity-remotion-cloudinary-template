import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SITE_URL } from '@/lib/siteUrl';

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = 'image/png';

// Mirrors globals.css + COLORS — swap these five to rebrand the card.
const BRAND = {
  background: '#F5F4F0',
  foreground: '#141414',
  accent: '#3B5BDB',
  highlight: '#FFD43B',
  muted: '#6B7280',
} as const;

export type ShareFont = {
  name: string;
  data: ArrayBuffer;
  style?: 'normal' | 'italic';
  weight?: 400 | 500 | 600 | 700 | 800;
};

const FONT_DIR = join(process.cwd(), 'assets/fonts');

async function loadFont(file: string): Promise<ArrayBuffer> {
  return new Uint8Array(await readFile(join(FONT_DIR, file))).buffer;
}

export async function loadBrandFonts(): Promise<ShareFont[]> {
  const [serif, mono] = await Promise.all([
    loadFont('InstrumentSerif-Italic.ttf'),
    loadFont('JetBrainsMono-Regular.ttf'),
  ]);
  return [
    { name: 'Instrument Serif', data: serif, style: 'italic', weight: 400 },
    { name: 'JetBrains Mono', data: mono, style: 'normal', weight: 700 },
  ];
}

export function ShareCard({
  kicker,
  title,
  brand = 'Template',
}: {
  kicker: string;
  title: string;
  brand?: string;
}) {
  const host = SITE_URL.replace(/^https?:\/\//, '');
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '76px 80px',
        backgroundColor: BRAND.background,
        color: BRAND.foreground,
        position: 'relative',
        fontFamily: 'JetBrains Mono',
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: -200,
          right: -160,
          width: 460,
          height: 460,
          borderRadius: '50%',
          background: BRAND.highlight,
          opacity: 0.22,
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            backgroundColor: BRAND.accent,
          }}
        />
        <div
          style={{
            fontFamily: 'Instrument Serif',
            fontStyle: 'italic',
            fontSize: 40,
            letterSpacing: '-0.01em',
          }}
        >
          {brand}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        <div
          style={{
            fontFamily: 'JetBrains Mono',
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: BRAND.accent,
          }}
        >
          {kicker}
        </div>
        <div
          style={{
            fontFamily: 'Instrument Serif',
            fontStyle: 'italic',
            fontSize: 78,
            lineHeight: 1.05,
            letterSpacing: '-0.02em',
            maxWidth: 940,
          }}
        >
          {title}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            fontFamily: 'JetBrains Mono',
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: '0.04em',
            color: BRAND.muted,
          }}
        >
          {host}
        </div>
        <div
          style={{ display: 'flex', height: 8, width: 220, borderRadius: 4 }}
        >
          <div style={{ flex: 1, background: BRAND.accent, borderRadius: 4 }} />
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: 14,
          background: BRAND.accent,
        }}
      />
    </div>
  );
}
