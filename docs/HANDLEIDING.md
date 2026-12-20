# Kneed — korte handleiding

Van idee tot print in één programma: tekenen (werkruimte **Ontwerpen**), de AI-assistent laten
helpen, en slicen en versturen naar de printer (werkruimte **Printen**).

## Het scherm

Bovenin wissel je met **Ontwerpen | Printen** van werkruimte. In **Ontwerpen** zweeft het gereedschap
als een korte lijst links over het model (in een schets: tekenen links, koppelingen en maten rechts),
De lijst toont alleen waarmee je iets begint; wat je met een vlak, rand of onderdeel kunt doen
verschijnt onderin zodra je het aanklikt. Rechtsonder staat hoe groot één vakje van het raster is.
In de geavanceerde modus staat alles in vier groepen: **Schetsen**, **Vormen maken**, **Aanpassen** en **Combineren**. Alles wat minder
vaak nodig is (spiegelen, patronen, meten, importeren, ...) staat onder **Meer** (`⋯`). Kun je
een opdracht niet vinden, typ dan in **Zoek een opdracht…** rechtsboven (of druk op `/`).
**AI-assistent** rechtsboven opent de chat. In **Printen** verdwijnt de werkbalk en staan de
printinstellingen rechts naast het model.

**Geavanceerde modus** (onder **Meer**) laat ook de tabbladen van Chili3D zien waar Kneed op
gebouwd is (Basis, Parametrisch, Plug-ins); zet hem nog een keer aan om ze weer te verbergen.

## Tekenen

1. **Nieuw ontwerp** op het startscherm. Een leeg werkvlak (en een lege schets) laat onderin zien
   welke toets wat maakt.
2. Kies **Vormen → Blok** (of druk op `B`) en klik op het printbed. Typ de maten: lengte `Tab`
   breedte `Enter`, dan hoogte `Enter` (bijv. `40` `Tab` `30` `Enter` `20` `Enter`). Eén getal
   voor het grondvlak geeft een vierkant. Bij cilinder, kegel en bol typ je de diameter.
3. Het raster op het printbed gaat mee met het zoomen: van ver om de 10 en 100 mm, dichtbij om de
   millimeter. Begin je een schets op een vlak van een onderdeel, dan ligt het raster op dat vlak.
   Wijs je bij het tekenen of plaatsen een plat vlak aan, dan verschijnt een blauwe stip in het
   **midden van het vlak** waar je op kunt klikken (handig voor een gat precies in het midden).
4. Klik op het onderdeel: links verschijnen de **Eigenschappen** (zonder selectie zijn ze weg en heeft de lijst Onderdelen de hele zijbalk) en onderin de **selectiebalk** met de afmetingen, de inhoud (cm³, bij een dicht onderdeel) en wat je ermee kunt doen
   (duwen/trekken, afronden, afschuinen, uithollen, verplaatsen, ...). Kies je twee of meer
   onderdelen, dan biedt de balk samenvoegen, uitsnijden en doorsnede aan. Wat minder vaak nodig
   is (spiegelen, reeks, verbergen, verwijderen, ...) staat onder **Meer** (`⋯`) rechts in de balk.
   Kies je twee randen of punten, dan toont de balk hun kortste afstand (`↔ 30 mm`). Bij
   **Eigenschappen** links staat onder **Maten** ook het geschatte gewicht in PLA.
5. **Duwen/trekken** (`Q`): klik een vlak aan en sleep de pijl. De maat springt naar ronde
   waarden die passen bij hoe ver je ingezoomd bent; houd `Shift` vast om vrij te slepen. Naast de pijl
   rijdt een vakje mee met de maat; typ daar een ander getal in om het precies te maken.
   Of typ de maat en druk op `Enter`. Klaar? Klik naast het model (links of rechts): dat bevestigt, net als `Enter` of het vinkje. Klik je een **rand** aan, dan staat **Afronden** in de balk onderin: typ de straal
   en druk op `Enter`, of klik ook hier naast het model (dat werkt net zo bij **Afschuinen**). Bij **Uithollen** (`H`), **Verdikken** en **Vlak verschuiven**
   klik je de vlakken aan, typ je de dikte of afstand en druk je op `Enter`: klaar.
