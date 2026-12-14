// One pose is a 44 x 24 ASCII drawing. The playground prints # and + in a second ink.
export const width = 44,
  height = 24;
function grid() {
  const g = Array.from({ length: height }, () => Array(width).fill(' '));
  function put(x, y, s) {
    for (const c of s) {
      if (g[y] && x >= 0 && x < width) g[y][x] = c;
      x++;
    }
  }
  function paint(x, y, rows) {
    rows.forEach((s, i) => put(x, y + i, s));
  }
  function block(x, y, w, h, char = '@') {
    for (let i = 0; i < h; i++) put(x, y + i, char.repeat(w));
  }
  function central(x, y, s) {
    put(x - Math.floor(s.length / 2), y, s);
  }
  function text() {
    return g.map((row) => row.join('').trimEnd()).join('\n');
  }
  return { put, paint, block, central, text };
}

function twinkle(g, x, y, size) {
  if (size === 1) g.put(x, y, '+');
  if (size > 1) {
    g.put(x, y - 1, '+');
    g.put(x, y + 1, '+');
    g.put(x - 1, y, '+++');
  }
}
function heart(g, x, y) {
  [' ##   ## ', '#### ####', '#########', ' ####### ', '  #####  ', '    #    '].forEach((r, i) =>
    g.central(x, y + i, r),
  );
}
function draw({ feed = 0, eye = '', tail = 0, flick = false, paws = 0, shine = 0 } = {}) {
  const g = grid(),
    x = 18,
    y = height - 1 - feed;
  // Each row of paper pushes the carriage and the cat one line higher.
  if (feed > 0) {
    for (let i = 0; i < feed; i++) g.central(x, y + 1 + i, '||             ||');
    // A strip grows from the slot, with its bottom edge on the paper.
    heart(g, x, y + 1);
    g.central(x, height - 1, "`---------------'");
  }
  const tips = [
    [
      '    @@@',
      '   @@@@@',
      '   @@@@@',
      '    @@@@',
      '    @@@@',
      '   @@@@',
      ' @@@@@',
      '@@@@@',
      '@@@',
    ],
    ['  @@@', ' @@@@@', '  @@@@@', '   @@@@', '    @@@@', '    @@@@', '  @@@@@', '@@@@@@', '@@@@'],
    [
      '@@@',
      '@@@@@',
      '  @@@@',
      '   @@@@@',
      '    @@@@@',
      '    @@@@@',
      '  @@@@@@',
      ' @@@@@@',
      '@@@@@',
    ],
    [
      '        @@@',
      '       @@@@',
      '      @@@@@',
      '     @@@@@',
      '     @@@@',
      '    @@@@',
      '  @@@@@',
      ' @@@@@',
      '@@@@',
    ],
  ];
  g.paint(x + 14, y - 9, tips[tail]);
  const h = y - 15;
  // Ears
  for (const side of [-1, 1]) {
    const fold = flick && side === -1;
    const ear = fold
      ? ['', '', '@@@', '@@@@@@', '@@##@@@@']
      : ['@@', '@@@@', '@@#@@@', '@@##@@@@', '@@###@@@@@'];
    ear.forEach((s, i) =>
      g.put(
        side === -1 ? x - 10 : x + 11 - s.length,
        h + i,
        side === -1 ? s : Array.from(s).reverse().join(''),
      ),
    );
  }
  [13, 21, 23, 25, 25, 25, 25, 23, 19].forEach((n, i) => g.central(x, h + 3 + i, '@'.repeat(n)));
  for (const sign of [-1, 1]) {
    const ex = x + sign * 6;
    const closed = eye === 'blink' || (eye === 'wink' && sign === -1);
    if (closed || eye === 'happy') {
      g.central(ex, h + 7, eye === 'happy' ? '   ' : '     ');
      if (eye === 'happy') g.central(ex, h + 8, ' @@@ ');
    } else {
      const offset = eye === 'right' ? 1 : 0;
      ['   ', '     ', '     ', '     ', '   '].forEach((s, i) => g.central(ex, h + 5 + i, s));
      const pupil = h + 6 + (eye === 'down' ? 1 : 0);
      g.block(ex - 1 + offset, pupil, 3, 3);
      g.put(ex - 1 + offset, pupil, ' ');
    }
    g.put(sign === -1 ? x - 16 : x + 13, h + 7, '---');
    g.put(sign === -1 ? x - 15 : x + 12, h + 9, '---');
  }
  g.central(x, h + 8, '###');
  g.central(x, h + 9, ' # ');
  g.central(x, h + 10, '  @  ');
  // Vermilion casing, front paws, slot and one white indicator.
  [25, 29, 29, 29, 27].forEach((n, i) => g.central(x, y - 4 + i, '#'.repeat(n)));
  g.central(x, y - 2, '### ###############  ##');
  g.central(x, y - 1, '@@@@@@@@@@@@@@@@@@@');
  for (const side of [-1, 1]) {
    const cx = x + side * 8,
      py = y - 5 + (paws === side ? 1 : 0);
    g.central(cx, py, '@@@@@@@');
    g.central(cx, py + 1, '@@@@@@@');
    g.central(cx, py + 2, '@ @ @');
  }
  if (shine) {
    twinkle(g, 3, 4, shine);
    twinkle(g, 32, 2, 3 - shine);
  }
  return g.text();
}

