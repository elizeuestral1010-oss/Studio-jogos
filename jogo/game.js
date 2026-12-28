(() => {
  const TILE = 36;
  const VIEW_W = 360;
  const VIEW_H = 420;
  const GRAVITY = 2100;
  const MOVE_SPEED = 250;
  const JUMP_SPEED = 880;
  const JUMP_SPEED_UP = 980;
  const UPGRADE_COST = 3;
  const COYOTE = 0.09;
  const JUMP_BUFFER = 0.12;

  const canvas = document.getElementById("tela");
  const ctx = canvas.getContext("2d");
  const hudFase = document.getElementById("fase");
  const hudCristaisFase = document.getElementById("cristais-fase");
  const hudTotal = document.getElementById("cristais-total");
  const avisoEl = document.getElementById("aviso");
  const upgradeBtn = document.getElementById("upgrade");
  const pausaBtn = document.getElementById("pausa");
  const pausaTela = document.getElementById("pausa-tela");
  const fimTela = document.getElementById("fim-tela");
  const fimTexto = document.getElementById("fim-texto");

  const keys = { left: false, right: false, jump: false };
  const touch = { left: false, right: false, jump: false };

  const FASES = [
    [
      "................................",
      "................................",
      "................................",
      "................................",
      "..................C.............",
      ".............#######............",
      "................................",
      ".........C.................C....",
      ".....#######.........#######....",
      "................................",
      "................................",
      "..P...........................D.",
      "#################...############",
      "#################...############",
    ],
    [
      "....................................",
      "....................................",
      "....................................",
      "....................................",
      ".........................C..........",
      "....................#######.........",
      "....................................",
      ".................C..................",
      "............#######.................",
      "....................................",
      ".........C.............S............",
      ".....#######.........#######........",
      "....................................",
      "....................................",
      "..P...............................D.",
      "############...#############...#####",
      "############...#############...#####",
    ],
  ];

  const imagens = {};
  let audioCtx = null;
  let faseIndex = 0;
  let mapa = [];
  let solidos = [];
  let cristais = [];
  let espinhos = [];
  let porta = { x: 0, y: 0 };
  let totalCristaisFase = 0;
  let cristaisFase = 0;
  let carteira = 0;
  let cristaisDaTentativa = 0;
  let upgradeComprado = false;
  let pausado = false;
  let venceu = false;
  let mensagemTrava = 0;
  let tutorial = 0;
  let cameraX = 0;
  let cameraY = 0;
  let tempo = 0;
  let ultimo = 0;
  let particulas = [];
  let brilhoColeta = 0;

  const jogador = {
    x: 0,
    y: 0,
    w: 22,
    h: 32,
    vx: 0,
    vy: 0,
    noChao: false,
    coyote: 0,
    buffer: 0,
    face: 1,
    anim: 0,
  };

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

  function somPulo() {
    beep(340, 0.08, "square", 0.04);
    beep(520, 0.1, "square", 0.03);
  }

  function somCristal() {
    beep(740, 0.07, "triangle", 0.05);
    beep(980, 0.12, "triangle", 0.04);
  }

  function somFase() {
    beep(523, 0.1, "square", 0.04);
    setTimeout(() => beep(659, 0.1, "square", 0.04), 90);
    setTimeout(() => beep(784, 0.16, "square", 0.045), 180);
  }

  function mostrarAviso(texto, segundos) {
    avisoEl.textContent = texto;
    mensagemTrava = segundos;
  }

  function atualizarHud() {
    hudFase.textContent = "Fase " + (faseIndex + 1);
    hudCristaisFase.textContent = "Cristais " + cristaisFase + "/" + totalCristaisFase;
    hudTotal.textContent = "Total " + carteira;
    const podeComprar = !upgradeComprado && carteira >= UPGRADE_COST && !venceu;
    upgradeBtn.hidden = !podeComprar;
  }

  function tileEm(col, row) {
    if (row < 0 || row >= mapa.length || col < 0 || col >= mapa[0].length) return "#";
    return mapa[row][col];
  }

  function carregarFase(indice, manterCarteira) {
    faseIndex = indice;
    mapa = FASES[indice].map((linha) => linha.split(""));
    solidos = [];
    cristais = [];
    espinhos = [];
    totalCristaisFase = 0;
    cristaisFase = 0;
    cristaisDaTentativa = 0;
    particulas = [];
    brilhoColeta = 0;
    if (!manterCarteira) carteira = 0;

    for (let row = 0; row < mapa.length; row++) {
      for (let col = 0; col < mapa[row].length; col++) {
        const cel = mapa[row][col];
        const x = col * TILE;
        const y = row * TILE;
        if (cel === "#") solidos.push({ x, y, w: TILE, h: TILE });
        if (cel === "C") {
          cristais.push({ x: x + 2, y: y + 4, w: 32, h: 30, vivo: true });
          totalCristaisFase += 1;
        }
        if (cel === "S") espinhos.push({ x: x + 4, y: y + 16, w: 28, h: 18 });
        if (cel === "D") porta = { x, y: y - TILE, w: TILE, h: TILE * 2 };
        if (cel === "P") {
          jogador.x = x + 6;
          jogador.y = y + TILE - jogador.h;
        }
      }
    }

    jogador.vx = 0;
    jogador.vy = 0;
    jogador.noChao = false;
    jogador.coyote = 0;
    jogador.buffer = 0;
    jogador.face = 1;
    cameraX = 0;
    cameraY = 0;
    atualizarHud();
  }

  function reiniciarFase(motivo) {
    carteira -= cristaisDaTentativa;
    if (carteira < 0) carteira = 0;
    carregarFase(faseIndex, true);
    if (motivo) mostrarAviso(motivo, 1.4);
  }

  function recomecarJogo() {
    venceu = false;
    pausado = false;
    upgradeComprado = false;
    tutorial = 0;
    fimTela.hidden = true;
    pausaTela.hidden = true;
    carregarFase(0, false);
    mostrarAviso("Ande com os botões ou as setas.", 3);
  }

  function sobrepoe(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function resolverEixo(dx, dy) {
    const pesAntes = jogador.y + jogador.h;
    jogador.x += dx;
    jogador.y += dy;
    if (dy <= 0) return;
    let bateuChao = false;
    for (const bloco of solidos) {
      const pes = jogador.y + jogador.h;
      const cruza =
        jogador.x + jogador.w > bloco.x + 2 &&
        jogador.x < bloco.x + bloco.w - 2 &&
        pes >= bloco.y &&
        pesAntes <= bloco.y + 8;
      if (!cruza) continue;
      jogador.y = bloco.y - jogador.h;
      bateuChao = true;
    }
    if (bateuChao) {
      jogador.vy = 0;
      jogador.noChao = true;
    }
  }

  function criarBrilho(x, y) {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10;
      particulas.push({
        x,
        y,
        vx: Math.cos(ang) * 70,
        vy: Math.sin(ang) * 70,
        vida: 0.35,
      });
    }
    brilhoColeta = 0.28;
  }

  function coletar() {
    for (const cristal of cristais) {
      if (!cristal.vivo) continue;
      if (!sobrepoe(jogador, cristal)) continue;
      cristal.vivo = false;
      cristaisFase += 1;
      carteira += 1;
      cristaisDaTentativa += 1;
      criarBrilho(cristal.x + 12, cristal.y + 12);
      somCristal();
      atualizarHud();
      if (faseIndex === 0 && tutorial < 4) {
        tutorial = 4;
        mostrarAviso("Toque em Pulo+ para melhorar o pulo.", 2.6);
      }
      if (cristaisFase === totalCristaisFase) {
        mostrarAviso("A porta abriu. Chegue à saída.", 2.2);
      }
    }
  }

  function checarPerigo() {
    const mundoH = mapa.length * TILE;
    if (jogador.y > mundoH + 8) {
      reiniciarFase("Caiu! A fase recomeçou.");
      return;
    }
    for (const espinho of espinhos) {
      if (sobrepoe(jogador, espinho)) {
        reiniciarFase("Perigo! A fase recomeçou.");
        return;
      }
    }
  }

  function checarPorta() {
    if (!sobrepoe(jogador, porta)) return;
    if (cristaisFase < totalCristaisFase) {
      mostrarAviso("Junte todos os cristais para abrir a saída.", 1.6);
      return;
    }
    somFase();
    if (faseIndex + 1 < FASES.length) {
      carregarFase(faseIndex + 1, true);
      mostrarAviso("Fase " + (faseIndex + 1) + ". Junte os cristais e vá à saída.", 2.4);
    } else {
      venceu = true;
      fimTexto.textContent = "Você venceu";
      fimTela.hidden = false;
      atualizarHud();
    }
  }

  function comprarUpgrade() {
    if (upgradeComprado || carteira < UPGRADE_COST || pausado || venceu) return;
    carteira -= UPGRADE_COST;
    upgradeComprado = true;
    atualizarHud();
    mostrarAviso("Pulo melhorado.", 1.8);
    beep(600, 0.12, "triangle", 0.045);
  }

  function passoTutorial(dt, andou, pulou) {
    if (faseIndex !== 0 || venceu) return;
    if (tutorial === 0 && andou) {
      tutorial = 1;
      mostrarAviso("Pule com Pular ou Espaço.", 2.8);
    } else if (tutorial === 1 && pulou) {
      tutorial = 2;
      mostrarAviso("Colete os cristais azuis.", 2.8);
    }
  }

  function atualizar(dt) {
    if (pausado || venceu) return;
    tempo += dt;
    if (mensagemTrava > 0) {
      mensagemTrava -= dt;
      if (mensagemTrava <= 0) avisoEl.textContent = "";
    }
    if (brilhoColeta > 0) brilhoColeta -= dt;

    const esquerda = keys.left || touch.left;
    const direita = keys.right || touch.right;
    const pediuPulo = keys.jump || touch.jump;
    jogador.vx = 0;
    if (esquerda) {
      jogador.vx = -MOVE_SPEED;
      jogador.face = -1;
    }
    if (direita) {
      jogador.vx = MOVE_SPEED;
      jogador.face = 1;
    }

    if (jogador.noChao) jogador.coyote = COYOTE;
    else jogador.coyote = Math.max(0, jogador.coyote - dt);

    if (pediuPulo) jogador.buffer = JUMP_BUFFER;
    else jogador.buffer = Math.max(0, jogador.buffer - dt);

    let pulou = false;
    if (jogador.buffer > 0 && jogador.coyote > 0) {
      jogador.vy = -(upgradeComprado ? JUMP_SPEED_UP : JUMP_SPEED);
      jogador.noChao = false;
      jogador.coyote = 0;
      jogador.buffer = 0;
      pulou = true;
      somPulo();
    }

    jogador.vy += GRAVITY * dt;
    if (jogador.vy > 980) jogador.vy = 980;

    jogador.noChao = false;
    resolverEixo(jogador.vx * dt, 0);
    resolverEixo(0, jogador.vy * dt);

    const mundoW = mapa[0].length * TILE;
    if (jogador.x < 0) jogador.x = 0;
    if (jogador.x + jogador.w > mundoW) jogador.x = mundoW - jogador.w;

    coletar();
    checarPerigo();
    if (!pausado && !venceu) checarPorta();

    jogador.anim += dt;
    passoTutorial(dt, esquerda || direita, pulou);

    for (const p of particulas) {
      p.vida -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    particulas = particulas.filter((p) => p.vida > 0);

    const mundoH = mapa.length * TILE;
    const alvoX = jogador.x + jogador.w / 2 - VIEW_W / 2;
    const alvoY = jogador.y + jogador.h / 2 - VIEW_H * 0.62;
    cameraX = Math.max(0, Math.min(alvoX, Math.max(0, mundoW - VIEW_W)));
    cameraY = Math.max(0, Math.min(alvoY, Math.max(0, mundoH - VIEW_H)));
  }

  function desenharTile(nome, x, y, w, h) {
    const img = imagens[nome];
    if (!img) return;
    ctx.drawImage(img, Math.round(x - cameraX), Math.round(y - cameraY), w, h);
  }

  function poseAtual() {
    if (!jogador.noChao && jogador.vy < 0) return "jump";
    if (!jogador.noChao) return "fall";
    if (Math.abs(jogador.vx) > 1) {
      return Math.floor(jogador.anim * 8) % 2 === 0 ? "walk1" : "walk2";
    }
    return Math.floor(tempo * 2) % 2 === 0 ? "idle" : "stand";
  }

  function desenhar() {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#4ec4f0";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const fundo = imagens.fundo;
    if (fundo) {
      for (let y = 0; y < VIEW_H; y += 48) {
        for (let x = -((cameraX * 0.3) % 48); x < VIEW_W; x += 48) {
          ctx.globalAlpha = 0.35;
          ctx.drawImage(fundo, x, y - ((cameraY * 0.2) % 48), 48, 48);
          ctx.globalAlpha = 1;
        }
      }
    }

    for (let row = 0; row < mapa.length; row++) {
      for (let col = 0; col < mapa[row].length; col++) {
        if (mapa[row][col] !== "#") continue;
        const acima = tileEm(col, row - 1) !== "#";
        const esquerda = tileEm(col - 1, row) !== "#";
        const direita = tileEm(col + 1, row) !== "#";
        let nome = "chao";
        if (acima && esquerda) nome = "topoEsq";
        else if (acima && direita) nome = "topoDir";
        else if (acima) nome = "topo";
        else if (esquerda) nome = "ladoEsq";
        else if (direita) nome = "ladoDir";
        desenharTile(nome, col * TILE, row * TILE, TILE, TILE);
      }
    }

    for (const cristal of cristais) {
      if (!cristal.vivo) continue;
      const bob = Math.sin(tempo * 4 + cristal.x) * 2;
      desenharTile("cristal", cristal.x - 6, cristal.y - 6 + bob, TILE, TILE);
    }

    for (const espinho of espinhos) {
      desenharTile("espinho", espinho.x - 4, espinho.y - 16, TILE, TILE);
    }

    const portaAberta = cristaisFase >= totalCristaisFase;
    ctx.globalAlpha = portaAberta ? 1 : 0.55;
    desenharTile("porta", porta.x, porta.y + TILE, TILE, TILE);
    ctx.globalAlpha = 1;
    if (portaAberta) {
      ctx.fillStyle = "rgba(255, 236, 140, 0.9)";
      ctx.fillRect(porta.x - cameraX + 14, porta.y - cameraY + 8, 8, 8);
    }

    const pose = imagens[poseAtual()];
    if (pose) {
      const altura = 52;
      const largura = Math.round((pose.width / pose.height) * altura);
      const dx = Math.round(jogador.x + jogador.w / 2 - largura / 2 - cameraX);
      const dy = Math.round(jogador.y + jogador.h - altura - cameraY);
      ctx.save();
      if (brilhoColeta > 0) {
        ctx.shadowColor = "#fff4a8";
        ctx.shadowBlur = 16;
      }
      if (jogador.face < 0) {
        ctx.translate(dx + largura, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(pose, 0, 0, largura, altura);
      } else {
        ctx.drawImage(pose, dx, dy, largura, altura);
      }
      ctx.restore();
    }

    for (const p of particulas) {
      ctx.fillStyle = p.vida > 0.18 ? "#fff6b0" : "#7ee7ff";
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
    const escala = Math.min(palco.clientWidth / VIEW_W, palco.clientHeight / VIEW_H);
    const largura = Math.floor(VIEW_W * escala);
    const altura = Math.floor(VIEW_H * escala);
    canvas.style.width = largura + "px";
    canvas.style.height = altura + "px";
    canvas.style.position = "absolute";
    canvas.style.left = Math.floor((palco.clientWidth - largura) / 2) + "px";
    canvas.style.top = Math.floor((palco.clientHeight - altura) / 2) + "px";
  }

  window.addEventListener("keydown", (ev) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "Spacebar"].includes(ev.key)) ev.preventDefault();
    acordarAudio();
    if (ev.key === "ArrowLeft") keys.left = true;
    if (ev.key === "ArrowRight") keys.right = true;
    if (ev.key === " " || ev.key === "ArrowUp") keys.jump = true;
    if (ev.key === "Escape" || ev.key === "p" || ev.key === "P") {
      if (!venceu) {
        pausado = !pausado;
        pausaTela.hidden = !pausado;
      }
    }
  });

  window.addEventListener("keyup", (ev) => {
    if (ev.key === "ArrowLeft") keys.left = false;
    if (ev.key === "ArrowRight") keys.right = false;
    if (ev.key === " " || ev.key === "ArrowUp") keys.jump = false;
  });

  ligarBotao("esq", "left");
  ligarBotao("dir", "right");
  ligarBotao("pular", "jump");

  upgradeBtn.addEventListener("click", () => {
    acordarAudio();
    comprarUpgrade();
  });
  pausaBtn.addEventListener("click", () => {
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
    fase: faseIndex + 1,
    cristaisFase,
    totalCristaisFase,
    carteira,
    upgradeComprado,
    pausado,
    venceu,
    x: jogador.x,
    y: jogador.y,
    noChao: jogador.noChao,
    vy: jogador.vy,
    aviso: avisoEl.textContent,
  });

  Promise.all([
    carregar("topoEsq", "assets/tiles/tile_0000.png"),
    carregar("topo", "assets/tiles/tile_0001.png"),
    carregar("topoDir", "assets/tiles/tile_0002.png"),
    carregar("ladoEsq", "assets/tiles/tile_0020.png"),
    carregar("chao", "assets/tiles/tile_0021.png"),
    carregar("ladoDir", "assets/tiles/tile_0022.png"),
    carregar("cristal", "assets/tiles/tile_0067.png"),
    carregar("espinho", "assets/tiles/tile_0068.png"),
    carregar("porta", "assets/tiles/tile_0130.png"),
    carregar("fundo", "assets/tiles/fundo.png"),
    carregar("idle", "assets/personagem/idle.png"),
    carregar("stand", "assets/personagem/stand.png"),
    carregar("walk1", "assets/personagem/walk1.png"),
    carregar("walk2", "assets/personagem/walk2.png"),
    carregar("jump", "assets/personagem/jump.png"),
    carregar("fall", "assets/personagem/fall.png"),
  ])
    .then(() => {
      for (const fase of FASES) {
        const largura = fase[0].length;
        if (fase.some((linha) => linha.length !== largura)) {
          throw new Error("Fase com largura irregular");
        }
      }
      ajustarCanvas();
      recomecarJogo();
      requestAnimationFrame(loop);
    })
    .catch((erro) => {
      avisoEl.textContent = String(erro.message || erro);
    });
})();
