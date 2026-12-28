import React, { useState, useRef, useEffect } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import TopBalk from '../../Components/TopBalk';

export interface User {
    id: number;
    voornaam: string;
    achternaam: string;
    tussenvoegsels?: string | null;
    email: string;
    rol?: string;
}

interface DashboardLayoutProps {
    children: React.ReactNode;
}

interface NavItem {
    href: string;
    label: string;
}

/** Commercial side: organisatoren run their own evenementen. */
const ORGANISATOR_NAV: NavItem[] = [
    { href: '/dashboard/evenementen', label: 'Evenementen' },
    { href: '/dashboard/account', label: 'Account' },
];

/** Beheer side: admins manage the app itself. */
const BEHEER_NAV: NavItem[] = [
    { href: '/beheer/statistieken', label: 'Statistieken' },
    { href: '/beheer/gebruikers', label: 'Gebruikers' },
    { href: '/beheer/groepen', label: 'Groepen' },
    { href: '/beheer/evenementen', label: 'Evenementen' },
    { href: '/beheer/instellingen', label: 'Instellingen' },
];

/** /dashboard only matches itself, the others also match their sub pages. */
function isActief(pad: string, item: NavItem): boolean {
    return item.href === '/dashboard' ? pad === item.href : pad === item.href || pad.startsWith(`${item.href}/`);
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
    const { props, url } = usePage();
    const { auth } = props as unknown as { auth: { user: User } };
    const user = auth.user;
    // Same login for both sides; the rol decides which one you see.
    const isBeheer = user?.rol === 'admin';
    const nav = isBeheer ? BEHEER_NAV : ORGANISATOR_NAV;
    const startPagina = isBeheer ? '/beheer' : '/dashboard/evenementen';
    const pad = url.split('?')[0];

    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = () => {
        router.post('/logout');
    };

    const getInitials = () => {
        if (!user) return 'U';
        const first = user.voornaam ? user.voornaam.charAt(0).toUpperCase() : '';
        const last = user.achternaam ? user.achternaam.charAt(0).toUpperCase() : '';
        return `${first}${last}` || 'U';
    };

    const fullName = user
        ? [user.voornaam, user.tussenvoegsels, user.achternaam].filter(Boolean).join(' ')
        : 'Gebruiker';

    return (
        <div className="min-h-screen font-sans flex flex-col bg-ocean-bg text-ocean-tekst selection:bg-ocean-lijn">
            <TopBalk
                href={startPagina}
                links={
                    <>
                            {isBeheer && (
                                    <span className="-ml-4 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-ocean-accent/15 text-ocean-tekst border border-ocean-accent/60">
                                        Beheer
                                    </span>
                                )}
                            <nav className="hidden md:flex items-center gap-1">
                                {nav.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition-colors ${
                                            isActief(pad, item)
                                                    ? 'text-ocean-tekst underline decoration-ocean-accent decoration-[3px] underline-offset-8'
                                                    : 'text-ocean-zacht hover:text-ocean-tekst'
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </nav>
                    </>
                }
                rechts={
                    <>
                        <div className="hidden md:flex items-center gap-4">
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    onClick={() => setDropdownOpen(!dropdownOpen)}
                                    className="flex items-center gap-3 p-1.5 pl-3.5 rounded-full border transition-all focus:outline-none border-ocean-lijn bg-ocean-vlak hover:border-ocean-accent"
                                >
                                    <span className="text-xs font-semibold text-ocean-tekst">
                                        {fullName}
                                    </span>
                                    <div className="w-8 h-8 rounded-full border font-semibold text-xs flex items-center justify-center bg-ocean-bg border-ocean-lijn text-ocean-tekst">
                                        {getInitials()}
                                    </div>
                                    <svg
                                        className={`w-3.5 h-3.5 text-ocean-zacht transition-transform duration-200 mr-1 ${dropdownOpen ? 'rotate-180' : ''}`}
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2"
                                        viewBox="0 0 24 24"
                                    >
                                        <path d="M19 9l-7 7-7-7" />
                                    </svg>
                                </button>

                                {/* Dropdown Menu */}
                                {dropdownOpen && (
                                    <div className="absolute right-0 mt-2 w-64 bg-ocean-vlak rounded-2xl shadow-xl border border-ocean-lijn py-2 z-50 transform transition-all animate-in fade-in duration-150">
                                        <div className="px-4 py-3 border-b border-ocean-lijn">
                                            <p className="text-xs font-semibold text-ocean-zacht uppercase tracking-wider">Ingelogd als</p>
                                            <p className="text-sm font-bold text-ocean-tekst truncate mt-0.5">{fullName}</p>
                                            <p className="text-xs text-ocean-zacht truncate">{user?.email}</p>
                                        </div>

                                        <div className="pt-1">
                                            <button
                                                onClick={handleLogout}
                                                className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-rose-300 hover:bg-rose-300/20 transition-colors font-medium"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                                    <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                                </svg>
                                                Uitloggen
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Hamburger Button for Mobile */}
                        <div className="flex items-center md:hidden">
                            <button
                                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                                className="p-2 rounded-xl text-ocean-zacht hover:text-ocean-tekst hover:bg-ocean-lijn transition-colors"
                            >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                    {mobileMenuOpen ? (
                                        <path d="M6 18L18 6M6 6l12 12" />
                                    ) : (
                                        <path d="M4 6h16M4 12h16M4 18h16" />
                                    )}
                                </svg>
                            </button>
                        </div>
                    </>
                }
            >
                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div className="md:hidden border-t border-ocean-lijn bg-ocean-vlak px-4 pt-3 pb-4 space-y-3">
                        <div className="pt-1">
                            <div className="flex items-center gap-3 px-3 py-2">
                                <div className="w-9 h-9 rounded-full bg-ocean-bg border border-ocean-lijn text-ocean-tekst font-semibold text-xs flex items-center justify-center">
                                    {getInitials()}
                                </div>
                                <div className="truncate">
                                    <p className="text-sm font-bold text-ocean-tekst truncate">{fullName}</p>
                                    <p className="text-xs text-ocean-zacht truncate">{user?.email}</p>
                                </div>
                            </div>
                            <div className="mt-2 space-y-1">
                                {nav.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={`block px-3 py-2.5 rounded-xl text-sm font-semibold ${
                                            isActief(pad, item) ? 'bg-ocean-accent text-ocean-bg' : 'text-ocean-tekst hover:bg-ocean-lijn'
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </div>
                            <button
                                onClick={handleLogout}
                                className="w-full mt-2 text-left flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-300 hover:bg-rose-300/20"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                    <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                </svg>
                                Uitloggen
                            </button>
                        </div>
                    </div>
                )}
            </TopBalk>

            {/* Main Content Area - Full Width */}
            <main className="flex-1 w-full p-4 sm:p-6 lg:p-8">
                {children}
            </main>
        </div>
    );
}
