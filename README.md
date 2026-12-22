# Tiny Synth

Malý step sequencer a syntezátor, který běží celý v prohlížeči – a teď i jako instalovatelná aplikace na mobilu a na ploše. Vyrobeno pro **Jáchyma Šoltu** – jako dárek a experiment: tmavý, čistý, trochu pixelový a hlavně pořádně hratelný.

Žádné zvukové soubory, žádné zvukové knihovny a žádné runtime závislosti. Všechno, co slyšíš, vzniká živě z matematiky ve Web Audio API.

**Živá aplikace:** <https://tiny-synth-ymf9q8.freebuff.site/>

## Co to umí

- **16 kroků** a **7 stop**: Kick, Snare, Clap, Hi-hat, Open hat + melodický **Bass** a **Lead**.
- **Skladby 3+ minuty**: z každé předvolby je deterministicky sestavená aranžovaná skladba (Intro, A, A′, B, Break, A″, B′, Outro) s variacemi bicích, basu, arpeggia a energie. Všech 200 herních předvoleb i 6 klasických patternů má při svém BPM aspoň 3:00 hudby, bez ticha na konci.
- **Režim Skladba / Smyčka**: *Skladba* hraje celou aranžovanou skladbu plynule dokola, *Smyčka* hraje jen 16krokový pattern. Při hraní vidíš aktuální část, takt, čas `0:00 / 3:05` a pruh průběhu. Po konci se smyčka opakuje bez přeskočení a bez driftu rytmu (plánování ve Web Audio).
- **Melodická mřížka** – bas a lead mají osm tónů v C moll pentatonice, noty se naklikají přímo do gridu (jeden tón na krok a stopu).
- **Čistě syntetizovaný zvuk** ve Web Audio API: kopák, virbl, tleskot, kovové činely, bas s filtrem a lead s ozvěnou. Žádné vzorky ani audiobusy.
- **Transport**: play / stop, tempo 60–200 BPM, swing, celková hlasitost, **M** (ztlumit) a **S** (sólo) pro každou stopu.
- **Předvolby**: 6 klasických patternů (`Neon Alley`, `Pixelfunk`, `Midnight Drive`, `Lo-fi Sníh`, `Acid Basement`, `Starfall`), `Prázdný list` na vlastní tvorbu a **200 herních předvoleb** v knihovně podle žánru – od dungeonu přes battle a boss fight až po vesmír. Všechny jedou na stejném enginu (bicí + bas + lead, C moll pentatonika).
- **Knihovna herních předvoleb**: filtr podle 12 žánrů, hledání podle názvu, tlačítko **Náhodná** (vybere z aktuálního filtru) a jasně označený aktuální pattern. Klik na položku pattern načte a rovnou spustí přehrávání.
- **Náhodný pattern** – generátor drží hudební pravidla (pentatonika, kick a bas spolu, open hat se nekryje s closed hat), takže i náhoda zní jako hudba. I pro něj se spočítá skladba 3+ minuty.
- **PWA (instalovatelná aplikace)**: manifest, pixelové ikony 192 a 512 px, service worker a meta tagy. Na Androidu i v Chromiu na desktopu jde nainstalovat na plochu a po prvním načtení funguje **offline**.
- **Media Session**: název skladby a ovládání přehrát / pauza v notifikační liště a na zamčené obrazovce (v rámci možností prohlížeče).
- **Banka v prohlížeči**: ukládání a načítání patternů do `localStorage`, včetně přepisu stejného jména a mazání. Rozdělaná práce se ukládá automaticky.
- **Export a import JSON** – přenosný formát `tiny-synth-pattern` s validací a ošetřením nesmyslných hodnot.
- **Export WAV** – offline render 44,1 kHz stereo / 16 bitů. Na výběr je **krátká smyčka** (16 kroků + dozvuk) nebo **celá skladba** (3+ minuty, délka souboru odpovídá délce skladby). Respektuje mute, sólo i aktuální hlasitost.
- **Klávesové zkratky**: `Space` = play / stop (funguje i v otevřené knihovně), `1–7` = klasické předvolby, `Enter` na zaostřené buňce = přepnutí kroku.
- **Responzivní tmavé UI** pro mobil i desktop – bez vodorovného scrollu, teplá čerň, krémový text, korálová a barvy stop. Vizuál vychází z tmavého pixelového README na Jáchymově GitHubu.
- **Minimum závislostí**: jediná vývojová závislost je Vite. Fonty jsou přibalené lokálně, aplikace funguje i offline.

