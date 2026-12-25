// the settings box for your own API keys
'use strict';
(() => {
  const box = document.getElementById('keys'), gemini = document.getElementById('kgemini'),
    tavilyInput = document.getElementById('ktavily'), traceBox = document.getElementById('ktrace');
  async function openKeys() {
    const s = await settings();
    gemini.value = s.geminiKey || ''; tavilyInput.value = s.tavilyKey || ''; traceBox.checked = s.traceFile === true;
    box.returnValue = '';
    box.showModal();
  }
  box.addEventListener('close', () => {
    if (box.returnValue === 'save') store('settings', { geminiKey: gemini.value.trim(), tavilyKey: tavilyInput.value.trim(), traceFile: traceBox.checked });
  });
  document.getElementById('keysbtn').onclick = openKeys;
  settings().then(s => { if (!s.geminiKey) openKeys(); });
})();