6. **Schets** (`K`): teken een vorm op een vlak en maak er met **Extruderen** (`E`) een
   onderdeel van: druk na het tekenen gewoon op `E`, typ de hoogte en `Enter` (de getekende vorm is al gekozen). Wil je een lijn of cirkel achteraf een andere maat geven? Dubbelklik erop en typ de maat. Of druk meteen op `R` (rechthoek), `C` (cirkel), `A` (boog) of `L` (lijn) en klik een vlak of
   een zijde van een onderdeel (is er al één vlak geselecteerd, dan start de schets daar meteen), of klik
   gewoon ergens op het bed: de schets opent daar en je tekent direct. Kom je bij het midden van een lijn (ook een rand van het model), dan springt het punt daarheen en blijft het in het midden. Buiten een schets (bijvoorbeeld bij een nieuw blok) verschijnen blauwe stippellijnen zodra je recht in lijn staat met een hoek of het midden van een ander onderdeel ("Uitgelijnd met …"); het punt springt daarop. Kom je met de muis recht boven, onder
   of naast een bestaand punt van de schets, dan springt het punt daarop en zie je een blauwe stippellijn
   naar dat punt (zo teken je makkelijk recht onder een hoek). Maten typen kan ook: `40` `Tab` `30` `Enter` maakt een rechthoek van 40 × 30 mm. Bij een cirkel typ je de diameter; onder **Cirkel** zitten ook **Cirkel op 2 punten** (klik de twee uiteinden van de diameter) en **Cirkel door 3 punten** (klik drie punten op de rand). Onder **Rechthoek** zitten ook **Rechthoek vanuit midden** (klik het midden, typ `40` `Tab` `30` voor 40 × 30 mm), **Rechthoek op 3 punten** (klik een schuine zijde en dan hoe breed) en **Sleuf**; onder **Boog** zitten **Boog door 3 punten** (klik begin, eind en een punt op de bocht) en **Raakboog** (klik het eind van een lijn of boog en dan waar de boog moet eindigen: hij sluit vloeiend aan). Bij **Sleuf**: klik twee middelpunten en typ de breedte. Tijdens het tekenen van lijnen maakt `A` het volgende stuk een vloeiende boog (daarna weer rechte lijnen). Klik je op een lege plek (in een schets of op het werkvlak, bijvoorbeeld de eerste hoek van een blok), dan springt het punt naar een rond getal (de stap past zich aan aan het inzoomen: 0,1 / 0,5 / 1 / 5 / 10 mm …); houd `Alt` ingedrukt om vrij te klikken. Het gereedschap blijft aan voor de volgende; `Esc` legt het weg. Typ tijdens het slepen een maat en druk op `Enter`: klaar. Een schets op een vlak
   van een onderdeel snijdt weg als je naar binnen duwt (bijv. `-5`) en groeit mee als je naar buiten trekt.
   **Omwentelen** (draaien rond een as, voor ronde vormen zoals een vaas of knop): klik de vorm, klik een rechte
   lijn als as, sleep dan de pijl of typ een hoek (bijv. `180`) en druk op `Enter`.
   **Doorsnedeweergave** (tab Ontwerpen, groep Meten): het model wordt in beeld doorgesneden zodat je
   wanden, gaten en holtes van binnen ziet. Kies de as, de positie en eventueel de andere kant (is er een plat vlak geselecteerd, dan snijdt hij evenwijdig aan dat vlak door het midden); ✓ houdt de
   doorsnede aan terwijl je verder tekent, nog een keer klikken zet hem uit. Je kunt de snede ook met de blauwe pijl door het model slepen (of op de pijl klikken en een getal typen). Het snijvlak wordt blauwgrijs gevuld, zodat je ziet waar materiaal zit. Er verandert niets aan het model.
   **Röntgen**: klik links boven in het werkvlak op de weergave (**Massief en draadmodel ▾**) en kies **Röntgen (doorzichtig)**: alle onderdelen worden doorzichtig, zodat je gaten en binnenkanten ziet.
   **Referentie-afbeelding** (groep Schets): zet een foto of tekening plat op het bed om over te trekken.
   Hij komt 100 mm breed in het midden; met **Schalen** (tot een maat) zet je een bekende lengte goed. De
   afbeelding wordt nooit geprint.
