const SVG_CHECK   = `<svg width="12" height="12" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
const SVG_WARNING = `<svg width="12" height="12" viewBox="0 0 24 24"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`;

// ── DOM refs ──────────────────────────────────────────────────────────────────
const galleryEl    = document.getElementById('gallery');
const emptyState   = document.getElementById('empty-state');
const lightbox     = document.getElementById('lightbox');
const lightboxMedia= document.getElementById('lightbox-media');
const lightboxTitle= document.getElementById('lightbox-title');
const lightboxInfo = document.getElementById('lightbox-info');
const lightboxCats = document.getElementById('lightbox-cats');
const lightboxChips= document.getElementById('lightbox-cat-chips');
const lightboxSel  = document.getElementById('lightbox-cat-select');
const folderInput  = document.getElementById('folder-input');
const scanBar      = document.getElementById('scan-bar');
const scanBarFill  = document.getElementById('scan-bar-fill');
const scanLabel    = document.getElementById('scan-label');
const favView      = document.getElementById('favourites-view');
const favGalleryEl = document.getElementById('fav-gallery');
const favEmpty     = document.getElementById('fav-empty');
const favCatList   = document.getElementById('fav-cat-list');
const catPopover   = document.getElementById('cat-popover');
const catPopoverInput = document.getElementById('cat-popover-input');
const btnFavToggle = document.getElementById('btn-fav-toggle');
const btnFavLabel  = document.getElementById('btn-fav-label');
const btnFavView      = document.getElementById('btn-fav-view');
const favSourceBadge  = document.getElementById('fav-source-badge');
const newCatForm      = document.getElementById('new-cat-form');
const newCatInput     = document.getElementById('new-cat-input');
const btnNewCat       = document.getElementById('btn-new-cat');

const ITEM_MIN = 160, GAP = 8, PAD = 12, ROW_BUFFER = 3;

let allFiles = [], filteredFiles = [], currentFilter = 'all';
let activeLightboxFile = null;
let vgrid = null, favVgrid = null;
let currentView = 'gallery';   // 'gallery' | 'favourites'
let activeFavCat = '';          // '' = all favourites
let favs = { items: {}, categories: [] };

// ── Virtual Grid ──────────────────────────────────────────────────────────────
class VirtualGrid {
  constructor(container, items) {
    this.container = container;
    this.items = items;
    this.rendered = new Map();
    this.phantom = document.createElement('div');
    container.innerHTML = '';
    container.appendChild(this.phantom);
    this._onScroll = () => this._render();
    this._onResize = () => { this._calc(); this._render(); };
    container.addEventListener('scroll', this._onScroll);
    window.addEventListener('resize', this._onResize);
    this._calc(); this._render();
  }
  _calc() {
    const cw = this.container.clientWidth - PAD * 2;
    this.cols = Math.max(1, Math.floor((cw + GAP) / (ITEM_MIN + GAP)));
    this.itemSize = Math.floor((cw - (this.cols - 1) * GAP) / this.cols);
    this.rowH = this.itemSize + GAP;
    this.totalRows = Math.ceil(this.items.length / this.cols);
    this.phantom.style.height = (PAD + this.totalRows * this.rowH) + 'px';
  }
  _render() {
    const st = this.container.scrollTop, vh = this.container.clientHeight;
    const first = Math.max(0, Math.floor(st / this.rowH) - ROW_BUFFER);
    const last  = Math.min(this.totalRows - 1, Math.ceil((st + vh) / this.rowH) + ROW_BUFFER);
    for (const [idx, el] of this.rendered) {
      if (Math.floor(idx / this.cols) < first || Math.floor(idx / this.cols) > last) {
        el.remove(); this.rendered.delete(idx);
      }
    }
    for (let r = first; r <= last; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        if (idx >= this.items.length || this.rendered.has(idx)) continue;
        const el = buildThumbItem(this.items[idx]);
        el.style.left = (PAD + c * (this.itemSize + GAP)) + 'px';
        el.style.top  = (PAD + r * this.rowH) + 'px';
        el.style.width = el.style.height = this.itemSize + 'px';
        this.phantom.appendChild(el);
        this.rendered.set(idx, el);
      }
    }
  }
  appendItems(items) { this.items = this.items.concat(items); this._calc(); this._render(); }
  replaceItems(items) {
    this.items = items;
    for (const el of this.rendered.values()) el.remove();
    this.rendered.clear();
    this._calc(); this.container.scrollTop = 0; this._render();
  }
  setItems(items) { this.replaceItems(items); }
  destroy() {
    this.container.removeEventListener('scroll', this._onScroll);
    window.removeEventListener('resize', this._onResize);
  }
}

// ── Thumbnail builder ─────────────────────────────────────────────────────────
function getCategory(mime) {
  if (mime === 'image/gif') return 'gif';
  if (mime.startsWith('video/')) return 'video';
  return 'image';
}

function buildThumbItem(fileInfo) {
  const cat = getCategory(fileInfo.mime);
  const src = `cacheviewer://${fileInfo.filename}`;
  const item = document.createElement('div');
  item.className = 'thumb-item';

  if (cat === 'video') {
    const v = document.createElement('video');
    v.src = src; v.muted = true; v.preload = 'metadata';
    v.addEventListener('loadedmetadata', () => { v.currentTime = 0.1; });
    item.appendChild(v);
    const ov = document.createElement('div');
    ov.className = 'play-overlay';
    ov.innerHTML = `<svg width="36" height="36" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>`;
    item.appendChild(ov);
  } else {
    const img = document.createElement('img');
    img.src = src; img.alt = ''; img.loading = 'lazy';
    item.appendChild(img);
  }

  const badge = document.createElement('span');
  badge.className = 'thumb-type-badge';
  badge.textContent = fileInfo.ext;
  item.appendChild(badge);

  // Heart button
  const heart = document.createElement('button');
  heart.className = 'thumb-heart' + (favs.items[fileInfo.filename] ? ' is-fav' : '');
  heart.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  heart.title = favs.items[fileInfo.filename] ? 'Remove from favourites' : 'Add to favourites';
  heart.addEventListener('click', async (e) => {
    e.stopPropagation();
    favs = await window.cacheAPI.toggleFav(fileInfo);
    const isFav = !!favs.items[fileInfo.filename];
    heart.classList.toggle('is-fav', isFav);
    heart.title = isFav ? 'Remove from favourites' : 'Add to favourites';
    document.getElementById('count-favs').textContent = Object.keys(favs.items).length;
    refreshBackupPanel();
    if (currentView === 'favourites') refreshFavView();
  });
  item.appendChild(heart);

  item.addEventListener('click', () => openLightbox(fileInfo));
  return item;
}

