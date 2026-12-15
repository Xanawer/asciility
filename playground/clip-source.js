import { convertMedia } from 'asciility/convert';
import drift from './drift.json';

const $ = (id) => document.getElementById(id);

// Only a completed conversion can take the place of the current local clip.
// File names belong in the inspector, never in exported code or URL fragments.
export function clipSource(refresh) {
  let selected = 'drift';
  let local;
  let pending = '';
  let error = '';

  function updateStatus() {
    $('progress').hidden = !pending && !error;
    $('progress').textContent = pending || error;
    $('progress').classList.toggle('bad', !!error);
  }

  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file || pending) return;
    error = '';
    pending = `Reading ${file.name}…`;
    refresh();
    try {
      const clip = await convertMedia(file, {
        onProgress: (i, count) => {
          pending = `Converting ${file.name}: frame ${i} of ${count}`;
          updateStatus();
        },
      });
      local = { name: file.name, clip };
      selected = 'custom';
    } catch (e) {
      const kept = selected === 'drift' ? 'Drift' : local?.name;
      const retry =
        e instanceof RangeError || e.message?.startsWith('GIF import requires')
          ? e.message
          : 'Try a valid GIF, H.264 MP4 or WebM.';
      error = `Could not import ${file.name}. ${kept ? `${kept} is still selected.` : 'No clip selected.'} ${retry}`;
    } finally {
      pending = '';
      refresh(!error);
    }
  };

  return {
    get id() {
      return selected;
    },
    get busy() {
      return !!pending;
    },
    get clip() {
      return selected === 'drift' ? drift : local?.clip;
    },
    select(id) {
      selected = id === 'custom' ? 'custom' : 'drift';
      error = '';
    },
    display() {
      const custom = selected === 'custom';
      $('custom').hidden = !local;
      $('custom').title = local?.name ?? '';
      for (const id of ['drift', 'custom'])
        $(id).setAttribute('aria-pressed', String(selected === id));
      for (const id of ['import', 'drift', 'custom']) $(id).disabled = !!pending;
      $('clipname').textContent = custom && local ? `Selected: ${local.name}` : '';
      $('clipname').hidden = !custom || !local;
      $('lifetime').hidden = !custom || !local;
      updateStatus();
    },
  };
}
