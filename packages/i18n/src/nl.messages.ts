// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { LocaleMessage } from "@chili3d/core";

/**
 * Dutch for the free-text messages the kernel and the features report — the line under
 * "Dit kenmerk lukt niet" in the feature list, and the detail of an error toast. These are
 * English sentences, not i18n keys, so they are matched as text: an exact string first, then
 * the patterns (their groups are the numbers and names the message carries). A message not
 * listed shows in English, as before.
 */
const exact: Record<string, string> = {
    "A distance-angle chamfer requires an angle": "Een afschuining met afstand en hoek heeft een hoek nodig",
    "A distance-angle chamfer's angle must lie between 0° and 90°":
        "De hoek van een afschuining moet tussen 0° en 90° liggen",
    "A loft section edge must be closed": "Een doorsnede van een loft moet gesloten zijn",
    "A loft section must match a single face": "Een doorsnede van een loft moet precies één vlak zijn",
    "A shell loft cannot join/cut/intersect":
        "Een holle loft kan niet samenvoegen, uitsnijden of doorsnijden",
    "A two-distance chamfer requires distance2":
        "Een afschuining met twee afstanden heeft een tweede afstand nodig",
    "Arc is degenerate (zero sweep)": "De boog heeft geen lengte",
    "Arc radius is too small": "De straal van de boog is te klein",
    "Boolean tool has no shape": "Het gereedschapsonderdeel heeft geen vorm",
    "Boolean tool not found": "Het gereedschapsonderdeel is niet gevonden",
    "Counterbore depth must be positive": "De diepte van de verzinking moet groter dan 0 zijn",
    "Counterbore depth must leave room for the hole": "De verzinking is te diep: er blijft geen gat over",
    "Counterbore diameter must exceed the hole diameter":
        "De verzinkdiameter moet groter zijn dan de gatdiameter",
    "Counterbore hole requires its counterbore dimensions": "Vul de maten van de verzinking in",
    "Countersink angle must be between 0 and 180 degrees":
        "De verzinkhoek moet tussen 0 en 180 graden liggen",
    "Countersink diameter must exceed the hole diameter":
        "De verzinkdiameter moet groter zijn dan de gatdiameter",
    "Countersink hole requires its countersink dimensions": "Vul de maten van de verzinking in",
    "Countersink must leave room for the hole": "De verzinking is te diep: er blijft geen gat over",
    "Draft requires a non-zero angle": "Lossing heeft een hoek nodig die niet 0 is",
    "Draft requires at least one face to taper": "Kies minstens één vlak om schuin te zetten",
    "Edge match is ambiguous after rebuild":
        "Na het opnieuw opbouwen is niet meer duidelijk welke rand bedoeld is",
    "Edge not found after rebuild": "De rand bestaat niet meer na het opnieuw opbouwen",
    "Extrude cannot be both symmetric and have a second depth":
        "Extruderen kan niet tegelijk symmetrisch zijn en een tweede diepte hebben",
    "Extrude depth2 must be positive": "De tweede diepte moet groter dan 0 zijn",
    "Extrude direction is parallel to the profile plane":
        "De extrudeerrichting ligt in het vlak van de schets",
    "Extrude draft angle must lie strictly between -90 and 90 degrees":
        "De lossingshoek moet tussen -90 en 90 graden liggen",
    "Face match is ambiguous after rebuild":
        "Na het opnieuw opbouwen is niet meer duidelijk welk vlak bedoeld is",
    "Helix length must be positive": "De lengte van de spiraal moet groter dan 0 zijn",
    "Helix pitch must be positive": "De spoed van de spiraal moet groter dan 0 zijn",
    "Helix radius must be positive": "De straal van de spiraal moet groter dan 0 zijn",
    "Helix turns must be positive": "Het aantal windingen moet groter dan 0 zijn",
    "Hole depth must be positive": "De diepte van het gat moet groter dan 0 zijn",
    "Hole depth must exceed the drill tip height": "Het gat is minder diep dan de punt van de boor",
    "Hole diameter must be positive": "De diameter van het gat moet groter dan 0 zijn",
    "Hole drill angle must be between 0 and 180 degrees":
        "De punthoek van de boor moet tussen 0 en 180 graden liggen",
    "Hole requires at least one point": "Kies minstens één middelpunt voor het gat",
    "Loft requires at least 2 sections": "Een loft heeft minstens twee doorsneden nodig",
    "Loft section body not found": "Het onderdeel van een doorsnede is niet gevonden",
    "Nothing to array": "Er is niets om te herhalen",
    "Nothing to mirror": "Er is niets om te spiegelen",
    "Nothing to offset": "Er is niets om te verschuiven",
    "Nothing to transform": "Er is niets om te verplaatsen",
    "Offset Face requires at least one face": "Kies minstens één vlak om te verschuiven",
    "Offset Face: the distance is 0, so nothing moves": "De afstand is 0: er verschuift niets",
    "Offset failed": "Verschuiven is mislukt",
    "Pattern angle must be non-zero": "De hoek van het patroon mag niet 0 zijn",
    "Pattern axis edge not found": "De as van het patroon is niet gevonden",
    "Pattern count must be a whole number": "Het aantal moet een heel getal zijn",
    "Pattern count must be at least 2": "Het aantal moet minstens 2 zijn",
    "Pattern direction 2 edge not found": "De tweede richting van het patroon is niet gevonden",
    "Pattern direction edge not found": "De richting van het patroon is niet gevonden",
    "Pattern path edges must connect end to end": "De randen van het pad moeten op elkaar aansluiten",
    "Pattern path has no edges": "Het pad heeft geen randen",
    "Pattern path is too short for the count and spacing":
        "Het pad is te kort voor dit aantal en deze tussenruimte",
    "Pattern spacing must be non-zero": "De tussenruimte mag niet 0 zijn",
    "Pattern spacing must be positive": "De tussenruimte moet groter dan 0 zijn",
    "Remove feature: none of the faces it names exist anymore":
        "Geen van de vlakken die verwijderd moesten worden bestaat nog",
    "Revolve angle2 must be positive": "De tweede hoek moet groter dan 0 zijn",
    "Revolve cannot be both symmetric and have a second angle":
        "Omwentelen kan niet tegelijk symmetrisch zijn en een tweede hoek hebben",
    "Rib requires a positive thickness": "De dikte van de rib moet groter dan 0 zijn",
    "Shell requires a positive thickness": "De wanddikte moet groter dan 0 zijn",
    "Shell requires at least one open face": "Kies minstens één vlak dat open moet",
    "Sketch has no entities": "De schets is leeg",
    "Sketch not found": "De schets is niet gevonden",
    "Sketch profile is not closed": "De schets is niet gesloten",
    "Split requires at least one surface tool": "Kies minstens één vlak om mee te splitsen",
    "Split: nothing remains on the kept side — the tool misses the input":
        "Er blijft niets over aan de gekozen kant: het snijvlak raakt het onderdeel niet",
    "Sweep has no path": "Sweep heeft geen pad",
    "Sweep has no profile": "Sweep heeft geen profiel",
    "Sweep requires at least one profile": "Sweep heeft minstens één profiel nodig",
    "The chamfer distance is too large for one of the edges":
        "De afschuining is te groot voor een van de randen",
    "The chamfer distance must be positive": "De afschuining moet groter dan 0 zijn",
    "The distance is too small.": "De afstand is te klein.",
    "The edges are empty.": "Er zijn geen randen gekozen.",
    "The edges is empty.": "Er zijn geen randen gekozen.",
    "The faces are empty.": "Er zijn geen vlakken gekozen.",
    "The fillet radius is too large for one of the edges": "De afronding is te groot voor een van de randen",
    "The fillet radius must be positive": "De straal moet groter dan 0 zijn",
    "The mirror line must be a line": "De spiegellijn moet een rechte lijn zijn",
    "The offset distance is more than the radius": "De afstand is groter dan de straal",
    "The offset distance is too small": "De afstand is te klein",
    "The pull direction is zero.": "Er is geen trekrichting.",
    "The radius is too small.": "De straal is te klein.",
    "The rib does not reach the body": "De rib raakt het onderdeel niet",
    "The rib plane does not cross the body": "Het vlak van de rib snijdt het onderdeel niet",
    "The scale must be positive": "De schaal moet groter dan 0 zijn",
    "The start and end points are too close.": "Begin- en eindpunt liggen te dicht bij elkaar.",
    "The text has no glyphs to place": "De tekst heeft geen tekens om te plaatsen",
    "The two planes are coincident": "De twee vlakken vallen samen",
    "The two planes do not intersect": "De twee vlakken snijden elkaar niet",
    "The wire is empty.": "De lijn is leeg.",
    "There is no text to place": "Er is geen tekst om te plaatsen",
    "Three points are collinear": "De drie punten liggen op één lijn",
    "The vector length is 0, the prism cannot be created.":
        "De lengte is 0: er kan niets geëxtrudeerd worden.",
};

