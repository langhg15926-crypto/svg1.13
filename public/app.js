const $ = (selector) => document.querySelector(selector);

const apiBaseInput = $('#apiBase');
const apiKeyInput = $('#apiKey');
const apiKeyHint = $('#apiKeyHint');
const extractModelInput = $('#extractModel');
const augmentModelInput = $('#augmentModel');
const settingsStatus = $('#settingsStatus');

const dropzone = $('#dropzone');
const imageInput = $('#imageInput');
const imagePreview = $('#imagePreview');
const fileNameEl = $('#fileName');
const convertBtn = $('#convertBtn');
const convertStatus = $('#convertStatus');
const svgPreview = $('#svgPreview');
const downloadSvg = $('#downloadSvg');
const downloadIr = $('#downloadIr');
const logContent = $('#logContent');

let currentFile = null;

function setStatus(el, type, text) {
  el.textContent = text || '';
  el.classList.remove('ok', 'error');
  if (type) el.classList.add(type);
}

async function loadSettings() {
  const res = await fetch('/api/settings');
  const data = await res.json();

  apiBaseInput.value = data.apiBase || '';
  extractModelInput.value = data.extractModel || '';
  augmentModelInput.value = data.augmentModel || '';

  if (data.hasKey) {
    apiKeyInput.value = '';
    apiKeyHint.textContent = `已保存（尾号 ${data.apiKeyHint}）`;
  } else {
    apiKeyHint.textContent = '未保存密钥';
  }
}

async function saveSettings() {
  setStatus(settingsStatus, '', '保存中...');
  const body = {
    apiBase: apiBaseInput.value.trim(),
    apiKey: apiKeyInput.value.trim(),
    extractModel: extractModelInput.value.trim(),
    augmentModel: augmentModelInput.value.trim()
  };

  const res = await fetch('/api/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  const data = await res.json();
  if (!res.ok) {
    setStatus(settingsStatus, 'error', data.error || '保存失败');
    return;
  }

  if (data.hasKey) {
    apiKeyInput.value = '';
    apiKeyHint.textContent = `已保存（尾号 ${data.apiKeyHint}）`;
  } else {
    apiKeyHint.textContent = '未保存密钥';
  }

  setStatus(settingsStatus, 'ok', '设置已保存');
}

async function testModels() {
  setStatus(settingsStatus, '', '测试模型中...');
  const res = await fetch('/api/test-models', { method: 'POST' });
  const data = await res.json();

  if (!res.ok || !data.ok) {
    const msg = data.error || '模型不可用或未找到';
    setStatus(settingsStatus, 'error', msg);
    return;
  }

  setStatus(
    settingsStatus,
    'ok',
    `模型可用：提取=${data.extractOk ? 'OK' : 'X'}，添加=${data.augmentOk ? 'OK' : 'X'}`
  );
}

function setFile(file) {
  currentFile = file;
  if (!file) {
    fileNameEl.textContent = '未选择图片';
    imagePreview.removeAttribute('src');
    return;
  }
  fileNameEl.textContent = file.name;
  imagePreview.src = URL.createObjectURL(file);
}

async function convertImage() {
  if (!currentFile) {
    setStatus(convertStatus, 'error', '请先选择图片');
    return;
  }

  setStatus(convertStatus, '', '转换中...');
  convertBtn.disabled = true;

  const formData = new FormData();
  formData.append('image', currentFile);

  try {
    const res = await fetch('/api/convert', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();

    if (!res.ok || !data.ok) {
      setStatus(convertStatus, 'error', data.error || '转换失败');
      convertBtn.disabled = false;
      return;
    }

    svgPreview.innerHTML = data.svg || '';
    const svgBlob = new Blob([data.svg], { type: 'image/svg+xml' });
    downloadSvg.href = URL.createObjectURL(svgBlob);

    const irBlob = new Blob([JSON.stringify(data.ir, null, 2)], { type: 'application/json' });
    downloadIr.href = URL.createObjectURL(irBlob);

    logContent.textContent = (data.warnings && data.warnings.length)
      ? data.warnings.join('\n')
      : '无';

    setStatus(convertStatus, 'ok', `转换完成（任务 ${data.jobId}）`);
  } catch (error) {
    setStatus(convertStatus, 'error', error.message);
  } finally {
    convertBtn.disabled = false;
  }
}

dropzone.addEventListener('click', () => imageInput.click());
dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('hover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('hover'));
dropzone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropzone.classList.remove('hover');
  const file = event.dataTransfer.files[0];
  if (file) setFile(file);
});

imageInput.addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (file) setFile(file);
});

$('#saveSettings').addEventListener('click', saveSettings);
$('#testModels').addEventListener('click', testModels);
convertBtn.addEventListener('click', convertImage);

loadSettings();
