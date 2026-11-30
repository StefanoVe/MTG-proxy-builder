# MTG Proxy Builder

Create and print Magic: The Gathering proxies on macOS and Windows. Import a decklist, customize your cards, and take the deck to paper or export it as images.

[Download the latest release](https://github.com/StefanoVe/mtg-proxy-builder/releases/latest) · [All versions](https://github.com/StefanoVe/mtg-proxy-builder/releases)

![Editor with Lightning Bolt selected, deck on the left and card properties on the right](docs/screenshots/editor.jpg)

## Download and installation

Download the installer for your computer from the [releases page](https://github.com/StefanoVe/mtg-proxy-builder/releases/latest).

| System | File to download |
| --- | --- |
| macOS with Apple Silicon (M series) | `-arm64.dmg` |
| macOS with an Intel processor | `-x64.dmg` |
| Windows 64-bit | `-x64.exe` |

The installers are neither signed nor notarized, so the system may show a warning on first launch.

- **macOS:** open the DMG and drag the app to Applications. If macOS blocks it, right-click the app, choose **Open** and confirm.
- **Windows:** run the installer. If SmartScreen appears, choose **More info** and then **Run anyway**.

### Updates

When a new version is released, the app shows a notice with the download progress. Click it to update: the app closes, replaces itself with the new version and reopens on its own.

## How it works

The language (**Italiano** or **English**) is chosen from the top bar. On first launch the app uses the system language, if available. Your projects and downloaded images stay on your computer.

1. **Import the deck.** Search for a card on Scryfall or paste a list with quantities, set and collector number, for example `2 Lightning Bolt (2X2) 117`. You can search among the cards already added and filter them by edited or unedited.
2. **Choose the printing.** For each card you can browse the available printings, with their original frame, and pick one.
3. **Customize.** Edit name, type, text and mana cost, or drag a PNG, JPEG or WebP onto the preview to change the artwork. Crop and zoom are adjusted from the **Artwork** tab. In text you can use symbols such as `{T}`, `{W/U}` or `{U/P}`.
4. **Refine the frame.** In the **Frame editor** you move and resize each element with alignment guides, adjust colors, shadows and blurs, and hide elements on certain cards, for example Lands. Colors and boxes for power and toughness, loyalty and defense are customizable. You can save presets or import **Frame sets** (six transparent PNGs, one per color) and apply them to the whole deck.
5. **Check.** Hold the compare button to see the original card. Undo and redo are always available with ⌘Z / Ctrl+Z.
6. **Edit several cards at once.** Select multiple cards to apply presets and frames in bulk. With the matching feature you can load many artworks, for example `Lightning Bolt.jpg`, and assign them to cards by name.
7. **Export** as a PDF to print or as images.

![Frame editor with customization sections and card preview](docs/screenshots/editor-cornici.jpg)

### Double-faced cards and special layouts

For double-faced cards use **Front** and **Back** under the preview: each face has its own text, artwork and frame. Battles and split cards are shown and exported in landscape and, in the PDF, rotated to fit the space of a standard card.

### Export

![Print sheet PDF preview with cut marks and export options](docs/screenshots/esportazione.jpg)

- **Print sheet:** A4 or Letter PDF, with optional cut marks. Print at **100%** to get 63 × 88 mm cards. For double-faced cards, choose flipping on the long edge.
- **Single cards:** a ZIP file with PNG or JPG, one per face, with resolution and quality of your choice.

![Card images ZIP export dialog with format, resolution and bleed options](docs/screenshots/esportazione-zip.jpg)

- **Bleed:** 0 to 10 mm per side, filled with edge mirroring, image blur or a color.
- **What to export:** all cards or only the selected ones, with configurable backs and copies, up to 1500 copies per export.

## MCP integration (optional)

This section is for those who want to use the app from MCP-compatible AI assistants, such as Claude Desktop.

MTG Proxy Builder includes a local MCP server over `stdio`. The client starts a second instance with no visible window. The server uses the same local library as the editor and can run while the editor is open.

In the MCP client, add a configuration like this, using the absolute path of the installed executable.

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

On Windows, set `command` to the path of `MTG Proxy Builder.exe`, with backslashes doubled in the JSON. To start the server from the repository, run `npm ci` and `npm run build`, then use `npm` as the command and `["--prefix", "/absolute/path/to/mtg-proxy-builder", "--silent", "run", "mcp"]` as the arguments.

| Tools | Operations |
| --- | --- |
| `describe_model`, `get_schema`, `list_fonts`, `list_symbols` | Explain how to edit projects: patch rules, allowed keys, frame types, zones, defaults, JSON Schema, system fonts and symbols. Start with `describe_model`. |
| `list_projects`, `get_project`, `create_project`, `duplicate_project`, `replace_project`, `delete_project` | Manage the library: list, read, create, copy, overwrite and delete projects. |
| `update_project` | Uses a merge patch to change the name, the shared frame, the style for edited original cards, the Full art base and the template settings. |
| `list_cards`, `get_card` | List cards with a text or edit-state filter and read a card, optionally with the project frame already applied. |
| `add_cards`, `add_card`, `add_custom_card`, `change_printing`, `move_card`, `remove_cards` | Add cards from a list, from a Scryfall printing or blank, change printing, reorder and remove. |
| `update_cards`, `reset_card`, `copy_card_style` | Edit several cards with the same patch (texts, copies, artwork, crop, frame, zones, hidden elements, text styles, power and toughness, dividers, frame mirroring), restore the front or back, and copy the style from one card to others. |
| `save_preset`, `delete_preset`, `save_frame_set`, `delete_frame_set` | Create, update and delete frame presets and frame sets. |
| `search_cards`, `list_printings`, `get_printing` | Search cards, printings and details on Scryfall. |
| `parse_decklist`, `import_decklist` | Check lines offline or import the list from Scryfall into a new project. Use `allowPartial: true` to save the successful lines even when there are errors. |
| `import_image`, `import_image_data`, `apply_artwork_folder`, `list_assets`, `get_asset` | Import images from a file or base64, assign a folder of artworks or frames to the cards with the same name, and list and show the images used by a project. |
| `render_card` | Returns the PNG image of a face, drawn as it will be printed, to check edits. |
| `save_project_copy` | Saves a complete project with a new ID. |
| `export_pdf`, `export_cards` | Export a saved project as an A4 or Letter PDF or as a ZIP with PNG or JPG, optionally only for the cards given in `cardIds`. Provide a new absolute path in an existing folder. |

Changes apply to the project files and are validated with the same schema as the editor. Referenced images must already have been imported. The editor keeps the project open in memory and saves it on every change: after an MCP edit, reopen the project (switch project and come back, or restart the editor) and do not edit the same project from both sides at the same time.

New projects appear in the list when the editor returns to the foreground. The MCP smoke test is run with `npm run build && npm run test:mcp`.

## For developers

With Node.js 24:

```sh
npm ci
npm run dev
```

- `npm test` checks parsing, matching, images and layout.
- `npm run build && npm run test:desktop` exercises the Electron editor with a test catalog, exports a PDF and a ZIP, and reopens the project offline.
- `npm run dist:mac` builds the DMGs for Apple Silicon and Intel on macOS. `npm run dist:win` builds the x64 NSIS installer on Windows.

The [Desktop builds and releases](.github/workflows/desktop.yml) workflow tests the packages for all three platforms on pull requests and on pushes to `main`. After every successful push to `main`, it publishes the three installers in a single release tagged `v<version>-build.<number>`. You can also start the build manually from the Actions tab.

## Credits

Catalog images and symbols come from Scryfall. Magic: The Gathering and its symbols belong to Wizards of the Coast. [Symbol catalog](https://api.scryfall.com/symbology)
