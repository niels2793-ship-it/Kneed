# Kneed

**3D ontwerpen, AI-hulp en printen in één Windows-programma.**

Kneed tekent zoals Shapr3D (klik een vlak, sleep, typ een maat), heeft een AI-assistent zoals in
Fusion, en slicet en print zoals Creality Print — zonder van programma te wisselen.

## Downloaden

Onder [Releases → nieuwste](https://github.com/niels2793-ship-it/Kneed/releases/tag/nieuwste)
staat de installer (`Kneed_…_x64-setup.exe`). Daarna werkt Kneed zichzelf bij: bij het
opstarten meldt hij een nieuwere versie en installeert die met één klik.

Kneed is gratis. Vind je het handig? [Steun Kneed op Ko-fi](https://ko-fi.com/kneed).

## Wat het kan

- **Ontwerpen**: schetsen, extruderen, duwen/trekken, afronden, afschuinen, uithollen,
  samenvoegen en uitsnijden, met een selectiebalk onderin en sneltoetsen.
- **AI-assistent**: maakt en wijzigt onderdelen in gewone taal, controleert of iets printbaar is,
  zet printinstellingen en slicet op verzoek.
- **Printen**: ingebouwde OrcaSlicer met 115 printers (standaard de Creality K2 met CFS),
  overhang in rood, op vlak leggen, kopieën, kosten, lagenvoorbeeld, meerdere kleuren, en direct
  versturen naar een Creality- of Klipper-printer met voortgang.
- **Bestanden**: STL, 3MF, STEP en IGES openen; STL, 3MF, STEP exporteren. Automatisch opslaan.

Meer: [handleiding](docs/HANDLEIDING.md) · [roadmap](docs/ROADMAP.md) ·
[testen met de K2](docs/THUIS-TESTEN.md).

## Bouwen

```bash
npm install
npm run dev          # in de browser, localhost:8080
npm run test
npx tauri build      # Windows-programma (op Windows; zie .github/workflows/windows.yml)
```

## Licentie en herkomst

Kneed is gebouwd op [Chili3D](https://github.com/xiangechen/chili3d) van xiangechen
(AGPL-3.0; de C++-kern LGPL-3.0) en gebruikt [OrcaSlicer](https://github.com/SoftFever/OrcaSlicer)
(AGPL-3.0) als slicer. Kneed valt onder dezelfde licentie: zie [LICENSE](LICENSE). De
oorspronkelijke Chili3D-README staat in [docs/CHILI3D-README.md](docs/CHILI3D-README.md).

Kneed wordt geleverd **zonder enige garantie**: je bent zelf verantwoordelijk voor wat je ermee
ontwerpt, print en naar je printer stuurt.