// ── Lightbox ──────────────────────────────────────────────────────────────────
function updateSourceBadge(fileInfo) {
  const favItem = favs.items[fileInfo?.filename];
  if (!favItem) { favSourceBadge.className = 'hidden'; return; }

  const inCache  = allFiles.some(f => f.filename === fileInfo.filename);
  const inBackup = !!favItem.backedUp;

  if (inCache && inBackup) {
    favSourceBadge.innerHTML = SVG_CHECK + 'Cached &amp; backed up';
    favSourceBadge.className = 'status-both';
  } else if (inBackup) {
    favSourceBadge.innerHTML = SVG_WARNING + 'Backup only';
    favSourceBadge.className = 'status-backup-only';
  } else if (inCache) {
    favSourceBadge.innerHTML = SVG_WARNING + 'Not backed up';
    favSourceBadge.className = 'status-backup-only';
  } else {
    favSourceBadge.className = 'hidden';
  }
}

function renderLightboxCats() {
  const item = favs.items[activeLightboxFile?.filename];
  if (!item) { lightboxCats.classList.add('hidden'); return; }
  lightboxCats.classList.remove('hidden');

  // Chips for assigned categories
  lightboxChips.innerHTML = '';
  for (const cat of (item.categories || [])) {
    const chip = document.createElement('div');
    chip.className = 'cat-chip';
    chip.innerHTML = `<span>${cat}</span>`;
    const rm = document.createElement('button');
    rm.textContent = '✕';
    rm.addEventListener('click', async () => {
      const newCats = item.categories.filter(c => c !== cat);
      favs = await window.cacheAPI.setItemCats(activeLightboxFile.filename, newCats);
      renderLightboxCats();
      if (currentView === 'favourites') refreshFavView();
    });
    chip.appendChild(rm);
    lightboxChips.appendChild(chip);
  }

  // Dropdown for adding categories
  lightboxSel.innerHTML = '<option value="">＋ Add to category…</option>';
  const assigned = new Set(item.categories || []);
  for (const cat of favs.categories) {
    if (!assigned.has(cat)) {
      const opt = document.createElement('option');
      opt.value = cat; opt.textContent = cat;
      lightboxSel.appendChild(opt);
    }
  }
}

