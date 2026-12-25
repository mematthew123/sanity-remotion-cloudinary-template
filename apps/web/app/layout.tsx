import type { Metadata } from 'next';
import Link from 'next/link';
import { draftMode } from 'next/headers';
import { JetBrains_Mono, Instrument_Serif, Inter } from 'next/font/google';
import { VisualEditing } from 'next-sanity/visual-editing';
import { SITE_URL } from '@/lib/siteUrl';
import { SanityLive } from '@/lib/sanity.live';
import NewsletterSignup from '@/components/NewsletterSignup';
import DisableDraftMode from '@/components/DisableDraftMode';
import NavLink from '@/components/NavLink';
import { isAskEnabled } from '@/lib/askConfig';
import './globals.css';

const jetbrainsMono = JetBrains_Mono({
    variable: '--font-jetbrains',
    subsets: ['latin'],
    weight: ['400', '700', '800'],
    display: 'swap',
});

const instrumentSerif = Instrument_Serif({
    variable: '--font-instrument',
    subsets: ['latin'],
    weight: ['400'],
    style: ['normal', 'italic'],
    display: 'swap',
});

const inter = Inter({
    variable: '--font-inter',
    subsets: ['latin'],
    display: 'swap',
});

export const metadata: Metadata = {
    metadataBase: new URL(SITE_URL),
    title: {
        default: 'Sanity + Remotion + Cloudinary Template',
        template: '%s | Template',
    },
    description:
        'Render videos from Sanity content with Remotion, publish to Next.js via Cloudinary.',
    alternates: {
        types: {
            'application/rss+xml': [{ url: '/feed.xml', title: 'Podcast feed' }],
        },
    },
};

export default async function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    const { isEnabled: isDraftMode } = await draftMode();
    return (
        <html
            lang='en'
            className={`${jetbrainsMono.variable} ${instrumentSerif.variable} ${inter.variable}`}
        >
            <body className='flex min-h-dvh flex-col antialiased'>
                <a
                    href='#main'
                    className='sr-only rounded-sm bg-background font-mono text-xs tracking-[0.15em] uppercase focus-visible:not-sr-only focus-visible:absolute focus-visible:top-2 focus-visible:left-2 focus-visible:z-10 focus-visible:inline-flex focus-visible:min-h-11 focus-visible:items-center focus-visible:px-4 focus-visible:outline-2 focus-visible:outline-accent'
                >
                    Skip to content
                </a>
                <header className='border-b border-foreground/10'>
                    <div className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-6 py-2'>
                        <Link
                            href='/'
                            className='inline-flex min-h-11 items-center rounded-sm font-serif text-xl tracking-tight transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent'
                        >
                            Template
                        </Link>
                        <nav
                            aria-label='Main'
                            className='-mx-3 flex font-mono text-xs tracking-[0.15em] text-foreground/70 uppercase sm:gap-2'
                        >
                            <NavLink href='/videos'>Videos</NavLink>
                            <NavLink href='/playground'>Playground</NavLink>
                            {isAskEnabled() && <NavLink href='/ask'>Ask</NavLink>}
                        </nav>
                    </div>
                </header>
                <main id='main' tabIndex={-1} className='flex-1 outline-none'>
                    {children}
                </main>
                <footer className='border-t border-foreground/10 px-6 py-16'>
                    <div className='mx-auto max-w-2xl text-center'>
                        <span className='font-mono text-[0.7rem] tracking-[0.25em] text-accent uppercase'>
                            Newsletter
                        </span>
                        <h2 className='mt-3 font-serif text-3xl tracking-tight sm:text-4xl'>
                            One render, in your inbox
                        </h2>
                        <p className='mt-3 mb-8 font-serif text-lg/relaxed text-muted italic'>
                            Subscribe and we&apos;ll send you a rendered video — the same
                            GIF-hero email this template produces, start to finish.
                        </p>
                        <NewsletterSignup />
                    </div>
                </footer>
                {/* Live Content API: streams updates and powers draft preview. */}
                <SanityLive />
                {isDraftMode && (
                    <>
                        <VisualEditing />
                        <DisableDraftMode />
                    </>
                )}
            </body>
        </html>
    );
}
