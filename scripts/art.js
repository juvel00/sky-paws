// Pixel artwork is painted at the game's native resolution.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'

const ink = '#262039'
let canvas, ctx
function sheet(w, h) {
  canvas = createCanvas(w, h)
  ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
}
const art = {}
function save(name) {
  art[name] = canvas
  writeFileSync('public/art/' + name + '.png', canvas.toBuffer('image/png'))
}
function rect(color, x, y, w = 1, h = 1) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), w, h)
}
let state = 56
function rand(n) {
  state = (Math.imul(1664525, state) + 1013904223) >>> 0
  return Math.floor((state / 4294967296) * n)
}
function oval(color, x, y, a, b, step = 1) {
  for (let i = -b + 1; i < b; i += step) {
    const u = Math.round((Math.sqrt(1 - (i * i) / b / b) * a) / step) * step
    rect(color, x - u, y + i, 2 * u + 1, step)
  }
}
function sprite(data, x, y, palette) {
  data.split('\n').forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (palette[c]) rect(palette[c], x + i, y + j)
    }),
  )
}
function star(x, y, s) {
  for (const [c, d] of [
    [ink, 1],
    ['#ffbd25', 0],
  ]) {
    rect(c, x - 1 - d, y - s - d, 3 + d * 2, 2 * s + 1 + 2 * d)
    rect(c, x - s + 1 - d, y - 1 - d, 2 * s - 1 + 2 * d, 3 + d * 2)
    rect(c, x - 2 - d, y - 2 - d, 5 + d * 2, 5 + d * 2)
  }
  rect('#fff7a2', x - 1, y - 2, 2, 3)
  rect('white', x - 1, y - 1)
}

sheet(320, 240)
const grad = ctx.createLinearGradient(0, 0, 0, 185)
grad.addColorStop(0, '#48c5f8')
grad.addColorStop(0.43, '#89e3ff')
grad.addColorStop(0.82, '#e0f9fc')
grad.addColorStop(1, '#fff4cd')
rect(grad, 0, 0, 320, 240)
for (let i = 0; i < 38; i++) {
  const x = rand(320),
    y = rand(139) + 9
  rect('#ffffff99', x, y, rand(3) + 1)
  if (i % 3 === 1) rect('#ffffff99', x + 1, y - 1, 1, 3)
}
save('sky')

sheet(320, 240)
function cloud(x, y, s) {
  const puffs = [
    [-27, -4, 8, 5],
    [-18, -9, 11, 9],
    [-6, -15, 14, 15],
    [6, -10, 12, 10],
    [17, -7, 9, 7],
    [26, -3, 7, 4],
  ]
  for (const [c, dy] of [
    ['#b2e4fd', 4],
    ['#ddf5ff', 2],
    ['#fffefa', 0],
  ]) {
    for (const [a, b, w, h] of puffs) {
      oval(c, x + a * s, y + (b + dy) * s, Math.round(w * s), Math.round(h * s), s > 0.85 ? 2 : 1)
    }
    rect(c, x - 35 * s, y + (dy - 3) * s, Math.round(71 * s), Math.ceil(5 * s))
  }
  rect('#fffff9', x - 41 * s, y, Math.round(15 * s), 2)
  rect('#fffff9', x + 29 * s, y - 1, Math.round(9 * s), 2)
  rect('#ffffffcc', x + 19 * s, y + 9 * s, Math.round(15 * s))
  rect('#ffffffcc', x - 29 * s, y + 8 * s, Math.round(9 * s))
}
for (const [x, y, s] of [
  [21, 83, 1.12],
  [313, 61, 0.83],
  [277, 112, 1.15],
  [89, 115, 0.47],
  [207, 92, 0.36],
  [60, 34, 0.43],
  [233, 25, 0.35],
  [10, 133, 0.65],
  [155, 143, 0.68],
]) {
  for (const dx of [-320, 0, 320]) cloud(x + dx, y, s)
}
save('clouds')