7. **Tekst** (onder **Vormen**): typ een woord en het wordt een massief onderdeel,
   bijvoorbeeld voor een naamplaatje. Zet het op een ander onderdeel en kies **Samenvoegen**
   (uitsteken) of **Uitsnijden** (graveren). Het standaardlettertype wordt de eerste keer via internet
   opgehaald; een lettertype van je eigen computer werkt ook zonder internet.
8. **Gat**: klik op een vlak (die klik is meteen het eerste gat; een al geselecteerd vlak wordt direct
   gebruikt), zet eventueel meer gaten, `Enter`, en kies daarna bij het gat een **standaardmaat**. Naast de
   gewone schroefmaten (M3–M20) staan er maten voor 3D-prints: `heat insert` (gat voor een
   messing inzetmoer) en `self-tap` (de schroef draait direct in het plastic), M2 tot M6, en `magnet`
   (een uitsparing met vlakke bodem voor een ronde magneet, bijv. 6×3 mm; 0,2 mm ruimer zodat hij erin klemt).
9. **Opbergdoos** (startscherm, of onder **Vormen**): typ lengte, breedte, hoogte, wanddikte
   ronde hoeken (0 = scherp) en het aantal vakken (sorteerbak); Kneed maakt een
   open doos en (als je dat aanvinkt) een deksel ernaast, ondersteboven, met een rand die met
   0,2 mm speling in de doos past. Beide zijn gewone onderdelen die je daarna nog kunt aanpassen.
   De AI-assistent kan het ook: "maak een doosje van 80 × 50 × 30 mm met 4 vakken".
10. **Bout** (onder **Vormen**): kies een draadmaat (M2–M30), de spoed en de lengte; Kneed maakt een
   zeskantbout met echte schroefdraad en/of de moer ernaast (0,2 mm speling). Vink **Linkse draad** aan voor linksom. Print de bout op
   zijn kop. Het maken duurt een paar seconden. De AI-assistent kan het ook ("maak een M8-bout van 30 mm").
11. **Schroefdraad** (Kenmerken): klik op de binnenkant van een gat of de zijkant van een pen.
    Kneed herkent zelf de maat: een gat of pen van 8 mm wordt M8, een gat van 6,8 mm (boormaat) ook.
    Kies de **spoed** (grof, fijn of een eigen waarde), de **speling** en eventueel **Linkse draad**.
    Kneed onthoudt de spoed die je per maat gebruikt, in het project en daarbuiten: de volgende M8
    staat meteen goed.
12. **Olifantsvoet** (Kenmerken, onder Spiegelen): kies onderdelen; Kneed schuint de rand die op het bed
    ligt een klein stukje af (standaard 0,5 mm), zodat de eerste laag niet breder uitloopt dan je ontwerp.
13. **Opdelen voor bed** (Kenmerken): een onderdeel dat te lang is voor de printer wordt over de
    langste kant in gelijke stukken gesneden (standaard hoogstens 250 mm), met 10 mm ruimte ertussen.
    **Paspennen**: *Vaste pennen* (standaard) print de pennen aan het ene stuk vast en maakt gaatjes in
    het andere: de stukken klikken in elkaar, zonder lijm. *Losse pennen* geeft gaatjes in beide
    snijvlakken (4,4 mm, 6 mm diep) en losse pennen om mee te printen en vast te lijmen.
    Met **Elk stuk op een eigen printplaat** print je een lang onderdeel in beurten.
14. **Tekst op vlak** (bij Gat en Schroefdraad, of rechtermuisknop): klik een plat vlak, typ de tekst
    en kies **Erin gegraveerd** of **Erop, uitstekend**. De tekst komt recht en in het midden van het
    vlak; de letterhoogte past zich aan het vlak aan (aan te passen), diepte standaard 0,6 mm.
