# Kneed — roadmap

Kneed: een Windows-programma dat aanvoelt als Shapr3D, met een AI-assistent (zoals in Fusion)
en een ingebouwde slicer (zoals Creality Print). Eén programma van idee tot G-code.

Basis: [Chili3D](https://github.com/xiangechen/chili3d) (AGPL-3.0), Open CASCADE + three.js.

Gebruik: zie [HANDLEIDING.md](HANDLEIDING.md).

## Status

| Fase | Inhoud | Status |
|---|---|---|
| 1a | Naam Kneed, Nederlands, tracking eruit, startscherm opgeschoond | ✅ klaar |
| 1b | Windows-programma met Tauri + automatische build op GitHub Actions (`.exe`-installer) | ✅ klaar |
| 2 | Tab **Printen**: OrcaSlicer aansturen (STL → G-code), Creality-profielen, lagenvoorbeeld (kleuren per soort: wand, vulling, support, … met legenda om soorten te verbergen), printcontrole (bed/overhang), printbed in beeld, op vlak leggen, filamentkosten, 3MF importeren en exporteren (meerdere onderdelen/kleuren), pauze op hoogte, wanden, vulpatroon, strijken, vaasmodus, ruwe buitenkant, naadpositie, ondersteuning alleen vanaf het bed, supportblokker en supportdwinger, vulling en wanden per onderdeel | ✅ klaar |
| 3 | Shapr3D-gevoel: rustige tab Ontwerpen, selectiebalk onderin, printbed in beeld, maten typen, camera op printformaat, afmetingen in de selectiebalk, slepen op ronde maten | 🟡 bezig (selectiebalk past zich aan: één onderdeel → vormen, meerdere → combineren; dubbelklik op een onderdeel start duwen/trekken; rechtermuisknop-menu in het werkvlak; doorklikken naar vlak of rand; SVG importeren als schets; maat typen + Enter rondt af; schets op een vlak snijdt of voegt automatisch; verplaatsen met pijlen en draairingen; R/C/A/L tekent direct op een vlak; sleuf; dubbelklik op een rand rondt af; Delete op een vlak; Ctrl+A/C/V, verbergen en isoleren; .cd dubbelklikken en Opslaan als in Windows; cirkel op 2/3 punten, schuine rechthoek, `A` = boog in het lijngereedschap, röntgenweergave, magneetgaten, F1 = alle sneltoetsen, inhoud in cm³ in de selectiebalk, rastersnap, Shapr3D-uiterlijk: licht werkvlak, blauwgrijze onderdelen, blauwe selectie, pil-tabs, kaartpanelen, zachte schaduw op het bed, rustige grijze iconen, weergavekubus met draaipijlen, eigen tooltips, selectiebalk die in een smal scherm alleen iconen toont, lege schets op bedformaat, donker thema bijgewerkt, oppervlakte/lengte van gekozen vlakken en randen in de selectiebalk, schetsmaten rechtop, randen van een geselecteerd onderdeel blijven zichtbaar, te grote afrondingen worden vooraf geweigerd in plaats van het programma te laten vastlopen, "Meer opties" verbergt zelden gebruikte instellingen, getypte maten zijn live te zien vóór Enter (Esc zet terug), lijn, rechthoek, cirkel, sleuf en veelhoek tonen hun maten langs de vorm tijdens het tekenen, één klik op een schetsgebied kiest dat gebied, zijpaneel inklapbaar (Ctrl+B), gat toont zijn diameter als cirkel, patroon begrensd op 1000 kopieën, selectiebalk kort met de rest onder "Meer", stippel-hulplijnen bij uitlijnen op bestaande schetspunten, schets starten met een klik waar dan ook op het bed, eigen lijniconen in één stijl voor de belangrijkste gereedschappen, gesloten vormen licht ingekleurd tijdens het schetsen, gat snapt naar het midden van het vlak, ook schetsgereedschap, werkvlak, omzetten, annotatie en boompaneel in de lijnstijl, blauwe ronde Gereed-knop in de bevestigbalk, miniaturen van recente projecten zoomen in op het model, maat van een rand (lengte, ⌀ of R) verschijnt als je erover beweegt, ⌀ van een gat of cilinder ook, melding "Ongedaan: …" bij Ctrl+Z en "Opnieuw: …" bij Ctrl+Y, leeg werkvlak toont de sneltoetsen om te beginnen, verplaats-gizmo met kwart-boogjes in plaats van drie volle ringen, Z = alles in beeld, V = recht op een vlak kijken, exporteren zonder keuze = hele ontwerp, F1-overzicht in groepen zonder dubbele regels, lege schets toont L/R/C/A en maten typen, twee losse randen of punten tonen hun kortste afstand, Eigenschappen toont maten, volume en PLA-gewicht, zijbalk smaller op een laptop en meer ruimte voor Eigenschappen, opdracht zoeken met / of Ctrl+F, niets gevonden = vraag aan de AI-assistent, rechtermuismenu in groepen, rustigere schetsmaten, een rechthoekig of rond vlak toont 40 × 30 mm of ⌀ 10 mm, F2 = naam wijzigen in de lijst, maatvak bij de pijl tijdens duwen/trekken en extruderen, rustiger belichting: lamp over de schouder, bovenvlak niet meer overbelicht, cirkel: diameter typen direct na het middelpunt werkt, maat leest Ø20 i.p.v. R10, miniaturen van recente projecten vullen de kaart, raakranden (afrondingen, naden) vaag getekend, ook bij selectie, doorsnede toont een gevuld snijvlak en is met een pijl te verslepen, startscherm zonder recente projecten biedt snelstartkaarten, lege AI-chat met klikbare voorbeeldvragen, kleurnamen in het Nederlands en een vrije kleurkiezer, lint vervaagt aan de kant waar nog knoppen achter zitten en scrollt met het muiswiel, raster dat meegaat met zoomen, raster op het schetsvlak, slankere pijlen, snappen op het midden van een vlak en van een lijn, ronde snappunten, maak-dialogen (opbergdoos, bout, scharnier) met de invulvakken in één rechte kolom, werkruimtes Ontwerpen | Printen in de titelbalk, werkbalk in vier groepen met de rest onder "Meer", Chili3D-tabbladen alleen in geavanceerde modus, printinstellingen vast rechts in Printen, eenvoudig printpaneel met Slicen vast onderin, lagenvoorbeeld in beeld in plaats van een los venster) |
| 4 | AI: Nederlandstalige assistent, printadvies (tool `check_printability`), instellingen en filament- en kwaliteitsprofiel lezen (`get_print_settings`: temperaturen, ventilator, max. doorvoer, laaghoogte), printinstellingen zetten (`set_print_settings`: materiaal, laaghoogte, vulling, support, brim, automatisch draaien), zelf slicen (`slice_model`) en het resultaat lezen (`get_last_slice`), scharnier maken (`make_hinge`), supportblokkers en -dwingers zetten (`set_support_role`), vulling en wanden per onderdeel (`set_print_settings` met `partIds`), printvoortgang, temperaturen en de filamenten in de CFS uitlezen (`get_print_progress`) | 🟡 basis klaar |
| 5 | Afwerking: eigen logo (✅), melding bij nieuwe versie (✅, werkt pas als de repo openbaar is; volledig automatisch bijwerken vraagt een ondertekensleutel als GitHub-secret), printer via wifi (✅ Creality-protocol voor de K2 + Klipper/Moonraker, printer zoeken op het netwerk, CFS-kleuren uitlezen; nog niet op een echte printer getest), installer (✅ basis), automatisch opslaan (✅ elke minuut), sneltoetsen (✅ K schets, E extruderen, Q duwen/trekken, B/Y/S/N blok/cilinder/bol/kegel, F afronden, Shift+C afschuinen, H uithollen, M verplaatsen, D meten, Ctrl+P printen, Ctrl+K AI, Ctrl+D dupliceren), schalen in procenten of tot een maat (✅), uitlijnen (✅), tekst op Ontwerpen, ook offline (✅), doosgenerator met deksel, ronde hoeken en vakken (✅, ook via AI `make_box`), bout en moer met schroefdraad (✅), schroefdraad in een gat of op een pen (✅), olifantsvoet-afschuining (✅), opdelen voor het printbed met paspennen (✅), print-in-place scharnier (✅), gatmaten voor inzetmoeren (✅) | 🟡 |

## Werkafspraken

- Commit en push regelmatig naar `main`.
- Upstream bijhouden: remote `upstream` = xiangechen/chili3d.
- Lokaal testen met Node 22: `NODE_OPTIONS="--require ./scripts/promise-try.cjs" npx rstest` (Node 22 kent `Promise.try` niet; zonder dit falen ruim 100 tests die in CI wel slagen).

## Printen — hoe het werkt

- `scripts/fetch-slicer.mjs` haalt de Creality-profielen uit OrcaSlicer (v2.5.4) en lost de
  `inherits`-ketens op naar `src-tauri/resources/profiles` (+ `catalog.json`). Met `--orca`
  pakt het ook OrcaSlicer zelf uit naar `src-tauri/resources/orca` (Windows-build).
- `src-tauri/src/slicer.rs`: Tauri-opdrachten `slicer_status`, `slicer_catalog`,
  `slicer_store_model` (STL als ruwe bytes), `slicer_slice`, `slicer_save_gcode`, `slicer_read_gcode`.
- `packages/ui/src/print/printCheck.ts`: controle vóór het slicen (past op het bed, overhang > 45°).
- `packages/ui/src/print/gcode.ts` + `gcodePreview.ts`: lagenvoorbeeld.
- `packages/ui/src/print/`: het paneel "Printen" (knop in het lint, groep Printen).
- `src-tauri/src/printer.rs`: `printer_status`/`printer_send` naar Moonraker (poort 7125), alleen G-code uit de eigen cache.
- Standaardprinter: **Creality K2 0.4 (met CFS)** — de printer van de eigenaar. Creality-protocol (`src-tauri/src/creality.rs`, nagebouwd naar OrcaSlicer 2.5.4 `CrealityPrint.cpp`): `GET /info` (model, K2 = F021), `POST /upload/<naam>` (zonder `path` bij CFS-modellen), websocket `:9999`: `boxsInfo` (vakken), `reqGcodeFile` (pad van de upload; K2 onder `/mnt/UDISK`), start met `colorMatch` + `multiColorPrint` (G-code-filament n → CFS-vak n, ids T1A, T1B, …) of `opGcodeFile` vanaf de spoelhouder.
- `fetch-slicer.mjs` corrigeert waarden buiten Orca's bereik (K2: `retraction_distances_when_cut` 30 → 18) en laat printers zonder bruikbare profielen weg; alle 115 overige slicen.
- Overhangen rood in het werkvlak: `overhangTriangles` (core) → event `kneed-overhang` → `OverhangOverlay` (three).
- Meerdere kleuren (CFS): elke kleur → vak (`colorSlots.ts`), onderdelen als één 3MF-object met delen (`threeMf.ts`, `Metadata/model_settings.config` met `extruder` per deel), Orca met hetzelfde filamentprofiel per vak en `--arrange 0`. Knop **Kleuren uit de CFS** (`printer_slots` → `boxsInfo`, `matchPrinterSlots`: dichtstbijzijnde kleur, lege vakken nooit). Nog te testen op de echte K2 (eigenaar thuis).
- Automatisch draaien: OrcaSlicer `--orient 1`.
- Lokaal testen op Linux: `KNEED_ORCA=/pad/naar/orca-slicer cargo test` in `src-tauri`.

## Later

- **Printerverbinding uitbreiden** (wens van de eigenaar, na de thuistest op de K2): meer informatie
  van en naar de printer. Ideeën: temperaturen van kop, bed en kamer live zien (✅ alleen aflezen, K2-veldnamen nog niet
  getest) en instellen, camerabeeld,
  CFS-vakken met resterend filament, foutmeldingen van de printer in Kneed, bestanden op de printer
  bekijken en opnieuw starten, printgeschiedenis, licht en ventilatoren, melding als een print klaar is (✅ zolang het printpaneel de print volgt).
- AI-standaardmodel naar `claude-opus-5-5` (goedkoper, nieuwer). Eerst testen met een echte sleutel:
  dat model controleert dat de geschiedenis alleen aangevuld wordt (preserved thinking), en Kneed
  kort de geschiedenis soms in (`trimMessages`, compaction bij een vol contextvenster).
