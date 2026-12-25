import { client } from '@/lib/sanity.client';
import { POST_CAPTIONS_QUERY } from '@/lib/sanity.queries';
import { buildVtt } from '@/lib/captions';

export const revalidate = 60;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const post = await client.fetch(POST_CAPTIONS_QUERY, { slug });

  const body = buildVtt(post?.chunks ?? []);
  return new Response(body, {
    headers: {
      'content-type': 'text/vtt; charset=utf-8',
      'cache-control': 'public, max-age=60, s-maxage=60',
    },
  });
}
