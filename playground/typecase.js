import { fonts, typefaces as bundled } from 'asciility/fonts';
import { parseFiglet, maxFontBytes } from 'asciility/figlet';
import { fonts as builtins, toSvg } from 'asciility/lettering';

const $ = (id) => document.getElementById(id);
function specimen(text, font) {
  const svg = toSvg({ text, font, label: '' });
  return new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
}

export function mountTypecase(onChoose) {
  const book = $('typecase'),
    search = $('font-search'),
    style = $('font-style');
  const grid = $('specimens'),
    pages = grid.parentElement,
    quick = $('quick-fonts');
  // Start with a varied spread before the alphabetical index.
  const spread = [
    'big-money',
    'slant',
    'cards',
    'standard',
    'modular',
    'script',
    'train',
    '3d-diagonal',
    'small',
  ];
  const order = [...spread, ...fonts.filter((id) => !spread.includes(id)).sort()];
  // Imported faces live in this document only. File names never become keys,
  // module paths or HTML, and cannot overwrite a bundled face.
  const typefaces = { ...bundled };
  const local = new Map();
  let serial = 0;
  const recent = [...builtins];
  let current = recent[0];
  $('browse-label').textContent = `Browse ${order.length}`;
  for (const name of new Set(fonts.map((id) => typefaces[id].style)))
    style.add(new Option(name, name));

  function syncLocal() {
    $('font-notice').hidden = true;
    $('font-local').hidden = !local.has(current);
    $('remove-font').title = `Remove ${typefaces[current].name}`;
  }
  function quickPicks() {
    syncLocal();
    quick.replaceChildren(
      ...recent.map((id) => {
        const face = typefaces[id];
        const row = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'font';
        input.value = id;
        input.checked = id === current;
        input.onchange = () => {
          current = id;
          syncLocal();
          onChoose();
        };
        const sample = document.createElement('span');
        sample.className = 'sample';
        sample.setAttribute('aria-hidden', 'true');
        sample.append(specimen('Aa', face));
        const name = document.createElement('span');
        name.className = 'face-name';
        name.textContent = face.name;
        name.title = face.name;
        row.append(input, name, sample);
        return row;
      }),
    );
  }
  quickPicks();

  function choose(id) {
    // Retain the preceding choices for quick comparison. Arrowing through the
    // radios never reorders them and never changes the open specimen book.
    if (!recent.includes(id)) {
      const previous = recent.filter((key) => key !== current);
      recent.splice(0, recent.length, id, current, previous[0]);
    }
    current = id;
    quickPicks();
    book.close();
    onChoose();
  }

  function changed() {
    sampleText = undefined;
    grid.replaceChildren();
    results = [];
    $('browse-label').textContent = `Browse ${order.length}`;
    if (local.size && !style.querySelector('[value="Imported"]'))
      style.add(new Option('Imported', 'Imported'));
    if (!local.size) style.querySelector('[value="Imported"]')?.remove();
  }
  $('remove-font').onclick = () => {
    if (!local.has(current)) return;
    local.delete(current);
    delete typefaces[current];
    order.splice(order.indexOf(current), 1);
    recent.splice(recent.indexOf(current), 1);
    recent.push(builtins.find((id) => !recent.includes(id)));
    current = recent[0];
    changed();
    quickPicks();
    onChoose();
    quick.querySelector('input:checked').focus({ preventScroll: true });
  };

  function notice(message) {
    const node = book.open ? $('type-notice') : $('font-notice');
    node.textContent = message;
    node.hidden = !message;
  }
  const input = $('font-file');
  const triggers = [$('add-font'), $('browse-import')];
  for (const trigger of triggers) trigger.onclick = () => input.click();
  let reading = false;
  async function importFiles(files) {
    if (!files.length || reading) return;
    reading = true;
    for (const trigger of triggers) trigger.disabled = true;
    notice('');
    try {
      if (files.length + local.size > 12)
        throw new Error('Keep up to 12 imports at a time. Select an imported face to remove it.');
      // Commit the selection only after the whole batch validates.
      const pending = [];
      for (const file of files) {
        if (!/\.flf$/i.test(file.name))
          throw new Error('Choose uncompressed FIGlet files ending in .flf.');
        if (file.size > maxFontBytes) throw new Error('Use files up to 2 MiB each.');
        const name = file.name.replace(/[\p{Cc}\p{Cf}]/gu, '');
        try {
          const face = parseFiglet(await file.text(), name);
          pending.push(face);
        } catch (err) {
          throw new Error(`${name}: ${err.message}`);
        }
      }
      const ids = [];
      for (const face of pending) {
        const id = `local-${++serial}`;
        let name = face.name,
          i = 1;
        while ([...local.values()].includes(name)) name = `${face.name} (${++i})`;
        local.set(id, name);
        typefaces[id] = { ...face, id, name };
        ids.push(id);
      }
      order.unshift(...ids);
      changed();
      choose(ids[0]);
    } catch (error) {
      notice(error.message);
    } finally {
      reading = false;
      for (const trigger of triggers) trigger.disabled = false;
    }
  }
  input.onchange = () => {
    const files = [...input.files];
    input.value = '';
    importFiles(files);
  };
  // Drops work over both the main proof and the modal. Block file navigation
  // without intercepting normal text drags in the wordmark/search fields.
  const drop = $('font-drop');
  document.addEventListener('dragover', (event) => {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if ($('fontfield').hidden) {
      event.dataTransfer.dropEffect = 'none';
      return;
    }
    event.dataTransfer.dropEffect = 'copy';
    (book.open ? book : document.body).append(drop);
    drop.hidden = false;
  });
  document.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) drop.hidden = true;
  });
  document.addEventListener('dragend', () => {
    drop.hidden = true;
  });
  document.addEventListener('drop', (event) => {
    drop.hidden = true;
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!$('fontfield').hidden) importFiles([...event.dataTransfer.files]);
  });

  let sampleText,
    results = [];
  function focusItem(index) {
    const target = results[index];
    if (!target) return;
    for (const button of results) button.tabIndex = button === target ? 0 : -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }
  // Render one sheet on demand, not 64 specimens on every keystroke in the editor.
  function populate(text) {
    if (sampleText === text) return;
    sampleText = text;
    grid.replaceChildren(
      ...order.map((id) => {
        const face = typefaces[id];
        const button = document.createElement('button');
        button.dataset.id = id;
        button.onclick = () => choose(id);
        const art = specimen(text, face);
        const label = document.createElement('span');
        label.textContent = face.name;
        label.title = face.name;
        const size = document.createElement('small');
        size.textContent = `${art.width.baseVal.value / 6} × ${art.height.baseVal.value / 11}`;
        button.append(art, label, size);
        return button;
      }),
    );
  }
  const folded = (s) => s.normalize('NFKC').toLowerCase().normalize('NFC');
  const normalize = (s) => folded(s).replace(/[^\p{L}\p{M}\p{N}]/gu, '');
  function filter() {
    const term = search.value.trim();
    const query = normalize(term);
    results = [];
    for (const button of grid.children) {
      const { id } = button.dataset,
        face = typefaces[id];
      const matches = query
        ? normalize(face.name).includes(query)
        : folded(face.name).includes(folded(term));
      button.hidden = (style.value && face.style !== style.value) || !matches;
      button.setAttribute('aria-pressed', String(id === current));
      button.tabIndex = -1;
      if (!button.hidden) results.push(button);
    }
    const selected = results.find((b) => b.dataset.id === current);
    if (results.length) (selected || results[0]).tabIndex = 0;
    $('font-count').textContent = `${results.length} of ${order.length}`;
    $('no-fonts').hidden = !!results.length;
    pages.scrollTop = 0;
  }
  function reset() {
    search.value = '';
    style.value = '';
    filter();
  }
  function open() {
    if (book.open) return;
    search.placeholder = innerWidth < 380 ? 'Search' : 'Search typefaces';
    const fallback = $('name').getAttribute('aria-invalid') === 'true';
    const text = fallback ? 'Asciility' : $('name').value.trim();
    populate(text);
    $('sample-note').textContent = `${fallback ? 'Sample' : 'Proof'}: ${text}`;
    reset();
    $('type-notice').hidden = true;
    $('font-notice').hidden = true;
    book.showModal();
    // Keep the on-screen keyboard closed until the visitor requests search.
    if (matchMedia('(pointer:fine)').matches) search.focus();
    else $('dismiss-types').focus();
    const active = grid.querySelector('[aria-pressed=true]');
    active.scrollIntoView({ block: 'nearest' });
  }
  $('browse').onclick = open;
  $('dismiss-types').onclick = () => book.close();
  book.onclose = () => {
    drop.hidden = true;
    if (location.hash === '#fonts') history.replaceState(null, '', '#word');
    if (!$('fontfield').hidden) $('browse').focus({ preventScroll: true });
  };
  book.onclick = (e) => {
    if (e.target === book) book.close();
  };
  $('reset-types').onclick = () => {
    reset();
    search.focus();
  };
  search.oninput = filter;
  style.onchange = filter;
  search.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (e.key === 'Enter') {
        const exact = results.find(
          (b) => normalize(typefaces[b.dataset.id].name) === normalize(search.value),
        );
        (exact || results[0])?.click();
      } else focusItem(0);
    }
  };
  grid.onkeydown = (e) => {
    const i = results.indexOf(e.target);
    if (i < 0) return;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next = {
      ArrowLeft: i - 1,
      ArrowRight: i + 1,
      ArrowUp: i - columns,
      ArrowDown: i + columns,
      Home: 0,
      End: results.length - 1,
    };
    if (!Object.hasOwn(next, e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowUp' && i < columns) search.focus();
    else focusItem(next[e.key]);
  };
  return {
    open,
    close: () => book.close(),
    font: () => (builtins.includes(current) ? current : typefaces[current]),
  };
}
