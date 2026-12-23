import { convertMedia } from 'asciility/convert';
import drift from './drift.json';

const $ = (id) => document.getElementById(id);

// Only a completed conversion can take the place of the current local clip.
// File names belong in the inspector, never in exported code or URL fragments.
export function clipSource(refresh) {
  let selected = 'drift';
  let local;
  let pending = '';
  let failure = null;
  let unseen = false;

  // Name the current selection, which may have changed since the import failed.
  function failureText() {
    if (!failure) return '';
    const kept = selected === 'drift' ? 'Drift' : local?.name;
    return `Could not import ${failure.name}. ${kept ? `${kept} is still selected.` : 'No clip selected.'} ${failure.retry}`;
  }
  function updateStatus() {
    const error = failureText();
    $('progress').hidden = !pending && !error;
    $('progress').textContent = pending || error;
    $('progress').classList.toggle('bad', !!error);
  }

  $('import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';
    if (!file || pending) return;
    failure = null;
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
      const retry =
        e instanceof RangeError || e.message?.startsWith('GIF import requires')
          ? e.message
          : 'Try a valid GIF, H.264 MP4 or WebM.';
      failure = { name: file.name, retry };
      unseen = true;
    } finally {
      pending = '';
      refresh(!failure);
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
      // A failure in another tab stays until the visitor returns to read it.
      if (!unseen) failure = null;
    },
    display() {
      const custom = selected === 'custom';
      $('clip-custom').hidden = !local;
      $('clip-custom').title = local?.name ?? '';
      for (const id of ['drift', 'custom'])
        $(`clip-${id}`).setAttribute('aria-pressed', String(selected === id));
      for (const id of ['import', 'clip-drift', 'clip-custom']) $(id).disabled = !!pending;
      $('clipname').textContent = custom && local ? `Selected: ${local.name}` : '';
      $('clipname').hidden = !custom || !local;
      $('lifetime').hidden = !custom || !local;
      updateStatus();
      if (!pending) unseen = false;
    },
  };
}
