// Which evenement the Evenementen tab shows big. Pure functions (type imports only), so they're easy to check.

import type { EvenementSamenvatting } from '@/lib/api/types';

/**
 * Big is possible while the evenement is open. A gesloten one stays big only while there is something to get back:
 * it terugstort munten and I still have some. After that (or without terugstorten) it is a small row.
 */
export function kanGroot(evenement: EvenementSamenvatting): boolean {
  return evenement.open || (evenement.munten_terugstorten && evenement.saldo > 0);
}

/**
 * The evenement I opened last that can still be big (`geopend`: ids, newest first). When none of those can (or I
 * never opened one): a running one, else the next one to start, else a gesloten one with munten to get back.
 */
export function kiesGroot(
  evenementen: EvenementSamenvatting[],
  geopend: number[],
  nu: number,
  tijd: (datum: string) => number,
): EvenementSamenvatting | null {
  for (const id of geopend) {
    const evenement = evenementen.find((e) => e.id === id);
    if (evenement && kanGroot(evenement)) return evenement;
  }

  const open = evenementen.filter((e) => e.open).sort((a, b) => tijd(a.start_datum) - tijd(b.start_datum));
  const loopt = open.filter((e) => tijd(e.start_datum) <= nu);

  return loopt[loopt.length - 1] ?? open[0] ?? evenementen.find(kanGroot) ?? null;
}