15. **Passing** (rechtermuisknop, of onder **Meer**): klik eerst het onderdeel dat moet passen (bijv. een
    pen), dan het onderdeel waar het in moet. Kies **Klemmend** (0,1 mm), **Schuivend** (0,2 mm) of
    **Los** (0,3 mm): Kneed snijdt de vorm met die speling rondom eruit. Pas de speling aan wat jouw
    printer nodig heeft (zie Tolerantietest hieronder); Kneed onthoudt het.
16. **Kalibratieprint** (onder **Meer**): kleine testprints om printer en filament af te stellen.
    *Temperatuurtoren*: blokjes met elk een temperatuur erop; bij het slicen zet Kneed zelf per blok de
    temperatuur (kies het materiaal, bijv. PLA 230 → 190 °C). Kies daarna de temperatuur van het mooiste blok.
    *Tolerantietest*: een plaatje met gaten van 10,1 tot 10,5 mm en een pen van 10 mm: het gat waar de pen
    net in past is jouw speling voor **Passing**. *Overhangtest*: vinnen van 30° tot 70°.
17. **Mijn onderdelen** (onder **Meer**): je eigen bibliotheek. Kies een onderdeel en **Naar bibliotheek**
    (rechtermuisknop) om het te bewaren; in **Mijn onderdelen** voeg je het in elk project weer in
    (dubbelklik, of **Invoegen**). De bibliotheek staat op deze computer.
18. **Scharnier** (onder **Vormen**): een scharnier dat in één keer geprint wordt, plat op
    het bed, met pen en 0,4 mm speling. Kies breedte, bladlengte, dikte en het aantal ogen. De
    AI-assistent kan het ook ("maak een scharnier van 60 mm breed").
19. **Rechtermuisknop** in het werkvlak: op een onderdeel krijg je alles wat je ermee kunt doen
    (ook Olifantsvoet en Opdelen voor bed); op een lege plek wat je kunt maken (schets, blok, doos, bout, ...).
20. **Direct kiezen** (zoals Shapr3D): klik meteen op een vlak of een rand; dubbelklik kiest het hele
    onderdeel (in **Printen** kiest één klik het onderdeel). De balk onderin toont dan Duwen/trekken, Gat, Schroefdraad (vlak) of
    Afronden en Afschuinen (rand). Shift+klik voegt toe; klik ernaast om terug te gaan.
    Beweeg over een rand en je ziet meteen zijn maat: lengte, ⌀ bij een cirkel of R bij een boog;
    over de wand van een gat of cilinder zie je de ⌀.
    Met een vlak gekozen haalt `Delete` dat vlak weg en dicht het onderdeel eromheen (bijv. de bodem
    van een kuil: die wordt een doorgaand gat). Twee evenwijdige vlakken gekozen: de balk toont de afstand.

21. **Weergavekubus** (rechtsboven): klik op **Boven**, **Voor**, **Rechts**, ... om recht op die kant te
    kijken; sleep over de kubus om het beeld te draaien. Kijk je recht op een kant, dan draaien de
    pijltjes rond de kubus naar de kant ernaast. Kneed opent van voor-rechts (de voorkant van het
    bed is de kant van de printerdeur). Houd de muis even op een knop voor de naam en de sneltoets.

Tijdens het tekenen staat naast de muis kort wat de volgende klik doet (bijv. "Klik de andere hoek").
**Meten** (groep Meten): klik twee punten; je ziet de afstand en hoeveel dat in X, Y en Z is
(bijv. `50 mm · X 30 · Y 40`). Klik op 📌 bij de maat om hem te laten staan: hij komt als blauwe maat
in de map Annotaties en blijft ook na het sluiten van de meting zichtbaar.

Bij een schets kleuren de lijnen: blauw kan nog bewegen, zwart ligt vast. Onderin staat hoeveel er
nog vrij is, of "✓ De schets ligt helemaal vast".

Bij een nieuw document geeft een **rondleiding** (linksonder, 4 stappen) je de eerste handgrepen:
een blok maken, het hoger maken, en naar Printen. Hij gaat vanzelf verder als je een stap gedaan
hebt; **Overslaan** zet hem voorgoed weg.