sheet(320, 240)
// Parallax ridgelines with stepped highlights, snow and tree silhouettes.
function peak(x, y, w, h, colors) {
  for (let i = 0; i < h; i += 2) {
    let width = Math.round((((i / h) * 0.92 + 0.08) * w) / 2) * 2
    let edge = x - width + Math.floor(Math.sin(i * 0.37) * 1.5)
    rect(colors[0], edge, y + i, width * 2 + 2, 2)
    rect(colors[1], edge, y + i, width + Math.floor(i * 0.17), 2)
    if (i < h * 0.22) {
      rect('#efffff', edge, y + i, width + 1, 2)
      rect('#caeef9', edge + width, y + i, width + 2, 2)
    }
    if (i > h * 0.18 && i < h * 0.36) rect('#efffff', edge + 4, y + i, 3, 2)
  }
}
for (const [x, y, w] of [
  [0, 127, 44],
  [59, 144, 39],
  [217, 147, 50],
  [250, 133, 41],
  [305, 139, 59],
  [111, 153, 29],
  [30, 143, 35],
]) {
  peak(x, y, w, 65, ['#8fc9eb', '#addff4'])
}
function ridge(base, amp, period, shift, palette, trees) {
  for (let x = 0; x < 320; x += 2) {
    const t = (2 * Math.PI * (x + shift)) / 320
    const y = base + Math.round(((Math.sin(t * period) + 0.38 * Math.sin(t * 7)) * amp) / 2) * 2
    if (trees && rand(3)) {
      const h = 4 + rand(12)
      for (let i = 0; i < 4; ++i)
        rect(palette[1], x - i, y - h + Math.floor((h * i) / 4), 1 + 2 * i, Math.ceil(h / 4) + 1)
    }
    rect(palette[1], x, y, 2, 240 - y)
    rect(palette[0], x, y, 2, 3 + rand(6))
    if (!trees && rand(4) === 0) rect(palette[0], x, y + 10 + rand(6), 4, 2)
  }
}
ridge(167, 11, 3, 24, ['#80d8d4', '#70c9ca'], false)
ridge(185, 12, 2, 107, ['#53bda8', '#53bda8'], true)
ridge(192, 10, 3, 46, ['#a2e570', '#80d678'], false)
save('hills')

sheet(320, 240)
function bush(x, y, r, colors) {
  const [shadow, mid, light] = colors
  oval(shadow, x, y, r, r, 2)
  oval(mid, x, y - 2, r - 1, r - 1, 2)
  oval(light, x - 1, y - r * 0.36, r - 3, Math.floor(r * 0.65), 2)
  for (let i = 0; i < r; i++) {
    const a = x + rand(r * 1.5) - r * 0.75,
      b = y - r + rand(r)
    rect(i % 3 ? mid : light, a, b, rand(4) + 1, 2)
  }
}
for (let i = 0; i < 2; i++) {
  for (let x = -10; x < 330; x += 7 + rand(7)) {
    let y = 207 + i * 9 + Math.round(Math.sin(x * 0.07) * 4)
    bush(
      x,
      y,
      9 + rand(9),
      i ? ['#278877', '#3db467', '#8cde54'] : ['#369e81', '#5aca72', '#a4e860'],
    )
  }
}
for (let x = 1; x < 320; x += 5 + rand(14)) {
  const y = 207 + rand(7)
  rect('#308754', x, y, 1, 11)
  rect('#a5ed54', x - 2, y + 3, 2, 2)
  const c = ['#fffbd7', '#ff90a0', '#ffdc4c'][rand(3)]
  rect(c, x - 1, y - 2, 3, 5)
  rect(c, x - 2, y - 1, 5, 3)
  rect('#fd9838', x, y)
}
save('bushes')

sheet(320, 24)
rect('#613646', 0, 0, 320, 24)
rect('#c77c48', 0, 10, 320, 14)
for (let x = 0; x < 320; x += 8) {
  rect('#aa5e41', x, 11, 8, 3 + rand(4))
  rect('#efa862', x + 2, 16 + rand(5), 3, 2)
  rect('#ae5d42', x + rand(6), 18 + rand(6), 3, 2)
  rect('#265740', x, 0, 8, 9 + rand(3))
  rect('#51a836', x, 1, 8, 6 + rand(3))
  rect('#8fda35', x, 1, 8, 4)
  rect('#c4f54c', x, 1, 8, 2)
  for (let j = 0; j < 4; j++) rect('#a4e935', x + j, 2 + j, 3, 1)
}
save('ground')