function openLightbox(fileInfo) {
  activeLightboxFile = fileInfo;
  const cat = getCategory(fileInfo.mime);
  const src = `cacheviewer://${fileInfo.filename}`;
  lightboxMedia.innerHTML = '';
  if (cat === 'video') {
    const v = document.createElement('video');
    v.src = src; v.controls = true; v.autoplay = true; v.loop = true;
    lightboxMedia.appendChild(v);
  } else {
    const img = document.createElement('img');
    img.src = src; img.alt = '';
    lightboxMedia.appendChild(img);
  }
  lightboxTitle.textContent = fileInfo.filename;
  lightboxInfo.textContent = `${fileInfo.mime} · ${formatSize(fileInfo.size)}`;

  const isFav = !!favs.items[fileInfo.filename];
  btnFavToggle.classList.toggle('is-fav', isFav);
  btnFavLabel.textContent = isFav ? 'Unfavourite' : 'Favourite';

  updateSourceBadge(fileInfo);

  renderLightboxCats();
  lightbox.classList.remove('hidden');
}

function closeLightbox() {
  lightboxMedia.innerHTML = '';
  activeLightboxFile = null;
  lightbox.classList.add('hidden');
}

document.getElementById('lightbox-backdrop').addEventListener('click', closeLightbox);
document.getElementById('btn-lightbox-close').addEventListener('click', closeLightbox);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeLightbox(); catPopover.classList.add('hidden'); } });
document.getElementById('btn-save').addEventListener('click', async () => {
  if (activeLightboxFile) await window.cacheAPI.saveFile(activeLightboxFile.filename, activeLightboxFile.ext);
});

btnFavToggle.addEventListener('click', async () => {
  if (!activeLightboxFile) return;
  favs = await window.cacheAPI.toggleFav(activeLightboxFile);
  const isFav = !!favs.items[activeLightboxFile.filename];
  btnFavToggle.classList.toggle('is-fav', isFav);
  btnFavLabel.textContent = isFav ? 'Unfavourite' : 'Favourite';
  document.getElementById('count-favs').textContent = Object.keys(favs.items).length;
  refreshBackupPanel();
  updateSourceBadge(activeLightboxFile);
  renderLightboxCats();
  if (currentView === 'favourites') refreshFavView();
});

lightboxSel.addEventListener('change', async () => {
  const cat = lightboxSel.value;
  if (!cat || !activeLightboxFile) return;
  const item = favs.items[activeLightboxFile.filename];
  if (!item) return;
  const newCats = [...new Set([...(item.categories || []), cat])];
  favs = await window.cacheAPI.setItemCats(activeLightboxFile.filename, newCats);
  renderLightboxCats();
  if (currentView === 'favourites') refreshFavView();
  lightboxSel.value = '';
});

// ── Gallery filter tabs ───────────────────────────────────────────────────────
function applyFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.filter === filter));
  filteredFiles = filter === 'all' ? allFiles : allFiles.filter(f => getCategory(f.mime) === filter);
  if (vgrid) vgrid.setItems(filteredFiles);
}
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => applyFilter(tab.dataset.filter)));