Kneed slaat een gewijzigd ontwerp elke minuut automatisch op (`Ctrl+S` slaat meteen op).

### Sneltoetsen

| Toets | Doet |
|---|---|
| `F1` of `?` | Overzicht van alle sneltoetsen |
| `/` of `Ctrl+F` | Opdracht zoeken: typ een paar letters ("afr") en kies met de pijltjes en Enter; ook het vergrootglas bovenin. Vindt het niets, dan zet Enter je tekst als vraag klaar in de AI-assistent |
| `K` | Nieuwe schets |
| `L` / `R` / `C` / `A` | Lijn / rechthoek / cirkel / boog tekenen (ook buiten een schets) |
| In een schets: `F` / `Shift+C` / `O` / `T` | Hoek afronden / afschuinen / verschuiven (offset) / inkorten |
| `E` | Extruderen |
| `Q` | Duwen/trekken |
| `B` / `Y` / `S` / `N` | Blok / cilinder / bol / kegel |
| `F` | Afronden |
| `Shift+C` | Afschuinen |
| `H` | Uithollen |
| `M` | Verplaatsen: sleep een pijl om te schuiven of een boogje tussen twee pijlen om te draaien, of typ een maat. Bij het slepen klikt het onderdeel vast tegen andere onderdelen (zijkant tegen zijkant, bovenop) |
| `Shift+A` | Reeks: sleep een pijl en er komen kopieën op gelijke afstand (eerst als voorbeeld); typ het aantal. Cirkel, rooster of langs een lijn staat onder **Meer** |
| `Shift+M` | Verplaatsen van punt naar punt |
| `D` | Lengte meten |
| `Z` | Alles (of wat gekozen is) in beeld |
| `V` | Recht op het gekozen vlak kijken |
| `F2` | Naam van het gekozen onderdeel wijzigen (in de lijst Onderdelen) |
| `Delete` | Verwijderen |
| `Ctrl+Z` / `Ctrl+Y` | Ongedaan maken / opnieuw (een melding zegt wat er teruggedraaid is, bijv. "Ongedaan: Afronden") |
| `Ctrl+S` | Opslaan |
| `Ctrl+P` | Wisselen tussen Ontwerpen en Printen |
| `Ctrl+K` | AI-assistent |
| `Ctrl+D` | Dupliceren (kopie ernaast; volgt wijzigingen van het origineel) |
| `Ctrl+A` | Alles selecteren |
| `Shift+H` / `Alt+H` | Selectie verbergen / alles weer tonen |
| `I` | Isoleren: alleen de selectie tonen (`Alt+H` toont de rest weer) |
| `Ctrl+C` / `Ctrl+V` | Kopiëren en plakken (elke keer een stap verder ernaast) |
| `Spatie` / `Enter` | Laatste opdracht nog eens |

## AI-assistent

Open met **AI-assistent** (`Ctrl+K`). De eerste keer: **Instellingen** → kies de aanbieder
(bijvoorbeeld Anthropic) en vul je API-sleutel in. Windows bewaart die veilig, dus dat hoeft
maar één keer. Een Anthropic-sleutel maak je op console.anthropic.com (account aanmaken,
tegoed toevoegen, **API Keys** → **Create Key**); je betaalt per gebruik. Vraag daarna in gewone
taal, bijvoorbeeld:

- "Maak een doosje van 60 × 40 × 30 mm met wanden van 2 mm."
- "Kan dit zo geprint worden?" — de assistent meet de maat, of het op het bed past en hoeveel
  overhang er is.
- "Print het in PETG met 20 % vulling en support." — de assistent zet de instellingen in het
  Printen-paneel klaar. Ook "print het fijner" of "sneller": hij kiest dan een laaghoogte en het
  paneel de kwaliteit die daar het dichtst bij zit.
- "Bekijk mijn model en het filament en stel het printen goed in." — de assistent bekijkt het model,
  leest de instellingen en het filamentprofiel (temperaturen, ventilator, maximale doorvoer) en
  past de instellingen daarop aan.
- "Slice het en zeg hoe lang het duurt." — de assistent slicet met de instellingen van het
  Printen-paneel en noemt printtijd en filament. Versturen naar de printer doe je zelf.
