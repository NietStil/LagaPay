import { useEffect, useState } from 'react';

import apiClient from '@/lib/api/client';

// Asked once per app start, and only in development builds: release builds never show the dev buttons.
let backendIsLocal: Promise<boolean> | null = null;

function vraagBackend(): Promise<boolean> {
  backendIsLocal ??= apiClient
    .get('/omgeving')
    .then((response) => response.data?.is_local === true)
    .catch(() => {
      backendIsLocal = null; // try again next time
      return false;
    });
  return backendIsLocal;
}

/**
 * True when the dev buttons ("Scan (dev)", "Scan polsband (dev)") may show: a development build (`__DEV__`)
 * talking to a backend with APP_ENV=local (`GET /omgeving`, backend `lagapay.is_local`). The backend refuses
 * those calls otherwise, so this only keeps a button that can't work out of sight.
 */
export function useDevModus(): boolean {
  const [aan, setAan] = useState(false);

  useEffect(() => {
    if (!__DEV__) return;
    let actief = true;
    void vraagBackend().then((isLocal) => {
      if (actief) setAan(isLocal);
    });
    return () => {
      actief = false;
    };
  }, []);

  return aan;
}
