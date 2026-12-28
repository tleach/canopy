// Each character has a 100-unit circular body. Soft details such as ears can
// protrude a little, so keep a 124-unit radius when baking a sprite.
export function drawPiece(c, tier, x, y, r, angle = 0, blink = false) {
  if (!(r > 0) || !Number.isInteger(tier) || tier < 0 || tier > 10) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r / 100, r / 100);
  c.lineCap = c.lineJoin = 'round';
  const dark = '#432334', milk = ['#fffefa', '#fff7dd', '#ebcea8', '#ba7d68'];
  const wool = ['#ffffff', '#fffef3', '#d2e6ef', '#7091b6'];
  const red = ['#ff9b72', '#ff5652', '#db1241', '#940f37'];
  const gold = ['#fffab7', '#ffda54', '#ee8713', '#b94f14'];
  const mint = ['#93ffe4', '#38dcbe', '#0ba5a4', '#086073'];
  const pink = ['#ffb197', '#f77582', '#bf3f64'];
  const both = fn => {
    c.save();
    fn();
    c.scale(-1, 1);
    fn();
    c.restore();
  };
  function gradient(g, colours) {
    colours.forEach((v, i) => g.addColorStop(i / (colours.length - 1), v));
    return g;
  }
  const shade = (top, bottom, ...colours) =>
    gradient(c.createLinearGradient(0, top, 0, bottom), colours);
  function oval(fill, x, y, rx, ry = rx, tilt = 0) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function line(x, y, parts) {
    c.beginPath();
    c.moveTo(x, y);
    for (const p of parts) {
      if (p.length === 2) c.lineTo(...p);
      else if (p.length === 4) c.quadraticCurveTo(...p);
      else c.bezierCurveTo(...p);
    }
  }
  function patch(fill, x, y, ...parts) {
    line(x, y, parts);
    c.fillStyle = fill;
    c.fill();
  }
  function curve(stroke, width, x, y, ...parts) {
    line(x, y, parts);
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
  function puff(colours, x, y, rx, ry = rx, tilt = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.scale(rx, ry);
    const g = gradient(c.createRadialGradient(-.36, -.44, .03, 0, 0, 1.01), colours);
    oval(g, 0, 0, 1);
    c.restore();
  }
  function body(colours, markings) {
    puff(colours, 0, 0, 100);
    if (markings) {
      c.save();
      c.beginPath();
      c.arc(0, 0, 100, 0, Math.PI * 2);
      c.clip();
      markings();
      c.restore();
    }
    const edge = c.createRadialGradient(-8, -20, 50, 0, 0, 100);
    edge.addColorStop(0, '#46203600');
    edge.addColorStop(.8, '#5e253620');
    edge.addColorStop(.96, '#582e3538');
    edge.addColorStop(1, '#ffebd529');
    oval(edge, 0, 0, 100);
  }
  function eyes(dx = 37, y = -5, size = 10, cheek = '#ff7789') {
    for (const side of [-1, 1]) {
      const x = dx * side;
      if (cheek) {
        const cx = x + side * size * 1.5;
        puff([cheek + 'e0', cheek + 'a0', cheek + '00'], cx, y + size * 1.64, size * 2, size * 1.2);
        oval('#ffebe071', cx - 3, y + size * 1.48, size * .5, size * .22, -.2);
      }
      if (blink) {
        curve(dark, 5, x - size, y - 1, [x, y + size, x + size, y - 1]);
      } else {
        const eye = shade(y - size, y + size, '#231827', '#241622', '#633440');
        oval('#ffede66e', x, y + 1.6, size + .7, size * 1.11);
        oval(eye, x, y, size, size * 1.09);
        oval('white', x - size * .32, y - size * .39, size * .33);
        oval('#ffcfaf', x + size * .36, y + size * .38, size * .15);
      }
    }
  }
  function smile(y, w = 12) {
    curve(dark, 4.7, -w, y, [0, y + .98 * w, w, y]);
  }
  function muzzle(y = 10, d = 1, colour = '#512430', tongue = false) {
    c.save();
    c.translate(0, y);
    c.scale(d, d);
    if (tongue) {
      oval(dark, 0, 16, 11, 12);
      oval('#ff7b82', 0, 20, 7.5, 6);
      curve('#cb4053', 1.5, 0, 16, [0, 19]);
    }
    both(() => curve(dark, 3.8, 0, 3, [0, 18, 14, 19, 18, 11]));
    patch(colour, -13, -2, [-14, -11, 14, -11, 13, -2], [12, 4, 3, 10, 0, 10], [-3, 10, -12, 4, -13, -2]);
    oval('#fff1dc9c', -4, -4, 4.5, 2, -.22);
    c.restore();
  }
  function ears(colours) {
    both(() => {
      patch(shade(-102, -44, ...colours), 30, -85, [47, -102, 73, -108, 77, -92],
        [86, -73, 86, -47, 76, -29], [30, -85]);
      patch(shade(-92, -45, '#a33838', '#ff9091', '#ffc189'), 47, -79,
        [57, -87, 68, -94, 70, -84], [75, -68, 75, -53, 71, -47]);
    });
  }
  function collar(colours, width) {
    c.save();
    c.beginPath();
    c.arc(0, 0, 100, 0, Math.PI * 2);
    c.clip();
    const band = (paint, y) => patch(paint, -85, y, [0, y + 17, 85, y],
      [75, y + width], [0, y + width + 15, -75, y + width]);
    band('#58152a43', 61);
    band(shade(63, 68 + width, ...colours), 58);
    curve('#fffce963', 2, -60, 63, [0, 75, 60, 63]);
    c.restore();
    oval('#62173858', 0, 80, 14, 13);
    puff(gold, 0, 78, 13);
    oval('#fff4ac', -4, 73, 4, 2, -.4);
  }
  function beak(y, w) {
    patch(shade(y - 10, y + 11, ...gold), -w, y, [-w, y - 15, w, y - 15, w, y],
      [w, y + 3, 0, y + 15, 0, y + 14], [-1, y + 14, -w, y + 3, -w, y]);
    curve('#ae4526', 2.4, -w + 1, y + 2, [0, y - 2, w - 1, y + 2]);
    oval('#fffcd1', -4, y - 6, 4, 1.7, -.21);
  }
  switch (tier) {
    case 0: // Chick
      puff(gold, -8, -94, 12, 22, -.67);
      puff(gold, 9, -95, 11, 18, .55);
      body(['#ffffbb', '#ffe963', '#ffc62d', '#e8791c'], () => {
        both(() => puff(gold, 94, 38, 23, 41, .54));
      });
      eyes(39, -5, 15, '#ff7643');
      oval('#ae3e1c', 0, 20, 14, 12);
      oval('#ff864d', 0, 26, 8, 5);
      puff(['#ffc261', '#ff7e0c', '#d03d10'], 0, 9, 21, 11);
      break;
    case 1: // Mouse
      both(() => {
        puff(['#d7ecff', '#859dca', '#425887'], 64, -60, 36);
        puff(pink, 66, -65, 28);
      });
      body(['#dfedff', '#accef5', '#799bd1', '#40558b'], () => {
        oval(shade(2, 100, '#fffdf0', '#e8dcf0'), 0, 61, 58, 60);
      });
      eyes(37, -9, 13);
      muzzle(10, 1.27, '#de427b');
      both(() => {
        curve('#543847', 4, 43, 21, [86, 11]);
        curve('#543847', 4, 46, 32, [78, 42]);
      });
      break;
    case 2: // Bunny
      body(['#fff8e5', '#ffe6da', '#ffbecc', '#cc7493'], () => {
        oval(shade(-12, 100, ...milk), 0, 53, 79, 65);
      });
      both(() => {
        puff(['#fff9ec', '#ffdfdb', '#f190ad'], 37, -78, 22, 40, .36);
        puff(['#ffb1af', '#fa7691', '#d8467d'], 38, -80, 12, 28, .36);
        puff(['#fff6e9', '#ffe7dc', '#ffdcc900'], 27, -47, 30, 26);
      });
      eyes(37, -4, 12, '#fc5e82');
      oval('#cc7191', 0, 29, 9, 11);
      oval('#ffffff', 0, 27, 8, 10);
      muzzle(10, .94, '#9e3559');
      break;
    case 3: // Duck
      body(['#81ffe5', '#19c8bc', '#009794', '#004667'], () => {
        patch(shade(35, 100, ...milk), -103, 21, [0, 71, 103, 21], [103, 102], [-103, 102]);
        patch(shade(48, 100, '#e99658', '#a44829', '#6e2940'), -103, 34,
          [0, 89, 103, 34], [103, 102], [-103, 102]);
        both(() => puff(['#1a969b', '#0c696d', '#003658'], 91, 37, 22, 54, .45));
      });
      eyes(41, -11, 12, '#ffaea2');
      puff(['#ffdb56', '#ff9813', '#c05214'], 0, 23, 30, 13);
      patch(shade(-2, 25, ...gold), -34, 14,
        [-31, 11, -19, -3, 0, -3], [19, -3, 31, 11, 34, 14],
        [43, 25, -43, 25, -34, 14]);
      both(() => oval('#b9631b', 9, 7, 2.8, 2));
      break;
    case 4: // Piglet
      both(() => {
        puff(['#ffbda0', '#ff8291', '#d22f64'], 66, -64, 25, 29, .76);
        puff(pink, 69, -67, 16, 19, .76);
      });
      body(['#ffd8bd', '#ffadc2', '#f77697', '#bb4168']);
      curve('#d75770', 5, -10, -47, [17, -48, 14, -72, -1, -66], [-16, -60, 1, -42, 18, -55]);
      eyes(46, -5, 10, '#ff526e');
      smile(40, 12);
      puff(['#ffa09b', '#fc6c85', '#bc315c'], 0, 15, 33, 24);
      puff(['#ffbeb4', '#ff95a2', '#fa6982'], 0, 12, 32, 21);
      both(() => oval('#9c204f', 11, 13, 5.4, 8));
      break;
    case 5: // Hen
      body(wool, () => {
        both(() => puff(wool, 94, 37, 24, 44, .51));
      });
      puff(red, 18, -91, 16, 21, .5);
      puff(red, -17, -89, 16, 21, -.6);
      puff(red, 1, -94, 16, 26, -.02);
      both(() => puff(red, 8, 29, 11, 18, -.35));
      eyes(38, -7, 10);
      beak(8, 17);
      break;
    case 6: // Ginger cat
      ears(['#f28827', '#ffac42', '#fe9029']);
      body(['#ffd784', '#ffb443', '#ef781d', '#ad4427'], () => {
        const stripes = '#bd4627bf';
        both(() => {
          patch(stripes, 22, -103, [16, -48, 29, -59], [47, -85], [50, -106]);
          for (const h of [-22, 0]) patch(stripes, 105, h - 14, [43, h - 5, 104, h + 4]);
        });
        patch(stripes, -13, -104, [-11, -32, 11, -32, 13, -104]);
        patch(shade(-27, 97, ...milk), 0, -29,
          [13, -30, 12, 13, 61, 21], [89, 26, 90, 41, 90, 66],
          [0, 130], [-90, 66], [-90, 41, -89, 26, -61, 21], [-12, 13, -13, -30, 0, -29]);
      });
      eyes(36, -8, 10.5);
      both(() => {
        curve('#703531', 3, 49, 14, [91, 10]);
        curve('#703531', 3, 48, 21, [81, 31]);
      });
      muzzle(8, .91, '#bd5250');
      collar(mint, 20);
      oval('#934326', 0, 79, 3.2);
      curve('#934326', 2.6, 0, 79, [0, 88]);
      break;
    case 7: // Puppy
      body(['#ffe2a9', '#edb76c', '#d68747', '#884131'], () => {
        puff(['#b86838', '#af562d', '#8b452a'], -40, -20, 33, 39, .55);
      });
      both(() => {
        puff(['#bd7347', '#955035', '#552336'], 82, -38, 23, 45, -.46);
        puff(milk, 13, 16, 27, 21, .2);
      });
      oval('#fff2d6', 0, 16, 23, 15);
      eyes(39, -10, 10.5, '#ff8b79');
      muzzle(5, 1.21, '#46212a', true);
      collar(red, 14);
      break;
    case 8: // Sheep
      puff(wool, 0, 0, 100);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        puff(wool, Math.cos(a) * 80, Math.sin(a) * 80, 24);
      }
      puff(wool, 0, 0, 89);
      both(() => puff(['#ebe0cf', '#baa18c', '#74615d'], 73, -26, 25, 16, .64));
      puff(['#f2e0c3', '#dac0a6', '#b89e8c', '#85655e'], 0, 5, 65, 68);
      puff(milk, 0, 29, 36, 26);
      eyes(30, 2, 9);
      muzzle(18, .8);
      puff(wool, -26, -57, 23, 20);
      puff(wool, 27, -56, 23, 20);
      puff(wool, -1, -53, 26, 23);
      break;
    case 9: { // Cow
      const charcoal = ['#65505b', '#392c3a', '#211827'];
      both(() => {
        puff(charcoal, 87, -43, 29, 18, -.35);
        puff(pink, 89, -41, 19, 10, -.35);
        patch(shade(-106, -56, ...milk), 42, -73, [64, -90, 61, -106, 67, -103],
          [77, -90, 76, -65, 61, -55]);
      });
      body(wool, () => {
        puff(charcoal, 84, -65, 48, 58, -.35);
        puff(charcoal, -91, 44, 34, 31);
        patch(shade(-86, 33, ...charcoal), -100, -2, [-114, -62, -72, -111, -32, -96],
          [-5, -88, -28, -71, -22, -52], [1, 2, -33, 35, -61, 20], [-76, 11, -85, 3, -100, -2]);
      });
      puff(milk, 8, -83, 24, 12, .55);
      puff(milk, -5, -87, 23, 12, -.4);
      if (!blink) oval('#ffffee', -42, -12, 15, 16);
      eyes(42, -12, 10, '#ff859b');
      if (blink) curve('#fff4df', 5, -52, -13, [-42, -2, -32, -13]);
      oval('#6112314a', 0, 39, 63, 39);
      puff(['#ffe4d9', '#ffb3b6', '#ff909c', '#c85170'], 0, 35, 62, 39);
      both(() => {
        oval('#ffd9b6', 23, 31, 7, 10, -.42);
        oval('#96344d', 23, 29, 7, 10, -.42);
      });
      smile(48, 14);
      break;
    }
    case 10: { // Farmer
      const hair = ['#bc6b31', '#803419', '#4b2020'];
      const peach = ['#ffe3b8', '#ffbf81', '#ef8e5f', '#ac4540'];
      const denim = ['#67bfea', '#2583cb', '#164785'];
      // Checked sleeves and bib follow the curve of the ball.
      body(red, () => {
        for (let i = -90; i <= 90; i += 16) curve('#fff1ca66', 6, i, 24, [i, 102]);
        for (let j = 37; j <= 103; j += 16) curve('#fff1ca66', 6, -92, j, [0, j + 9, 92, j]);
        both(() => curve(shade(48, 91, ...denim), 16, 53, 51, [39, 88]));
        patch(shade(77, 104, ...denim), -47, 72, [0, 79, 47, 72], [53, 105], [-53, 105]);
        curve('#ffde95', 1.6, -32, 80, [0, 84, 32, 80]);
        both(() => puff(gold, 40, 78, 5));
      });
      both(() => {
        puff(peach, 88, 6, 15, 21);
        oval('#c36548', 91, 6, 8, 12);
        puff(hair, 72, -30, 23, 37);
      });
      puff(peach, 0, -1, 87, 75);
      oval('#93362132', 0, -44, 85, 22);
      both(() => {
        puff(hair, 79, -23, 10, 24, -.18);
        puff(hair, 69, -35, 21, 13, .56);
        curve('#71331e', 7, 24, -13, [34, -22, 47, -15]);
      });
      puff(hair, -34, -45, 31, 13, -.37);
      eyes(36, 3, 9.5, '#ff5451');
      both(() => {
        for (const [x,y] of [[50,19],[57,15],[60,22]]) oval('#b34a35b0', x, y, 1.6);
      });
      oval('#601f25', 0, 42, 20, 14);
      oval('#ff7381', 0, 50, 11, 5);
      curve('#fffaf1', 5, -13, 39, [0, 45, 13, 39]);
      both(() => {
        patch(shade(12, 43, ...hair), -1, 22, [21, 4, 29, 35, 48, 22],
          [45, 42, 20, 46, -1, 32]);
        curve('#f8a34e66', 2, 14, 21, [23, 19, 30, 32, 39, 29]);
      });
      puff(['#ffdaa6', '#ff9860', '#d5553b'], 0, 16, 16, 12);
      // Straw crown, woven texture and a broad, upturned brim.
      c.save();
      c.rotate(-.06);
      patch(shade(-109, -39, ...gold), -71, -39, [-65, -105, -54, -108, -18, -105],
        [10, -101, 20, -115, 46, -104], [60, -100, 65, -74, 71, -39]);
      c.save();
      c.clip();
      for (let i = -85; i < 75; i += 12) {
        curve('#ae501a57', 2, i, -113, [i + 32, -60]);
        curve('#fffec292', 2, i, -113, [i - 32, -60]);
      }
      patch(shade(-78, -49, ...red), -76, -68, [0, -85, 76, -68], [76, -47], [-76, -47]);
      c.restore();
      patch(shade(-68, -26, '#fff59f', '#ffcd4e', '#d57717', '#8f4216'),
        -104, -47, [-109, -65, -87, -46, -61, -54], [-25, -65, 29, -65, 63, -54],
        [90, -47, 107, -65, 104, -47], [99, -28, 82, -29, 57, -35],
        [25, -42, -25, -42, -57, -35], [-82, -29, -99, -28, -104, -47]);
      curve('#fff7b1', 3.4, -102, -50, [-69, -34, -58, -58, 0, -58],
        [58, -58, 69, -34, 102, -50]);
      c.restore();
      break;
    }
  }
  c.restore();
}
