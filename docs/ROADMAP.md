# Kneed — roadmap

Kneed: een Windows-programma dat aanvoelt als Shapr3D, met een AI-assistent (zoals in Fusion)
en een ingebouwde slicer (zoals Creality Print). Eén programma van idee tot G-code.

Basis: [Chili3D](https://github.com/xiangechen/chili3d) (AGPL-3.0), Open CASCADE + three.js.

## Status

| Fase | Inhoud | Status |
|---|---|---|
| 1a | Naam Kneed, Nederlands, tracking eruit, startscherm opgeschoond | ✅ klaar |
| 1b | Windows-programma met Tauri + automatische build op GitHub Actions (`.exe`-installer) | ⏳ bezig |
| 2 | Tab **Printen**: OrcaSlicer aansturen (STL/3MF → G-code), Creality-profielen, voorbeeld | ⬜ |
| 3 | Shapr3D-gevoel: rustige gereedschapsbalk, slimme selectie, maten typen, printbed in beeld | ⬜ |
| 4 | AI: Nederlandstalige assistent, printadvies (overhang, oriëntatie) | ⬜ |
| 5 | Afwerking: eigen logo, printer via wifi, installer, sneltoetsen | ⬜ |

## Werkafspraken

- Commit en push regelmatig naar `main`.
- Upstream bijhouden: remote `upstream` = xiangechen/chili3d.
- 41 tests in `packages/core/test` (command/multistep/stepSelect/transaction) falen ook upstream; niet door Kneed.