const letters = {
  S: [
    '0111110',
    '1111111',
    '1100011',
    '1100000',
    '0111110',
    '0000011',
    '1100011',
    '1111111',
    '0111110',
  ],
  K: [
    '1100011',
    '1100111',
    '1101110',
    '1111100',
    '1111000',
    '1111100',
    '1101110',
    '1100111',
    '1100011',
  ],
  Y: [
    '1100011',
    '1100011',
    '1100011',
    '0110110',
    '0111110',
    '0011100',
    '0011100',
    '0011100',
    '0011100',
  ],
  P: [
    '1111110',
    '1111111',
    '1100011',
    '1100011',
    '1111111',
    '1111110',
    '1100000',
    '1100000',
    '1100000',
  ],
  A: [
    '0011100',
    '0111110',
    '1110111',
    '1100011',
    '1100011',
    '1111111',
    '1111111',
    '1100011',
    '1100011',
  ],
  W: [
    '110000011',
    '110000011',
    '110000011',
    '110010011',
    '110111011',
    '110111011',
    '111101111',
    '011101110',
    '011000110',
  ],
}
sheet(288, 58)
function title(d, push, solid) {
  let left = 25
  for (let [index, char] of [...'SKYPAWS'].entries()) {
    const glyph = letters[char]
    const top = [9, 7, 6, 5, 6, 7, 9][index]
    const colors =
      index < 3
        ? ['#ffffff', '#effaff', '#baeaff', '#79c8fb']
        : ['#fff79d', '#ffdc3f', '#ffb525', '#ff8626']
    glyph.forEach((line, y) =>
      [...line].forEach((v, x) => {
        if (v === '0') return
        const color = solid || colors[y < 1 ? 0 : y < 5 ? 1 : y < 8 ? 2 : 3]
        rect(color, left + x * 4 - d, top + y * 4 + push - d, 4 + d * 2, 4 + d * 2)
        if (!solid && glyph[y - 1]?.[x] !== '1')
          rect(index < 3 ? 'white' : '#fff69c', left + x * 4, top + y * 4, 4, 2)
      }),
    )
    left += glyph[0].length * 4 + (index === 2 ? 11 : 5)
  }
}
title(3, 5, '#282038')
title(3, 0, ink)
title(0, 3, '#714258')
title(0, 0)
star(9, 23, 7)
star(278, 33, 7)
star(268, 8, 3)
star(17, 47, 3)
save('title')

