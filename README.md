# LagaPay

**Geen muntjes meer kwijtraken, geen rij bij de muntenkassa. LagaPay zet je hele evenement in je broekzak.**

LagaPay is de betaalapp voor festivals, feesten en evenementen. Bezoekers kopen hun ticket, laden munten op en
betalen aan de bar met hun kaart, allemaal vanuit één app. Organisatoren regelen hun evenement in een overzichtelijk
dashboard, en elk toestel wordt in een paar tellen een kassa.

## Voor bezoekers

- **Meedoen in één scan.** Scan de QR-code of open de link van het evenement, en je bent binnen.
- **Tickets in je telefoon.** Koop ze in de app, of op de website als je de app (nog) niet hebt. Je ticket is een QR-code die bij de ingang wordt gescand.
- **Een ticket doorgeven?** Stuur een vriend een link en het ticket is van hem of haar.
- **Munten opwaarderen** wanneer je wilt, zonder rij en zonder losse muntjes.
- **Betalen met je kaart** aan de bar: kies of je betaalt uit je eigen saldo of uit de groepspot.
- **Samen een groepspot.** Leg met je vrienden in, en iedereen bestelt uit dezelfde pot. Je ziet precies wie hoeveel heeft bijgedragen.
- **Munten delen.** Vriend door zijn munten heen? Stuur er een paar via een link of laat hem een QR-code scannen.
- **Altijd overzicht.** Elke opwaardering, aankoop en overdracht staat in je transacties.

## Voor organisatoren

- **Eén dashboard** voor je evenementen, producten, prijzen, tickets en deelnemers.
- **Elk toestel een kassa.** Koppel een telefoon of tablet met een code, en de bar kan afrekenen.
- **Deel je evenement** met één link of QR-code. Bezoekers zonder app komen automatisch op de website om tickets te kopen.
- **Grip op je deelnemers**: blokkeer iemand of zet zijn kaarten uit als dat nodig is.

## Hoe het werkt

1. Scan de QR-code of open de link van het evenement.
2. Koop je ticket en laat het bij de ingang scannen.
3. Waardeer munten op en koppel je kaart.
4. Bestel aan de bar en betaal met je kaart. Klaar.

## Status

LagaPay is in ontwikkeling. Betalen via Mollie en contactloos betalen met NFC komen nog: tot die tijd worden
opwaarderingen en ticketaankopen in de ontwikkelomgeving als testbetaling geboekt.

## Aan de slag

Wil je meebouwen? In [SETUP.md](SETUP.md) staat hoe je de ontwikkelomgeving in een paar commando's opzet.

| Onderdeel | Techniek |
|---|---|
| App (`frontend/`) | Expo / React Native, voor iOS, Android en web |
| Backend en dashboard (`backend/`) | Laravel, Inertia + React, MariaDB |
| Ontwikkelomgeving | Docker, met een `Makefile` voor de dagelijkse commando's |
