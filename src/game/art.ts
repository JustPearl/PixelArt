/** Procedurally drawn built-in pixel scenes (64×64 native) + source preparation. */

export interface BuiltinArt {
  id: string;
  name: string;
  draw: (ctx: CanvasRenderingContext2D) => void; // draws in 64×64 space
}

const STARS: [number, number, number][] = [
  [6, 6, 0.9], [14, 12, 0.7], [26, 5, 0.8], [40, 7, 0.7], [55, 5, 0.9],
  [60, 18, 0.7], [8, 20, 0.7], [50, 24, 0.6], [30, 14, 0.6], [20, 8, 0.5],
];

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function stars(ctx: CanvasRenderingContext2D, color = "rgba(238,247,255,0.8)") {
  ctx.fillStyle = color;
  for (const [x, y, r] of STARS) {
    ctx.fillRect(x, y, r, r);
  }
}

function duskFox(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#0f3b4e");
  sky.addColorStop(0.55, "#b0603f");
  sky.addColorStop(1, "#f2a65a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 64);
  stars(ctx, "rgba(238,247,255,0.7)");
  ctx.fillStyle = "rgba(255,217,122,0.35)";
  ctx.beginPath(); ctx.arc(32, 42, 19, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(32, 42, 14, 0, 7); ctx.fill();
  ctx.fillStyle = "#1c110c";
  ctx.fillRect(0, 47, 64, 17);
  ctx.fillStyle = "#2a1a12";
  ctx.fillRect(0, 47, 64, 2);
  // ears
  ctx.fillStyle = "#c9552e";
  ctx.beginPath(); ctx.moveTo(19, 25); ctx.lineTo(24, 9); ctx.lineTo(30, 22); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(45, 25); ctx.lineTo(40, 9); ctx.lineTo(34, 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#f2a65a";
  ctx.beginPath(); ctx.moveTo(22, 22); ctx.lineTo(24.5, 13); ctx.lineTo(28, 21); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(42, 22); ctx.lineTo(39.5, 13); ctx.lineTo(36, 21); ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = "#e07038";
  ctx.beginPath(); ctx.ellipse(32, 34, 13.5, 12, 0, 0, 7); ctx.fill();
  // white cheeks + muzzle
  ctx.fillStyle = "#f6e7d7";
  ctx.beginPath(); ctx.ellipse(25.5, 39, 6, 5, 0.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(38.5, 39, 6, 5, -0.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(32, 41.5, 4.5, 3.6, 0, 0, 7); ctx.fill();
  // nose + eyes
  ctx.fillStyle = "#241309";
  ctx.beginPath(); ctx.arc(32, 38.5, 1.9, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(26, 31.5, 1.7, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(38, 31.5, 1.7, 0, 7); ctx.fill();
  ctx.fillStyle = "#f6e7d7";
  ctx.fillRect(26.6, 30.6, 1, 1);
  ctx.fillRect(38.6, 30.6, 1, 1);
}

function lighthouse(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#081a2e");
  sky.addColorStop(1, "#123549");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 64);
  stars(ctx);
  ctx.fillStyle = "#f4ead0";
  ctx.beginPath(); ctx.arc(50, 12, 7, 0, 7); ctx.fill();
  ctx.fillStyle = "#ddd0ae";
  ctx.beginPath(); ctx.arc(48, 10, 1.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(53, 14, 1.1, 0, 7); ctx.fill();
  // beam
  ctx.fillStyle = "rgba(255,217,122,0.22)";
  ctx.beginPath(); ctx.moveTo(23, 19); ctx.lineTo(62, 10); ctx.lineTo(62, 28); ctx.closePath(); ctx.fill();
  // sea
  const sea = ctx.createLinearGradient(0, 44, 0, 64);
  sea.addColorStop(0, "#0d3247");
  sea.addColorStop(1, "#081f2e");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 44, 64, 20);
  ctx.strokeStyle = "rgba(120,190,220,0.35)";
  ctx.lineWidth = 1;
  for (const y of [48, 53, 58]) {
    ctx.beginPath();
    for (let x = 0; x <= 64; x += 8) ctx.quadraticCurveTo(x + 2, y - 1.4, x + 4, y);
    ctx.stroke();
  }
  // island
  ctx.fillStyle = "#0e1b26";
  ctx.beginPath(); ctx.ellipse(20, 46.5, 13, 3.4, 0, 0, 7); ctx.fill();
  // tower bands (red/white trapezoids)
  const bands = [
    [46, 40.5, "#e8e0cc"], [40.5, 35, "#d94f45"], [35, 29.5, "#e8e0cc"], [29.5, 24, "#d94f45"],
  ] as const;
  for (const [y0, y1, col] of bands) {
    const w0 = 4 + ((46 - y0) / 22) * 4;
    const w1 = 4 + ((46 - y1) / 22) * 4;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(20 - w0, y0); ctx.lineTo(20 + w0, y0); ctx.lineTo(20 + w1, y1); ctx.lineTo(20 - w1, y1);
    ctx.closePath(); ctx.fill();
  }
  // gallery + lantern
  ctx.fillStyle = "#22303c";
  ctx.fillRect(15.5, 22, 9, 2.4);
  ctx.fillStyle = "#ffd97a";
  ctx.fillRect(17.5, 17.2, 5, 4.8);
  ctx.strokeStyle = "#22303c";
  ctx.lineWidth = 0.8;
  ctx.strokeRect(17.5, 17.2, 5, 4.8);
  ctx.beginPath(); ctx.moveTo(20, 17.2); ctx.lineTo(20, 22); ctx.stroke();
  ctx.fillStyle = "#d94f45";
  ctx.beginPath(); ctx.moveTo(16.8, 17.2); ctx.lineTo(23.2, 17.2); ctx.lineTo(20, 13.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(20, 19.6, 5.2, 0, 7); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
}

function koiPond(ctx: CanvasRenderingContext2D) {
  const water = ctx.createLinearGradient(0, 0, 0, 64);
  water.addColorStop(0, "#1d7a72");
  water.addColorStop(1, "#0d4a4e");
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.beginPath(); ctx.ellipse(32, 28, 26, 18, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(230,255,250,0.22)";
  ctx.lineWidth = 1;
  for (const [x, y, r] of [[30, 20, 12], [40, 46, 10], [12, 50, 8]] as const) {
    ctx.beginPath(); ctx.arc(x, y, r, 0.3, 2.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r - 3, 0.5, 2.1); ctx.stroke();
  }
  // koi shadows
  ctx.fillStyle = "rgba(4,25,26,0.25)";
  ctx.beginPath(); ctx.ellipse(35, 32.5, 10, 4, -0.35, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(25, 50.5, 8, 3.2, 0.3, 0, 7); ctx.fill();
  // koi 1 (orange/white)
  ctx.save();
  ctx.translate(34, 30); ctx.rotate(-0.35);
  ctx.fillStyle = "#f28c38";
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-14, -4.5); ctx.lineTo(-14, 4.5); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 10, 4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#f6efe2";
  ctx.beginPath(); ctx.ellipse(-3, -1, 4, 2.6, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5, 1.4, 2.6, 1.8, -0.3, 0, 7); ctx.fill();
  ctx.fillStyle = "#1c130c";
  ctx.beginPath(); ctx.arc(7.6, -1.2, 0.9, 0, 7); ctx.fill();
  ctx.restore();
  // koi 2 (white/orange)
  ctx.save();
  ctx.translate(24, 48); ctx.rotate(0.3);
  ctx.fillStyle = "#f2ecdc";
  ctx.beginPath(); ctx.moveTo(-7.5, 0); ctx.lineTo(-12, -3.8); ctx.lineTo(-12, 3.8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, 8.4, 3.4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#e8703a";
  ctx.beginPath(); ctx.ellipse(-2, 0.8, 3.4, 2, 0.2, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4.4, -1, 2.2, 1.6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#1c130c";
  ctx.beginPath(); ctx.arc(6.4, -1, 0.8, 0, 7); ctx.fill();
  ctx.restore();
  // lily pads
  for (const [x, y, r] of [[13, 15, 7.5], [51, 47, 5.5]] as const) {
    ctx.fillStyle = "#2e7d4f";
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = "#1d7a72";
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + r + 1, y - r * 0.5); ctx.lineTo(x + r + 1, y + r * 0.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#256b43";
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x - r + 2, y); ctx.lineTo(x + r - 2, y); ctx.stroke();
  }
  ctx.fillStyle = "#f2a0b5";
  for (const a of [0, 1.2, 2.4, 3.6, 4.8]) {
    ctx.beginPath(); ctx.arc(13 + Math.cos(a) * 2.4, 14 + Math.sin(a) * 2.4, 1.7, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(13, 14, 1.4, 0, 7); ctx.fill();
}

function peaks(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#152840");
  sky.addColorStop(0.5, "#a55f52");
  sky.addColorStop(0.78, "#e8a868");
  sky.addColorStop(1, "#f6cf8a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 64);
  stars(ctx, "rgba(238,247,255,0.55)");
  ctx.fillStyle = "rgba(255,233,176,0.35)";
  ctx.beginPath(); ctx.arc(32, 30, 12, 0, 7); ctx.fill();
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(32, 30, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,240,214,0.25)";
  rr(ctx, 8, 12, 16, 3, 1.5); ctx.fill();
  rr(ctx, 44, 18, 14, 2.6, 1.3); ctx.fill();
  const layers: [string, number[], number[]][] = [
    ["#45586e", [0, 10, 22, 34, 46, 58, 64], [34, 26, 32, 24, 31, 27, 33]],
    ["#32465c", [0, 14, 26, 40, 52, 64], [40, 31, 38, 29, 37, 32]],
    ["#223549", [0, 12, 24, 38, 50, 64], [46, 37, 45, 36, 44, 39]],
    ["#16283a", [0, 16, 32, 48, 64], [54, 44, 52, 45, 53]],
  ];
  for (const [col, xs, ys] of layers) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    xs.forEach((x, i) => ctx.lineTo(x, ys[i]));
    ctx.lineTo(64, 64);
    ctx.closePath();
    ctx.fill();
  }
  // snow caps
  ctx.fillStyle = "#e8f1f8";
  ctx.beginPath(); ctx.moveTo(34, 24); ctx.lineTo(37, 27.5); ctx.lineTo(34.6, 27); ctx.lineTo(32.4, 28.4); ctx.lineTo(31, 27.4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(52, 31); ctx.lineTo(54.6, 34); ctx.lineTo(52.4, 33.4); ctx.lineTo(50, 34.4); ctx.closePath(); ctx.fill();
  // birds
  ctx.strokeStyle = "#141f2c";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(16, 18, 2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(20, 18, 2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(23, 14, 1.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.beginPath(); ctx.arc(26, 14, 1.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
}

function cactus(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#e8955a");
  sky.addColorStop(1, "#f6c98a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(255,241,196,0.4)";
  ctx.beginPath(); ctx.arc(48, 15, 12, 0, 7); ctx.fill();
  ctx.fillStyle = "#fff1c4";
  ctx.beginPath(); ctx.arc(48, 15, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  rr(ctx, 8, 10, 14, 3.4, 1.7); ctx.fill();
  rr(ctx, 14, 14, 10, 3, 1.5); ctx.fill();
  // sand
  const sand = ctx.createLinearGradient(0, 42, 0, 64);
  sand.addColorStop(0, "#dca563");
  sand.addColorStop(1, "#b97f45");
  ctx.fillStyle = sand;
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.quadraticCurveTo(20, 40, 40, 45);
  ctx.quadraticCurveTo(54, 48, 64, 44);
  ctx.lineTo(64, 64); ctx.lineTo(0, 64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(122,74,32,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(20, 58, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(48, 60, 6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  // cactus
  ctx.fillStyle = "#3f7d4f";
  rr(ctx, 15, 26, 7, 6, 3); ctx.fill();
  rr(ctx, 15, 19, 6, 12, 3); ctx.fill();
  rr(ctx, 42, 30, 7, 6, 3); ctx.fill();
  rr(ctx, 43, 21, 6, 14, 3); ctx.fill();
  rr(ctx, 26, 17, 12, 34, 6); ctx.fill();
  ctx.strokeStyle = "rgba(20,50,28,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(30, 20); ctx.lineTo(30, 48); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(34, 20); ctx.lineTo(34, 48); ctx.stroke();
  // flower
  ctx.fillStyle = "#f26d8d";
  for (const a of [0, 1.26, 2.51, 3.77, 5.03]) {
    ctx.beginPath(); ctx.arc(32 + Math.cos(a) * 2.4, 15 + Math.sin(a) * 2.4, 1.8, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(32, 15, 1.5, 0, 7); ctx.fill();
  // stones
  ctx.fillStyle = "#8a6b4a";
  ctx.beginPath(); ctx.ellipse(13, 56, 4, 2.4, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(51, 54, 3, 1.9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#a5825c";
  ctx.beginPath(); ctx.ellipse(12.4, 55.2, 1.8, 1, 0, 0, 7); ctx.fill();
}

function sakura(ctx: CanvasRenderingContext2D) {
  const bg = ctx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, "#0e2b33");
  bg.addColorStop(1, "#17434a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 64, 64);
  stars(ctx, "rgba(238,247,255,0.5)");
  ctx.fillStyle = "rgba(242,234,216,0.9)";
  ctx.beginPath(); ctx.arc(47, 15, 9, 0, 7); ctx.fill();
  ctx.fillStyle = "#dcd2b4";
  ctx.beginPath(); ctx.arc(44, 13, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(50, 18, 1.2, 0, 7); ctx.fill();
  // branch
  ctx.strokeStyle = "#4a2f22";
  ctx.lineCap = "round";
  ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(-2, 52); ctx.quadraticCurveTo(16, 42, 40, 20); ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(18, 38); ctx.quadraticCurveTo(24, 30, 27, 25); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(30, 29); ctx.quadraticCurveTo(38, 28, 44, 30); ctx.stroke();
  // blossoms
  const cluster = (x: number, y: number, s: number) => {
    const cols = ["#ef8fb0", "#f5a8c0", "#f8c8d8", "#f5a8c0", "#ef8fb0"];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 2.6 * s, y + Math.sin(a) * 2.6 * s, 2.5 * s, 0, 7); ctx.fill();
    }
    ctx.fillStyle = "#fdf3f0";
    ctx.beginPath(); ctx.arc(x, y, 1.7 * s, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd97a";
    ctx.fillRect(x - 0.4, y - 0.4, 0.9, 0.9);
  };
  cluster(40, 19, 1.25);
  cluster(27, 24, 1);
  cluster(45, 30, 0.85);
  cluster(15, 41, 0.9);
  cluster(34, 32, 0.7);
  // falling petals
  ctx.fillStyle = "#f5a8c0";
  const petals: [number, number, number][] = [[20, 52, 0.4], [34, 46, -0.5], [46, 54, 0.7], [10, 30, -0.3], [54, 42, 0.5], [28, 58, 0.2]];
  for (const [x, y, r] of petals) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r);
    ctx.beginPath(); ctx.ellipse(0, 0, 1.8, 1, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
}

function jelly(ctx: CanvasRenderingContext2D) {
  const sea = ctx.createLinearGradient(0, 0, 0, 64);
  sea.addColorStop(0, "#0d3a4a");
  sea.addColorStop(1, "#061321");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(120,220,220,0.05)";
  ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(20, 0); ctx.lineTo(34, 64); ctx.lineTo(16, 64); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(44, 0); ctx.lineTo(52, 0); ctx.lineTo(60, 64); ctx.lineTo(48, 64); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(160,240,230,0.3)";
  const dots: [number, number][] = [[8, 14], [14, 34], [6, 48], [56, 22], [58, 40], [50, 54], [24, 8], [40, 6]];
  for (const [x, y] of dots) ctx.fillRect(x, y, 1, 1);
  // glow
  ctx.fillStyle = "rgba(143,232,220,0.16)";
  ctx.beginPath(); ctx.arc(32, 24, 17, 0, 7); ctx.fill();
  // tentacles
  ctx.strokeStyle = "rgba(143,232,220,0.55)";
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  const tent = (x: number, w: number) => {
    ctx.beginPath();
    ctx.moveTo(x, 27);
    ctx.bezierCurveTo(x + w, 34, x - w, 42, x + w * 0.6, 50);
    ctx.stroke();
  };
  tent(24, 4); tent(29, 3); tent(35, 3.4); tent(40, 4);
  ctx.strokeStyle = "rgba(216,255,248,0.5)";
  ctx.lineWidth = 1;
  tent(27, 2.4); tent(37, 2.4);
  // dome
  ctx.fillStyle = "#8fe8dc";
  ctx.beginPath();
  ctx.moveTo(18, 27);
  ctx.quadraticCurveTo(18, 10, 32, 10);
  ctx.quadraticCurveTo(46, 10, 46, 27);
  ctx.quadraticCurveTo(41.5, 24.6, 37, 27);
  ctx.quadraticCurveTo(32, 24.4, 27, 27);
  ctx.quadraticCurveTo(22.5, 24.6, 18, 27);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#d8fff8";
  ctx.beginPath();
  ctx.moveTo(24, 24);
  ctx.quadraticCurveTo(24, 14, 32, 14);
  ctx.quadraticCurveTo(40, 14, 40, 24);
  ctx.quadraticCurveTo(32, 20.5, 24, 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#6cc9bd";
  for (const x of [20.5, 25, 29.5, 34, 38.5, 43]) {
    ctx.beginPath(); ctx.arc(x, 26.6, 1.5, 0, 7); ctx.fill();
  }
  // bubbles
  ctx.strokeStyle = "rgba(200,255,250,0.5)";
  ctx.lineWidth = 0.9;
  for (const [x, y, r] of [[51, 38, 2], [53, 31, 1.2], [12, 22, 1.5], [9, 40, 2.4], [15, 52, 1.4]] as const) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  }
  // tiny fish
  ctx.fillStyle = "#0a2230";
  ctx.beginPath(); ctx.ellipse(14, 56, 3, 1.6, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(11, 56); ctx.lineTo(8.4, 54.4); ctx.lineTo(8.4, 57.6); ctx.closePath(); ctx.fill();
}

function moonCat(ctx: CanvasRenderingContext2D) {
  const sky = ctx.createLinearGradient(0, 0, 0, 64);
  sky.addColorStop(0, "#0c2136");
  sky.addColorStop(1, "#13324b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 64, 64);
  stars(ctx);
  // shooting star
  ctx.strokeStyle = "rgba(238,247,255,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(15, 14); ctx.stroke();
  ctx.fillStyle = "#eef7ff";
  ctx.fillRect(14.5, 13.5, 1.4, 1.4);
  // moon
  ctx.fillStyle = "rgba(244,233,200,0.2)";
  ctx.beginPath(); ctx.arc(42, 19, 16, 0, 7); ctx.fill();
  ctx.fillStyle = "#f4e9c8";
  ctx.beginPath(); ctx.arc(42, 19, 12.5, 0, 7); ctx.fill();
  ctx.fillStyle = "#e0d3ac";
  ctx.beginPath(); ctx.arc(38, 15, 2.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(46, 23, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(41, 25, 1.2, 0, 7); ctx.fill();
  // ground + fence
  ctx.fillStyle = "#0a1826";
  ctx.fillRect(0, 50, 64, 14);
  ctx.fillStyle = "#101f2e";
  for (const x of [3, 13, 23, 33, 43, 53]) ctx.fillRect(x, 44, 3.4, 20);
  ctx.fillStyle = "#16293c";
  ctx.fillRect(0, 45.5, 64, 2.6);
  ctx.fillRect(0, 53, 64, 2.2);
  // cat silhouette
  ctx.fillStyle = "#0b1016";
  ctx.strokeStyle = "#0b1016";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(27, 44); ctx.quadraticCurveTo(34, 42, 34.5, 33); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(22, 39, 6.4, 7.4, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(22, 28.5, 4.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(17.8, 26); ctx.lineTo(18.6, 19.8); ctx.lineTo(22.4, 24.4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(26.2, 26); ctx.lineTo(25.4, 19.8); ctx.lineTo(21.6, 24.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd97a";
  ctx.beginPath(); ctx.arc(20.3, 28.6, 1, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(23.7, 28.6, 1, 0, 7); ctx.fill();
  ctx.fillStyle = "#0b1016";
  ctx.fillRect(20.1, 28.2, 0.5, 1);
  ctx.fillRect(23.5, 28.2, 0.5, 1);
}

export const BUILTIN_ARTS: BuiltinArt[] = [
  { id: "dusk-fox", name: "Dusk Fox", draw: duskFox },
  { id: "lighthouse", name: "Night Light", draw: lighthouse },
  { id: "koi-pond", name: "Koi Pond", draw: koiPond },
  { id: "peaks", name: "First Light", draw: peaks },
  { id: "cactus", name: "Desert Buddy", draw: cactus },
  { id: "sakura", name: "Sakura Drift", draw: sakura },
  { id: "jelly", name: "Deep Glow", draw: jelly },
  { id: "moon-cat", name: "Moon Cat", draw: moonCat },
];

function mkCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  return mkCanvasWH(size, size);
}

function mkCanvasWH(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  return [c, ctx];
}

function clampDim(v: number): number {
  return Math.max(32, Math.min(4096, v));
}

/** Grid dimensions for a given source — uploads keep their aspect ratio. */
export function sourceDims(
  opts: { builtinId?: string; uploadImage?: HTMLImageElement },
  maxSize: number,
): { w: number; h: number } {
  if (opts.uploadImage) {
    const ratio = opts.uploadImage.naturalWidth / opts.uploadImage.naturalHeight;
    if (ratio >= 1) return { w: maxSize, h: clampDim(Math.round(maxSize / ratio)) };
    return { w: clampDim(Math.round(maxSize * ratio)), h: maxSize };
  }
  return { w: maxSize, h: maxSize };
}

/** Render a built-in art at any size (nearest-neighbor upscale of the 64×64 original). */
export function renderArt(artId: string, size: number): HTMLCanvasElement {
  const art = BUILTIN_ARTS.find((a) => a.id === artId);
  const [native, nctx] = mkCanvas(64);
  if (art) art.draw(nctx);
  const [out, octx] = mkCanvas(size);
  octx.imageSmoothingEnabled = false;
  octx.drawImage(native, 0, 0, size, size);
  return out;
}

/**
 * Build the target-resolution source canvas, preserving the image aspect ratio
 * (longest side = `size` cells; built-in arts stay square).
 * sharp=0 → smooth/painterly, sharp=1 → crisp pixel blocks (blended in between).
 */
export function prepareSource(
  opts: { builtinId?: string; uploadImage?: HTMLImageElement },
  size: number,
  sharp: number,
): HTMLCanvasElement {
  const { w, h } = sourceDims(opts, size);
  const [out, octx] = mkCanvasWH(w, h);
  const [smooth, sctx] = mkCanvasWH(w, h);
  const drawFull = (ctx: CanvasRenderingContext2D, smoothIt: boolean) => {
    ctx.imageSmoothingEnabled = smoothIt;
    if (smoothIt) ctx.imageSmoothingQuality = "high";
    if (opts.builtinId) {
      ctx.drawImage(renderNative(opts.builtinId), 0, 0, w, h);
    } else if (opts.uploadImage) {
      ctx.drawImage(opts.uploadImage, 0, 0, w, h);
    }
  };
  drawFull(sctx, true);
  octx.drawImage(smooth, 0, 0);
  if (sharp > 0.01) {
    const [crisp, cctx] = mkCanvasWH(w, h);
    drawFull(cctx, false);
    octx.globalAlpha = Math.pow(sharp, 1.35);
    octx.drawImage(crisp, 0, 0);
    octx.globalAlpha = 1;
  }
  return out;
}

function renderNative(artId: string): HTMLCanvasElement {
  const art = BUILTIN_ARTS.find((a) => a.id === artId);
  const [c, ctx] = mkCanvas(64);
  if (art) art.draw(ctx);
  return c;
}