## Spuštění

Potřebuješ **Node.js 20.19+** (nebo 22.12+) a npm.

```bash
npm install
npm run dev
```

Herní předvolby a plány skladeb se dají přegenerovat (výstup je vždy stejný):

```bash
npm run presets     # přepíše src/presets-game.js (200 herních předvoleb)
npm run songs       # přepíše src/songs-data.js a SONGS-LENGTHS.md (plány skladeb)
npm run check:songs # ověří délky a průběh všech 207 skladeb (aspoň 180 s, zvuk v každé době)
npm run icons       # překreslí public/icons/*.png (pixelové ikony pro PWA)
```

Pak otevři adresu, kterou vypíše Vite (obvykle <http://localhost:5173>).

Produkční build a jeho náhled:

```bash
npm run build     # vytvoří statický dist/ a dist/sw.js (service worker s předcache)
npm run preview   # spustí náhled produkčního buildu
```

Obsah `dist/` je čistě statický web (HTML + JS + CSS + fonty + ikony + manifest + service worker) a dá se nasadit na libovolný statický hosting. Je stavěný na kořen domény (cesty k fontům, ikonám a manifestu začínají `/`). Service worker se generuje až při `npm run build` – v `npm run dev` se appka chová jako běžný web bez offline cache.

## Živá adresa a nasazení

Aplikace běží na **<https://tiny-synth-ymf9q8.freebuff.site/>** (HTTPS, Freebuff Sites). Obsah `dist/` po `npm run build` je čistě statický web; v kořeni repozitáře je `deploy.json` a `sites/worker.js`, kterými se build na Freebuff Sites nasazuje.

## Ovládání

| Akce | Jak |
| --- | --- |
| Přehrát / zastavit | tlačítko **Play** (▶) nebo `Space`; zastavit lze i tlačítkem **Stop** (■) |
| Režim přehrávání | přepínač **Skladba** / **Smyčka** v pruhu pod transportem (výchozí je Skladba) |
| Průběh skladby | pruh pod transportem ukazuje část (Intro, A, B, Break…), takt `3/96`, čas `0:07 / 3:05` a pruh postupu |
| Vybrat klasickou předvolbu | klik na záložku v liště PATTERN nebo klávesy `1`–`7` (platí pro prvních 7 položek včetně `Prázdného listu`) |
| Otevřít herní knihovnu | tlačítko **Knihovna 200** v liště PATTERN |
| Vybrat herní předvolbu | v knihovně klikni na položku (pattern se načte a hned hraje), nebo použij **Náhodná**; filtr žánru a hledání podle názvu zužují výběr |
| Zavřít knihovnu | `Esc`, křížek ✕ nebo klik mimo dialog |
| Napsat vlastní pattern | klikni nebo táhni myší / prstem po buňkách; melodie se kreslí po řádcích (stejná nota napříč kroky), mazání je tažení od zapnuté buňky |
| Nota v melodické stopě | klik na políčko v řádku noty; klik na zapnutou notu ji smaže, klik na jinou notu ve stejném sloupci ji přesune |
| Mute / sólo | malá tlačítka **M** a **S** v hlavičce každé stopy; sólo má přednost před mute |
| Tempo | číslo přímo v poli (po potvrzení Enterem se ořízne na 60–200), tlačítka − / + nebo posuvník. Změna BPM přepočítá skladbu, aby pořád trvala aspoň 3 minuty |
| Swing | posuvník 0–70 %; zpožďuje liché šestnáctiny (0 % = rovně) |
| Hlasitost | posuvník 0–100 % |
| Náhodný pattern | tlačítko **Náhodný** (zachová aktuální tempo a swing) |
| Uložit / načíst | tlačítka **Uložit** a **Načíst** otevřou banku patternů v tomto prohlížeči |
| JSON | **Export JSON** stáhne soubor, **Import JSON** načte soubor z disku |
| WAV | **WAV ↓** otevře dialog: **Krátká smyčka** (16 kroků + dozvuk) nebo **Celá skladba** (3+ minuty) |
| Instalace aplikace | tlačítko **Instalovat** v horní liště (když ho prohlížeč nabídne), nebo nabídka prohlížeče (viz níže) |

Poznámka k dotyku: na mobilu je 16 sloupců vedle sebe poměrně úzkých, ale vysokých – pohodlnější je naťukat pattern na displeji na šířku nebo na desktopu. UI je ale plně použitelné i na šířce 390 px a nikde nevzniká vodorovný scroll.

## Skladby (3+ minuty)

Každá předvolba (200 herních + 6 klasických, `Prázdný list` je ticho záměrně) má **plán skladby**: několik částí za sebou, každou složenou z taktů, které jsou variacemi základního 16krokového patternu.

- **Části**: Intro, A, A′, B, Break, A″, B′, Outro. Části A, A′, B, A″ a B′ mají 8 taktů, Intro a Outro 2 takty, Break 4 takty. Když je tempo vysoké, části se cyklicky opakují (repeat), dokud skladba při daném BPM nedosáhne aspoň **180 s**.
- **Variace taktu** (`BAR_OPS` v `src/arrangement.js`): `base` (základ), `soft` (klidné bicí), `break` / `arpbreak` (odlehčený break, arpeggio), `arp` / `arp8` (šestnáctinové / osminové arpeggio), `groove` (bicí + bas bez melodie), `drums` (jen bicí), `pulse` (čtyřka na kopáku a šestnáctinový bas), `leadup` / `leaddown` / `bassup` (posun melodie nebo basu), `lift` (tleskot, open hat, šestnáctinové činely), `drive` (plný drive), `fill` (virblový přechod na konci taktu), `outro` (zklidnění). Všechny drží C moll pentatoniku a role stop.
- **Hraje celou dobu**: každý takt skladby má v každé době (čtvrtce) aspoň jeden slyšitelný nástroj; kdyby variace nějakou dobu nechala prázdnou, doklepne ji zavřený činel. Žádné ticho na konci ani uprostřed.
- **Determinismus**: plány počítá `scripts/generate-songs.mjs` (`npm run songs`) ze základního patternu a semínka (mulberry32). Výstup se ukládá do repa: `src/songs-data.js` (plány všech 207 skladeb) a `SONGS-LENGTHS.md` (tabulka délek). Stejný kód `planSong` používá i prohlížeč pro upravené a náhodné patterny, takže i vlastní pattern má skladbu 3+ minuty.
- **Ověření**: `npm run check:songs` (`scripts/check-lengths.mjs`) projde všech 200 herních i 7 klasických položek, ověří délku ≥ 180 s při jejich BPM, návaznost taktů, zvuk v každé době a unikátní názvy. Skript skončí nenulovým kódem, kdyby cokoli nesedělo.

Aktuální přehled: nejkratší herní skladba má 3:00, nejdelší 3:24, průměr 3:09; všech 200 herních předvoleb je v rozmezí 3:00–3:24. Celá tabulka je v [SONGS-LENGTHS.md](SONGS-LENGTHS.md).

### Přehrávání skladby

- Scheduler plánuje kroky dopředu ve Web Audio (lookahead 25 ms, okno 120 ms) a čas počítá z `AudioContext.currentTime`, ne z `setTimeout` na každý krok. Rytmus se proto nerozjede a přechod z konce skladby na začátek je plynulý.
- V režimu **Skladba** přehrávač prochází takty skladby (variace se počítají z aktuálního patternu, takže úpravy v gridu jsou slyšet i za běhu). V režimu **Smyčka** hraje jen 16 kroků základního patternu.
- Při změně BPM se skladba přeplánuje (nový počet opakování), takže i po změně tempa zůstává délka aspoň 3 minuty.

## Herní knihovna (200 předvoleb)

Vedle sedmi klasických položek (`Neon Alley` až `Prázdný list`, čísla 1–7) je v aplikaci přesně **200 herních patternů** rozdělených do 12 žánrů. Každý pattern má číslo, výstižný název, krátký štítek nálady, žánr, vlastní BPM a swing:

| Žánr | Počet | BPM | Charakter |
| --- | ---: | --- | --- |
| Dungeon | 18 | 78–104 | temné pochodové bicí, sparse bas, tichá ozvěna |
| Město & obchod | 18 | 100–126 | veselý boom-bap, chodící bas, hravá melodie |
| Battle | 18 | 140–176 | čtyřka nebo lámaný kick, šestnáctinový bas a riff |
| Boss fight | 18 | 150–190 | útočný kick, dusný snare roll, ostinátní bas |
| Menu & title | 16 | 84–112 | klidný groove, půlové basy, řídká melodie |
| Overworld & les | 20 | 108–132 | poskočný rytmus, procházkový bas, zpěvný lead |
| Ice level | 16 | 96–122 | průhledné arpeggio, odlehčené bicí, zvonivé výšky |
| Poušť | 16 | 92–118 | synkopovaný karavanový groove, swing 18–38 % |
| Victory jingle | 14 | 130–160 | fanfárový postup k nejvyššímu tónu, pochodový snare |
| Game over | 12 | 66–92 | pomalý sestup basu i melodie, řídké bicí |
| Puzzle | 16 | 100–124 | tikající činely, komorní bas, opakovaný motiv |
| Space | 18 | 80–112 | plovoucí groove, dlouhé basy, vysoké arpeggio |

Výběr, pořadí i názvy jsou **deterministické**: generuje je skript `scripts/generate-presets.mjs` (spuštění `npm run presets`), který přepíše modul `src/presets-game.js`. Skript míchá ručně napsané šablony bicích, basové linky a melodické kontury přes vlastní semínko (mulberry32), takže každé spuštění dá stejný výsledek. Při generování se hlídá:

- přesně 200 patternů a 12 žánrů,
- unikátní názvy (bez opakování mezi sebou i proti klasickým předvolbám) a unikátní obsah patternu (bez duplicit),
- všechny noty v rozsahu C moll pentatoniky, open hat se nekryje s closed hat,
- aspoň 2 kicky, aspoň 2 basové tóny a aspoň 3 tóny leadu v každém patternu.

Plány skladeb k nim přidává `npm run songs` (viz výše) do samostatného souboru `src/songs-data.js`. Data herních předvoleb mají navíc jen zobrazovací pole `tag`, `genre` a `genreLabel`. Do JSON exportu se neukládají – ten obsahuje vždy jen formát patternu (stopy, BPM, swing, název).

## PWA – instalace, offline a Media Session

- **Manifest** (`public/manifest.webmanifest`): název, krátký název, barvy, `display: standalone`, `start_url: /`, ikony 192 a 512 px (`any`) a 192 a 512 px (`maskable`).
- **Ikony** (`public/icons/`): pixelový ekvalizér podle faviconu – `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` a `apple-touch-icon.png`. Generuje je `scripts/generate-icons.mjs` (`npm run icons`) bez závislostí.
- **Service worker** (`/sw.js`): generuje ho build (`vite.config.js`) s verzí podle obsahu a seznamem všech souborů v `dist/`. Při instalaci je všechny uloží do cache; navigace jde nejdřív na síť (čerstvá verze) a offline se použije uložený `index.html`. Po prvním načtení tedy appka startuje i bez připojení a při novém buildu se cache sama vymění.
- **Instalace na Androidu (Chrome)**: otevři živou adresu → nabídka ⋮ → **Přidat na plochu / Instalovat aplikaci** (nebo tlačítko **Instalovat** v horní liště, když se objeví). Aplikace se přidá jako samostatná ikona bez adresního řádku.
- **Instalace na desktopu (Chrome / Edge)**: v adresním řádku klikni na ikonu instalace, nebo nabídka ⋮ → **Instalovat Tiny Synth**.
- **iPhone / iPad (Safari)**: Sdílet → **Přidat na plochu**. Manifest a meta tagy jsou připravené, service worker běží v Safari 11.1+; notifikační lišta s Media Session je ale jen tam, kde ji prohlížeč podporuje.
- **Media Session**: při přehrávání se nastaví název skladby, interpret `Tiny Synth`, obrázek ikony, stav přehrávání a průběh; tlačítka play / pauza / stop z notifikační lišty nebo zamčené obrazovky ovládají Tiny Synth.
- **Omezení**: na mobilních prohlížečích může systém přerušit zvuk při zamčeném displeji nebo přepnutí appky na pozadí. To je omezení prohlížeče, ne aplikace – nativní appka to neřeší, Tiny Synth zůstává webová PWA.

## Jak to zní

Všechny nástroje jsou syntetizované v `src/audio.js`:

- **Kick** – sinusovka s rychlým poklesem výšky (172 → 43 Hz), jemné saturování, klik na začátku a šumový lupkanec.
- **Snare** – bandpassovaný a highpassovaný šum plus dva krátké tónové kmity (okolo 200 Hz a 340 Hz).
- **Clap** – tři krátká šumová prasknutí a delší dozvuk přes bandpass okolo 1,25 kHz.
- **Hi-hat / Open hat** – šest neharmonických obdélníkových oscilátorů + šum přes ostrý highpass okolo 7 kHz; zavřený má krátký dozvuk, otevřený delší.
- **Bass** – pilka + obdélník + čistý suboscilátor, dvojitý low-pass s obálkou (acidový nádech) a měkká saturace.
- **Lead** – dvě mírně rozladěné pilky, obdélník a trojúhelníkový sub, low-pass s obálkou a pluckovým průběhem.
- **Prostor** – syntetická impulsní odezva pro reverb (žádný soubor) a tečkovaná osminka echa se zpětnou vazbou pro clap a lead.
- **Master** – sběrnice, kompresor, hlasitost, měkký saturátor a bezpečnostní strop 0,97 (`-0,26 dBFS`), aby výstup nikdy nepřekročil plnou stupnici.

Melodie jsou v **C moll pentatonice** (bas `C2–G3`, lead `C4–G5`), proto spolu jakákoli kombinace not basu a leadu sedí. Swing posouvá liché šestnáctiny až o 35 % délky kroku.

### WAV export

- **Krátká smyčka**: jeden průchod patternu (16 kroků) + 2,6 s dozvuku, 44 100 Hz, stereo, 16bit PCM. Délka se mění s tempem (např. 124 BPM ≈ 4,6 s).
- **Celá skladba**: všechny části a takty skladby, délka souboru přesně odpovídá délce skladby při jejím BPM (např. 96 taktů při 124 BPM = 185,8 s ≈ 3:05, tedy aspoň 3 minuty). Na konci je jen krátké plynulé doznění.
- Render běží v `OfflineAudioContext`, takže nezávisí na tom, jestli zrovna hraje živý playback. Aby byla celá skladba rychlá, každá použitá variace taktu se vykreslí jednou (s dozvukem přes okraj) a do výsledku se pak vrství na správná místa. Na běžném počítači to trvá řádově několik sekund, na mobilu může být render pomalejší.
- Respektuje aktuální mute / sólo a hlasitost. Prázdný pattern nebo všechny stopy ztlumené dají ticho.

## Pattern, banka a soubory

### Formát JSON

```json
{
  "format": "tiny-synth-pattern",
  "version": 1,
  "name": "Neon Alley",
  "bpm": 124,
  "swing": 10,
  "tracks": {
    "kick":  [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    "snare": ["… 16 hodnot 0/1 …"],
    "clap":  ["… 16 hodnot 0/1 …"],
    "hat":   ["… 16 hodnot 0/1 …"],
    "ohat":  ["… 16 hodnot 0/1 …"],
    "bass":  ["… 16 hodnot -1–7 …"],
    "lead":  ["… 16 hodnot -1–7 …"]
  }
}
```

- Bubny mají 16 hodnot `0` / `1`.
- Melodické stopy mají 16 hodnot `-1` (pauza) až `7` (index noty v pentatonické škále: `0` = C2 / C4, `7` = G3 / G5).
- Import je tolerantní: chybějící stopy doplní prázdné, čísla mimo rozsah ořízne (BPM 60–200, swing 0–70, noty 0–7), `null` a neplatné hodnoty v melodii berou jako pauzu. Soubor musí být platný JSON do 1 MB a obsahovat alespoň jednu známou stopu.
- Hlasitost ani aranžmá součástí patternu nejsou – skladba se z patternu a BPM spočítá vždy stejně. Upravený pattern se v UI označí jako `Vlastní pattern` a dostane vlastní deterministický plán skladby.

### Banka a automatické ukládání

- Klíč `tiny-synth:bank:v1` drží uložené patterny (max. 60). Uložení pod stejným jménem (bez ohledu na velikost písmen) položku přepíše a přesune na začátek.
- Klíč `tiny-synth:draft:v1` drží rozdělaný pattern, hlasitost, mute / sólo a případně vybranou předvolbu. Po obnovení stránky se tedy vrátíš přesně tam, kde jsi skončil.
- Vše zůstává jen ve tvém prohlížeči. V privátním režimu nebo při plném úložišti aplikace ukládání odmítne a upozorní tě hláškou.
- Předvolby se do banky neukládají samy – banka patří jen tvým patternům. Pokud tvůj pattern přesně odpovídá předvolbě (např. po importu), aplikace ho při načtení označí jako předvolbu.

## Struktura projektu

```
.
├── index.html                 # kostra stránky, české texty, dialogy (banka, knihovna, WAV)
├── package.json
├── vite.config.js             # build + generování dist/sw.js (service worker s předcache)
├── deploy.json                # manifest pro Freebuff Sites
├── public/
│   ├── favicon.svg            # pixelová ikonka s ekvalizérem
│   ├── manifest.webmanifest   # PWA manifest
│   ├── icons/                 # PNG ikony 192/512 px, maskable a apple-touch-icon
│   └── fonts/                 # lokální woff2 fonty + licence
├── scripts/
│   ├── generate-presets.mjs   # deterministický generátor 200 herních předvoleb
│   ├── generate-songs.mjs     # deterministické plány skladeb + SONGS-LENGTHS.md
│   ├── check-lengths.mjs      # kontrola délek (≥ 180 s) a průběhu všech skladeb
│   └── generate-icons.mjs     # pixelové PNG ikony pro PWA (bez závislostí)
├── src/
│   ├── main.js                # stav, UI, mřížka, transport, skladba, PWA, Media Session
│   ├── audio.js               # syntezátor, mix, scheduler, offline render, WAV
│   ├── arrangement.js         # variace taktů, plán skladby, rozvinutí skladby
│   ├── patterns.js            # stopy, klasické předvolby, náhodný generátor, validace
│   ├── presets-game.js        # vygenerovaných 200 herních předvoleb + žánry (needitovat ručně)
│   ├── songs-data.js          # vygenerované plány skladeb (needitovat ručně)
│   ├── pwa.js                 # registrace service workeru a tlačítko instalace
│   └── styles.css             # tmavé pixelové UI a responzivita
├── SONGS-LENGTHS.md           # tabulka délek všech 207 skladeb
├── README.md
└── dist/                      # vznikne po `npm run build` (včetně sw.js)
```

## Omezení

- Zvuk se poprvé ozve až po interakci (klik, tap, klávesa) – tak funguje autoplay politika prohlížečů.
- Jeden pattern = jeden takt o 16 krocích. Melodie jsou monofonní (v každém kroku max. jeden tón basu a jeden leadu) a vždy v C moll pentatonice.
- Skladba je aranžmá z variací základního patternu, ne ručně komponovaná píseň; různé předvolby mají různé plány, ale sdílejí stejnou sadu variací.
- `Prázdný list` je záměrně tichý (i jeho skladba je ticho, jen se správnou délkou).
- Na mobilních prohlížečích může systém přerušit zvuk při zamčeném displeji; ovládání z notifikační lišty funguje podle možností daného prohlížeče.
- Banka je lokální pro prohlížeč a doménu; mezi zařízeními se nesynchronizuje. Na přenos použij JSON.
- Swing se aplikuje na právě plánované kroky, takže při změně za běhu se nová hodnota projeví během pár milisekund, ne okamžitě na už naplánované notě.
- Instalace PWA vyžaduje HTTPS a prohlížeč s podporou service workeru (Chrome, Edge, Safari, Firefox na Androidu). V `npm run dev` service worker neběží.

## Fonty a licence

- **JetBrains Mono** – © JetBrains s.r.o., SIL Open Font License 1.1
- **Silkscreen** – © Jason Kottke, SIL Open Font License 1.1

Oba fonty jsou přibalené v `public/fonts/` (balíčky z [Fontsource](https://fontsource.org/)), podrobnosti v `public/fonts/LICENSES.md`.

## Proč Tiny Synth

Ať to je malé, rychlé, hezké a hlavně ať to hraje. Když zmáčkneš `Space`, mělo by se to rozeznít dřív, než stihneš mrknout. 🎛️
