import React, { useState, useRef, useEffect } from 'react';
import { Link, router, usePage } from '@inertiajs/react';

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
    { href: '/dashboard', label: 'Overzicht' },
    { href: '/dashboard/evenementen', label: 'Mijn evenementen' },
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

export default function DashboardLayout({children }: DashboardLayoutProps) {
    const { props, url } = usePage();
    const { auth } = props as unknown as { auth: { user: User } };
    const user = auth.user;
    // Same login for both sides; the rol decides which one you see.
    const isBeheer = user?.rol === 'admin';
    const nav = isBeheer ? BEHEER_NAV : ORGANISATOR_NAV;
    const startPagina = isBeheer ? '/beheer' : '/dashboard';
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
        <div className="min-h-screen bg-zinc-950 font-sans text-zinc-100 flex flex-col selection:bg-purple-900 selection:text-white">
            {/* Top Navigation Bar - Full Width */}
            <nav className="bg-zinc-900/90 backdrop-blur-md border-b border-zinc-800/80 sticky top-0 z-40 w-full">
                <div className="w-full px-4 sm:px-6 lg:px-8">
                    <div className="flex justify-between h-16">

                        {/* Left Section: Brand Title (to your side's start page) and the navigation for your rol */}
                        <div className="flex items-center gap-6 min-w-0">
                            <div className="flex items-center gap-2 shrink-0">
                                <Link href={startPagina} className="font-bold text-lg tracking-tight text-white select-none hover:opacity-90 transition-opacity">
                                    Laga<span className="text-purple-400">Pay</span>
                                </Link>
                                {isBeheer && (
                                    <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-950 text-purple-200 border border-purple-800/60">
                                        Beheer
                                    </span>
                                )}
                            </div>
                            <div className="hidden md:flex items-center gap-1">
                                {nav.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`px-3 py-1.5 rounded-xl text-sm font-semibold transition-colors ${
                                            isActief(pad, item) ? 'bg-purple-700 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </div>
                        </div>

                        {/* Right Section: User Account Menu */}
                        <div className="hidden md:flex items-center gap-4">
                            <div className="relative" ref={dropdownRef}>
                                <button
                                    onClick={() => setDropdownOpen(!dropdownOpen)}
                                    className="flex items-center gap-3 p-1.5 pl-3.5 rounded-full border border-zinc-800 bg-zinc-900 hover:border-purple-800/60 hover:bg-zinc-800/50 transition-all focus:outline-none"
                                >
                                    <span className="text-xs font-semibold text-zinc-200">
                                        {fullName}
                                    </span>
                                    <div className="w-8 h-8 rounded-full bg-purple-950 border border-purple-800/60 text-purple-200 font-semibold text-xs flex items-center justify-center">
                                        {getInitials()}
                                    </div>
                                    <svg
                                        className={`w-3.5 h-3.5 text-zinc-400 transition-transform duration-200 mr-1 ${dropdownOpen ? 'rotate-180' : ''}`}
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
                                    <div className="absolute right-0 mt-2 w-64 bg-zinc-900 rounded-2xl shadow-xl border border-zinc-800 py-2 z-50 transform transition-all animate-in fade-in duration-150">
                                        <div className="px-4 py-3 border-b border-zinc-800">
                                            <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider">Ingelogd als</p>
                                            <p className="text-sm font-bold text-white truncate mt-0.5">{fullName}</p>
                                            <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
                                        </div>

                                        <div className="pt-1">
                                            <button
                                                onClick={handleLogout}
                                                className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-rose-400 hover:bg-rose-950/20 transition-colors font-medium"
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
                                className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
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

                    </div>
                </div>

                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div className="md:hidden border-t border-zinc-800 bg-zinc-900 px-4 pt-3 pb-4 space-y-3">
                        <div className="pt-1">
                            <div className="flex items-center gap-3 px-3 py-2">
                                <div className="w-9 h-9 rounded-full bg-purple-950 border border-purple-800/60 text-purple-200 font-semibold text-xs flex items-center justify-center">
                                    {getInitials()}
                                </div>
                                <div className="truncate">
                                    <p className="text-sm font-bold text-white truncate">{fullName}</p>
                                    <p className="text-xs text-zinc-400 truncate">{user?.email}</p>
                                </div>
                            </div>
                            <div className="mt-2 space-y-1">
                                {nav.map((item) => (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={`block px-3 py-2.5 rounded-xl text-sm font-semibold ${
                                            isActief(pad, item) ? 'bg-purple-700 text-white' : 'text-zinc-300 hover:bg-zinc-800'
                                        }`}
                                    >
                                        {item.label}
                                    </Link>
                                ))}
                            </div>
                            <button
                                onClick={handleLogout}
                                className="w-full mt-2 text-left flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-400 hover:bg-rose-950/20"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                                    <path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                </svg>
                                Uitloggen
                            </button>
                        </div>
                    </div>
                )}
            </nav>

            {/* Main Content Area - Full Width */}
            <main className="flex-1 w-full p-4 sm:p-6 lg:p-8">
                {children}
            </main>
        </div>
    );
}
