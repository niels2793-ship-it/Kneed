# Testen met de K2 (thuis)

Duurt ongeveer 10 minuten. Neem een klein testmodel, bijvoorbeeld een blok van 20 × 20 × 10 mm.

1. **Installeren:** download `Kneed_..._x64-setup.exe` van
   https://github.com/niels2793-ship-it/Kneed/releases (release "nieuwste") en installeer.
2. **Printer zoeken:** klik de knop in het Printen-paneel; de K2 hoort te verschijnen. Lukt dat niet: het IP-adres staat op het scherm van de K2 (Instellingen → Netwerk).
3. **Verbinding:** Kneed → Printen → onderaan "Printer in het netwerk":
   Creality, IP-adres invullen, **Verbinding testen**.
   Verwacht: "Verbonden met Creality K2 (verbonden)".
4. **Eén kleur:** teken een blok, **Slicen**, kies "Printen uit CFS-vak N" (het vak met PLA),
   **Versturen en printen**. Verwacht: de K2 begint (eventueel na het opwarmen).
5. **Twee kleuren:** twee blokken met een andere kleur (selecteer een blok → **Kleur** in de balk onderin),
   vink "Meerdere kleuren (CFS)" aan, klik **Kleuren uit de CFS** en controleer of elk vak klopt (soort filament en kleurvakje), Slicen, Versturen en printen.
   Verwacht: de K2 toont de kleurkoppeling en print met twee kleuren.

6. **Voortgang:** tijdens het printen toont Kneed onder "Printer in het netwerk" het percentage
   en de resterende tijd (ververst elke 10 seconden). Klopt dat met het scherm van de K2?

7. **Pauze:** teken een blok van 20 × 20 × 10 mm, vul bij **Pauze op hoogte** `5` in, Slicen, Versturen en printen.
   Verwacht: de K2 stopt halverwege (rond 5 mm) en gaat verder als je op het scherm op Hervatten drukt.
   Of druk in Kneed op **Hervatten**. Probeer ook **Pauzeren** en **Stoppen** tijdens een print.
   Stopt hij niet, zeg het (Kneed gebruikt het pauzecommando uit het K2-profiel: `PAUSE`).

8. **CFS-vakken en voorraad:** Printen-paneel → Filament in de printer → **CFS uitlezen**. Klopt per vak het
   materiaal, de kleur en (bij RFID-rollen) wat er nog op zit? Klik **Wijzigen** bij een vak zonder RFID,
   zet bijv. merk en kleur, en kijk op het scherm van de K2 of het vak is aangepast.
   (Kneed stuurt hiervoor `modifyMaterial` naar de K2; nog niet op een echte K2 getest.)
9. **Klaar-melding:** stuur een kleine print en laat Kneed open. Krijg je een Windows-melding als hij klaar is,
   en staat hij onder **Printgeschiedenis**? Is de voorraad van het vak lager geworden?
10. **Temperatuurtoren:** Meer → Kalibratieprint → Temperatuurtoren (PLA), Slicen, Versturen. Zie je op het
   scherm van de K2 de temperatuur elke 10 mm 5 °C zakken?

## Ook even proberen (zonder printer)

- **Bestand openen:** dubbelklik een `.cd`-bestand in Verkenner; Kneed opent het.
- **Opslaan als:** het gewone Windows-venster verschijnt en het bestand komt op de gekozen plek.
- **Referentie-afbeelding** (groep Schets): een foto komt plat op het bed; trek hem over met een schets.
- **Doorsnedeweergave** (groep Meten): het model wordt in beeld doorgesneden.
- **Omwentelen:** sleep de pijl of typ een hoek en druk op `Enter`.
- **Röntgen:** links boven in het werkvlak → Röntgen (doorzichtig).
- **Schetsen:** cirkel op 2/3 punten, rechthoek op 3 punten, en `A` tijdens het lijnen tekenen voor een boog.
- **Slicen met Meer instellingen:** wanden 4, vulpatroon Gyroïde, strijken, boomondersteuning. Klopt de printtijd ongeveer met Creality Print?
- **Gat → magnet 6×3:** past een magneet van 6×3 mm na het printen?

Gaat iets mis? Stuur de foutmelding uit Kneed (en wat de K2 op het scherm laat zien).
