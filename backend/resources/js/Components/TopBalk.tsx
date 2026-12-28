import React from 'react';
import { Link } from '@inertiajs/react';

/** The one button on the right of the bar for visitors (Inloggen, Voor organisatoren). */
export const balkKnop =
    'inline-flex h-[46px] items-center rounded-full border border-ocean-lijn bg-ocean-vlak px-5 text-xs font-semibold text-ocean-tekst transition-colors hover:border-ocean-accent';

interface TopBalkProps {
    /** Where the logo leads to. */
    href: string;
    /** Next to the logo: a badge and the navigation. */
    links?: React.ReactNode;
    /** On the right: the account menu or a button. */
    rechts?: React.ReactNode;
    /** Below the bar: the menu on a phone. */
    children?: React.ReactNode;
}

/** The top bar of every page with a bar: the website, the organisator dashboard and beheer. */
export default function TopBalk({ href, links, rechts, children }: TopBalkProps) {
    return (
        <header className="sticky top-0 z-40 w-full border-b border-ocean-lijn bg-ocean-bg">
            <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
                <div className="flex min-w-0 items-center gap-6">
                    <div className="flex shrink-0 items-center gap-2">
                        <Link href={href} className="font-bold text-lg tracking-tight text-ocean-tekst select-none hover:opacity-90 transition-opacity">
                            Laga<span className="text-ocean-accent">Pay</span>
                        </Link>
                    </div>
                    {links}
                </div>
                {rechts}
            </div>
            {children}
        </header>
    );
}
