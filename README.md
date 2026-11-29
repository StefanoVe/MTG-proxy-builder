# MTG Proxy Builder

Crea e stampa proxy di Magic: The Gathering su macOS e Windows. Importa una decklist, personalizza le carte e porta il mazzo su carta o esportalo come immagini.

[Scarica l’ultima release](https://github.com/StefanoVe/mtg-proxy-builder/releases/latest) · [Tutte le versioni](https://github.com/StefanoVe/mtg-proxy-builder/releases)

![Editor con Lightning Bolt selezionato, mazzo a sinistra e proprietà della carta a destra](docs/screenshots/editor.jpg)

## Download e installazione

Scarica l’installer adatto al tuo computer dalla [pagina delle release](https://github.com/StefanoVe/mtg-proxy-builder/releases/latest).

| Sistema | File da scaricare |
| --- | --- |
| macOS con Apple Silicon (serie M) | `-arm64.dmg` |
| macOS con processore Intel | `-x64.dmg` |
| Windows a 64 bit | `-x64.exe` |

Gli installer non sono firmati né notarizzati, quindi al primo avvio il sistema può mostrare un avviso.

- **macOS:** apri il DMG e trascina l’app in Applicazioni. Se macOS blocca l’apertura, clicca con il tasto destro sull’app, scegli **Apri** e conferma.
- **Windows:** avvia l’installer. Se compare SmartScreen, scegli **Ulteriori informazioni** e poi **Esegui comunque**.

### Aggiornamenti

Quando esce una nuova versione, l’app mostra un avviso con l’avanzamento del download. Cliccalo per aggiornare: l’app si chiude, si sostituisce con la nuova versione e si riapre da sola.

## Come funziona

La lingua (**Italiano** o **English**) si sceglie dalla barra superiore. Al primo avvio l’app usa quella del sistema, se disponibile. I progetti e le immagini scaricate restano sul tuo computer.

1. **Importa il mazzo.** Cerca una carta su Scryfall oppure incolla una lista, con quantità, set e numero di collezione, per esempio `2 Lightning Bolt (2X2) 117`. Puoi cercare tra le carte già aggiunte e filtrarle per modificate o non modificate.
2. **Scegli l’edizione.** Per ogni carta puoi sfogliare le stampe disponibili, con la loro cornice originale, e sceglierne una.
3. **Personalizza.** Modifica nome, tipo, testo e costo di mana, oppure trascina un PNG, JPEG o WebP sull’anteprima per cambiare l’illustrazione. Ritaglio e zoom si regolano dalla scheda **Illustrazione**. Nel testo puoi usare simboli come `{T}`, `{W/U}` o `{U/P}`.
4. **Rifinisci la cornice.** Da **Editor cornici** sposti e ridimensioni ogni elemento, con guide di allineamento, regoli colori, ombre e sfocature, e puoi nascondere elementi su certe carte, per esempio le Terre. Colori e riquadri di forza e costituzione, fedeltà e difesa sono personalizzabili. Puoi salvare preset o importare **Set di cornici** (sei PNG trasparenti, uno per colore) e applicarli a tutto il mazzo.
5. **Controlla.** Tieni premuto il pulsante di confronto per vedere la carta originale. Annulla e ripeti sono sempre disponibili con ⌘Z / Ctrl+Z.
6. **Modifica più carte insieme.** Seleziona più carte per applicare preset e cornici in blocco. Con la funzione di abbinamento puoi caricare molte illustrazioni, per esempio `Lightning Bolt.jpg`, e assegnarle alle carte dal nome.
7. **Esporta** come PDF da stampare o come immagini.

![Editor cornici con sezioni di personalizzazione e anteprima della carta](docs/screenshots/editor-cornici.jpg)

### Carte a due facce e layout speciali

Per le carte a due facce usa **Fronte** e **Retro** sotto l’anteprima: ogni faccia ha testo, illustrazione e cornice propri. Battaglie e carte split sono mostrate ed esportate in orizzontale e, nel PDF, ruotate per occupare lo spazio di una carta standard.

### Esportazione

![Anteprima del foglio di stampa PDF con segni di taglio e opzioni di esportazione](docs/screenshots/esportazione.jpg)

- **Foglio di stampa:** PDF in formato A4 o Letter, con segni di taglio opzionali. Stampa al **100%** per ottenere carte da 63 × 88 mm. Per le carte a due facce scegli il ribaltamento sul lato lungo.
- **Carte singole:** un file ZIP con PNG o JPG, uno per faccia, con risoluzione e qualità a scelta.
- **Abbondanza (bleed):** da 0 a 10 mm per lato, riempita con specchio dei bordi, sfocatura dell’immagine o un colore.
- **Cosa esportare:** tutte le carte oppure solo quelle selezionate, con retro e copie configurabili, fino a 1500 copie per esportazione.

## Integrazione MCP (facoltativa)

Questa sezione è per chi vuole usare l’app da assistenti AI compatibili con MCP, come Claude Desktop.

MTG Proxy Builder include un server MCP locale su `stdio`. Il client avvia una seconda istanza senza finestra visibile. Il server usa la stessa libreria locale dell’editor e può funzionare con l’editor aperto.

Nel client MCP aggiungi una configurazione come questa, usando il percorso assoluto dell’eseguibile installato.

```json
{
  "mcpServers": {
    "mtg-proxy-builder": {
      "command": "/Applications/MTG Proxy Builder.app/Contents/MacOS/MTG Proxy Builder",
      "args": ["--mcp"]
    }
  }
}
```

Su Windows imposta `command` sul percorso di `MTG Proxy Builder.exe`, con i backslash raddoppiati nel JSON. Per avviare il server dal repository, esegui `npm ci` e `npm run build`, poi usa `npm` come comando e `["--prefix", "/percorso/assoluto/mtg-proxy-builder", "--silent", "run", "mcp"]` come argomenti.

| Strumenti | Operazioni |
| --- | --- |
| `describe_model`, `get_schema`, `list_fonts`, `list_symbols` | Spiegano come modificare i progetti: regole delle patch, chiavi ammesse, tipi di cornice, zone, valori predefiniti, JSON Schema, font di sistema e simboli. Conviene partire da `describe_model`. |
| `list_projects`, `get_project`, `create_project`, `duplicate_project`, `replace_project`, `delete_project` | Gestiscono la libreria: elenco, lettura, creazione, copia, sovrascrittura e cancellazione dei progetti. |
| `update_project` | Modifica con una merge patch il nome, la cornice condivisa, lo stile per le carte originali modificate, la base Full art e le impostazioni dei modelli. |
| `list_cards`, `get_card` | Elencano le carte con filtro per testo o stato di modifica e leggono una carta, anche con la cornice del progetto già applicata. |
| `add_cards`, `add_card`, `add_custom_card`, `change_printing`, `move_card`, `remove_cards` | Aggiungono carte da una lista, da un'edizione Scryfall o in bianco, cambiano edizione, riordinano e rimuovono. |
| `update_cards`, `reset_card`, `copy_card_style` | Modificano più carte con la stessa patch (testi, copie, illustrazione, ritaglio, cornice, zone, elementi nascosti, stili del testo, forza e costituzione, divisori, specchio della cornice), ripristinano il fronte o il retro e copiano lo stile da una carta ad altre. |
| `save_preset`, `delete_preset`, `save_frame_set`, `delete_frame_set` | Creano, aggiornano ed eliminano preset di cornice e set di cornici. |
| `search_cards`, `list_printings`, `get_printing` | Cercano carte, edizioni e dettagli su Scryfall. |
| `parse_decklist`, `import_decklist` | Controllano le righe offline o importano la lista da Scryfall in un nuovo progetto. Usa `allowPartial: true` per salvare le righe riuscite anche in presenza di errori. |
| `import_image`, `import_image_data`, `apply_artwork_folder`, `list_assets`, `get_asset` | Importano immagini da file o base64, assegnano a una cartella di illustrazioni o cornici le carte con lo stesso nome, elencano e mostrano le immagini usate da un progetto. |
| `render_card` | Restituisce l'immagine PNG di una faccia, disegnata come verrà stampata, per controllare le modifiche. |
| `save_project_copy` | Salva un progetto completo con un nuovo ID. |
| `export_pdf`, `export_cards` | Esportano un progetto salvato in PDF A4 o Letter oppure in uno ZIP con PNG o JPG, anche solo per le carte indicate in `cardIds`. Indica un nuovo percorso assoluto in una cartella esistente. |

Le modifiche valgono sui file del progetto e sono controllate con lo stesso schema dell'editor. Le immagini indicate devono essere già state importate. L'editor tiene il progetto aperto in memoria e lo salva a ogni modifica: dopo una modifica via MCP riapri il progetto (cambia progetto e torna indietro, oppure riavvia l'editor) e non modificare lo stesso progetto da entrambe le parti contemporaneamente.

I nuovi progetti compaiono nell’elenco quando l’editor torna in primo piano. Lo smoke test MCP si avvia con `npm run build && npm run test:mcp`.

## Per sviluppatori

Con Node.js 24:

```sh
npm ci
npm run dev
```

- `npm test` verifica parsing, abbinamenti, immagini e impaginazione.
- `npm run build && npm run test:desktop` prova l’editor Electron con un catalogo di test, esporta un PDF e uno ZIP e riapre il progetto offline.
- `npm run dist:mac` genera i DMG per Apple Silicon e Intel su macOS. `npm run dist:win` genera l’installer NSIS x64 su Windows.

Il workflow [Desktop builds and releases](.github/workflows/desktop.yml) prova i pacchetti per tutte e tre le piattaforme sulle pull request e sui push a `main`. Dopo ogni push riuscito su `main`, pubblica i tre installer in un’unica release con un tag nel formato `v<versione>-build.<numero>`. Puoi anche avviare manualmente la build dalla scheda Actions.

## Crediti

Le immagini di catalogo e i simboli provengono da Scryfall. Magic: The Gathering e i suoi simboli appartengono a Wizards of the Coast. [Catalogo dei simboli](https://api.scryfall.com/symbology)
