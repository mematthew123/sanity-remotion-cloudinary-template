import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import type {NewsletterForSend} from '@/lib/sanity.queries';
import {Hero, emailStyles as styles, renderIntro} from './shared';

export interface NewsletterTemplateProps {
  newsletter: NewsletterForSend;
  siteUrl: string;
  // Undefined falls back to Resend Broadcasts' placeholder, which Resend substitutes per recipient.
  unsubscribeUrl?: string;
}

export function NewsletterTemplate({newsletter, siteUrl, unsubscribeUrl}: NewsletterTemplateProps) {
  const {subject, previewText, intro, video, post} = newsletter;
  const heroUrl = video?.gifUrl ?? video?.posterUrl ?? null;
  const heroAlt = video?.title ?? 'Video preview';
  const ctaHref = post?.slug ? `${siteUrl}/posts/${post.slug}` : null;

  return (
    <Html>
      <Head />
      {previewText ? <Preview>{previewText}</Preview> : null}
      <Body style={styles.body}>
        <Container style={styles.container}>
          {previewText ? <Text style={styles.preheader}>{previewText}</Text> : null}

          {intro && Array.isArray(intro) && intro.length > 0 ? (
            <Section>{renderIntro(intro)}</Section>
          ) : null}

          {heroUrl ? <Hero heroUrl={heroUrl} heroAlt={heroAlt} ctaHref={ctaHref} /> : null}

          <Heading as="h1" style={styles.heading}>
            {post?.title ?? video?.title ?? subject}
          </Heading>

          {post?.excerpt ? <Text style={styles.excerpt}>{post.excerpt}</Text> : null}

          {ctaHref ? (
            <Section style={{margin: '0 0 32px 0'}}>
              <Button href={ctaHref} style={styles.button}>
                Read on the site
              </Button>
            </Section>
          ) : null}

          <Hr style={styles.hr} />

          <Text style={styles.footer}>
            You&apos;re receiving this because you subscribed.{' '}
            <Link href={unsubscribeUrl ?? '{{{RESEND_UNSUBSCRIBE_URL}}}'} style={styles.footerLink}>
              Unsubscribe
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export default NewsletterTemplate;
