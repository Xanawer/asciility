import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseFiglet, maxFontBytes } from 'asciility/figlet';
import { typefaces } from 'asciility/fonts';
import { renderText, toSvg } from 'asciility/lettering';

const sample = readFileSync('docs/pica-press.flf', 'utf8');
const installed = (name) => readFileSync(`node_modules/figlet/fonts/${name}.flf`, 'utf8');
const all = Array.from({ length: 95 }, (_, i) => String.fromCharCode(i + 32)).join('');

test('importing each of the 64 bundled designs reproduces the compiled glyphs', () => {
  for (const face of Object.values(typefaces)) {
    const local = parseFiglet(installed(face.name));
    assert.equal(renderText(all, local), renderText(all, face), face.name);
  }
});

test('FIGlet import supports plain files, CRLF, hardblanks, block glyphs and alternate end marks', () => {
  const file = parseFiglet('\uFEFF' + sample.replaceAll('\n', '\r\n'), 'Pica Press');
  assert.equal(file.name, 'Pica Press');
  assert.equal(file.glyphs.length, 95);
  assert.match(renderText('A', file), /^  ######/);
  assert(!renderText('Pica', file).includes('$'));
  assert.match(renderText('Pica', parseFiglet(installed('ANSI Shadow'))), /█/);
  assert.match(renderText('P', parseFiglet(installed('Emboss'))), /┏/);
  // A minimal FIGfont can end after the last printable ASCII character.
  const rows = Array.from({ length: 95 }, (_, i) => (i === 33 ? 'A!' : '!'));
  const minimal = ['flf2a$ 1 1 3 -1 0', ...rows].join('\n');
  assert.equal(renderText('aA', parseFiglet(minimal)), 'AA');
  assert.equal(renderText('A$', parseFiglet(minimal)), 'A $');
  assert.equal(renderText('A$', parseFiglet(minimal.replace('-1 0', '-1 0 1'))), ' $ A');
});

test('reject invalid, incomplete, oversized and blank files before use', () => {
  for (const [source, reason] of [
    ['not a font', /header/],
    [' '.repeat(maxFontBytes + 1), /2 MiB/],
    [sample.slice(0, 200), /Incomplete/],
    [sample.replace('7 6', '65 6'), /64 rows/],
    [sample.replace('7 6', '0 6'), /64 rows/],
    [sample.replace('-1 3', '-1 -3'), /header/],
    [sample.replace(/@\n/, '!\n'), /end mark/],
    [sample.replace(/@\n/, 'x'.repeat(130) + '@\n'), /128 columns/],
    [sample.replace(/@\n/, '\u0000@\n'), /Unsupported/],
    [sample.replaceAll('#', '$'), /No printable/],
  ])
    assert.throws(() => parseFiglet(source), reason);
});

test('the CLI reads a font without installing it or overriding a preset', () => {
  const font = parseFiglet(sample);
  const cli = (...args) =>
    execFileSync(
      process.execPath,
      ['dist/cli.js', 'text', 'Pica', '--font-file', 'docs/pica-press.flf', ...args],
      { encoding: 'utf8', stdio: 'pipe' },
    );
  assert.equal(cli().trim(), toSvg({ text: 'Pica', font }));
  assert.equal(cli('--raw').trimEnd(), renderText('Pica', font));
  assert.throws(() => cli('--font', 'slant'), /instead of --font/);
});
