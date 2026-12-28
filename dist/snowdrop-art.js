// Each ornament has a 100-unit circular body. Soft details such as ears can
// protrude a little, so keep a 124-unit radius when baking a sprite.
export function drawPiece(c, tier, x, y, r, angle = 0, blink = false) {
  if (!(r > 0) || !Number.isInteger(tier) || tier < 0 || tier > 10) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r / 100, r / 100);
  c.lineCap = c.lineJoin = 'round';
  const dark = '#432334', milk = ['#fffefa', '#fff7dd', '#ebcea8', '#ba7d68'];
  const snow = ['#ffffff', '#fffef3', '#d2e6ef', '#7091b6'];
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
    case 0: // Holly berry
      body(['#ff9985', '#ff4c54', '#e41345', '#8e0537']);
      puff(['#c6fb71', '#6dd24a', '#126f50'], 15, -90, 34, 15, -.5);
      puff(['#9bec81', '#20b164', '#126f50'], -22, -86, 28, 14, .48);
      oval('#fff5d4cb', -50, -52, 18, 10, -.65);
      oval('#fff9dcbd', -68, -31, 5);
      eyes(38, 4, 14, '#ffb578');
      smile(17, 14);
      break;
    case 1: // Acorn
      body(['#ffe4a0', '#ffc271', '#bc6238', '#6a3332']);
      puff(['#ce8752', '#8d4a36', '#572936'], 5, -92, 12, 25, .37);
      oval('#73332f5a', 0, -26, 96, 22);
      c.save();
      patch(shade(-95, -14, '#e39957', '#a35430', '#552733'), -97, -27,
        [-98, -65, -47, -96, 0, -96], [47, -96, 98, -65, 97, -27],
        [96, -9, -96, -9, -97, -27]);
      c.clip();
      both(() => {
        for (let i = -112; i < 100; i += 29)
          curve('#5e283b59', 4, i, -92, [i + 17, -45, i + 71, -12]);
      });
      curve('#ffd58187', 4, -86, -31, [-8, -14, 91, -31]);
      c.restore();
      eyes(40, 16, 12, '#fb6f61');
      smile(33);
      break;
    case 2: // Mouse
      for (const side of [-1, 1]) {
        puff(snow, 65 * side, -55, 35);
        puff(pink, 68 * side, -61, 26);
      }
      body(['#f5f2e9', '#c4cce1', '#95aac9', '#50698b'], () => {
        oval(shade(4, 100, '#fffdf0', '#e6d9d2'), 0, 61, 58, 60);
      });
      eyes(37, -8, 12);
      muzzle(10, .95, '#e65879');
      both(() => {
        curve('#543847', 3, 43, 21, [86, 14]);
        curve('#543847', 3, 46, 30, [78, 39]);
      });
      break;
    case 3: // Robin
      body(['#b8947e', '#805456', '#552f45', '#2f253d'], () => {
        oval(shade(-46, 97, '#fff0d4', '#e9c9ae'), 0, 55, 84, 98);
        puff(['#ffad65', '#ff7544', '#f34235', '#c2243c'], 0, 9, 72, 59);
        both(() => puff(['#ba8465', '#7c4442', '#481f31'], 92, 27, 21, 51, .38));
      });
      eyes(32, -4, 10.5, '#ffc482');
      beak(12, 14);
      break;
    case 4: // Fox
      ears(['#552838', '#ad4430', '#ff9a37']);
      body(['#ffc765', '#ff9631', '#eb5d23', '#a72c23'], () => {
        both(() => patch(shade(-21, 94, ...milk), 0, 6,
          [19, 6, 41, -38, 101, -11], [102, 110], [-1, 110]));
      });
      both(() => curve('#9f3c22', 4.5, 31, -30, [37, -36, 45, -33]));
      eyes(39, -6, 10.5);
      muzzle(10, 1, dark);
      break;
    case 5: // Hen
      body(snow, () => {
        both(() => puff(snow, 94, 37, 24, 44, .51));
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
      puff(snow, 0, 0, 100);
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        puff(snow, Math.cos(a) * 80, Math.sin(a) * 80, 24);
      }
      puff(snow, 0, 0, 89);
      both(() => puff(['#ebe0cf', '#baa18c', '#74615d'], 73, -26, 25, 16, .64));
      puff(['#f2e0c3', '#dac0a6', '#b89e8c', '#85655e'], 0, 5, 65, 68);
      puff(milk, 0, 29, 36, 26);
      eyes(30, 2, 9);
      muzzle(18, .8);
      puff(snow, -26, -57, 23, 20);
      puff(snow, 27, -56, 23, 20);
      puff(snow, -1, -53, 26, 23);
      break;
    case 9: // Piglet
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
    case 10: // Santa
      body(snow);
      for (let i = -4; i <= 4; i++) {
        const a = i * Math.PI / 9;
        puff(snow, Math.sin(a) * 79, Math.cos(a) * 79, 23);
      }
      puff(snow, 0, 12, 81, 82);
      puff(['#ffe0ab', '#ffbf8f', '#f58767', '#a85456'], 0, -13, 80, 64);
      patch(shade(-118, -24, ...red), -90, -33, [-76, -104, 19, -137, 79, -70],
        [91, -54, 93, -23], [30, -50, -82, -40, -90, -25]);
      puff(snow, 86, -56, 19);
      curve('#93a4c7', 30, -84, -37, [0, -60, 83, -36]);
      curve(shade(-64, -19, ...snow), 30, -84, -40, [0, -63, 83, -39]);
      eyes(36, -6, 8);
      both(() => curve('#fffafa', 9, 25, -20, [34, -28, 45, -24]));
      oval('#752834', 0, 40, 14, 14);
      oval('#f66d7a', 0, 47, 9, 5);
      both(() => puff(snow, 24, 25, 34, 17, .32));
      puff(['#ffc294', '#fa796e', '#ce3353'], 0, 11, 19, 14);
      break;
  }
  c.restore();
}