// ── Favourites view ───────────────────────────────────────────────────────────
function getFavItems() {
  return Object.values(favs.items);
}

function getFavItemsForCat(cat) {
  const all = getFavItems();
  if (!cat) return all;
  return all.filter(f => (f.categories || []).includes(cat));
}

function renderFavSidebar() {
  const all = getFavItems();
  document.getElementById('fav-count-all').textContent = all.length;

  favCatList.innerHTML = '';
  for (const cat of favs.categories) {
    const count = all.filter(f => (f.categories || []).includes(cat)).length;
    const row = document.createElement('div');
    row.className = 'fav-cat-row';

    const btn = document.createElement('button');
    btn.className = 'fav-cat-item' + (activeFavCat === cat ? ' active' : '');
    btn.dataset.cat = cat;
    btn.innerHTML = `
      <svg width="11" height="11" viewBox="0 0 24 24"><path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16z"/></svg>
      <span class="fav-cat-name">${cat}</span>
      <span class="fav-cat-count">${count}</span>`;
    btn.addEventListener('click', () => { activeFavCat = cat; refreshFavView(); });
    row.appendChild(btn);

    const actions = document.createElement('div');
    actions.className = 'fav-cat-row-actions';

    const renBtn = document.createElement('button');
    renBtn.title = 'Rename'; renBtn.textContent = '✎';
    renBtn.addEventListener('click', (e) => { e.stopPropagation(); openCatRename(cat, renBtn); });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete-cat'; delBtn.title = 'Delete'; delBtn.textContent = '✕';
    delBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(`Delete category "${cat}"? Items won't be removed.`)) return;
      favs = await window.cacheAPI.deleteCategory(cat);
      if (activeFavCat === cat) activeFavCat = '';
      renderFavSidebar();
      refreshFavGallery();
      syncLightboxCatSelect();
    });

    actions.append(renBtn, delBtn);
    row.appendChild(actions);
    favCatList.appendChild(row);
  }
}

function refreshFavGallery() {
  const items = getFavItemsForCat(activeFavCat);
  if (items.length === 0) {
    favEmpty.classList.remove('hidden');
    if (favVgrid) { favVgrid.replaceItems([]); }
  } else {
    favEmpty.classList.add('hidden');
    if (!favVgrid) {
      favVgrid = new VirtualGrid(favGalleryEl, items);
    } else {
      favVgrid.replaceItems(items);
    }
  }
}

function refreshFavView() {
  renderFavSidebar();
  refreshFavGallery();
}

// Update the "All Favourites" button active state
function setActiveFavCatBtn(cat) {
  activeFavCat = cat;
  document.querySelectorAll('#fav-sidebar .fav-cat-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cat === cat);
  });
}

document.querySelector('#fav-sidebar .fav-cat-item[data-cat=""]').addEventListener('click', () => {
  setActiveFavCatBtn('');
  refreshFavGallery();
});

function showNewCatForm() {
  newCatForm.classList.remove('hidden');
  btnNewCat.classList.add('hidden');
  newCatInput.value = '';
  newCatInput.focus();
}
function hideNewCatForm() {
  newCatForm.classList.add('hidden');
  btnNewCat.classList.remove('hidden');
}
async function submitNewCat() {
  const name = newCatInput.value.trim();
  if (!name) { hideNewCatForm(); return; }
  favs = await window.cacheAPI.addCategory(name);
  hideNewCatForm();
  renderFavSidebar();
  syncLightboxCatSelect();
}

btnNewCat.addEventListener('click', showNewCatForm);
document.getElementById('new-cat-ok').addEventListener('click', submitNewCat);
document.getElementById('new-cat-cancel').addEventListener('click', hideNewCatForm);
newCatInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') submitNewCat();
  if (e.key === 'Escape') hideNewCatForm();
});

function syncLightboxCatSelect() {
  if (activeLightboxFile) renderLightboxCats();
}

