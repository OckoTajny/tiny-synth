# Tiny Synth

Malý step sequencer a syntezátor, který běží celý v prohlížeči. Vyrobeno pro **Jáchyma Šoltu** – jako dárek a experiment: tmavý, čistý, trochu pixelový a hlavně pořádně hratelný.

Žádné zvukové soubory, žádné zvukové knihovny a žádné runtime závislosti. Všechno, co slyšíš, vzniká živě z matematiky ve Web Audio API.

**Živá aplikace:** <https://tiny-synth-ymf9q8.freebuff.site/>

## Co to umí

- **16 kroků** a **7 stop**: Kick, Snare, Clap, Hi-hat, Open hat + melodický **Bass** a **Lead**.
- **Melodická mřížka** – bas a lead mají osm tónů v C moll pentatonice, noty se naklikají přímo do gridu (jeden tón na krok a stopu).
- **Čistě syntetizovaný zvuk** ve Web Audio API: kopák, virbl, tleskot, kovové činely, bas s filtrem a lead s ozvěnou. Žádné vzorky ani audiobusy.
- **Transport**: play / stop, tempo 60–200 BPM, swing, celková hlasitost, **M** (ztlumit) a **S** (sólo) pro každou stopu.
- **Předvolby**: 6 klasických patternů (`Neon Alley`, `Pixelfunk`, `Midnight Drive`, `Lo-fi Sníh`, `Acid Basement`, `Starfall`), `Prázdný list` na vlastní tvorbu a **200 herních předvoleb** v knihovně podle žánru – od dungeonu přes battle a boss fight až po vesmír. Všechny jedou na stejném enginu (bicí + bas + lead, C moll pentatonika).
- **Knihovna herních předvoleb**: filtr podle 12 žánrů, hledání podle názvu, tlačítko **Náhodná** (vybere z aktuálního filtru) a jasně označený aktuální pattern. Klik na položku pattern načte a rovnou spustí přehrávání.
- **Náhodný pattern** – generátor drží hudební pravidla (pentatonika, kick a bas spolu, open hat se nekryje s closed hat), takže i náhoda zní jako hudba.
- **Banka v prohlížeči**: ukládání a načítání patternů do `localStorage`, včetně přepisu stejného jména a mazání. Rozdělaná práce se ukládá automaticky.
- **Export a import JSON** – přenosný formát `tiny-synth-pattern` s validací a ošetřením nesmyslných hodnot.
- **Export WAV** – offline render jednoho kola (16 kroků + dozvuk) do 44,1 kHz stereo / 16 bitů. Respektuje mute, sólo i aktuální hlasitost.
- **Klávesové zkratky**: `Space` = play / stop (funguje i v otevřené knihovně), `1–7` = klasické předvolby, `Enter` na zaostřené buňce = přepnutí kroku.
- **Responzivní tmavé UI** pro mobil i desktop – teplá čerň, krémový text, korálová a barvy stop. Vizuál vychází z tmavého pixelového README na Jáchymově GitHubu.
- **Minimum závislostí**: jediná vývojová závislost je Vite. Fonty jsou přibalené lokálně, aplikace funguje i offline.

## Spuštění

Potřebuješ **Node.js 20.19+** (nebo 22.12+) a npm.

```bash
npm install
npm run dev
```

Předvolby se dají přegenerovat (např. po úpravě šablon v generátoru):

```bash
npm run presets   # přepíše src/presets-game.js, výstup je vždy stejný
```

