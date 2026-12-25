import type {PostVideo} from '@/lib/sanity.queries';
import {downloadUrl} from '@/lib/downloadUrl';

interface Props {
  video: PostVideo;
  posterUrl: string | null;
  captionsUrl?: string | null;
}

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.round(seconds / 60);
  return mins <= 1 ? '1 min' : `${mins} min`;
}

export default function NarratedReadingHero({video, posterUrl, captionsUrl}: Props) {
  if (!video.cloudinaryUrl) return null;
  const durationLabel = formatDuration(video.duration);
  const playbackSrc = video.siteMp4Url ?? video.cloudinaryUrl;

  return (
    <section className='mb-10 overflow-hidden rounded-xl bg-foreground shadow-sm ring-1 ring-foreground/10'>
      <div className='flex items-center justify-between gap-3 border-b border-foreground/10 bg-background px-5 py-3 font-mono text-xs tracking-[0.18em] uppercase'>
        <span className='text-accent'>▶ Watch the narrated reading</span>
        <div className='flex items-center gap-4'>
          {durationLabel && <span className='text-muted'>{durationLabel}</span>}
          {video.youtubeUrl && (
            <a
              href={downloadUrl(video.youtubeUrl)}
              download
              className='group inline-flex items-center gap-1 text-muted transition-colors hover:text-foreground'
              title='Download the full-resolution 1080p master'
            >
              1080p
              <span className='transition-transform group-hover:translate-y-0.5'>
                ↓
              </span>
            </a>
          )}
        </div>
      </div>
      <video
        src={playbackSrc}
        controls
        preload='metadata'
        playsInline
        poster={posterUrl ?? undefined}
        // Required for the same-origin <track> to overlay the cross-origin Cloudinary video.
        crossOrigin='anonymous'
        style={{
          width: '100%',
          aspectRatio: `${video.width ?? 1920}/${video.height ?? 1080}`,
          display: 'block',
        }}
      >
        {/* No `default`: captions are opt-in since the read-along transcript already shows the text. */}
        {captionsUrl && (
          <track kind='captions' srcLang='en' label='English' src={captionsUrl} />
        )}
      </video>
    </section>
  );
}