// ── Category rename popover ───────────────────────────────────────────────────
let renamingCat = null;
function openCatRename(cat, anchor) {
  renamingCat = cat;
  catPopoverInput.value = cat;
  const rect = anchor.getBoundingClientRect();
  catPopover.style.top = (rect.bottom + 4) + 'px';
  catPopover.style.left = rect.left + 'px';
  catPopover.classList.remove('hidden');
  catPopoverInput.focus();
  catPopoverInput.select();
}

async function submitRename() {
  const newName = catPopoverInput.value.trim();
  if (!newName || newName === renamingCat) { catPopover.classList.add('hidden'); return; }
  favs = await window.cacheAPI.renameCategory(renamingCat, newName);
  if (activeFavCat === renamingCat) activeFavCat = newName;
  catPopover.classList.add('hidden');
  renderFavSidebar();
  refreshFavGallery();
  syncLightboxCatSelect();
}

document.getElementById('cat-popover-ok').addEventListener('click', submitRename);
catPopoverInput.addEventListener('keydown', e => { if (e.key === 'Enter') submitRename(); });
document.addEventListener('click', e => {
  if (!catPopover.contains(e.target)) catPopover.classList.add('hidden');
}, true);

// ── View toggle ───────────────────────────────────────────────────────────────
function switchView(view) {
  currentView = view;
  const isGallery = view === 'gallery';
  galleryEl.classList.toggle('hidden', !isGallery);
  favView.classList.toggle('hidden', isGallery);
  document.getElementById('filter-tabs').style.display = isGallery ? '' : 'none';
  btnFavView.classList.toggle('active', !isGallery);

  if (!isGallery) {
    refreshFavView();
    if (!favVgrid) favVgrid = new VirtualGrid(favGalleryEl, getFavItemsForCat(activeFavCat));
  }
}

btnFavView.addEventListener('click', () => {
  switchView(currentView === 'favourites' ? 'gallery' : 'favourites');
});

// ── Load folder ───────────────────────────────────────────────────────────────
function updateCounts() {
  const c = { all: allFiles.length, image: 0, gif: 0, video: 0 };
  for (const f of allFiles) c[getCategory(f.mime)]++;
  document.getElementById('count-all').textContent = c.all;
  document.getElementById('count-image').textContent = c.image;
  document.getElementById('count-gif').textContent = c.gif;
  document.getElementById('count-video').textContent = c.video;
}

function loadFolder(dirPath) {
  return new Promise((resolve) => {
    allFiles = [];
    emptyState.classList.add('hidden');
    scanBar.classList.remove('hidden');
    scanLabel.classList.remove('hidden');
    scanBarFill.style.width = '0%';
    scanLabel.textContent = 'Scanning…';

    if (vgrid) vgrid.destroy();
    vgrid = new VirtualGrid(galleryEl, []);

    window.cacheAPI.clearScanListeners();

    window.cacheAPI.onScanProgress(({ done, total, batch }) => {
      const pct = Math.round((done / total) * 100);
      scanBarFill.style.width = pct + '%';
      scanLabel.textContent = `Scanning ${done.toLocaleString()} / ${total.toLocaleString()}`;
      if (batch?.length) {
        allFiles = allFiles.concat(batch);
        updateCounts();
        const matching = currentFilter === 'all' ? batch : batch.filter(f => getCategory(f.mime) === currentFilter);
        if (matching.length) vgrid.appendItems(matching);
      }
    });

    window.cacheAPI.onScanDone((result) => {
      scanBar.classList.add('hidden');
      scanLabel.classList.add('hidden');
      if (result.error) {
        emptyState.querySelector('p').textContent = `Error: ${result.error}`;
        emptyState.classList.remove('hidden');
        resolve(); return;
      }
      allFiles = result.files;
      updateCounts();
      filteredFiles = currentFilter === 'all' ? allFiles : allFiles.filter(f => getCategory(f.mime) === currentFilter);
      vgrid.replaceItems(filteredFiles);
      resolve();
    });

    window.cacheAPI.startScan(dirPath);
  });
}

