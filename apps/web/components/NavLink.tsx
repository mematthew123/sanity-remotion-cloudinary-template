'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function NavLink({
    href,
    children,
}: {
    href: string;
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const isCurrent = pathname === href || pathname.startsWith(`${href}/`);

    return (
        <Link
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            className='inline-flex min-h-11 items-center rounded-sm px-3 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:text-foreground aria-[current=page]:underline aria-[current=page]:decoration-accent aria-[current=page]:underline-offset-8'
        >
            {children}
        </Link>
    );
}
