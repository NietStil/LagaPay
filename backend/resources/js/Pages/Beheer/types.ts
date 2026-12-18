import type { Rol } from '../../Components/Beheer/BeheerOnderdelen';

export interface BeheerEvenement {
    id: number;
    naam: string;
    open: boolean;
    start_datum: string | null;
    eind_datum: string | null;
    code: string | null;
    deelnemers_count: number;
    groepen_count: number;
    transacties_count: number;
    opgewaardeerd: string | number | null;
    organisator: { id: number; voornaam: string; tussenvoegsels: string | null; achternaam: string; verwijderd_op: string | null } | null;
}

export interface BeheerGebruiker {
    id: number;
    voornaam: string;
    tussenvoegsels: string | null;
    achternaam: string;
    email: string;
    rol: Rol;
    created_at: string | null;
    verwijderd_op: string | null;
    geblokkeerd_op: string | null;
    evenementen_count?: number;
    groepen_count?: number;
    transacties_count?: number;
}
