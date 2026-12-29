/** Handcrafted Claude A v3 GBA jewel pixel-art icons (24×24 hero, 16×16 utility). */

export type GbaIconId = 'play' | 'tours' | 'boss' | 'shop' | 'codex' | 'sync' | 'setup';

interface PackedGbaIcon {
  readonly w: number;
  readonly h: number;
  readonly rows: readonly string[];
}

const GBA_ICON_PALETTE: Readonly<Record<string, string>> = {
  '0': '#3b1f4a',
  '1': '#181425',
  '2': '#f7d56a',
  '3': '#e8a33a',
  '4': '#c2683a',
  '5': '#fff6c8',
  '6': '#efe8d6',
  '7': '#cfc4bc',
  '8': '#ee4a3e',
  '9': '#b4223e',
  'a': '#141233',
  'b': '#1e1b4b',
  'c': '#ffffff',
  'd': '#c0733f',
  'e': '#8f4a3a',
  'f': '#c0cbdc',
  'g': '#5a2e3a',
  'h': '#9a88a2',
  'i': '#5c4a72',
  'j': '#1f1430',
  'k': '#b880c8',
  'l': '#8a52a0',
  'm': '#ffe2b0',
  'n': '#ff9a62',
  'o': '#5e3577',
  'p': '#2a1c3e',
  'q': '#2a1630',
  'r': '#ffd36a',
  's': '#ff5a3a',
  't': '#2b1a30',
  'u': '#e3a45a',
  'v': '#f7d79a',
  'w': '#8af0ff',
  'x': '#e8ffff',
  'y': '#2ec4e8',
  'z': '#1a7ac0',
  'A': '#22122e',
  'B': '#a8445e',
  'C': '#d06c68',
  'D': '#4a1c44',
  'E': '#fbf3dc',
  'F': '#7a2c56',
  'G': '#e8dcc0',
  'H': '#c4b6aa',
  'I': '#2c2f72',
  'J': '#2e1f3e',
  'K': '#fff3c4',
  'L': '#f0cd72',
  'M': '#a8673c',
  'N': '#d49a44',
};