/** `\d`-style captures stand for the numbers a message carries; `$n` puts them back. */
const patterns: [RegExp, string][] = [
    [
        /^The corner \((.+)\) does not fit beside edge (\d+): there is only (.+) of room$/,
        "De afronding ($1) past niet naast rand $2: er is maar $3 mm ruimte",
    ],
    [
        /^The corners \((.+)\) would overlap: two picked edges of one face are only (.+) apart$/,
        "De afrondingen ($1) overlappen elkaar: twee gekozen randen van één vlak liggen maar $2 mm uit elkaar",
    ],
    [
        /^A (fillet|chamfer) needs a dihedral to sit in: edge (\d+) has the same face on both sides$/,
        "Rand $2 heeft aan beide kanten hetzelfde vlak: daar kan geen afronding of afschuining komen",
    ],
    [/^A pattern makes at most (\d+) copies$/, "Een patroon maakt hoogstens $1 kopieën"],
    [/^An array holds at most (\d+) instances$/, "Een reeks heeft hoogstens $1 kopieën"],
    // the specific one first: the general pattern below would match it too
    [
        /^(.+) join\/cut\/intersect requires a preceding feature$/,
        "Samenvoegen of uitsnijden kan pas als er al een vorm is",
    ],
    [/^(.+) requires a preceding feature$/, "Hiervoor moet er al een vorm zijn"],
    [/^(.+) edge not found after rebuild$/, "De rand bestaat niet meer na het opnieuw opbouwen"],
    [/^(.+) plane not found after rebuild$/, "Het vlak bestaat niet meer na het opnieuw opbouwen"],
    [/^(.+) point not found after rebuild$/, "Het punt bestaat niet meer na het opnieuw opbouwen"],
    [/^(.+) plane face is no longer planar$/, "Het gekozen vlak is niet meer vlak"],
    [/^(.+) source not found$/, "De bron is niet gevonden"],
];

export const nlMessages: LocaleMessage[] = [...Object.entries(exact), ...patterns];