async function setFolder(dir) {
  if (!dir) return;
  folderInput.value = dir;
  folderInput.title = dir;
  await window.cacheAPI.saveLastDir(dir);
  await loadFolder(dir);
}

document.getElementById('btn-open-folder').addEventListener('click', async () => {
  const dir = await window.cacheAPI.openFolderDialog();
  if (dir) await setFolder(dir);
});

folderInput.addEventListener('keydown', async (e) => {
  if (e.key === 'Enter') { await setFolder(folderInput.value.trim()); folderInput.blur(); }
  if (e.key === 'Escape') folderInput.blur();
});

// ── Backup panel ──────────────────────────────────────────────────────────────
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(2)} MB`;
}

async function refreshBackupPanel() {
  const stats = await window.cacheAPI.getBackupStats();
  document.getElementById('backup-stats').textContent =
    `${stats.count} file${stats.count !== 1 ? 's' : ''} · ${formatSize(stats.size)}`;
  const label = document.getElementById('backup-dir-label');
  label.textContent = stats.dir;
  label.title = stats.dir;
}

document.getElementById('btn-open-backup').addEventListener('click', async () => {
  const stats = await window.cacheAPI.getBackupStats();
  if (stats.count === 0) {
    const btn = document.getElementById('btn-open-backup');
    const orig = btn.textContent;
    btn.textContent = 'Nothing backed up yet';
    setTimeout(() => { btn.textContent = orig; }, 2000);
    return;
  }
  window.cacheAPI.openBackupDir();
});

document.getElementById('btn-change-backup').addEventListener('click', async () => {
  const newDir = await window.cacheAPI.changeBackupDir();
  if (newDir) refreshBackupPanel();
});

document.getElementById('btn-backup-all').addEventListener('click', async () => {
  const btn = document.getElementById('btn-backup-all');
  btn.disabled = true;
  btn.textContent = 'Backing up…';

  const { backed, failed, skipped } = await window.cacheAPI.backupAllFavs();
  // Reload fav data so backedUp flags are current
  favs = await window.cacheAPI.getFavs();
  await refreshBackupPanel();

  if (failed > 0) {
    btn.textContent = `Done — ${backed} backed up, ${failed} failed`;
  } else if (backed > 0) {
    btn.textContent = `Done — ${backed} backed up`;
  } else {
    btn.textContent = 'All already backed up';
  }
  setTimeout(() => {
    btn.textContent = 'Back up all favourites';
    btn.disabled = false;
  }, 3000);
});

// ── Menu commands ─────────────────────────────────────────────────────────────
window.cacheAPI.onMenuCmd(async (id) => {
  switch (id) {
    case 'browse':
      document.getElementById('btn-open-folder').click();
      break;
    case 'reload':
      if (folderInput.value.trim()) await loadFolder(folderInput.value.trim());
      break;
    case 'save':
      if (activeLightboxFile) await window.cacheAPI.saveFile(activeLightboxFile.filename, activeLightboxFile.ext);
      break;
    case 'backup-all':
      document.getElementById('btn-backup-all').click();
      break;
    case 'open-backup':
      document.getElementById('btn-open-backup').click();
      break;
    case 'change-backup':
      document.getElementById('btn-change-backup').click();
      break;
    case 'view-gallery':
      if (currentView !== 'gallery') switchView('gallery');
      break;
    case 'view-favourites':
      if (currentView !== 'favourites') switchView('favourites');
      break;
    case 'filter-all':     applyFilter('all');    break;
    case 'filter-image':   applyFilter('image');  break;
    case 'filter-gif':     applyFilter('gif');    break;
    case 'filter-video':   applyFilter('video');  break;
  }
});

// ── Init ──────────────────────────────────────────────────────────────────────
(async () => {
  favs = await window.cacheAPI.getFavs();
  document.getElementById('count-favs').textContent = Object.keys(favs.items).length;
  refreshBackupPanel();

  const defaultDir = await window.cacheAPI.getDefaultCacheDir();
  if (defaultDir) await setFolder(defaultDir);
})();
