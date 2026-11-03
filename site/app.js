// PDF Annotator: a thin page around the EmbedPDF viewer.
// Everything runs in the browser. PDFs are read from the user's device,
// annotated in memory, and saved back to the device as a download.

import EmbedPDF from './vendor/embedpdf/embedpdf.js';
import config from './config.js';

const NAME_KEY = 'pdf-annotator:name';
const siteRoot = new URL('./', document.baseURI);
const asset = (path) => new URL(path, siteRoot).href;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const ui = {
  landing: $('[data-landing]'),
  dropOverlay: $('[data-drop-overlay]'),
  fileInput: $('[data-file-input]'),
  openButtons: $$('[data-open]'),
  downloadButton: $('[data-download]'),
  nameInputs: $$('[data-name-input]'),
  status: $('[data-status]'),
  error: $('[data-error]'),
  viewer: $('#viewer'),
};

// ---------- Site settings ----------

document.title = config.appName;
$('[data-app-name]').textContent = config.appName;
if (config.owner) {
  const owner = $('[data-owner]');
  owner.textContent = config.owner;
  owner.hidden = false;
}
if (config.helpUrl) {
  const help = $('[data-help-link]');
  help.href = config.helpUrl;
  help.hidden = false;
}

// ---------- Student name (kept in this browser only) ----------

function readSavedName() {
  try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; }
}
function saveName(value) {
  try { localStorage.setItem(NAME_KEY, value); } catch { /* storage blocked: name lasts for this visit */ }
}

let studentName = readSavedName();
const authorName = () => studentName.trim() || config.defaultAuthor;

for (const input of ui.nameInputs) {
  input.value = studentName;
  input.addEventListener('input', () => {
    studentName = input.value;
    for (const other of ui.nameInputs) if (other !== input) other.value = studentName;
    saveName(studentName.trim());
    applyAuthor();
  });
}

// ---------- Fallback fonts, served from this site ----------

// PDFs that use fonts they don't contain need substitutes. By default EmbedPDF
// fetches these from a public CDN; we serve our own copies so the page makes
// no third-party requests. If the manifest is missing, fallback is switched off.
async function loadFontFallback() {
  try {
    const res = await fetch(asset('vendor/fonts/fonts.json'));
    if (!res.ok) return null;
    const manifest = await res.json();
    const fonts = {};
    for (const [charset, { dir, files }] of Object.entries(manifest.charsets)) {
      fonts[charset] = files.map((f) => ({
        url: asset(`vendor/fonts/${dir}/${f.file}`),
        weight: f.weight,
        italic: Boolean(f.italic),
      }));
    }
    return { fonts };
  } catch {
    return null;
  }
}

// ---------- Viewer ----------

const theme = {
  preference: 'system',
  light: {
    background: { app: '#e9edf3' },
    accent: {
      primary: '#2457c5',
      primaryHover: '#1d47a3',
      primaryActive: '#183b88',
      primaryLight: '#e3ebfb',
      primaryForeground: '#ffffff',
    },
  },
  dark: {
    background: { app: '#0f1522' },
    accent: {
      primary: '#7ea6ff',
      primaryHover: '#9bbaff',
      primaryActive: '#b5cbff',
      primaryLight: '#1d2b4a',
      primaryForeground: '#0f1522',
    },
  },
};

let registry, docs, exporter, annotations;

