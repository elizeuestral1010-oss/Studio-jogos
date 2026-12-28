(() => {
  const TILE = 32;
  let VIEW_W = 360;
  let VIEW_H = 420;
  const SPEED = 132;
  const NEED = 5;

  const canvas = document.getElementById("tela");
  const ctx = canvas.getContext("2d");
  const hudFase = document.getElementById("fase");
  const hudCristais = document.getElementById("cristais-fase");
  const hudTotal = document.getElementById("cristais-total");
  const avisoEl = document.getElementById("aviso");
  const pausaTela = document.getElementById("pausa-tela");
  const fimTela = document.getElementById("fim-tela");

  const keys = { up: false, down: false, left: false, right: false };
  const touch = { up: false, down: false, left: false, right: false };

  const MAPA = [
    "################################",
    "#P....C......#.................#",
    "#............#....C............#",
    "#...####.....#.................#",
    "#...#........#......O..........#",
    "#...#........#####....####.....#",
    "#...#............#....#........#",
    "#...####.........#....#...C....#",
    "#................#....#........#",
    "#..O.............#....#####....#",
    "#................#.............#",
    "#######.##################.....#",
    "#..............................#",
    "#....C..........C..............#",
    "#..............................#",
    "#..........O...................#",
    "#......................C.......#",
    "#..............................#",
    "#...C........................D.#",
    "################################",
  ];

  const imagens = {};
  let audioCtx = null;
  let paredes = [];
  let buracos = [];
  let cristais = [];
  let porta = { x: 0, y: 0, w: TILE, h: TILE };
  let spawn = { x: 0, y: 0 };
  let coletados = 0;
  let totalFarmado = 0;
  let pausado = false;
  let venceu = false;
  let mensagemTrava = 0;
  let tutorial = 0;
  let cameraX = 0;
  let cameraY = 0;
  let tempo = 0;
  let ultimo = 0;
  let particulas = [];
  let face = 1;
  let andando = false;

  const jogador = { x: 0, y: 0, w: 20, h: 20 };

  function carregar(nome, src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        imagens[nome] = img;
        resolve();
      };
      img.onerror = () => reject(new Error("Falha ao carregar " + src));
      img.src = src;
    });
  }

  function beep(freq, dur, tipo, ganho) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = tipo;
    osc.frequency.value = freq;
    gain.gain.value = ganho;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const agora = audioCtx.currentTime;
    gain.gain.setValueAtTime(ganho, agora);
    gain.gain.exponentialRampToValueAtTime(0.001, agora + dur);
    osc.start(agora);
    osc.stop(agora + dur);
  }

  function acordarAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }

  function mostrarAviso(texto, segundos) {
    avisoEl.textContent = texto;
    mensagemTrava = segundos;
  }

  function saidaAberta() {
    return coletados >= NEED;
  }

  function atualizarHud() {
    hudFase.textContent = "Mapa";
    hudCristais.textContent = "Cristais " + coletados + "/" + NEED;
    hudTotal.textContent = "Total " + totalFarmado;
  }

  function montarMapa() {
    paredes = [];
    buracos = [];
    cristais = [];
    coletados = 0;
    for (let row = 0; row < MAPA.length; row++) {
      if (MAPA[row].length !== MAPA[0].length) throw new Error("Mapa irregular");
      for (let col = 0; col < MAPA[row].length; col++) {
        const cel = MAPA[row][col];
        const x = col * TILE;
        const y = row * TILE;
        if (cel === "#") paredes.push({ x, y, w: TILE, h: TILE });
        if (cel === "O") buracos.push({ x: x + 4, y: y + 4, w: TILE - 8, h: TILE - 8 });
        if (cel === "C") cristais.push({ x: x + 4, y: y + 4, w: 24, h: 24, vivo: true, col, row });
        if (cel === "D") porta = { x, y, w: TILE, h: TILE };
        if (cel === "P") {
          spawn = { x: x + 6, y: y + 6 };
        }
      }
    }
    jogador.x = spawn.x;
    jogador.y = spawn.y;
    face = 1;
    cameraX = 0;
    cameraY = 0;
    particulas = [];
    atualizarHud();
  }

  function recomecarJogo() {
    venceu = false;
    pausado = false;
    tutorial = 0;
    totalFarmado = 0;
    fimTela.hidden = true;
    pausaTela.hidden = true;
    montarMapa();
    mostrarAviso("Ande com os botões, setas ou WASD.", 3);
  }

  function voltarAoInicio() {
    jogador.x = spawn.x;
    jogador.y = spawn.y;
    mostrarAviso("Caiu! Voltou ao início. O total farmado continua.", 2.2);
    beep(180, 0.16, "square", 0.04);
  }

  function sobrepoe(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function bloqueado(nx, ny) {
    const caixa = { x: nx, y: ny, w: jogador.w, h: jogador.h };
    return paredes.some((parede) => sobrepoe(caixa, parede));
  }

  function criarBrilho(x, y) {
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 * i) / 8;
      particulas.push({
        x,
        y,
        vx: Math.cos(ang) * 60,
        vy: Math.sin(ang) * 60,
        vida: 0.32,
      });
    }
  }

  function coletar() {
    for (const cristal of cristais) {
      if (!cristal.vivo || !sobrepoe(jogador, cristal)) continue;
      cristal.vivo = false;
      coletados += 1;
      totalFarmado += 1;
      criarBrilho(cristal.x + 12, cristal.y + 12);
      beep(760, 0.08, "triangle", 0.05);
      beep(980, 0.12, "triangle", 0.035);
      atualizarHud();
      if (tutorial < 2) {
        tutorial = 2;
        mostrarAviso("Junte " + NEED + " cristais para abrir a saída.", 2.4);
      }
      if (saidaAberta()) mostrarAviso("A saída abriu. Vá até a porta.", 2.2);
    }
  }

  function checarBuraco() {
    if (buracos.some((buraco) => sobrepoe(jogador, buraco))) voltarAoInicio();
  }

  function checarPorta() {
    if (!sobrepoe(jogador, porta)) return;
    if (!saidaAberta()) {
      mostrarAviso("A saída abre com " + NEED + " cristais.", 1.6);
      return;
    }
    venceu = true;
    fimTela.hidden = false;
    beep(523, 0.1, "square", 0.04);
    setTimeout(() => beep(659, 0.1, "square", 0.04), 90);
    setTimeout(() => beep(784, 0.16, "square", 0.045), 180);
  }

  function eixo() {
    let x = 0;
    let y = 0;
    if (keys.left || touch.left) x -= 1;
    if (keys.right || touch.right) x += 1;
    if (keys.up || touch.up) y -= 1;
    if (keys.down || touch.down) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  function atualizar(dt) {
    if (pausado || venceu) return;
    tempo += dt;
    if (mensagemTrava > 0) {
      mensagemTrava -= dt;
      if (mensagemTrava <= 0) avisoEl.textContent = "";
    }

    const dir = eixo();
    andando = dir.x !== 0 || dir.y !== 0;
    if (dir.x < 0) face = -1;
    if (dir.x > 0) face = 1;

    const nx = jogador.x + dir.x * SPEED * dt;
    const ny = jogador.y + dir.y * SPEED * dt;
    if (!bloqueado(nx, jogador.y)) jogador.x = nx;
    if (!bloqueado(jogador.x, ny)) jogador.y = ny;

    if (andando && tutorial === 0) {
      tutorial = 1;
      mostrarAviso("Colete os cristais azuis espalhados.", 2.4);
    }

    coletar();
    checarBuraco();
    if (!venceu) checarPorta();

    for (const p of particulas) {
      p.vida -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particulas = particulas.filter((p) => p.vida > 0);

    const mundoW = MAPA[0].length * TILE;
    const mundoH = MAPA.length * TILE;
    cameraX = Math.max(0, Math.min(jogador.x + jogador.w / 2 - VIEW_W / 2, mundoW - VIEW_W));
    cameraY = Math.max(0, Math.min(jogador.y + jogador.h / 2 - VIEW_H / 2, mundoH - VIEW_H));
  }

  function desenharTile(nome, x, y) {
    const img = imagens[nome];
    if (!img) return;
    ctx.drawImage(img, Math.round(x - cameraX), Math.round(y - cameraY), TILE, TILE);
  }

  function desenhar() {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#2a1814";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const col0 = Math.max(0, Math.floor(cameraX / TILE) - 1);
    const row0 = Math.max(0, Math.floor(cameraY / TILE) - 1);
    const col1 = Math.min(MAPA[0].length - 1, Math.ceil((cameraX + VIEW_W) / TILE) + 1);
    const row1 = Math.min(MAPA.length - 1, Math.ceil((cameraY + VIEW_H) / TILE) + 1);

    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) {
        const cel = MAPA[row][col];
        const x = col * TILE;
        const y = row * TILE;
        if (cel === "#") desenharTile("parede", x, y);
        else desenharTile((col + row) % 2 === 0 ? "chao" : "chao2", x, y);
        if (cel === "O") desenharTile("buraco", x, y);
        if (cel === "D") desenharTile(saidaAberta() ? "portaAberta" : "porta", x, y);
      }
    }

    for (const cristal of cristais) {
      if (!cristal.vivo) continue;
      const bob = Math.sin(tempo * 4 + cristal.col) * 2;
      const img = imagens.cristal;
      if (img) {
        ctx.drawImage(
          img,
          Math.round(cristal.x - 4 - cameraX),
          Math.round(cristal.y - 4 + bob - cameraY),
          TILE,
          TILE,
        );
      }
    }

    const heroi = imagens.heroi;
    if (heroi) {
      const bob = andando ? Math.sin(tempo * 12) * 1.5 : 0;
      const dx = Math.round(jogador.x - 6 - cameraX);
      const dy = Math.round(jogador.y - 8 + bob - cameraY);
      ctx.save();
      if (face < 0) {
        ctx.translate(dx + TILE, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(heroi, 0, 0, TILE, TILE);
      } else {
        ctx.drawImage(heroi, dx, dy, TILE, TILE);
      }
      ctx.restore();
    }

    for (const p of particulas) {
      ctx.fillStyle = p.vida > 0.16 ? "#fff6b0" : "#7ee7ff";
      ctx.fillRect(Math.round(p.x - cameraX), Math.round(p.y - cameraY), 3, 3);
    }
  }

  function loop(agora) {
    const dt = Math.min(0.033, (agora - ultimo) / 1000 || 0.016);
    ultimo = agora;
    atualizar(dt);
    desenhar();
    requestAnimationFrame(loop);
  }

  function ligarBotao(id, campo) {
    const botao = document.getElementById(id);
    const ligar = (ev) => {
      ev.preventDefault();
      acordarAudio();
      touch[campo] = true;
    };
    const desligar = (ev) => {
      ev.preventDefault();
      touch[campo] = false;
    };
    botao.addEventListener("pointerdown", ligar);
    botao.addEventListener("pointerup", desligar);
    botao.addEventListener("pointercancel", desligar);
    botao.addEventListener("pointerleave", desligar);
  }

  function ajustarCanvas() {
    const palco = document.getElementById("palco");
    const mundoW = MAPA[0].length * TILE;
    const mundoH = MAPA.length * TILE;
    const escala = palco.clientWidth >= 700 ? 2 : 1;
    VIEW_W = Math.max(240, Math.min(mundoW - TILE * 2, Math.floor(palco.clientWidth / escala)));
    VIEW_H = Math.max(240, Math.min(mundoH - TILE * 2, Math.floor(palco.clientHeight / escala)));
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const largura = VIEW_W * escala;
    const altura = VIEW_H * escala;
    canvas.style.width = largura + "px";
    canvas.style.height = altura + "px";
    canvas.style.position = "absolute";
    canvas.style.left = Math.floor((palco.clientWidth - largura) / 2) + "px";
    canvas.style.top = Math.floor((palco.clientHeight - altura) / 2) + "px";
  }

  function tecla(ev, ligada) {
    const mapa = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      W: "up",
      s: "down",
      S: "down",
      a: "left",
      A: "left",
      d: "right",
      D: "right",
    };
    const campo = mapa[ev.key];
    if (!campo) return false;
    ev.preventDefault();
    keys[campo] = ligada;
    return true;
  }

  window.addEventListener("keydown", (ev) => {
    acordarAudio();
    tecla(ev, true);
    if (ev.key === "Escape" || ev.key === "p" || ev.key === "P") {
      if (!venceu) {
        pausado = !pausado;
        pausaTela.hidden = !pausado;
      }
    }
  });
  window.addEventListener("keyup", (ev) => tecla(ev, false));

  ligarBotao("cima", "up");
  ligarBotao("baixo", "down");
  ligarBotao("esq", "left");
  ligarBotao("dir", "right");

  document.getElementById("pausa").addEventListener("click", () => {
    if (venceu) return;
    pausado = true;
    pausaTela.hidden = false;
  });
  document.getElementById("continuar").addEventListener("click", () => {
    pausado = false;
    pausaTela.hidden = true;
  });
  document.getElementById("recomecar").addEventListener("click", recomecarJogo);
  document.getElementById("recomecar-fim").addEventListener("click", recomecarJogo);
  window.addEventListener("resize", ajustarCanvas);

  window.jogoEstado = () => ({
    x: jogador.x,
    y: jogador.y,
    cameraX,
    cameraY,
    coletados,
    totalFarmado,
    preciso: NEED,
    saidaAberta: saidaAberta(),
    pausado,
    venceu,
    aviso: avisoEl.textContent,
    mapaLargura: MAPA[0].length * TILE,
    mapaAltura: MAPA.length * TILE,
    vistaLargura: VIEW_W,
    vistaAltura: VIEW_H,
  });

  Promise.all([
    carregar("parede", "assets/tiles/tile_0040.png"),
    carregar("chao", "assets/tiles/tile_0048.png"),
    carregar("chao2", "assets/tiles/tile_0049.png"),
    carregar("buraco", "assets/tiles/tile_0009.png"),
    carregar("porta", "assets/tiles/tile_0045.png"),
    carregar("portaAberta", "assets/tiles/tile_0046.png"),
    carregar("cristal", "assets/tiles/tile_0032.png"),
    carregar("heroi", "assets/tiles/tile_0085.png"),
  ])
    .then(() => {
      ajustarCanvas();
      recomecarJogo();
      requestAnimationFrame(loop);
    })
    .catch((erro) => {
      avisoEl.textContent = String(erro.message || erro);
    });
})();
