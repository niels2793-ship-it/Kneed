# Kneed — projectoverzicht

Kort overzicht voor wie (mens of AI) verder werkt aan Kneed. Details staan in
[ROADMAP.md](ROADMAP.md) (wat af is en hoe het werkt) en [HANDLEIDING.md](HANDLEIDING.md)
(hoe je het gebruikt).

## Wat Kneed is

Eén Windows-programma van idee tot print:

- **3D-ontwerpen** dat aanvoelt als Shapr3D (klik een vlak, sleep, typ een maat);
- een **AI-assistent** zoals in Autodesk Fusion, die in gewone taal onderdelen maakt en wijzigt,
  printbaarheid controleert, printinstellingen zet en slicet;
- een **ingebouwde slicer** zoals Creality Print (OrcaSlicer onder de motorkap), met lagenvoorbeeld
  en direct versturen naar de printer.

De eigenaar is Nederlandstalig; het programma en de documentatie zijn in het Nederlands.
Doelprinter: **Creality K2 (basisversie, niet Pro of Plus) met CFS**.

## Techniek in één alinea

Gebouwd op [Chili3D](https://github.com/xiangechen/chili3d) (AGPL-3.0): een TypeScript-monorepo met
Open CASCADE (C++ → WebAssembly) en three.js. Het Windows-programma is een Tauri-app (`src-tauri`,
Rust) die OrcaSlicer meelevert, de Creality-profielen bevat en met de printer praat
(Creality-websocket voor de K2, Moonraker voor Klipper). Pakketten: `core`, `app`, `ui`, `ai`,
`parametric`, `three`, `i18n`, `element`, `builder`, `wasm`.

## Vaste afspraken

- **De AI start nooit zelf een print.** Versturen naar de printer doet de gebruiker. Ook
  verwarmen of andere bediening van de printer komt er pas na een test op de echte K2.
- **Windows-builds alleen met de hand** starten (GitHub Actions, workflow "Windows-programma
  bouwen"), bij een mijlpaal. De repo is openbaar, dus bouwen kost geen minuten.
- **Bestandsformaat**: niet zomaar wijzigen. Een wijziging vraagt een hogere `documentVersion` in
  `package.json`, en daarna opent Kneed oudere bestanden niet meer. Overleg eerst met de eigenaar.
  Extra gegevens per onderdeel kunnen in `node.userData` (verandert het formaat niet).
- **Uiterlijk** (fase 3): wacht op de beoordeling van de eigenaar.
- **Privacy**: geen persoonlijke gegevens van de eigenaar in code, commits of externe diensten.
  Geen geheime sleutels in de repo; een ondertekensleutel voor automatische updates is bewust niet
  als GitHub-secret gezet.
- **Commits**: `<emoji> type(scope): Nederlandse omschrijving`, direct op `main`.
- **Testen**: `NODE_OPTIONS="--require ./scripts/promise-try.cjs" npx rstest` en
  `npx tsc --noEmit -p .` moeten schoon zijn; Rust: `cd src-tauri && cargo test --lib`.

## Geld en licentie

Kneed is gratis en open source (AGPL-3.0, verplicht omdat Chili3D en OrcaSlicer AGPL zijn).
Verkopen mag, maar de broncode moet dan beschikbaar zijn. Steunen kan via
[Ko-fi](https://ko-fi.com/kneed) (knop op het startscherm en op GitHub). Ideeën voor later: een
betaalde kant-en-klare installer, losse extra's (modellen, profielen), een AI-abonnement.
Logo's staan in `design/logo`.

## Wat nog openstaat

- Thuistest op de K2: versturen, CFS-kleuren, temperaturen, de nieuwe functies.
- Uiterlijk beoordelen (eigenaar).
- Printerverbinding uitbreiden: camera, foutmeldingen, resterend filament per CFS-vak,
  bestanden op de printer. Alleen na uitzoeken op de echte K2.
- AI-standaardmodel overzetten naar het nieuwste model, na een test met een echte sleutel.
- Eventueel: AI controleert automatisch vóór het slicen.
