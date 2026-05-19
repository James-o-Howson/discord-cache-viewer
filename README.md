# Discord Cache Viewer

Browse, view, and save images, GIFs and videos from your Discord desktop cache.

Discord stores a local copy of every image, GIF and video you see. This app lets you browse that cache in a gallery view, save files you want to keep, and favourite items so they're preserved even after Discord clears its cache.

## Features

- **Gallery view** — thumbnail grid sorted by most recent, filterable by Images / GIFs / Videos
- **Lightbox** — full-size preview with keyboard navigation (arrow keys, Esc)
- **Save files** — export any cached file to disk with its correct extension
- **Favourites** — star items to pin them; they're automatically backed up so they survive Discord clearing its cache
- **Categories** — organise favourites into named categories
- **Backup folder** — configurable backup location, with one-click "back up all favourites"
- **Auto-loads** your Discord cache on startup (Windows: `%AppData%\discord\Cache\Cache_Data`)

## Download

Go to the [Releases](../../releases) page and download the installer for your platform.

| Platform | File |
|----------|------|
| Windows  | `Discord-Cache-Viewer-Setup-x.x.x.exe` |

Run the installer and launch **Discord Cache Viewer** from the Start Menu or desktop shortcut.

## Usage

1. Launch the app — it will try to auto-detect your Discord cache folder
2. If not detected, click **Browse…** and navigate to your Discord `Cache_Data` folder
   - Default location: `C:\Users\<you>\AppData\Roaming\discord\Cache\Cache_Data`
3. Click any thumbnail to open it in the lightbox
4. Click **♡** to favourite an item (it will be backed up automatically)
5. Use the **Favourites** button to see your saved items, organised by category

### Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Ctrl+O` | Browse for cache folder |
| `Ctrl+R` | Reload folder |
| `Ctrl+S` | Save open file |
| `Ctrl+1` | Gallery view |
| `Ctrl+2` | Favourites view |
| `Ctrl+Shift+A/I/G/V` | Filter All / Images / GIFs / Videos |
| `←` `→` | Previous / next item in lightbox |
| `Esc` | Close lightbox |

## Building from source

Requirements: [Node.js](https://nodejs.org) 18+

```bash
git clone https://github.com/YOUR_USERNAME/discord-cache-viewer.git
cd discord-cache-viewer
npm install
npm start
```

To build a distributable installer:

```bash
npm run build        # current platform
npm run build:win    # Windows NSIS installer
npm run build:mac    # macOS DMG
npm run build:linux  # Linux AppImage
```

Output is written to the `dist/` folder.

## License

MIT — see [LICENSE](LICENSE)