- "Hoe ver is mijn print?" — de assistent vraagt de printer om status, procent en resttijd, en
  welk filament in welk CFS-vak zit.
- "Maak een naambordje met een hartje erop." — de assistent kan vrije vormen als SVG-pad schetsen
  en optrekken.

Met de knop met het plaatje (naast het tekstvak, "Stuur het beeld van het model mee") stuurt je
vraag een afbeelding mee van wat je nu in beeld ziet, zodat de assistent kan meekijken.

## Printen

1. Kies bovenin **Printen** (of `Ctrl+P`). Standaard staat de **Creality K2** ingesteld; kies anders je printer,
   de kwaliteit en het filament. Bij **Aantal kopieën** (onder **Basis**) verdeelt de slicer meerdere stuks over
   het bed.
2. **Op vlak leggen** (onder **Meer** en op de selectiebalk): klik een plat vlak aan en
   het onderdeel draait zo dat dat vlak plat op het bed ligt.
   **Op het bed zetten** zet zwevende of te diepe onderdelen precies op het bed (z = 0).
   Deze twee, **Schikken op bed** en **Kwartslag draaien** (draait het gekozen onderdeel 90° om zijn
   midden) staan ook als knoppen bovenaan het Printen-paneel. In **Printen** kun je een onderdeel ook
   gewoon met de muis over het bed slepen; het klikt vast tegen andere onderdelen en `Esc` breekt af. Zweeft er bij
   het slicen een onderdeel boven het bed (het staat nergens op), dan waarschuwt het paneel met een
   knop om het op het bed te zetten.
   **Schalen** maakt een onderdeel groter of kleiner in procenten (bijv. 50 of 200) of tot een
   maat in mm (typ bijv. de breedte; de rest schaalt mee). Klik ook op de maat in de
   selectiebalk. Het onderdeel blijft op het bed staan.
   **Uitlijnen** (selectiebalk, bij twee of meer onderdelen) zet de andere onderdelen links,
   rechts, in het midden, voor, achter, onder of boven gelijk met het eerst gekozen onderdeel.
3. Rood in beeld = overhang die support nodig heeft. Het paneel biedt aan om support aan te
   zetten of het onderdeel automatisch te laten draaien. Paars in beeld = wanden dunner dan 0,8 mm:
   die print de K2 slecht of niet; het paneel zegt hoe dun de dunste is.