// Each action ends here, with no idle timer. The static receipt is also the
// reduced-motion response to a successful copy or download.
export const resting = draw();
const receipt = { feed: 7, eye: 'happy', tail: 1 };
export const printed = draw(receipt);
const actions = {
  greet: [
    [120, { eye: 'right', tail: 1 }],
    [120, { eye: 'blink', flick: true, tail: 2 }],
    [140, { tail: 1, eye: 'wink', paws: 1 }],
    [140, { eye: 'right' }],
  ],
  type: [
    [130, { eye: 'right', tail: 1, paws: 1 }],
    [160, { eye: 'down', tail: 2, paws: -1 }],
    [150, { eye: 'down', tail: 1, paws: 1 }],
    [170, { eye: 'down', tail: 0, paws: -1 }],
    [100, { eye: 'down', tail: 1 }],
    [95, { eye: 'blink' }],
  ],
  success: [
    [120, { eye: 'blink', flick: true, tail: 2, paws: -1 }],
    [110, { eye: 'down', tail: 1, paws: 1 }],
    ...[1, 2, 3, 4, 5, 6, 7].map((i) => [
      i === 4 ? 120 : 80,
      { feed: i, eye: i < 6 ? 'down' : 'happy', paws: i % 2 ? 1 : -1, tail: i < 5 ? 0 : 3 },
    ]),
    [130, { feed: 7, eye: 'happy', tail: 3, shine: 1 }],
    [180, { feed: 7, eye: 'happy', tail: 3, shine: 2 }],
    [210, { feed: 7, eye: 'happy', tail: 0, shine: 1 }],
    [300, receipt],
    [220, { feed: 7, eye: 'down', tail: 0 }],
    ...[6, 5, 4, 3, 2, 1].map((i) => [60, { feed: i, eye: 'down', tail: i > 2 ? 1 : 2 }]),
    [120, { flick: true, eye: 'blink', tail: 1 }],
  ],
};

export function sequence(action) {
  return actions[action].map(([durationMs, pose]) => ({ durationMs, text: draw(pose) }));
}

// The public, single-ink sample is a regular Asciility clip. The editor
// plays these actions individually, not on a loop.
export function picaClip() {
  const hold = (durationMs) => ({ durationMs, text: resting });
  return {
    version: 1,
    width,
    height,
    posterFrame: 0,
    loop: true,
    fps: 10,
    frames: [hold(320), ...sequence('greet'), hold(500), ...sequence('success'), hold(1410)],
  };
}