try {
  const container = EmbedPDF.init({
    type: 'container',
    target: ui.viewer,
    wasmUrl: asset('vendor/embedpdf/pdfium.wasm'),
    fontFallback: await loadFontFallback(),
    fonts: {
      ui: { family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', stylesheetUrl: null },
      signature: null,
    },
    stamp: { manifests: [] },
    theme,
    tabBar: 'multiple',
    // The header's Download button replaces the viewer's own, so there is one
    // way to save and the "not downloaded yet" reminder stays accurate.
    disabledCategories: [...config.disabledFeatures, 'document-export'],
    annotations: { annotationAuthor: authorName() },
  });

  registry = await container.registry;
  docs = registry.getPlugin('document-manager').provides();
  exporter = registry.getPlugin('export').provides();
  annotations = registry.getPlugin('annotation').provides();
} catch (err) {
  console.error(err);
  showError('The PDF viewer could not start in this browser. Try an up-to-date version of Chrome, Edge, Firefox or Safari.');
  for (const b of ui.openButtons) b.disabled = true;
}

function applyAuthor() {
  // New comments pick up the author from the plugin's config at the moment they are created.
  const plugin = registry?.getPlugin('annotation');
  if (plugin?.config) plugin.config.annotationAuthor = authorName();
}
applyAuthor();

// ---------- Tracking what still needs downloading ----------

const unsaved = new Set();          // document ids changed since their last download
const downloadedAt = new Map();     // document id -> time of last download

annotations?.onAnnotationEvent((event) => {
  if (event.type === 'create' || event.type === 'update' || event.type === 'delete') {
    unsaved.add(event.documentId);
    refreshStatus();
  }
});

// The landing sheet shows until a document is open; the header controls show after.
function showLanding(show) {
  ui.landing.hidden = !show;
  document.body.dataset.view = show ? 'landing' : 'document';
}
showLanding(true);

docs?.onDocumentOpened(() => {
  clearError();
  showLanding(false);
  ui.viewer.focus();
  refreshStatus();
});

docs?.onDocumentClosed((id) => {
  unsaved.delete(id);
  downloadedAt.delete(id);
  if (docs.getDocumentCount() === 0) showLanding(true);
  refreshStatus();
});

docs?.onActiveDocumentChanged(refreshStatus);

docs?.onDocumentError((event) => {
  showError(`That file couldn't be opened${event.message ? ` (${event.message})` : ''}. Check it's a PDF and try again.`);
});

function refreshStatus() {
  const id = docs?.getActiveDocumentId();
  ui.downloadButton.disabled = !id || !docs.getDocument(id);

  if (!id) {
    setStatus('', '');
  } else if (unsaved.has(id)) {
    setStatus('Not downloaded yet', 'unsaved');
  } else if (downloadedAt.has(id)) {
    const time = downloadedAt.get(id).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setStatus(`Downloaded ${time}`, 'saved');
  } else {
    setStatus('', '');
  }
}

function setStatus(text, state) {
  ui.status.textContent = text;
  ui.status.dataset.state = state;
}

// Warn before leaving with annotations that haven't been downloaded.
window.addEventListener('beforeunload', (event) => {
  if (unsaved.size > 0) {
    event.preventDefault();
    event.returnValue = '';
  }
});

// ---------- Opening files ----------

for (const button of ui.openButtons) {
  button.addEventListener('click', () => ui.fileInput.click());
}

ui.fileInput.addEventListener('change', () => {
  openFiles(ui.fileInput.files);
  ui.fileInput.value = '';
});

async function openFiles(fileList) {
  if (!docs) return;
  for (const file of Array.from(fileList || [])) {
    if (!(await looksLikePdf(file))) {
      showError(`"${file.name}" isn't a PDF. Choose a file ending in .pdf.`);
      continue;
    }
    const buffer = await file.arrayBuffer();
    docs.openDocumentBuffer({ buffer, name: file.name }).wait(
      () => {},
      (err) => showError(`"${file.name}" couldn't be opened. ${err?.reason?.message || 'The file may be damaged.'}`),
    );
  }
}

async function looksLikePdf(file) {
  // Check the file's first bytes rather than trusting its name or type.
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const text = new TextDecoder('latin1').decode(head);
  return text.includes('%PDF-');
}

// Drag and drop anywhere on the page.
let dragDepth = 0;
const carriesFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');

window.addEventListener('dragenter', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dragDepth += 1;
  ui.dropOverlay.hidden = false;
});
window.addEventListener('dragover', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
});
window.addEventListener('dragleave', (event) => {
  if (!carriesFiles(event)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) ui.dropOverlay.hidden = true;
});
window.addEventListener('drop', (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  event.stopPropagation();
  dragDepth = 0;
  ui.dropOverlay.hidden = true;
  openFiles(event.dataTransfer.files);
}, true);

// ---------- Downloading ----------

ui.downloadButton.addEventListener('click', downloadActive);

async function downloadActive() {
  const id = docs?.getActiveDocumentId();
  if (!id) return;

  ui.downloadButton.disabled = true;
  setStatus('Preparing download…', '');
  try {
    await annotations.forDocument(id).commit().toPromise();
    const buffer = await exporter.forDocument(id).saveAsCopy().toPromise();
    const name = docs.getDocumentState(id)?.name || 'document.pdf';
    saveFile(new Blob([buffer], { type: 'application/pdf' }), annotatedFileName(name));
    unsaved.delete(id);
    downloadedAt.set(id, new Date());
  } catch (err) {
    console.error(err);
    showError('The annotated PDF could not be created. Your changes are still here; try Download again.');
  } finally {
    refreshStatus();
  }
}

function annotatedFileName(original) {
  const base = original.replace(/\.pdf$/i, '').replace(/ \((annotated|.+ annotated)\)$/i, '');
  const who = studentName.trim().replace(/[\\/:*?"<>|]+/g, '').slice(0, 40);
  return who ? `${base} (${who} annotated).pdf` : `${base} (annotated).pdf`;
}

function saveFile(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------- Errors ----------

function showError(message) {
  if (!ui.landing.hidden) {
    ui.error.textContent = message;
    ui.error.hidden = false;
  } else {
    setStatus(message, 'error');
  }
}

function clearError() {
  ui.error.hidden = true;
  ui.error.textContent = '';
}

// Expose a small hook for automated tests and debugging in the console.
window.pdfAnnotator = { registry, unsaved };