const GBA_ICONS: Readonly<Record<GbaIconId, PackedGbaIcon>> = {
  play: {
    w: 24,
    h: 24,
    rows: [
      '                        ',
      '                   00   ',
      '     1           00221  ',
      '    121        0022341  ',
      '   11211     002233341  ',
      '  1225221  00223344341  ',
      '   11211 0055334411241  ',
      '    121 022334411 0241  ',
      '     1  0234411   0241  ',
      '        02411     0241  ',
      '   1    0241      0241  ',
      '  121   0241      0241  ',
      ' 12521  0241     00241  ',
      '  121   0241   0022341  ',
      '   1    0241  02533341  ',
      '       00241 025333341  ',
      '     0022341 02333441   ',
      '    02533341 0444411    ',
      '   025333341  1111      ',
      '   02333441             ',
      '   0444411              ',
      '    1111                ',
      '                        ',
      '                        ',
    ],
  },
  tours: {
    w: 24,
    h: 24,
    rows: [
      '                        ',
      '                        ',
      '                        ',
      '   111111111111111111   ',
      '  15555555555555555551  ',
      ' 1562222222222222222651 ',
      ' 1563333333333333333671 ',
      ' 1568888888888888888671 ',
      ' 1569999999999999999671 ',
      ' 1566aaaaaaaaaaaaaa6671 ',
      ' 1566bbcccbbbbcccbb6671 ',
      ' 1566bcc1ccddcc1ccb6671 ',
      ' 1566bc111ceec111cb6671 ',
      ' 1566bff1ffggff1ffb6671 ',
      ' 1566bbfffbbbbfffbb6671 ',
      ' 1566bbbbbbbbbbbbbb6671 ',
      ' 1566666666666666666671 ',
      ' 15h6666hhhhhhhh6666h71 ',
      ' 176666h717ii717h6666h1 ',
      '  1777h7777777777h77h1  ',
      '   111111111111111111   ',
      '                        ',
      '                        ',
      '                        ',
    ],
  },
  boss: {
    w: 24,
    h: 24,
    rows: [
      '                        ',
      '  j    0   00   0    j  ',
      ' jk1  051 0221 021  jk1 ',
      ' jl1  022124421241  jl1 ',
      ' jkk1 02324mn22341 jko1 ',
      ' jko1 044449944441 jko1 ',
      ' jolk16666666666661klo1 ',
      '  1oo67cc7777777776ko1  ',
      '   1o6777777777777ho1   ',
      '    16777777777777h1    ',
      '    p6hh77777777hhh1    ',
      '    p7qqhh7777hhqq71    ',
      '    p7qrsq677hqsrq71    ',
      '    ph6qqq6hhhqqq6h1    ',
      '     1h666hqqh666h1     ',
      '      167hiqqi67h1      ',
      '      phhh7777hhh1      ',
      '       166q66q661       ',
      '        16q66q61        ',
      '         111111         ',
      '                        ',
      '                        ',
      '                        ',
      '                        ',
    ],
  },
  shop: {
    w: 16,
    h: 16,
    rows: [
      '                ',
      '    tt tt tt    ',
      '   tuu1uu1uu1   ',
      '   tevudduee1   ',
      '    11eeee11    ',
      '    02355341    ',
      '    tuuuuuu1    ',
      '   tuddddddu1   ',
      '  tuvdddddddu1  ',
      '  tuddwxwydde1  ',
      '  tudwwyyyzde1  ',
      '  tuddywzzdde1  ',
      '  tedddyzddde1  ',
      '   1eeeeeeee1   ',
      '    11111111    ',
      '                ',
    ],
  },
  codex: {
    w: 16,
    h: 16,
    rows: [
      '                ',
      '   AAAAAAAAA    ',
      '  ABB22CCC331   ',
      '  ADD2BBBBB3E1  ',
      '  024CBBBBBFE1  ',
      '  ABBCBB2BBFE1  ',
      '  ABDCB2x3BFE1  ',
      '  ABDC2wyz4331  ',
      '  ABDCB3z4BFE1  ',
      '  ADDCBB4BBFE1  ',
      '  024CBBBBBFE1  ',
      '  ABB3BBBBB4E1  ',
      '  ADD33FFF44E1  ',
      '   1GGGGGGGGH1  ',
      '    111111111   ',
      '                ',
    ],
  },
  sync: {
    w: 16,
    h: 16,
    rows: [
      '                ',
      '     000000     ',
      '    02533321    ',
      '    03bbbb31    ',
      '    04bIII41    ',
      '   02bIIIIc21   ',
      '   03bIIIfI31   ',
      '   04bII22I41   ',
      '  02bIII44Ib21  ',
      '  03bIIIfIII31  ',
      '  04III23III41  ',
      ' tuuuuuuuuuuuu1 ',
      ' teeeeeeeeeeee1 ',
      '  111111111111  ',
      '                ',
      '                ',
    ],
  },
  setup: {
    w: 16,
    h: 16,
    rows: [
      '                ',
      '       JJ       ',
      '   JJ JKL1 JJ   ',
      '  JKL1JLM1JLL1  ',
      '  JMNLLNNLLNM1  ',
      '   1LKNMMNNM1   ',
      '  JJLNM11MNM1J  ',
      ' JLLNM1  1LNLL1 ',
      ' JMMNM1  1LNMM1 ',
      '  11LNL11LNM11  ',
      '   JLNNLLNNM1   ',
      '  JLNMMNNMMNL1  ',
      '  JMM11LM11MM1  ',
      '   11 JMM1 11   ',
      '       11       ',
      '                ',
    ],
  },
};

/** Renders a handcrafted GBA icon onto a crisp integer-scaled `<canvas>`. */
export function createGbaIcon(id: GbaIconId, scale = 2): HTMLCanvasElement {
  const icon = GBA_ICONS[id];
  const canvas = document.createElement('canvas');
  canvas.width = icon.w;
  canvas.height = icon.h;
  canvas.style.width = `${icon.w * scale}px`;
  canvas.style.height = `${icon.h * scale}px`;
  canvas.className = 'gba-icon-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  const ctx = canvas.getContext?.('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, icon.w, icon.h);
  for (let y = 0; y < icon.h; y++) {
    const row = icon.rows[y] ?? '';
    for (let x = 0; x < icon.w; x++) {
      const ch = row[x];
      if (!ch || ch === ' ') continue;
      const color = GBA_ICON_PALETTE[ch];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}