4. **Slicen** (de grote knop onderin het paneel). Je ziet de printtijd, het filament, de kosten (prijs per kg instelbaar onder **Basis**) en
   meteen in beeld, op de plek van het model, laag voor laag het
   resultaat als echte slierten plastic (met licht en schaduw), in kleuren per soort zoals in andere slicers: buitenwand oranje, binnenwand geel, vulling
   rood, dichte vulling en bruggen paars, bovenvlak roze, support groen, rand en brim turquoise. Vink
   in de legenda linksboven (met per soort het aandeel in de printtijd en het aantal gram) een soort uit om hem te verbergen (bijvoorbeeld de vulling, om de support
   te zien). De bovenste schuif kiest de laag, de onderste speelt de bewegingen binnen die laag af;
   een grijs spuitmondje laat zien waar de printkop dan is. **Terug naar het model** (rechtsboven) laat het
   model weer zien; **Lagenvoorbeeld** onderin brengt de lagen terug. **G-code opslaan** bewaart het bestand.
   **✦ Vraag de AI om printadvies** (onder het resultaat) zet een vraag klaar in de AI-assistent: die
   bekijkt printtijd, filament en instellingen en zegt wat beter kan.
   **Supportblokker en supportdwinger** (rechtermuisknop op een onderdeel): teken een blok over de
   plek waar géén support mag komen en kies **Supportblokker** (het wordt doorzichtig rood), of waar
   juist wél support moet komen: **Supportdwinger** (doorzichtig groen); dat werkt ook als
   **Support** uit staat, dan komt er alleen support binnen de dwinger. Zo'n onderdeel wordt zelf
   niet geprint; de slicer gebruikt het alleen als aanwijzing. Nog een keer kiezen maakt het weer
   een gewoon onderdeel. De AI-assistent kan het ook ("maak van dit blok een supportblokker").
   **Printinstellingen onderdeel** (rechtermuisknop op een onderdeel): geef één onderdeel een eigen
   vulling of aantal wanden, bijvoorbeeld een stevig deksel op een lichte bak. Een leeg vak volgt het
   Printen-paneel. Na het slicen staat onder het resultaat welke onderdelen eigen instellingen hadden.
   De AI kan het ook ("geef het deksel 80 % vulling").
   De pagina **Printen** is de slicer: rechts staan de blokken **Plaat**, **Printer**, **Filament** en
   **Printinstellingen**. Onder Printinstellingen staan dezelfde instellingen als in OrcaSlicer en
   Creality Print (ruim 300), onder de tabbladen Basis, Kwaliteit, Sterkte, Snelheid, Ondersteuning,
   Multimateriaal, Overig, Filament en Printer (terugtrekken, Z-hop, machinegrenzen). **Basis** heeft de keuzes die je het vaakst nodig hebt. In de
   andere tabbladen toont elk vak grijs de waarde van het gekozen profiel; wat je intypt geldt daar
   bovenop en wordt blauw. Met ↺ zet je één instelling terug, met **Alles terugzetten** allemaal.
   In het **Lagenvoorbeeld** kies je linksboven wat de kleuren tonen: soort lijn, snelheid,
   volumestroom, laaghoogte of filament (CFS-vak).
   Onder **Onderdelen** staat wat er op de plaat ligt: vink een onderdeel uit om het niet mee te
   printen, en geef het zo nodig een eigen vulling of aantal wanden. Achter **⋯** staan ook eigen
   lagen boven en onder, ondersteuning en brim.
   Klik je een onderdeel aan, dan staat eronder waar het midden ervan ligt (X en Y): typ een
   getal om het te verplaatsen, of een hoek om het te draaien. **Schalen** en **Spiegelen**
   staan er direct naast.
   Onder **Eigen profielen** bewaar je alles wat nu is ingesteld onder een naam (**Opslaan als…**)
   en haal je het later met één keuze terug.
   Bovenin zoek je op naam. Pas je daarna onder Basis iets aan (bijv. Brim), dan geldt dat weer.
   Onder **Basis** staat verder:
   **Aantal kopieën**, **Automatisch draaien voor minste ondersteuning**, **Overhangen rood tonen** en
   de **filamentprijs**, en verder:
   **Wanden**: meer wanden (bijv. 4) maken een onderdeel sterker; leeg = zoals de gekozen kwaliteit.
   **Boomondersteuning**: support als takken van een boom: minder materiaal en makkelijker te verwijderen (met Ondersteuning aan).
   **Strijken**: de printkop gaat nog een keer plat over de bovenkant, die wordt dan glad (duurt langer).
   **Vaasmodus**: één wand die in een spiraal omhoog loopt, zonder bovenkant en vulling (voor vazen en potjes; één onderdeel tegelijk).
   **Ruwe buitenkant**: een korrelige buitenwand die de laagjes verbergt.
   **Naad**: waar elke laag begint en eindigt; *Achterkant* verstopt het naadje aan de achterkant. **Ondersteuning alleen vanaf het bed**: geen steunen bovenop je onderdeel zelf.
   **Vulpatroon**: Gyroïde is sterk in elke richting, Bliksem print snel maar draagt alleen de bovenkant.
   **Pauze op hoogte (mm)**: vul bijv. `5` in (meer hoogtes: `5; 12,4`) en de printer stopt nadat de
   laag op die hoogte klaar is, zodat je een magneet of moer in een uitsparing kunt leggen. Hervat de print
   op het scherm van de printer. In het **Lagenvoorbeeld** staat bij die laag "⏸ pauze na deze laag".
5. **Meerdere kleuren (CFS)**: geef onderdelen een eigen kleur (knop **Kleur** op de selectiebalk; het regenboogrondje kiest elke andere kleur),
   vink de optie aan en kies per kleur het CFS-vak. Of klik **Kleuren uit de CFS**: Kneed vraagt de printer
   welk filament in elk vak zit en kiest per kleur het vak dat er het meest op lijkt.
