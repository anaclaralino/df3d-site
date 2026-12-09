/* Simulador de impressão: desenha a logo da DF3D numa impressora 3D (canvas).
   Adaptado para o site: pausa fora da tela, respeita "reduzir movimento" e reinicia sozinho. */
(function () {
  'use strict';
  const canvas = document.getElementById('sim-canvas');
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  if (!ctx.roundRect) { ctx.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); }; }

  const DESLOCAMENTO_X = -80;       // centraliza a câmara no canvas mais estreito
  const PAUSA_FINAL_MS = 4500;      // tempo mostrando a peça pronta antes de recomeçar
  const NOMES_COR = { 1: 'Vermelho', 2: 'Azul', 3: 'Branco', 4: 'Preto' };
  const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (id) => document.getElementById(id);

  let speedMultiplier = 1;
  let currentSegmentIndex = 0;
  let segmentProgress = 0;
  let isFinished = false;
  let particles = [];
  let fanAngle = 0;
  let spoolAngle = 0;
  let finalizouEm = 0;
  let visivel = true;
  let ultimoQuadro = 0;

// Dimensões da Câmara da Bambu Lab no Canvas
const chamber = {
  x: 110,
  y: 95,
  w: 460,
  h: 410
};

// Posição Central da Mesa de Impressão (Perspectiva Isométrica Leve)
const bedCenter = {
  x: 340,
  y: 335
};

