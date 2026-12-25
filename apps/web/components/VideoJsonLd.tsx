import type { PostVideo } from '@/lib/sanity.queries';

/** Seconds → ISO 8601 duration (e.g. 95 → "PT1M35S"), per schema.org. */
function isoDuration(seconds: number | null | undefined): string | undefined {
  if (!seconds || seconds <= 0) return undefined;
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `PT${m > 0 ? `${m}M` : ''}${s}S`;
}

interface Props {
  videos: PostVideo[];
  postTitle: string;
  description: string;
  fallbackThumbnail?: string | null;
  uploadDate?: string | null;
}

export default function VideoJsonLd({
  videos,
  postTitle,
  description,
  fallbackThumbnail,
  uploadDate,
}: Props) {
  const objects = videos
    .filter((v) => v.cloudinaryUrl)
    .map((v) => {
      const thumb = v.posterUrl ?? fallbackThumbnail ?? undefined;
      return {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: v.title ?? postTitle,
        description,
        ...(thumb ? { thumbnailUrl: [thumb] } : {}),
        uploadDate: v.renderedAt ?? uploadDate ?? undefined,
        duration: isoDuration(v.duration),
        contentUrl: v.cloudinaryUrl ?? undefined,
      };
    });

  if (objects.length === 0) return null;

  return (
    <>
      {objects.map((obj, i) => (
        <script
          key={i}
          type='application/ld+json'
          // Server-rendered static JSON — safe; no user-controlled HTML.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(obj) }}
        />
      ))}
    </>
  );
}
