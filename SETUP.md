# LagaPay – ontwikkelomgeving opzetten

De backend (Laravel, MariaDB, Mailpit, phpMyAdmin) draait in Docker. De app (Expo) draait op je eigen machine.
Alle vaste commando's staan in de `Makefile`. Typ `make` voor een overzicht.

## Kort

```bash
make setup   # één keer
make start   # elke dag: containers + Expo, opent de site
make stop    # alles weer uit
```

Eerst moet je wel de benodigdheden hieronder installeren.

> **Docker moet draaien.** Start eerst Docker Desktop (Windows/macOS) en wacht tot er "Engine running" staat.
> Anders werken `make setup`, `make start` en de andere `make`-commando's niet.

---

## 1. Benodigdheden

### Windows

1. **WSL met Ubuntu**: open PowerShell als administrator en run `wsl --install`. Herstart daarna je pc.
   (Officiële handleiding: [WSL installeren (Microsoft)](https://learn.microsoft.com/nl-nl/windows/wsl/install))
2. **Docker Desktop**: installeer het en zet daarna in Docker Desktop
   *Settings → Resources → WSL integration → Ubuntu* aan. Zonder die integratie werkt `docker` niet in WSL.
   (Officiële handleidingen: [Docker Desktop op Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
   en [Docker Desktop met WSL 2](https://docs.docker.com/desktop/features/wsl/))
3. **make en git** in Ubuntu:
   ```bash
   sudo apt update && sudo apt install -y make git
   ```
4. **Node** in WSL (niet de Windows-versie), bijvoorbeeld via [nvm](https://github.com/nvm-sh/nvm):
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
   ```
   Open daarna een nieuwe Ubuntu-terminal en run:
   ```bash
   nvm install --lts
   ```

Werk vanaf nu **altijd in de Ubuntu-terminal** (WSL), niet in PowerShell.

### macOS

1. **Xcode Command Line Tools** (geeft je `git` en `make`): 
    ```bash
    xcode-select --install
   ```
2. **Download [Homebrew](https://brew.sh)**: het is nodig voor `make setup`
    ```bash
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   ```
3. **Docker Desktop**: [Docker Desktop op Mac](https://docs.docker.com/desktop/setup/install/mac-install/)
4. Download **Node**
    ```bash
   brew install node
   ```

### Linux

1. **Docker Engine + Docker Compose plugin** ([handleiding](https://docs.docker.com/engine/install/)).
   Voeg jezelf toe aan de docker-groep, zodat je niet steeds `sudo` nodig hebt:
   ```bash
   sudo usermod -aG docker $USER
   ```
   Log daarna uit en weer in. Zie ook [Docker na de installatie op Linux](https://docs.docker.com/engine/install/linux-postinstall/).
2. **make, git en Node** via je package manager, of Node via nvm.

---

## 2. Eerste keer

1. **Clone de repo.**
   > **Windows:** clone in het WSL-bestandssysteem, bijvoorbeeld in `~/LagaPay`, en **niet** onder `/mnt/c/...`.
   > Op de Windows-schijf zijn Docker en npm vele malen trager.

2. **Run de setup** vanuit de projectmap:
   ```bash
   make setup
   ```
   Dit doet:
   - controleren of Docker en Node er zijn, en **tmux** installeren als het ontbreekt (vraagt één keer je sudo-wachtwoord)
   - `backend/.env` aanmaken vanuit `backend/.env.example` (een bestaande `.env` blijft staan)
   - de containers bouwen en starten
   - `composer install` uitvoeren (in de container, dus PHP hoef je zelf niet te installeren)
   - een `APP_KEY` aanmaken als die nog leeg is
   - wachten tot de database klaar is
   - migreren, en bij een lege database ook testdata seeden
   - `npm install` uitvoeren voor de app

   Je kunt `make setup` gerust nog een keer runnen: je `.env`, `APP_KEY` en data blijven bewaard.

3. **Vul de geheimen in** `backend/.env` in, als je die nodig hebt.
   Bijvoorbeeld `GOOGLE_CLIENT_ID` en `GOOGLE_CLIENT_SECRET` voor inloggen met Google: vraag die aan iemand uit het team.
   Run daarna `make up`, zodat de containers de nieuwe waarden oppakken.

4. **Start alles:**
   ```bash
   make start
   ```

### Inloggen met testdata

Na het seeden bestaan deze accounts:

| E-mail | Wachtwoord | Rol |
|---|---|---|
| `admin@example.com` | `secret12json3` | admin: kan bij alle evenementen, ook in het organisator-dashboard |
| `organisator@example.com` | `wachtwoord` | organisator: heeft 2 eigen evenementen in het organisator-dashboard |
| `gebruiker1@example.com` | `wachtwoord` | gebruiker: app en website (tickets kopen, munten, groepen) |
| `gebruiker2@example.com` | `wachtwoord` | gebruiker: handig om te testen met z'n tweeën (munten of tickets delen, groepen) |

De overige geseede accounts hebben een willekeurig e-mailadres en het wachtwoord `password`.

---

## 3. Dagelijks gebruik

Zorg dat **Docker Desktop op de achtergrond draait** voordat je een `make`-commando gebruikt.
Tip: zet in Docker Desktop *Settings → General → Start Docker Desktop when you sign in* aan, dan hoef je er niet meer aan te denken.

| Commando | Wat het doet |
|---|---|
| `make start` | Containers starten, Expo op de achtergrond starten (in tmux) en de site openen |
| `make stop` | Expo en de containers stoppen |
| `make expo` | Expo bekijken (QR-code, `r` = herladen). Terug naar je terminal met **Ctrl+b**, dan **d** |
| `make up` | Alleen de containers starten (pakt ook `.env`-wijzigingen op) en de site openen |
| `make down` | Alleen de containers stoppen en verwijderen (je data blijft bewaard) |
| `make open` | De site (`APP_URL`) openen in je browser |
| `make migrate` | Nieuwe migraties uitvoeren |
| `make fresh` | Database **leegmaken** en opnieuw vullen met testdata |
| `make test` | De backend-tests draaien |
| `make test-parallel` | De tests met gelijktijdige betalingen draaien (eigen database `lagapay_test`) |
| `make front` | Expo starten in je huidige terminal |
| `make front-web` | Expo starten voor de web-versie |

### Adressen

| Wat | Adres |
|---|---|
| Website (tickets kopen) | http://localhost:1510 |
| Organisator-dashboard | http://organisator.localhost:1510 |
| API (voor de app) | http://api.localhost:1510 |
| phpMyAdmin | http://localhost:8001 |
| Mailpit (alle uitgaande mail) | http://localhost:8025 |

---

## 4. De app gebruiken

De app praat met de backend via `EXPO_PUBLIC_API_URL` in `frontend/.env`.

- **Web:** werkt meteen. `make start` opent de web-versie ook.
- **Android-emulator:** installeer Android Studio en maak een emulator aan.
  `localhost` wordt in de emulator automatisch omgezet naar `10.0.2.2` (zie `frontend/src/lib/api/client.ts`).
- **Echte telefoon:** installeer **Expo Go** en scan de QR-code uit `make expo`.
  Zet `EXPO_PUBLIC_API_URL` op het **LAN-IP van je computer**, bijvoorbeeld `http://192.168.1.20:1510`.
  `localhost` betekent op een telefoon de telefoon zelf. Je telefoon en computer moeten op hetzelfde wifi-netwerk zitten.

Herstart Expo na een wijziging in `frontend/.env`, met een geleegde cache: `npx expo start -c`.

---

## 5. Omgeving: local vs. production

`APP_ENV` in `backend/.env` bepaalt de omgeving:

| | `APP_ENV=local` | `APP_ENV=production` |
|---|---|---|
| Testbetalingen (opwaarderen / tickets zonder te betalen) | aan | uit |
| Dev-knoppen in de app ("Scan (dev)", "Scan polsband (dev)") | zichtbaar in dev-builds | verborgen |

Op de server **altijd**:
```bash
APP_ENV=production
APP_DEBUG=false
```
Run daarna `php artisan optimize`.

---

## 6. Problemen oplossen

| Probleem | Oplossing |
|---|---|
| `.env` aangepast, maar er verandert niets | Run `make up`. `docker compose restart` is **niet** genoeg, want de containers lezen `.env` alleen als ze worden aangemaakt. |
| `make: *** missing separator` | In de `Makefile` moeten commando's met een **tab** inspringen, niet met spaties. |
| `The command 'docker' could not be found in this WSL 2 distro` of `docker: command not found` | Docker Desktop draait waarschijnlijk niet. Start Docker Desktop, wacht op "Engine running" en open een nieuwe terminal. Werkt het dan nog niet? Zet in Docker Desktop *Settings → Resources → WSL integration → Ubuntu* aan en klik op *Apply & restart*. Controleer het met `docker version`. |
| `Cannot connect to the Docker daemon` | Docker is geïnstalleerd, maar de engine draait niet. Start Docker Desktop (Linux: `sudo systemctl start docker`). |
| "Database not reachable after 60s" | Bekijk de logs met `cd backend && docker compose logs db`. |
| Telefoon kan de API niet bereiken | Gebruik het LAN-IP van je computer in `frontend/.env`, niet `localhost`. |
| Dev-knoppen ontbreken in de app | De backend moet op `APP_ENV=local` staan. Run `make up` en herlaad de app (`r` in `make expo`). |
| `php artisan test` geeft `could not find driver` | Draai de tests in de container: `make test`. |
| Je hebt geen `make` | Elk target in de `Makefile` is gewoon een rij commando's: je kunt die ook zelf kopiëren en uitvoeren. |