Pak otevři adresu, kterou vypíše Vite (obvykle <http://localhost:5173>).

Produkční build a jeho náhled:

```bash
npm run build     # vytvoří statický dist/
npm run preview   # spustí náhled produkčního buildu
```

Obsah `dist/` je čistě statický web (HTML + JS + CSS + fonty) a dá se nasadit na libovolný statický hosting. Je stavěný na kořen domény (cesty k fontům a faviconě začínají `/`).

## Živá adresa a nasazení

Aplikace běží na **<https://tiny-synth-ymf9q8.freebuff.site/>** (HTTPS, Freebuff Sites). Obsah `dist/` po `npm run build` je čistě statický web; v kořeni repozitáře je `deploy.json` a `sites/worker.js`, kterými se build na Freebuff Sites nasazuje.

## Ovládání

| Akce | Jak |
| --- | --- |
| Přehrát / zastavit | tlačítko **Play** (▶) nebo `Space`; zastavit lze i tlačítkem **Stop** (■) |
| Vybrat klasickou předvolbu | klik na záložku v liště PATTERN nebo klávesy `1`–`7` (platí pro prvních 7 položek včetně `Prázdného listu`) |
| Otevřít herní knihovnu | tlačítko **Knihovna 200** v liště PATTERN |
| Vybrat herní předvolbu | v knihovně klikni na položku (pattern se načte a hned hraje), nebo použij **Náhodná**; filtr žánru a hledání podle názvu zužují výběr |
| Zavřít knihovnu | `Esc`, křížek ✕ nebo klik mimo dialog |
| Napsat vlastní pattern | klikni nebo táhni myší / prstem po buňkách; melodie se kreslí po řádcích (stejná nota napříč kroky), mazání je tažení od zapnuté buňky |
| Nota v melodické stopě | klik na políčko v řádku noty; klik na zapnutou notu ji smaže, klik na jinou notu ve stejném sloupci ji přesune |
| Mute / sólo | malá tlačítka **M** a **S** v hlavičce každé stopy; sólo má přednost před mute |
| Tempo | číslo přímo v poli (po potvrzení Enterem se ořízne na 60–200), tlačítka − / + nebo posuvník |
| Swing | posuvník 0–70 %; zpožďuje liché šestnáctiny (0 % = rovně) |
| Hlasitost | posuvník 0–100 % |
| Náhodný pattern | tlačítko **Náhodný** (zachová aktuální tempo a swing) |
| Uložit / načíst | tlačítka **Uložit** a **Načíst** otevřou banku patternů v tomto prohlížeči |
| JSON | **Export JSON** stáhne soubor, **Import JSON** načte soubor z disku |
| WAV | **WAV ↓** vykreslí pattern offline a stáhne soubor `.wav` |

Poznámka k dotyku: na mobilu je 16 sloupců vedle sebe poměrně úzkých, ale vysokých – pohodlnější je naťukat pattern na displeji na šířku nebo na desktopu.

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

Data herních předvoleb mají navíc jen zobrazovací pole `tag`, `genre` a `genreLabel`. Do JSON exportu se neukládají – ten obsahuje vždy jen formát patternu (stopy, BPM, swing, název).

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

- Jeden průchod patternu: 16 kroků + 2,6 s dozvuku, 44 100 Hz, stereo, 16bit PCM.
- Délka se mění s tempem (např. 124 BPM ≈ 4,6 s, 60 BPM ≈ 6,6 s).
- Respektuje aktuální mute / sólo a hlasitost. Prázdný pattern nebo všechny stopy ztlumené dají ticho.
- Render běží v `OfflineAudioContext`, takže nezávisí na tom, jestli zrovna hraje živý playback.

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
- Hlasitost součástí patternu není – je to vlastnost přehrávače, ne skladby.

### Banka a automatické ukládání

- Klíč `tiny-synth:bank:v1` drží uložené patterny (max. 60). Uložení pod stejným jménem (bez ohledu na velikost písmen) položku přepíše a přesune na začátek.
- Klíč `tiny-synth:draft:v1` drží rozdělaný pattern, hlasitost, mute / sólo a případně vybranou předvolbu. Po obnovení stránky se tedy vrátíš přesně tam, kde jsi skončil.
- Vše zůstává jen ve tvém prohlížeči. V privátním režimu nebo při plném úložišti aplikace ukládání odmítne a upozorní tě hláškou.
- Předvolby se do banky neukládají samy – banka patří jen tvým patternům. Pokud tvůj pattern přesně odpovídá předvolbě (např. po importu), aplikace ho při načtení označí jako předvolbu.

## Struktura projektu

```
.
├── index.html            # kostra stránky, české texty a přístupnost
├── package.json
├── public/
│   ├── favicon.svg       # pixelová ikonka s ekvalizérem
│   └── fonts/            # lokální woff2 fonty + licence
├── scripts/
│   └── generate-presets.mjs  # deterministický generátor 200 herních předvoleb
├── src/
│   ├── main.js           # stav, UI, mřížka, transport, banka, knihovna, import/export
│   ├── audio.js          # syntezátor, mix, scheduler, offline render, WAV
│   ├── patterns.js       # stopy, klasické předvolby, náhodný generátor, validace
│   ├── presets-game.js   # vygenerovaných 200 herních předvoleb + žánry (needitovat ručně)
│   └── styles.css        # tmavé pixelové UI a responzivita
├── README.md
└── dist/                 # vznikne po `npm run build`
```

## Omezení

- Zvuk se poprvé ozve až po interakci (klik, tap, klávesa) – tak funguje autoplay politika prohlížečů.
- Jeden pattern = jeden takt o 16 krocích. Melodie jsou monofonní (v každém kroku max. jeden tón basu a jeden leadu) a vždy v C moll pentatonice.
- Export WAV je jedno kolo s dozvukem, ne celá skladba ani smyčka.
- Banka je lokální pro prohlížeč a doménu; mezi zařízeními se nesynchronizuje. Na přenos použij JSON.
- Swing se aplikuje na právě plánované kroky, takže při změně za běhu se nová hodnota projeví během pár milisekund, ne okamžitě na už naplánované notě.

## Fonty a licence

- **JetBrains Mono** – © JetBrains s.r.o., SIL Open Font License 1.1
- **Silkscreen** – © Jason Kottke, SIL Open Font License 1.1

Oba fonty jsou přibalené v `public/fonts/` (balíčky z [Fontsource](https://fontsource.org/)), podrobnosti v `public/fonts/LICENSES.md`.

## Proč Tiny Synth

Ať to je malé, rychlé, hezké a hlavně ať to hraje. Když zmáčkneš `Space`, mělo by se to rozeznít dřív, než stihneš mrknout. 🎛️
