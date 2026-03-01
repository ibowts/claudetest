'use strict';

const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const fileListSection = document.getElementById('file-list-section');
const mergeSection = document.getElementById('merge-section');
const fileList = document.getElementById('file-list');
const fileCount = document.getElementById('file-count');
const mergeBtn = document.getElementById('merge-btn');
const clearBtn = document.getElementById('clear-btn');
const outputName = document.getElementById('output-name');
const status = document.getElementById('status');

let files = []; // [{id, name, pages, path, size}]
let dragSrcIndex = null;

// --- Drop zone events ---
dropZone.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => handleFiles(Array.from(fileInput.files)));

dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  handleFiles(Array.from(e.dataTransfer.files));
});

clearBtn.addEventListener('click', () => {
  files = [];
  renderList();
  showStatus('', '');
});

mergeBtn.addEventListener('click', mergePdfs);

// --- Upload files ---
async function handleFiles(newFiles) {
  const pdfs = newFiles.filter(f => f.name.toLowerCase().endsWith('.pdf'));
  if (pdfs.length === 0) { showStatus('Please select PDF files only.', 'error'); return; }

  showStatus('<span class="spinner"></span>Uploading...', 'info');
  mergeBtn.disabled = true;

  const form = new FormData();
  pdfs.forEach(f => form.append('files', f));

  try {
    const res = await fetch('/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) { showStatus(data.error || 'Upload failed.', 'error'); return; }

    data.files.forEach(f => {
      if (!files.find(x => x.id === f.id)) files.push(f);
    });
    renderList();
    showStatus('', '');
  } catch (e) {
    showStatus('Network error during upload.', 'error');
  } finally {
    mergeBtn.disabled = false;
    fileInput.value = '';
  }
}

// --- Render list ---
function renderList() {
  fileList.innerHTML = '';
  fileCount.textContent = files.length;

  if (files.length === 0) {
    fileListSection.classList.add('hidden');
    mergeSection.classList.add('hidden');
    return;
  }

  fileListSection.classList.remove('hidden');
  if (files.length >= 2) mergeSection.classList.remove('hidden');
  else mergeSection.classList.add('hidden');

  files.forEach((f, i) => {
    const li = document.createElement('li');
    li.className = 'file-item';
    li.draggable = true;
    li.dataset.index = i;
    li.innerHTML = `
      <span class="drag-handle">&#9776;</span>
      <span class="file-icon">&#128196;</span>
      <div class="file-info">
        <div class="file-name" title="${esc(f.name)}">${esc(f.name)}</div>
        <div class="file-meta">${f.pages} page${f.pages !== 1 ? 's' : ''}</div>
      </div>
      <span class="file-order">${i + 1}</span>
      <button class="remove-btn" data-index="${i}" title="Remove">&#10005;</button>
    `;

    // Drag-to-reorder
    li.addEventListener('dragstart', e => {
      dragSrcIndex = i;
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      document.querySelectorAll('.file-item').forEach(el => el.classList.remove('drag-target'));
    });
    li.addEventListener('dragover', e => {
      e.preventDefault();
      document.querySelectorAll('.file-item').forEach(el => el.classList.remove('drag-target'));
      li.classList.add('drag-target');
    });
    li.addEventListener('drop', e => {
      e.preventDefault();
      if (dragSrcIndex === null || dragSrcIndex === i) return;
      const moved = files.splice(dragSrcIndex, 1)[0];
      files.splice(i, 0, moved);
      dragSrcIndex = null;
      renderList();
    });

    li.querySelector('.remove-btn').addEventListener('click', () => {
      files.splice(i, 1);
      renderList();
    });

    fileList.appendChild(li);
  });
}

// --- Merge ---
async function mergePdfs() {
  if (files.length < 2) { showStatus('Add at least 2 PDF files.', 'error'); return; }

  showStatus('<span class="spinner"></span>Merging...', 'info');
  mergeBtn.disabled = true;

  try {
    const res = await fetch('/merge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ files, outputName: outputName.value.trim() || 'merged' })
    });

    if (!res.ok) {
      const data = await res.json();
      showStatus(data.error || 'Merge failed.', 'error');
      return;
    }

    const blob = await res.blob();
    const name = getFilenameFromResponse(res) || (outputName.value.trim() || 'merged') + '.pdf';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    showStatus('Merged successfully! Download started.', 'success');
  } catch (e) {
    showStatus('Network error during merge.', 'error');
  } finally {
    mergeBtn.disabled = false;
  }
}

function getFilenameFromResponse(res) {
  const cd = res.headers.get('content-disposition');
  if (!cd) return null;
  const m = cd.match(/filename\*?=['"]?([^'";]+)/);
  return m ? m[1] : null;
}

function showStatus(msg, type) {
  if (!msg) { status.className = 'status hidden'; return; }
  status.innerHTML = msg;
  status.className = `status ${type}`;
}

function esc(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