// Definição Vetorial da Logo DF3D para o G-Code simulado
// Cada objeto representa um caminho contínuo com cor (slot AMS) e espessura
function buildLogoToolpaths() {
  const paths = [];
  const cx = bedCenter.x;
  const cy = bedCenter.y;

  // 1. Hexágono Externo Vermelho Neon (2 voltas para dar volume)
  const hexRadiusOuter = 138;
  const hexOuterPoints = [];
  for (let i = 0; i <= 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    hexOuterPoints.push({
      x: cx + hexRadiusOuter * Math.cos(angle),
      y: cy + hexRadiusOuter * Math.sin(angle) * 0.88 // Leve perspectiva 3D
    });
  }
  paths.push({ points: hexOuterPoints, color: '#ff1e27', glow: '#ff1e27', width: 5, slot: 1, layer: 1 });

  // 2. Hexágono Interno Azul Neon
  const hexRadiusInner = 127;
  const hexInnerPoints = [];
  for (let i = 0; i <= 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    hexInnerPoints.push({
      x: cx + hexRadiusInner * Math.cos(angle),
      y: cy + hexRadiusInner * Math.sin(angle) * 0.88
    });
  }
  paths.push({ points: hexInnerPoints, color: '#00d2ff', glow: '#00d2ff', width: 3, slot: 2, layer: 2 });

  // 3. Base da Impressora na Logo (Linhas Azuis)
  paths.push({
    points: [
      { x: cx - 68, y: cy - 8 },
      { x: cx + 68, y: cy - 8 },
      { x: cx + 55, y: cy - 18 },
      { x: cx - 55, y: cy - 18 },
      { x: cx - 68, y: cy - 8 }
    ],
    color: '#00d2ff', glow: '#00d2ff', width: 2.5, slot: 2, layer: 3
  });

  // 4. Pórtico da Mini Impressora na Logo (Branco Metálico)
  paths.push({
    points: [
      { x: cx - 68, y: cy - 10 },
      { x: cx - 68, y: cy - 72 },
      { x: cx - 55, y: cy - 84 },
      { x: cx + 55, y: cy - 84 },
      { x: cx + 68, y: cy - 72 },
      { x: cx + 68, y: cy - 10 }
    ],
    color: '#f8fafc', glow: '#bae6fd', width: 5, slot: 3, layer: 4
  });

  // 5. Cabeçote da Mini Impressora + Tubo PTFE
  paths.push({
    points: [
      { x: cx - 14, y: cy - 88 },
      { x: cx + 14, y: cy - 88 },
      { x: cx + 14, y: cy - 70 },
      { x: cx, y: cy - 58 },
      { x: cx - 14, y: cy - 70 },
      { x: cx - 14, y: cy - 88 }
    ],
    color: '#ffffff', glow: '#ffffff', width: 4, slot: 3, layer: 5
  });

  // 6. Cubo 3D Central Vermelho Neon
  const cubeTopY = cy - 48;
  const cubeMidY = cy - 36;
  const cubeBotY = cy - 14;
  // Topo do cubo
  paths.push({
    points: [
      { x: cx, y: cubeTopY },
      { x: cx + 22, y: cubeMidY },
      { x: cx, y: cubeMidY + 11 },
      { x: cx - 22, y: cubeMidY },
      { x: cx, y: cubeTopY }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 3.5, slot: 1, layer: 6
  });
  // Arestas verticais e base do cubo
  paths.push({
    points: [
      { x: cx - 22, y: cubeMidY },
      { x: cx - 22, y: cubeBotY - 10 },
      { x: cx, y: cubeBotY },
      { x: cx + 22, y: cubeBotY - 10 },
      { x: cx + 22, y: cubeMidY }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 3.5, slot: 1, layer: 6
  });
  paths.push({
    points: [
      { x: cx, y: cubeMidY + 11 },
      { x: cx, y: cubeBotY }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 3, slot: 1, layer: 7
  });

  // 7. Letras "DF" em Branco com Brilho Azul
  // Letra D
  paths.push({
    points: [
      { x: cx - 92, y: cy + 32 },
      { x: cx - 84, y: cy + 4 },
      { x: cx - 54, y: cy + 4 },
      { x: cx - 48, y: cy + 12 },
      { x: cx - 52, y: cy + 25 },
      { x: cx - 62, y: cy + 32 },
      { x: cx - 92, y: cy + 32 }
    ],
    color: '#ffffff', glow: '#00d2ff', width: 5.5, slot: 3, layer: 8
  });

  // Letra F
  paths.push({
    points: [
      { x: cx - 42, y: cy + 32 },
      { x: cx - 34, y: cy + 4 },
      { x: cx - 4, y: cy + 4 }
    ],
    color: '#ffffff', glow: '#00d2ff', width: 5.5, slot: 3, layer: 8
  });
  paths.push({
    points: [
      { x: cx - 38, y: cy + 18 },
      { x: cx - 12, y: cy + 18 }
    ],
    color: '#ffffff', glow: '#00d2ff', width: 5, slot: 3, layer: 9
  });

  // 8. Letras "3D" em Vermelho Neon Vibrante
  // Número 3
  paths.push({
    points: [
      { x: cx + 4, y: cy + 5 },
      { x: cx + 36, y: cy + 5 },
      { x: cx + 24, y: cy + 17 },
      { x: cx + 34, y: cy + 22 },
      { x: cx + 28, y: cy + 32 },
      { x: cx - 2, y: cy + 32 }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 5.5, slot: 1, layer: 10
  });

  // Letra D (Vermelho)
  paths.push({
    points: [
      { x: cx + 42, y: cy + 32 },
      { x: cx + 50, y: cy + 5 },
      { x: cx + 80, y: cy + 5 },
      { x: cx + 88, y: cy + 14 },
      { x: cx + 83, y: cy + 25 },
      { x: cx + 72, y: cy + 32 },
      { x: cx + 42, y: cy + 32 }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 5.5, slot: 1, layer: 10
  });

  // 9. Detalhes Inferiores: Barras DEFHER e Carretel de Filamento
  paths.push({
    points: [
      { x: cx - 75, y: cy + 46 },
      { x: cx - 48, y: cy + 46 }
    ],
    color: '#00d2ff', glow: '#00d2ff', width: 2.5, slot: 2, layer: 11
  });
  paths.push({
    points: [
      { x: cx + 48, y: cy + 46 },
      { x: cx + 75, y: cy + 46 }
    ],
    color: '#00d2ff', glow: '#00d2ff', width: 2.5, slot: 2, layer: 11
  });

  // Carretel inferior (Base e topo azul, centro vermelho)
  paths.push({
    points: [
      { x: cx - 16, y: cy + 72 },
      { x: cx + 16, y: cy + 72 },
      { x: cx + 14, y: cy + 84 },
      { x: cx - 14, y: cy + 84 },
      { x: cx - 16, y: cy + 72 }
    ],
    color: '#ff1e27', glow: '#ff1e27', width: 3, slot: 1, layer: 12
  });
  paths.push({
    points: [
      { x: cx - 20, y: cy + 70 },
      { x: cx + 20, y: cy + 70 }
    ],
    color: '#00d2ff', glow: '#00d2ff', width: 3, slot: 2, layer: 12
  });
  paths.push({
    points: [
      { x: cx - 20, y: cy + 86 },
      { x: cx + 20, y: cy + 86 }
    ],
    color: '#00d2ff', glow: '#00d2ff', width: 3, slot: 2, layer: 12
  });

  return paths;
}

const logoPaths = buildLogoToolpaths();

// Converte os caminhos em segmentos lineares para interpolação suave do bico
let segments = [];
function compileSegments() {
  segments = [];
  logoPaths.forEach(path => {
    for (let i = 0; i < path.points.length - 1; i++) {
      const p1 = path.points[i];
      const p2 = path.points[i + 1];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      segments.push({
        p1,
        p2,
        dist,
        color: path.color,
        glow: path.glow,
        width: path.width,
        slot: path.slot,
        layer: path.layer
      });
    }
  });
}
compileSegments();

// Desenha o chassi da Bambu Lab X1 Carbon
function drawPrinterChassis() {
  ctx.save();

  // 1. Unidade AMS no topo da impressora
  const amsX = chamber.x + 25;
  const amsY = 14;
  const amsW = chamber.w - 50;
  const amsH = 74;

  // Corpo do AMS
  ctx.fillStyle = '#181c26';
  ctx.strokeStyle = '#333d52';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(amsX, amsY, amsW, amsH, [12, 12, 4, 4]);
  ctx.fill();
  ctx.stroke();

  // Tampa fumê translúcida do AMS
  const glassGrad = ctx.createLinearGradient(amsX, amsY, amsX, amsY + amsH);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
  glassGrad.addColorStop(1, 'rgba(10, 14, 22, 0.4)');
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // 4 Carretéis dentro do AMS
  const spoolColors = ['#ff1e27', '#00d2ff', '#f8fafc', '#2b3242'];
  const activeSlot = segments[currentSegmentIndex] ? segments[currentSegmentIndex].slot : 1;

  for (let i = 0; i < 4; i++) {
    const sx = amsX + 55 + i * 100;
    const sy = amsY + 42;
    const isCurrent = (i + 1) === activeSlot && !isFinished;

    // Rolo de filamento
    ctx.fillStyle = spoolColors[i];
    ctx.beginPath();
    ctx.roundRect(sx - 24, sy - 22, 48, 44, 4);
    ctx.fill();

    // Bordas do carretel
    ctx.strokeStyle = isCurrent ? '#00ae42' : '#475569';
    ctx.lineWidth = isCurrent ? 2.5 : 1.5;
    ctx.strokeRect(sx - 26, sy - 24, 52, 48);

    // Animação de rotação do filamento puxando
    if (isCurrent) {
      spoolAngle += 0.08 * speedMultiplier;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      const offset = (spoolAngle % 10) - 5;
      ctx.beginPath();
      ctx.moveTo(sx - 22, sy + offset);
      ctx.lineTo(sx + 22, sy + offset);
      ctx.stroke();
    }
  }

  // Logo lateral "Bambu Lab" no chassi
  ctx.fillStyle = '#00ae42';
  ctx.fillRect(chamber.x - 14, chamber.y + 30, 4, 26);
  ctx.fillRect(chamber.x - 8, chamber.y + 36, 4, 20);

  // 2. Estrutura Externa Metálica (Alumínio Escovado Cinza Escuro)
  ctx.strokeStyle = '#384152';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(chamber.x - 5, chamber.y - 5, chamber.w + 10, chamber.h + 10, 10);
  ctx.stroke();

  // Interior escuro da câmara
  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(chamber.x, chamber.y, chamber.w, chamber.h);

  // 3. Barra de LED Superior da Câmara (Iluminação característica Bambu)
  const ledGrad = ctx.createLinearGradient(0, chamber.y, 0, chamber.y + 130);
  ledGrad.addColorStop(0, 'rgba(220, 240, 255, 0.22)');
  ledGrad.addColorStop(1, 'rgba(220, 240, 255, 0)');
  ctx.fillStyle = ledGrad;
  ctx.fillRect(chamber.x, chamber.y, chamber.w, 130);

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 12;
  ctx.fillRect(chamber.x + 40, chamber.y + 2, chamber.w - 80, 3);
  ctx.shadowBlur = 0;

  // 4. Hastes Verticais do Eixo Z e Parafusos Trapezoidais
  [chamber.x + 28, chamber.x + chamber.w - 28].forEach(rodX => {
    ctx.fillStyle = '#262d3d';
    ctx.fillRect(rodX - 4, chamber.y + 10, 8, chamber.h - 20);
    // Roscas do fuso Z
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    for (let ry = chamber.y + 15; ry < chamber.y + chamber.h - 15; ry += 6) {
      ctx.beginPath();
      ctx.moveTo(rodX - 4, ry);
      ctx.lineTo(rodX + 4, ry + 2);
      ctx.stroke();
    }
  });

  // 5. Mesa de Impressão Texturizada (Bambu Textured PEI Plate)
  const bedW = 350;
  const bedH = 290;
  const bx = bedCenter.x - bedW / 2;
  const by = bedCenter.y - bedH / 2 + 12;

  // Sombra da mesa
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + 12, bedW, bedH, 12);
  ctx.fill();

  // Superfície Dourada/Grafite da Placa PEI
  const peiGrad = ctx.createLinearGradient(bx, by, bx + bedW, by + bedH);
  peiGrad.addColorStop(0, '#1e222b');
  peiGrad.addColorStop(0.5, '#252a34');
  peiGrad.addColorStop(1, '#181b22');
  ctx.fillStyle = peiGrad;
  ctx.strokeStyle = '#d97706'; // Borda dourada típica da placa PEI
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bedW, bedH, 10);
  ctx.fill();
  ctx.stroke();

  // Grade de calibração na mesa PEI
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  for (let gx = bx + 25; gx < bx + bedW - 15; gx += 25) {
    ctx.beginPath();
    ctx.moveTo(gx, by + 10);
    ctx.lineTo(gx, by + bedH - 10);
    ctx.stroke();
  }
  for (let gy = by + 25; gy < by + bedH - 15; gy += 25) {
    ctx.beginPath();
    ctx.moveTo(bx + 10, gy);
    ctx.lineTo(bx + bedW - 10, gy);
    ctx.stroke();
  }

  // Texto na aba frontal da mesa PEI
  ctx.fillStyle = 'rgba(217, 119, 6, 0.7)';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('Bambu Textured PEI Plate  |  DF3D Edition', bx + 75, by + bedH - 8);

  ctx.restore();
}

// Desenha os filamentos já depositados na mesa
function drawPrintedLogo() {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Desenha todos os segmentos já concluídos
  for (let i = 0; i < currentSegmentIndex; i++) {
    const seg = segments[i];
    drawGlowingLine(seg.p1, seg.p2, seg.color, seg.glow, seg.width);
  }

  // Desenha o segmento atual em progresso
  if (!isFinished && currentSegmentIndex < segments.length) {
    const seg = segments[currentSegmentIndex];
    const currentX = seg.p1.x + (seg.p2.x - seg.p1.x) * segmentProgress;
    const currentY = seg.p1.y + (seg.p2.y - seg.p1.y) * segmentProgress;
    drawGlowingLine(seg.p1, { x: currentX, y: currentY }, seg.color, seg.glow, seg.width);
  }

  // Se finalizou, renderiza os textos complementares "DEFHER" e "IMPRESSÃO 3D" com fade-in
  if (isFinished) {
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#00d2ff';
    ctx.shadowBlur = 8;
    ctx.font = 'italic bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('D E F H E R', bedCenter.x, bedCenter.y + 50);

    ctx.fillStyle = '#00d2ff';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('I M P R E S S Ã O   3 D', bedCenter.x, bedCenter.y + 63);
  }

  ctx.restore();
}

function drawGlowingLine(p1, p2, color, glow, width) {
  // Camada de sombra 3D (altura do filamento na mesa)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.lineWidth = width + 1.5;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.moveTo(p1.x + 1.5, p1.y + 2.5);
  ctx.lineTo(p2.x + 1.5, p2.y + 2.5);
  ctx.stroke();

  // Camada principal de filamento neon
  ctx.strokeStyle = color;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 10;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.stroke();
}

// Desenha o Pórtico CoreXY (Hastes de Carbono) e o Cabeçote Bambu Lab
function drawToolheadAndGantry(nozzleX, nozzleY, activeColor) {
  ctx.save();

  const gantryY = nozzleY - 46;

  // 1. Hastes de Fibra de Carbono do Eixo X (Característica exclusiva da X1 Carbon)
  ctx.fillStyle = '#1b202c';
  ctx.fillRect(chamber.x + 18, gantryY - 12, chamber.w - 36, 7);
  ctx.fillRect(chamber.x + 18, gantryY + 6, chamber.w - 36, 7);

  // Textura trançada de carbono nas hastes
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  for (let cx = chamber.x + 22; cx < chamber.x + chamber.w - 22; cx += 6) {
    ctx.beginPath();
    ctx.moveTo(cx, gantryY - 12);
    ctx.lineTo(cx + 3, gantryY - 5);
    ctx.stroke();
  }

  // 2. Tubo PTFE Curvo saindo do topo da câmara até o cabeçote
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(chamber.x + chamber.w / 2, chamber.y);
  ctx.bezierCurveTo(
    chamber.x + chamber.w / 2, gantryY - 75,
    nozzleX, gantryY - 75,
    nozzleX, gantryY - 26
  );
  ctx.stroke();

  // Filamento colorido visível dentro do tubo PTFE
  ctx.strokeStyle = activeColor;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 3. Corpo do Cabeçote (Toolhead Bambu Lab)
  const headW = 46;
  const headH = 54;
  const hx = nozzleX - headW / 2;
  const hy = gantryY - 24;

  // Sombra do cabeçote
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.roundRect(hx + 4, hy + 6, headW, headH, 8);
  ctx.fill();

  // Capa frontal cinza espacial magnético da Bambu
  const headGrad = ctx.createLinearGradient(hx, hy, hx + headW, hy + headH);
  headGrad.addColorStop(0, '#475569');
  headGrad.addColorStop(0.5, '#334155');
  headGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = headGrad;
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(hx, hy, headW, headH, 8);
  ctx.fill();
  ctx.stroke();

  // Recorte da Ventoinha Frontal
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(nozzleX, hy + 28, 14, 0, Math.PI * 2);
  ctx.fill();

  // Pás da ventoinha girando
  fanAngle += 0.35 * speedMultiplier;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  for (let b = 0; b < 5; b++) {
    const a = fanAngle + (b * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.moveTo(nozzleX, hy + 28);
    ctx.lineTo(nozzleX + Math.cos(a) * 12, hy + 28 + Math.sin(a) * 12);
    ctx.stroke();
  }

  // Logo LED da Bambu Lab no cabeçote
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#00ae42';
  ctx.shadowBlur = 6;
  ctx.fillRect(nozzleX - 4, hy + 6, 3, 7);
  ctx.fillRect(nozzleX + 1, hy + 8, 3, 5);
  ctx.shadowBlur = 0;

  // 4. Bico Hotend e Ponta Aquecida (Nozzle)
  ctx.fillStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(nozzleX - 6, hy + headH);
  ctx.lineTo(nozzleX + 6, hy + headH);
  ctx.lineTo(nozzleX + 2, nozzleY);
  ctx.lineTo(nozzleX - 2, nozzleY);
  ctx.closePath();
  ctx.fill();

  // Ponto de fusão incandescente na ponta do bico
  if (!isFinished) {
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = activeColor;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(nozzleX, nozzleY, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Partículas de brilho térmico durante a extrusão
function updateAndDrawParticles(nozzleX, nozzleY, color) {
  if (!isFinished && Math.random() < 0.45) {
    particles.push({
      x: nozzleX,
      y: nozzleY,
      vx: (Math.random() - 0.5) * 1.8,
      vy: -Math.random() * 1.5 - 0.3,
      life: 1.0,
      color: color
    });
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.04;

    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }

    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.life;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1.0;
  }
}


function atualizarPainel(slot, camada) {
  el('sim-camada').textContent = camada + '/12';
  el('sim-cor').textContent = NOMES_COR[slot] || '—';
}

function atualizarProgresso(pct) {
  el('sim-pct').textContent = pct + '%';
  el('sim-barra').style.width = pct + '%';
  const barra = el('sim-barra').parentNode;
  barra.setAttribute('aria-valuenow', pct);
}

function reiniciar() {
  currentSegmentIndex = 0;
  segmentProgress = 0;
  isFinished = false;
  particles = [];
  el('sim-estado').textContent = 'Imprimindo: logo DF3D';
}

function concluir() {
  isFinished = true;
  finalizouEm = performance.now();
  el('sim-estado').textContent = 'Impressão concluída';
  el('sim-cor').textContent = '—';
  atualizarProgresso(100);
}

function desenharQuadro(agora) {
  const dt = ultimoQuadro ? Math.min(agora - ultimoQuadro, 50) : 16.7;
  ultimoQuadro = agora;
  const k = dt / 16.7; // mantém a mesma velocidade em telas de 60, 120 ou 144 Hz

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(DESLOCAMENTO_X, 0);

  drawPrinterChassis();
  drawPrintedLogo();

  let nozzleX = chamber.x + chamber.w - 55;
  let nozzleY = chamber.y + 65;
  let activeColor = '#00ae42';

  if (!isFinished && currentSegmentIndex < segments.length) {
    const seg = segments[currentSegmentIndex];
    activeColor = seg.color;
    atualizarPainel(seg.slot, seg.layer);

    segmentProgress += (3.2 * speedMultiplier * k) / Math.max(seg.dist, 1);
    if (segmentProgress >= 1) {
      segmentProgress = 0;
      currentSegmentIndex++;
      if (currentSegmentIndex >= segments.length) concluir();
    }
    if (!isFinished) {
      const atual = segments[currentSegmentIndex];
      nozzleX = atual.p1.x + (atual.p2.x - atual.p1.x) * segmentProgress;
      nozzleY = atual.p1.y + (atual.p2.y - atual.p1.y) * segmentProgress;
      atualizarProgresso(Math.min(99, Math.floor(((currentSegmentIndex + segmentProgress) / segments.length) * 100)));
    }
  } else if (isFinished && !reduzirMovimento && agora - finalizouEm > PAUSA_FINAL_MS) {
    reiniciar();
  }

  const temperatura = isFinished ? 28 : 220 + Math.round(Math.sin(Date.now() / 400));
  el('sim-bico').textContent = temperatura + '°C';

  updateAndDrawParticles(nozzleX, nozzleY, activeColor);
  drawToolheadAndGantry(nozzleX, nozzleY, activeColor);
}

function loop(agora) {
  if (visivel && !document.hidden) desenharQuadro(agora);
  else ultimoQuadro = 0;
  requestAnimationFrame(loop);
}

document.querySelectorAll('.sim__velocidades button').forEach((botao) => {
  botao.addEventListener('click', () => {
    speedMultiplier = Number(botao.dataset.vel);
    document.querySelectorAll('.sim__velocidades button').forEach((b) => b.classList.toggle('ativo', b === botao));
  });
});
el('sim-refazer').addEventListener('click', reiniciar);

if ('IntersectionObserver' in window) {
  new IntersectionObserver((entradas) => { visivel = entradas[0].isIntersecting; }).observe(canvas);
}

if (reduzirMovimento) {
  // sem animação: mostra a peça já impressa
  currentSegmentIndex = segments.length;
  concluir();
  desenharQuadro(performance.now());
} else {
  requestAnimationFrame(loop);
}
})();
