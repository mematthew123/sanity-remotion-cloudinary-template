import type { NextConfig } from "next";

const nextConfig: NextConfig = {
    // Native/sandbox render libs must not be Turbopack-bundled into the function.
    serverExternalPackages: [
        '@vercel/sandbox',
        '@remotion/vercel',
        '@remotion/renderer',
        // Bundled React-Email hooks read a null dispatcher from a second React instance ('useMemo' crash).
        '@react-email/components',
        '@react-email/render',
        // Don't add @portabletext/react: externalizing it causes the same null-dispatcher crash on the post page.
    ],
    // video-core ships raw TS via its `exports` field.
    transpilePackages: ['@template/video-core'],
    outputFileTracingIncludes: {
        '/api/video/render': ['./.remotion-bundle/**/*'],
        '/opengraph-image': ['./assets/fonts/*.ttf'],
        '/twitter-image': ['./assets/fonts/*.ttf'],
        '/podcast-artwork.png': ['./assets/fonts/*.ttf'],
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'cdn.sanity.io',
            },
            {
                protocol: 'https',
                hostname: 'res.cloudinary.com',
            },
        ],
    },
};

export default nextConfig;