6. **Printer in het netwerk**: klik **Printer zoeken** (of vul het IP-adres in), **Verbinding testen**, en
   daarna **Versturen en printen**. Daarna zie je hoe ver de print is en hoe lang hij nog duurt en de temperatuur van
   nozzle, bed en kamer (alleen aflezen; op de K2 nog niet getest), met knoppen
   **Pauzeren**, **Hervatten** en **Stoppen** (Stoppen vraagt een tweede klik). Met **Camera bekijken** zie je het beeld van de
   K2-camera in Kneed (nog niet op een echte K2 getest). Zie [THUIS-TESTEN.md](THUIS-TESTEN.md) voor de K2.

7. **Filament in de printer**: in het Printen-paneel staat onder de printer per CFS-vak wat erin zit en hoeveel
   er nog op de rol zit (in gram). Bij RFID-rollen van Creality leest Kneed het van de printer; voor
   elk ander merk houdt Kneed het zelf bij: na elke verstuurde print gaat het gebruikte filament eraf
   (een gestopte print wordt teruggeboekt). **Wijzigen** bij een vak: zet merk, materiaal, kleur en
   gewicht van de rol; Kneed past ook het vak in de CFS van de K2 aan (alleen als hij niet print).
   Wissel je een rol die nog niet op is (andere kleur of ander materiaal), dan bewaart Kneed de oude
   rol met wat er nog op zit in de lijst **Rollen op de plank**; zet je hem later terug, dan weet Kneed weer
   hoeveel erop zit. Is er te weinig voor de print, dan waarschuwt Kneed vóór het versturen.
8. **Klaar-melding en printgeschiedenis**: een verstuurde print wordt op de achtergrond gevolgd; is hij
   klaar (of gestopt), dan krijg je een Windows-melding. Onder **Printgeschiedenis** staan je prints met
   tijd, gram en vakken; **Zelfde instellingen** zet de instellingen van die print terug.
9. **Printplaten**: zet onderdelen op verschillende platen (bovenaan het Printen-paneel: kies of maak een
   plaat en klik **Gekozen onderdelen naar deze plaat**). Je ziet en slicet alleen de gekozen plaat;
   zo print je een groot project in beurten.

**Schikken op bed** (onder **Meer**, of in de selectiebalk bij meerdere onderdelen) zet alle
onderdelen (of de geselecteerde) netjes naast elkaar op het printbed, 5 mm uit elkaar.

## Importeren en exporteren

**Importeren** opent `.stl`, `.step`, `.iges` en `.3mf` (bijvoorbeeld van Printables of
MakerWorld); een 3MF met meerdere onderdelen komt binnen als losse onderdelen. Dubbelklikken
op een `.stl`, `.3mf`, `.step` of een Kneed-ontwerp (`.cd`) in Verkenner opent het ook in Kneed
(na installatie).

Een **`.svg`** (logo, tekst als paden, naambordje) komt binnen als schets op het bed, in de
maat die de SVG opgeeft. Duw/trek de vlakken daarna omhoog tot een vorm.

**Exporteren** → kies `.3mf` om het model in een andere slicer te openen (Creality Print,
OrcaSlicer, Bambu Studio). Elk onderdeel blijft apart, met het CFS-vak van zijn kleur.
`.stl` en `.step` kunnen ook. Kies je niets en klik je ✓, dan gaat het hele ontwerp mee
(genoemd naar het document). In de Windows-versie kies je zelf map en naam in het
vertrouwde **Opslaan als**-venster; **Opslaan als bestand** bewaart zo ook het ontwerp zelf (`.cd`).

## Nieuwe versie

Kneed kijkt bij het opstarten of er een nieuwere versie is. Kies dan **Nu bijwerken**: Kneed
downloadt de nieuwe versie, sluit, installeert hem met alleen een voortgangsbalk en opent
daarna vanzelf weer. Sla eerst je werk op. Lukt de download niet, dan biedt Kneed de
downloadpagina aan. (Een versie van vóór deze functie werk je nog één keer met de hand bij.)