const fur = {
  '#': ink,
  o: '#ff9e37',
  d: '#e76822',
  l: '#ffd369',
  w: '#fffbec',
  p: '#ff8192',
  s: '#edc390',
  b: '#addffa',
  a: '#61b5ea',
  f: '#ffffff',
}
const head = `..###..........###..
..#oo##......##oo#..
..#olo########olo#..
..#lppollddllopp l#..
..#ppooloodooolpp#..
.##oollooodoooolo##.
.#oolooooodooooooo#.
#oloooooooooooooooo#
#oooof#ooooooof#ooo#
#oooo##ooooooo##ooo#
#oooo##ooowooo##ooo#
#oppowwww###wwwwopp#
#oppwwwwww#wwwwwwpp#
.#owwwww#www#wwwwd#.
.#dwwwwww###wwwwwd#.
..##swwwwwwwwwws##..
....##ssssssss##....
......########......`.replace(' ', '')
function cat(x, y, frame) {
  sprite(
    `..###.........
.#ooo#........
#odoo#........
#oddo#........
.#odo##.......
.#dloo#####...
..#doollooo#..
...##ddoooo#..
.....######...`,
    x,
    y + 8 + (frame === 1 ? 1 : 0),
    fur,
  )
  sprite(
    `........#########.....
......##llooooooo##...
....##llooooooooooo#..
...#loooooodooooooood#
..#ooddoooodooooooodd#
.#looddoooooooooooodd#
.#oooodoooooowwwwwooo#
#ooooodoowwwwwwwwwww##
#odoooowwwwwwwwwwwwww#
#ddooodwwwwwwwwwwwwww#
#wwodddssssssssssssw##
#wwws##ddds####sssss#.
.####..####....#####..`,
    x + 6,
    y + 9,
    fur,
  )
  sprite(head, x + 16, y, fur)
  const wing =
    frame === 0
      ? `..####..........
.#ffff###.......
.#fffffff##.....
..#fbbfffff#....
..##fffbbfff#...
...#ffffffff#...
....##fbbfff#...
......#fffb#....
.......####.....`
      : frame === 1
        ? `...########...
..#ffffffff##.
..##ffbbfffff#
....#ffffffff#
....##ffbbbff#
......##ffff#.
........####..`
        : `.........###..
.......##fff#.
.....##ffffbf#
....#ffffbffb#
...#fffbffffb#
..#fffbffffb#.
..#ffbff##b#..
..#fff##.##...
...###........`
  sprite(wing, x + 4, y + [2, 7, 9][frame], fur)
}
sheet(120, 24)
for (let i = 0; i < 3; i++) cat(40 * i + 2, 1, i)
save('cat')
sheet(20, 18)
sprite(head, 0, 0, fur)
save('icon')
sheet(20, 20)
sprite(
  `....############....
....#llllllllll#....
#####lwwyyyyyyo#####
#lll#lwwyyyyyyo#lll#
#y###lwyyyyyyyo###y#
#y#.#lyyywyyyyo#.#y#
#y#.#lyywwwyyyo#.#y#
.#y##lyyywyyyyo##y#.
..#yy#lyyyyyyo#yy#..
...####lyyyyoo###...
......##loooo#......
........#yo##.......
........#yo#........
.......#lyyo#.......
......########......
.....#dddddddd#.....
.....#dlyyyyod#.....
....############....
....#dddddddddd#....
....############....`,
  0,
  0,
  { '#': ink, l: '#ffed6a', w: '#fffddc', y: '#ffc52e', o: '#ed8026', d: '#925235' },
)
save('cup')
sheet(140, 88)
oval('#efe6d5', 70, 79, 63, 6)
for (let [x, y, main, shade, number] of [
  [16, 56, '#daeff8', '#86a8c2', 2],
  [87, 61, '#ffb580', '#d67655', 3],
  [51, 42, '#ffdc4e', '#ef9231', 1],
]) {
  rect(ink, x, y, 38, 80 - y)
  rect(main, x + 2, y + 2, 34, 76 - y)
  rect('#fff7da', x + 2, y + 2, 34, 2)
  rect(shade, x + 2, 74, 34, 4)
  rect(shade, x + 32, y + 4, 4, 70 - y)
  const glyph = [
    '',
    '010\n110\n010\n010\n111',
    '111\n001\n111\n100\n111',
    '111\n001\n111\n001\n111',
  ][number]
  glyph.split('\n').forEach((row, j) =>
    [...row].forEach((v, i) => {
      if (v === '1') rect(ink, x + 15 + i * 3, y + 6 + j * 2, 3, 2)
    }),
  )
  sprite(
    head,
    x + 9,
    y - 18,
    number === 1
      ? fur
      : {
          ...fur,
          ...(number === 2
            ? { o: '#a6b6dc', d: '#7883a7', l: '#ccd8f6' }
            : { o: '#d3a0ef', d: '#906bbb', l: '#f5cefa' }),
        },
  )
}
star(33, 22, 4)
star(113, 30, 4)
star(10, 40, 3)
star(88, 15, 3)
save('podium')

// Ruined stone gates and their hanging vines.
sheet(32, 216)
for (let y = 0; y < 216; y += 12) {
  rect(ink, 3, y, 26, 12)
  rect('#685684', 5, y, 22, 12)
  rect('#ac92b0', 5, y, 17, 11)
  rect('#e4bfbd', 5, y, 3, 11)
  const x = y % 24 ? 12 : 18
  rect('#685684', x, y, 1, 12)
  rect('#efcebc', x + 1, y, 2, 10)
  rect('#ceb1bb', 8, y, 14, 1)
  rect('#927196', x - 4, y + 8, 3, 2)
}
rect(ink, 0, 0, 32, 16)
rect('#73577e', 2, 2, 28, 12)
rect('#d4aab4', 2, 3, 24, 9)
rect('#ffe1bf', 3, 4, 3, 8)
rect('#b38194', 10, 6, 2, 6)
for (let x = 1; x < 31; x += 3) {
  const h = 4 + rand(7)
  rect('#24615c', x, 1, 3, h)
  rect('#48ac58', x, 1, 3, h - 2)
  rect('#99e448', x, 1, 3, 3)
  rect('#d5f665', x, 1, 3, 1)
}
save('gate')

sheet(1280, 672)
ctx.scale(4, 4)
ctx.translate(0, -27)
for (const key of ['sky', 'clouds', 'hills', 'bushes']) ctx.drawImage(art[key], 0, 0)
ctx.drawImage(art.title, 16, 44)
ctx.drawImage(art.cat, 0, 0, 40, 24, 100, 103, 120, 72)
save('share')
