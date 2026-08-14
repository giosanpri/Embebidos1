/**
 * SIMULADORES INTERACTIVOS DE ARQUITECTURAS Y SISTEMAS EMBEBIDOS
 * Motores de animación en Canvas 2D y Web Audio sintetizado
 */

// -------------------------------------------------------------
// 1. BACKGROUND CIRCUIT / PARTICLE CANVAS
// -------------------------------------------------------------
class BackgroundNetwork {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.nodes = [];
    this.nodeCount = 45;
    this.resize();
    this.initNodes();
    window.addEventListener('resize', () => this.resize());
    this.animate();
  }

  resize() {
    this.width = this.canvas.width = window.innerWidth;
    this.height = this.canvas.height = window.innerHeight;
  }

  initNodes() {
    this.nodes = [];
    for (let i = 0; i < this.nodeCount; i++) {
      this.nodes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        radius: Math.random() * 2 + 1,
        color: Math.random() > 0.5 ? 'rgba(0, 240, 255, 0.4)' : 'rgba(16, 185, 129, 0.4)'
      });
    }
  }

  animate() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Update & draw nodes
    for (let i = 0; i < this.nodes.length; i++) {
      let n = this.nodes[i];
      n.x += n.vx;
      n.y += n.vy;

      if (n.x < 0 || n.x > this.width) n.vx *= -1;
      if (n.y < 0 || n.y > this.height) n.vy *= -1;

      this.ctx.beginPath();
      this.ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      this.ctx.fillStyle = n.color;
      this.ctx.fill();

      // Connect nearby nodes
      for (let j = i + 1; j < this.nodes.length; j++) {
        let n2 = this.nodes[j];
        let dx = n.x - n2.x;
        let dy = n.y - n2.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 140) {
          this.ctx.beginPath();
          this.ctx.moveTo(n.x, n.y);
          this.ctx.lineTo(n2.x, n2.y);
          let alpha = (1 - dist / 140) * 0.15;
          this.ctx.strokeStyle = `rgba(0, 240, 255, ${alpha})`;
          this.ctx.lineWidth = 1;
          this.ctx.stroke();
        }
      }
    }

    requestAnimationFrame(() => this.animate());
  }
}

// -------------------------------------------------------------
// 2. SIMULADOR VON NEUMANN VS HARVARD
// -------------------------------------------------------------
class ArchitectureSimulator {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.mode = 'von_neumann'; // 'von_neumann' or 'harvard'
    this.running = true;
    this.speed = 1.0;
    this.step = 0; // Cycle counter
    this.phase = 0; // 0: Fetch Instruction, 1: Decode/Execute, 2: Fetch Data, 3: Writeback
    this.packets = [];
    this.logElement = document.getElementById('arch-log-text');
    this.statusElement = document.getElementById('arch-status-text');

    this.instructions = [
      { op: 'LOAD', addr: '0x10', val: '42', desc: 'Carga valor de memoria de datos' },
      { op: 'ADD', addr: '0x14', val: '18', desc: 'Suma registro con memoria' },
      { op: 'STORE', addr: '0x18', val: '60', desc: 'Guarda resultado en memoria' },
      { op: 'SUB', addr: '0x20', val: '05', desc: 'Resta valor en ALU' }
    ];
    this.instrIndex = 0;
    this.lastTimestamp = 0;
    this.packetProgress = 0;

    this.initControls();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    requestAnimationFrame((t) => this.loop(t));
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio || 800;
    this.canvas.height = rect.height * window.devicePixelRatio || 420;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    this.width = rect.width;
    this.height = rect.height;
  }

  initControls() {
    const btnVN = document.getElementById('btn-arch-vn');
    const btnHV = document.getElementById('btn-arch-hv');
    const btnPlay = document.getElementById('btn-arch-play');
    const btnStep = document.getElementById('btn-arch-step');
    const btnReset = document.getElementById('btn-arch-reset');
    const speedSlider = document.getElementById('arch-speed-slider');

    if (btnVN) {
      btnVN.addEventListener('click', () => {
        this.mode = 'von_neumann';
        btnVN.classList.add('active');
        btnHV.classList.remove('active');
        this.reset();
        AudioEngine.playBeep(440, 0.08);
      });
    }
    if (btnHV) {
      btnHV.addEventListener('click', () => {
        this.mode = 'harvard';
        btnHV.classList.add('active');
        btnVN.classList.remove('active');
        this.reset();
        AudioEngine.playBeep(660, 0.08);
      });
    }
    if (btnPlay) {
      btnPlay.addEventListener('click', () => {
        this.running = !this.running;
        btnPlay.innerHTML = this.running ? '⏸️ Pausar' : '▶️ Reanudar';
        AudioEngine.playClick();
      });
    }
    if (btnStep) {
      btnStep.addEventListener('click', () => {
        this.advanceStep();
        AudioEngine.playClick();
      });
    }
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        this.reset();
        AudioEngine.playClick();
      });
    }
    if (speedSlider) {
      speedSlider.addEventListener('input', (e) => {
        this.speed = parseFloat(e.target.value);
      });
    }
  }

  reset() {
    this.step = 0;
    this.phase = 0;
    this.packets = [];
    this.packetProgress = 0;
    this.instrIndex = 0;
    this.updateStatus();
  }

  advanceStep() {
    const curInstr = this.instructions[this.instrIndex];
    if (this.mode === 'von_neumann') {
      // Von Neumann: Sequential bus access
      if (this.phase === 0) {
        this.spawnPacket('cpu', 'ram', `FETCH [PC=${this.instrIndex * 4}]`, '#00f0ff');
        this.phase = 1;
      } else if (this.phase === 1) {
        this.spawnPacket('ram', 'cpu', `INSTR: ${curInstr.op} ${curInstr.addr}`, '#38bdf8');
        this.phase = 2;
      } else if (this.phase === 2) {
        // Bottleneck phase: Data access over same bus!
        this.spawnPacket('cpu', 'ram', `READ_DATA [${curInstr.addr}]`, '#f59e0b');
        this.phase = 3;
      } else {
        this.spawnPacket('ram', 'cpu', `DATA: ${curInstr.val}`, '#10b981');
        this.phase = 0;
        this.instrIndex = (this.instrIndex + 1) % this.instructions.length;
        this.step++;
      }
    } else {
      // Harvard: Simultaneous Instruction + Data fetch!
      if (this.phase === 0) {
        // Dual packet simultaneous!
        this.spawnPacket('cpu', 'rom', `FETCH_INST [PC=${this.instrIndex * 4}]`, '#00f0ff');
        this.spawnPacket('cpu', 'sram', `DATA_REQ [${curInstr.addr}]`, '#10b981');
        this.phase = 1;
      } else {
        this.spawnPacket('rom', 'cpu', `INSTR: ${curInstr.op}`, '#38bdf8');
        this.spawnPacket('sram', 'cpu', `OPERAND: ${curInstr.val}`, '#10b981');
        this.phase = 0;
        this.instrIndex = (this.instrIndex + 1) % this.instructions.length;
        this.step++;
      }
    }
    this.updateStatus();
  }

  spawnPacket(from, to, text, color) {
    this.packets.push({
      from,
      to,
      text,
      color,
      t: 0
    });
  }

  updateStatus() {
    const curInstr = this.instructions[this.instrIndex];
    if (this.mode === 'von_neumann') {
      const msgs = [
        `Ciclo ${this.step + 1}.1: Obteniendo instrucción (${curInstr.op}) desde Memoria compartida...`,
        `Ciclo ${this.step + 1}.2: Decodificando ${curInstr.op}. El bus queda ocupado.`,
        `Ciclo ${this.step + 1}.3: [CUELLO DE BOTELLA] Solicitando dato ${curInstr.addr} por el mismo bus.`,
        `Ciclo ${this.step + 1}.4: Dato ${curInstr.val} recibido en ALU. Completando ciclo.`
      ];
      if (this.statusElement) this.statusElement.innerText = msgs[this.phase];
      if (this.logElement) {
        this.logElement.innerHTML = `Modo: <strong style="color:var(--accent-cyan)">Von Neumann</strong> | Bus: <strong>Único Compartido</strong> | Estado: <span style="color:${this.phase >= 2 ? '#f59e0b' : '#38bdf8'}">${msgs[this.phase]}</span>`;
      }
    } else {
      const msgs = [
        `Ciclo ${this.step + 1}.1: [PARALELO] Solicitud simultánea de Instrucción a ROM y Dato a SRAM.`,
        `Ciclo ${this.step + 1}.2: [SIN ESPERAS] Instrucción ${curInstr.op} y Dato ${curInstr.val} recibidos en 1 solo ciclo.`
      ];
      if (this.statusElement) this.statusElement.innerText = msgs[this.phase];
      if (this.logElement) {
        this.logElement.innerHTML = `Modo: <strong style="color:var(--accent-emerald)">Harvard</strong> | Buses: <strong>Buses Independientes</strong> | Ventaja: <span style="color:#10b981">Mayor rendimiento y velocidad de procesamiento</span>`;
      }
    }
  }

  loop(timestamp) {
    const dt = (timestamp - this.lastTimestamp) / 1000 || 0;
    this.lastTimestamp = timestamp;

    if (this.running) {
      this.packetProgress += dt * 0.9 * this.speed;
      if (this.packetProgress >= 1.0) {
        this.packetProgress = 0;
        this.packets = [];
        this.advanceStep();
      }
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Positions
    const cpuX = this.width * 0.18;
    const cpuY = this.height * 0.5;
    const cpuW = 160;
    const cpuH = 220;

    // Draw CPU Block
    this.drawBox(cpuX, cpuY, cpuW, cpuH, 'CPU Central', '#38bdf8', [
      'Unidad de Control (CU)',
      'ALU (Aritmético-Lógica)',
      `PC: 0x${(this.instrIndex * 4).toString(16).padStart(2, '0').toUpperCase()}`,
      `IR: ${this.instructions[this.instrIndex].op}`,
      `ACC: 0x${(this.step * 7 + 10).toString(16).padStart(2, '0')}`
    ]);

    if (this.mode === 'von_neumann') {
      // Single Unified RAM
      const ramX = this.width * 0.78;
      const ramY = this.height * 0.5;
      const ramW = 180;
      const ramH = 240;

      this.drawBox(ramX, ramY, ramW, ramH, 'Memoria Principal (RAM)', '#00f0ff', [
        '--- Espacio Código ---',
        '0x00: LOAD 0x10',
        '0x04: ADD 0x14',
        '--- Espacio Datos ---',
        '0x10: [0x2A] (42)',
        '0x14: [0x12] (18)'
      ]);

      // Shared System Bus (Address, Data, Control)
      this.drawBus(cpuX + cpuW / 2, cpuY - 40, ramX - ramW / 2, ramY - 40, 'Bus de Direcciones', '#38bdf8');
      this.drawBus(cpuX + cpuW / 2, cpuY + 10, ramX - ramW / 2, ramY + 10, 'Bus de Datos (Compartido)', this.phase >= 2 ? '#f59e0b' : '#00f0ff');
      this.drawBus(cpuX + cpuW / 2, cpuY + 60, ramX - ramW / 2, ramY + 60, 'Bus de Control', '#a855f7');

      // Bottleneck Warning Pill
      if (this.phase === 2 || this.phase === 3) {
        this.drawWarningPill((cpuX + ramX) / 2, cpuY + 10, '⚠️ Cuello de Botella Von Neumann');
      }

      // Draw active packets
      this.packets.forEach((p) => {
        const startX = p.from === 'cpu' ? cpuX + cpuW / 2 : ramX - ramW / 2;
        const endX = p.to === 'cpu' ? cpuX + cpuW / 2 : ramX - ramW / 2;
        const curX = startX + (endX - startX) * this.packetProgress;
        const curY = p.text.includes('DATA') || p.text.includes('0x') ? cpuY + 10 : cpuY - 40;
        this.drawPacket(curX, curY, p.text, p.color);
      });
    } else {
      // Harvard Mode: Two separate memories
      const romX = this.width * 0.78;
      const romY = this.height * 0.28;
      const ramX = this.width * 0.78;
      const ramY = this.height * 0.72;
      const memW = 180;
      const memH = 120;

      // Instruction Memory (Flash/ROM)
      this.drawBox(romX, romY, memW, memH, 'Memoria de Instrucciones (Flash)', '#00f0ff', [
        '0x00: LOAD 0x10',
        '0x04: ADD 0x14',
        '0x08: STORE 0x18'
      ]);

      // Data Memory (SRAM)
      this.drawBox(ramX, ramY, memW, memH, 'Memoria de Datos (SRAM)', '#10b981', [
        '0x10: [0x2A] (42)',
        '0x14: [0x12] (18)',
        '0x18: [0x3C] (60)'
      ]);

      // Independent Instruction Bus
      this.drawBus(cpuX + cpuW / 2, cpuY - 50, romX - memW / 2, romY, 'Bus de Instrucción (Dedicado)', '#00f0ff');
      // Independent Data Bus
      this.drawBus(cpuX + cpuW / 2, cpuY + 50, ramX - memW / 2, ramY, 'Bus de Datos (Dedicado)', '#10b981');

      // Success tag
      this.drawSuccessPill((cpuX + romX) / 2, cpuY, '⚡ Acceso Simultáneo en Paralelo');

      // Draw active packets
      this.packets.forEach((p) => {
        const isRom = p.to === 'rom' || p.from === 'rom';
        const targetY = isRom ? romY : ramY;
        const startX = p.from === 'cpu' ? cpuX + cpuW / 2 : (isRom ? romX - memW / 2 : ramX - memW / 2);
        const endX = p.to === 'cpu' ? cpuX + cpuW / 2 : (isRom ? romX - memW / 2 : ramX - memW / 2);
        const curX = startX + (endX - startX) * this.packetProgress;
        this.drawPacket(curX, targetY, p.text, p.color);
      });
    }
  }

  drawBox(cx, cy, w, h, title, borderColor, lines = []) {
    const x = cx - w / 2;
    const y = cy - h / 2;
    this.ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    this.ctx.strokeStyle = borderColor;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, w, h, 8);
    this.ctx.fill();
    this.ctx.stroke();

    // Title banner
    this.ctx.fillStyle = borderColor;
    this.ctx.font = 'bold 12px "Space Grotesk", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(title, cx, y + 20);

    // Separator line
    this.ctx.beginPath();
    this.ctx.moveTo(x + 10, y + 28);
    this.ctx.lineTo(x + w - 10, y + 28);
    this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    this.ctx.stroke();

    // Internal text
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.font = '11px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'left';
    lines.forEach((line, i) => {
      if (line.startsWith('---')) {
        this.ctx.fillStyle = '#38bdf8';
        this.ctx.fillText(line, x + 12, y + 46 + i * 18);
        this.ctx.fillStyle = '#94a3b8';
      } else {
        this.ctx.fillText(line, x + 12, y + 46 + i * 18);
      }
    });
  }

  drawBus(x1, y1, x2, y2, label, color) {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 3;
    this.ctx.setLineDash([6, 4]);
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
    this.ctx.setLineDash([]);

    // Bus Label
    this.ctx.fillStyle = color;
    this.ctx.font = '10px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 8);
  }

  drawPacket(x, y, text, color) {
    this.ctx.fillStyle = color;
    this.ctx.shadowColor = color;
    this.ctx.shadowBlur = 10;
    this.ctx.beginPath();
    this.ctx.roundRect(x - 45, y - 12, 90, 24, 6);
    this.ctx.fill();
    this.ctx.shadowBlur = 0;

    this.ctx.fillStyle = '#080c16';
    this.ctx.font = 'bold 9px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(text, x, y + 3);
  }

  drawWarningPill(x, y, text) {
    this.ctx.fillStyle = 'rgba(245, 158, 11, 0.9)';
    this.ctx.beginPath();
    this.ctx.roundRect(x - 95, y + 25, 190, 22, 11);
    this.ctx.fill();

    this.ctx.fillStyle = '#000000';
    this.ctx.font = 'bold 10px "Inter", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(text, x, y + 39);
  }

  drawSuccessPill(x, y, text) {
    this.ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
    this.ctx.beginPath();
    this.ctx.roundRect(x - 105, y - 11, 210, 22, 11);
    this.ctx.fill();

    this.ctx.fillStyle = '#000000';
    this.ctx.font = 'bold 10px "Inter", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(text, x, y + 4);
  }
}

// -------------------------------------------------------------
// 3. ARDUINO SANDBOX & OSCILLOSCOPE SIMULATOR
// -------------------------------------------------------------
class ArduinoSandbox {
  constructor() {
    this.oscCanvas = document.getElementById('arduino-osc-canvas');
    if (!this.oscCanvas) return;
    this.ctx = this.oscCanvas.getContext('2d');

    // Controls
    this.potSlider = document.getElementById('ard-pot-slider');
    this.pwmSlider = document.getElementById('ard-pwm-slider');
    this.btnInt = document.getElementById('ard-btn-int');
    this.led = document.getElementById('ard-virtual-led');
    this.terminal = document.getElementById('ard-serial-terminal');

    // State
    this.potValue = 512; // 0 - 1023
    this.pwmValue = 128; // 0 - 255
    this.interruptCount = 0;
    this.timeOffset = 0;
    this.serialTimer = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.initEvents();
    this.loop();
  }

  resize() {
    const rect = this.oscCanvas.getBoundingClientRect();
    this.oscCanvas.width = rect.width * window.devicePixelRatio || 400;
    this.oscCanvas.height = rect.height * window.devicePixelRatio || 160;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    this.width = rect.width;
    this.height = rect.height;
  }

  initEvents() {
    if (this.potSlider) {
      this.potSlider.addEventListener('input', (e) => {
        this.potValue = parseInt(e.target.value);
        const volt = (this.potValue * (5.0 / 1023.0)).toFixed(2);
        const valDisp = document.getElementById('ard-pot-val');
        if (valDisp) valDisp.innerText = `${this.potValue} (${volt}V)`;
      });
    }

    if (this.pwmSlider) {
      this.pwmSlider.addEventListener('input', (e) => {
        this.pwmValue = parseInt(e.target.value);
        const duty = Math.round((this.pwmValue / 255) * 100);
        const valDisp = document.getElementById('ard-pwm-val');
        if (valDisp) valDisp.innerText = `${this.pwmValue} (Duty: ${duty}%)`;
      });
    }

    if (this.btnInt) {
      this.btnInt.addEventListener('click', () => {
        this.interruptCount++;
        this.logTerminal(`[INT0 ISR] Interrupción externa Pin D2 activada! Total: ${this.interruptCount}`);
        AudioEngine.playBeep(880, 0.05);
      });
    }
  }

  logTerminal(msg) {
    if (!this.terminal) return;
    const now = new Date().toTimeString().split(' ')[0];
    const line = document.createElement('div');
    line.className = 'terminal-line';
    line.innerHTML = `<span class="timestamp">[${now}]</span> ${msg}`;
    this.terminal.appendChild(line);
    this.terminal.scrollTop = this.terminal.scrollHeight;
  }

  loop() {
    this.timeOffset += 0.05;
    this.serialTimer++;

    // Periodic UART transmission
    if (this.serialTimer % 60 === 0) {
      const volt = (this.potValue * (5.0 / 1023.0)).toFixed(2);
      const duty = Math.round((this.pwmValue / 255) * 100);
      this.logTerminal(`ADC_A0: ${this.potValue} (${volt}V) | PWM_D9: ${this.pwmValue} (${duty}%)`);
    }

    // Update Virtual LED Glow
    if (this.led) {
      const brightness = this.pwmValue / 255;
      this.led.style.opacity = Math.max(0.1, brightness);
      this.led.style.boxShadow = `0 0 ${brightness * 30}px #00f0ff, 0 0 ${brightness * 50}px #00f0ff`;
      if (brightness > 0.05) {
        this.led.classList.add('active');
      } else {
        this.led.classList.remove('active');
      }
    }

    // Render Oscilloscope
    this.renderOscilloscope();
    requestAnimationFrame(() => this.loop());
  }

  renderOscilloscope() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    // Draw Grid
    this.ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
    this.ctx.lineWidth = 1;
    for (let x = 0; x < this.width; x += 25) {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 0);
      this.ctx.lineTo(x, this.height);
      this.ctx.stroke();
    }
    for (let y = 0; y < this.height; y += 25) {
      this.ctx.beginPath();
      this.ctx.moveTo(0, y);
      this.ctx.lineTo(this.width, y);
      this.ctx.stroke();
    }

    // Draw PWM Square Wave
    const dutyRatio = this.pwmValue / 255;
    const period = 80; // px
    const highLevel = this.height * 0.25;
    const lowLevel = this.height * 0.75;

    this.ctx.strokeStyle = '#00f0ff';
    this.ctx.lineWidth = 2.5;
    this.ctx.shadowColor = '#00f0ff';
    this.ctx.shadowBlur = 8;
    this.ctx.beginPath();

    let started = false;
    for (let x = 0; x < this.width; x += 2) {
      const cyclePos = (x + this.timeOffset * 25) % period;
      const isHigh = cyclePos < period * dutyRatio;
      const y = isHigh ? highLevel : lowLevel;

      if (!started) {
        this.ctx.moveTo(x, y);
        started = true;
      } else {
        this.ctx.lineTo(x, y);
      }
    }
    this.ctx.stroke();
    this.ctx.shadowBlur = 0;

    // Overlay Stats
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.font = '10px "JetBrains Mono", monospace';
    this.ctx.fillText(`Freq: ~490 Hz | Duty: ${Math.round(dutyRatio * 100)}% | Vavg: ${(5.0 * dutyRatio).toFixed(2)}V`, 10, 18);
  }
}

// -------------------------------------------------------------
// 4. ESP32 DUAL-CORE & FREERTOS SIMULATOR
// -------------------------------------------------------------
class ESP32Simulator {
  constructor() {
    this.canvas = document.getElementById('esp32-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');

    this.btnWifiBurst = document.getElementById('esp-btn-wifi');
    this.btnHeavyTask = document.getElementById('esp-btn-heavy');
    this.core0Load = 25;
    this.core1Load = 40;
    this.wifiPackets = [];

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.initEvents();
    this.loop();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio || 500;
    this.canvas.height = rect.height * window.devicePixelRatio || 200;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    this.width = rect.width;
    this.height = rect.height;
  }

  initEvents() {
    if (this.btnWifiBurst) {
      this.btnWifiBurst.addEventListener('click', () => {
        this.core0Load = Math.min(100, this.core0Load + 50);
        for (let i = 0; i < 5; i++) {
          this.wifiPackets.push({ x: 0, speed: 4 + Math.random() * 2, color: '#38bdf8' });
        }
        AudioEngine.playBeep(520, 0.08);
      });
    }

    if (this.btnHeavyTask) {
      this.btnHeavyTask.addEventListener('click', () => {
        this.core1Load = Math.min(100, this.core1Load + 45);
        AudioEngine.playBeep(650, 0.08);
      });
    }
  }

  loop() {
    // Gradual decay of core loads towards baseline
    this.core0Load += (20 - this.core0Load) * 0.02;
    this.core1Load += (35 - this.core1Load) * 0.02;

    this.render();
    requestAnimationFrame(() => this.loop());
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    const halfW = this.width / 2 - 15;
    const boxH = this.height - 30;

    // Core 0 Box (Protocol Core)
    this.drawCoreBox(10, 15, halfW, boxH, 'PRO_CPU (Core 0)', 'Wi-Fi / Bluetooth / TCP Stack', this.core0Load, '#38bdf8');

    // Core 1 Box (App Core)
    this.drawCoreBox(this.width / 2 + 5, 15, halfW, boxH, 'APP_CPU (Core 1)', 'FreeRTOS User Tasks / Sensores', this.core1Load, '#10b981');

    // Render Wi-Fi packet ripples
    this.wifiPackets.forEach((p, idx) => {
      p.x += p.speed;
      this.ctx.beginPath();
      this.ctx.arc(halfW * 0.5 + 10, 50, p.x, 0, Math.PI * 2);
      this.ctx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 1 - p.x / 80)})`;
      this.ctx.lineWidth = 2;
      this.ctx.stroke();

      if (p.x > 80) this.wifiPackets.splice(idx, 1);
    });
  }

  drawCoreBox(x, y, w, h, title, subtitle, load, color) {
    this.ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.roundRect(x, y, w, h, 8);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 13px "Space Grotesk", sans-serif';
    this.ctx.textAlign = 'left';
    this.ctx.fillText(title, x + 15, y + 25);

    this.ctx.fillStyle = '#94a3b8';
    this.ctx.font = '10px "Inter", sans-serif';
    this.ctx.fillText(subtitle, x + 15, y + 42);

    // Utilization Bar
    const barX = x + 15;
    const barY = y + 60;
    const barW = w - 30;
    const barH = 16;

    this.ctx.fillStyle = '#1e293b';
    this.ctx.beginPath();
    this.ctx.roundRect(barX, barY, barW, barH, 4);
    this.ctx.fill();

    const fillW = (barW * Math.min(100, Math.max(5, load))) / 100;
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.roundRect(barX, barY, fillW, barH, 4);
    this.ctx.fill();

    this.ctx.fillStyle = '#080c16';
    this.ctx.font = 'bold 10px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'right';
    this.ctx.fillText(`${Math.round(load)}% Carga`, barX + barW - 6, barY + 12);
  }
}

// -------------------------------------------------------------
// 5. STM32 DMA VS CPU TRANSFER SIMULATOR
// -------------------------------------------------------------
class STM32DMASimulator {
  constructor() {
    this.canvas = document.getElementById('stm32-dma-canvas');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');

    this.btnCpuMode = document.getElementById('stm-btn-cpumode');
    this.btnDmaMode = document.getElementById('stm-btn-dmamode');
    this.mode = 'dma'; // 'cpu' or 'dma'
    this.dataPackets = [];
    this.timer = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.initEvents();
    this.loop();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio || 600;
    this.canvas.height = rect.height * window.devicePixelRatio || 220;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    this.width = rect.width;
    this.height = rect.height;
  }

  initEvents() {
    if (this.btnCpuMode) {
      this.btnCpuMode.addEventListener('click', () => {
        this.mode = 'cpu';
        this.btnCpuMode.classList.add('active');
        this.btnDmaMode.classList.remove('active');
        AudioEngine.playClick();
      });
    }
    if (this.btnDmaMode) {
      this.btnDmaMode.addEventListener('click', () => {
        this.mode = 'dma';
        this.btnDmaMode.classList.add('active');
        this.btnCpuMode.classList.remove('active');
        AudioEngine.playClick();
      });
    }
  }

  loop() {
    this.timer++;
    if (this.timer % 15 === 0) {
      this.dataPackets.push({ progress: 0, val: Math.floor(Math.random() * 255).toString(16).toUpperCase() });
    }

    this.dataPackets.forEach((p, idx) => {
      p.progress += 0.025;
      if (p.progress >= 1.0) this.dataPackets.splice(idx, 1);
    });

    this.render();
    requestAnimationFrame(() => this.loop());
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    const adcX = 80;
    const cpuX = this.width * 0.5;
    const dmaX = this.width * 0.5;
    const sramX = this.width - 90;

    const topY = 60;
    const botY = 160;

    // ADC Peripheral (Source)
    this.drawNode(adcX, topY, 110, 55, 'ADC 5 Msps', '#38bdf8');

    // SRAM Memory (Destination)
    this.drawNode(sramX, topY, 110, 55, 'SRAM Buffer', '#10b981');

    if (this.mode === 'cpu') {
      // CPU Interrupted Mode
      this.drawNode(cpuX, topY, 130, 60, 'ARM Cortex-M (85% Carga)', '#f43f5e');
      this.drawBusLine(adcX + 55, topY, cpuX - 65, topY, 'IRQ Byte x Byte', '#f43f5e');
      this.drawBusLine(cpuX + 65, topY, sramX - 55, topY, 'Store a SRAM', '#f43f5e');

      // Packets pass through CPU
      this.dataPackets.forEach((p) => {
        let px, py;
        if (p.progress < 0.5) {
          px = (adcX + 55) + (cpuX - 65 - (adcX + 55)) * (p.progress * 2);
          py = topY;
        } else {
          px = (cpuX + 65) + (sramX - 55 - (cpuX + 65)) * ((p.progress - 0.5) * 2);
          py = topY;
        }
        this.drawDataDot(px, py, `0x${p.val}`, '#f43f5e');
      });
    } else {
      // DMA Mode
      this.drawNode(cpuX, topY, 130, 55, 'ARM Cortex-M (5% Carga)', '#10b981');
      this.drawNode(dmaX, botY, 130, 55, 'DMA Controller Multi-Canal', '#00f0ff');

      // Direct DMA Line bypassing CPU
      this.drawBusLine(adcX, topY + 28, dmaX - 65, botY, 'Stream Directo', '#00f0ff');
      this.drawBusLine(dmaX + 65, botY, sramX, topY + 28, 'Transferencia Directa', '#00f0ff');

      // Packets bypass CPU directly to SRAM
      this.dataPackets.forEach((p) => {
        let px, py;
        if (p.progress < 0.5) {
          px = adcX + (dmaX - 65 - adcX) * (p.progress * 2);
          py = (topY + 28) + (botY - (topY + 28)) * (p.progress * 2);
        } else {
          px = (dmaX + 65) + (sramX - (dmaX + 65)) * ((p.progress - 0.5) * 2);
          py = botY + ((topY + 28) - botY) * ((p.progress - 0.5) * 2);
        }
        this.drawDataDot(px, py, `0x${p.val}`, '#00f0ff');
      });
    }
  }

  drawNode(cx, cy, w, h, title, color) {
    this.ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 1.5;
    this.ctx.beginPath();
    this.ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 8);
    this.ctx.fill();
    this.ctx.stroke();

    this.ctx.fillStyle = '#ffffff';
    this.ctx.font = 'bold 11px "Space Grotesk", sans-serif';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(title, cx, cy + 4);
  }

  drawBusLine(x1, y1, x2, y2, label, color) {
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 2;
    this.ctx.setLineDash([4, 4]);
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }

  drawDataDot(x, y, text, color) {
    this.ctx.fillStyle = color;
    this.ctx.beginPath();
    this.ctx.arc(x, y, 6, 0, Math.PI * 2);
    this.ctx.fill();
  }
}

// -------------------------------------------------------------
// 6. NPU SYSTOLIC ARRAY / TENSOR MULTIPLIER SIMULATOR
// -------------------------------------------------------------
class SystolicArraySimulator {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.btnRun = document.getElementById('npu-btn-run');
    this.gridSize = 4;
    this.cells = [];
    this.activations = [3, -2, 7, 1];
    this.weights = [
      [1, 0, 2, -1],
      [0, 3, 1, 4],
      [2, -1, 0, 3],
      [1, 1, -2, 0]
    ];
    this.accumulators = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    this.activeStep = 0;
    this.isComputing = false;
    this.timer = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.initEvents();
    this.loop();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width * window.devicePixelRatio || 450;
    this.canvas.height = rect.height * window.devicePixelRatio || 220;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    this.width = rect.width;
    this.height = rect.height;
  }

  initEvents() {
    if (this.btnRun) {
      this.btnRun.addEventListener('click', () => {
        this.isComputing = true;
        this.activeStep = 0;
        this.accumulators = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
        AudioEngine.playBeep(700, 0.08);
      });
    }
  }

  loop() {
    this.timer++;
    if (this.isComputing && this.timer % 20 === 0) {
      this.activeStep++;
      if (this.activeStep <= this.gridSize) {
        for (let r = 0; r < this.gridSize; r++) {
          for (let c = 0; c < this.gridSize; c++) {
            if (r + c <= this.activeStep) {
              this.accumulators[r][c] += this.weights[r][c] * (this.activations[c] || 1);
            }
          }
        }
        AudioEngine.playBeep(400 + this.activeStep * 80, 0.04);
      } else {
        this.isComputing = false;
      }
    }

    this.render();
    requestAnimationFrame(() => this.loop());
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);

    const cellSize = 38;
    const startX = (this.width - this.gridSize * (cellSize + 8)) / 2;
    const startY = 30;

    // Title / Precision Tag
    this.ctx.fillStyle = '#94a3b8';
    this.ctx.font = '10px "JetBrains Mono", monospace';
    this.ctx.textAlign = 'left';
    this.ctx.fillText('Arreglo Sistólico 4x4 (Precisión INT8 / Multiplicación de Matrices MatMul)', 15, 18);

    for (let r = 0; r < this.gridSize; r++) {
      for (let c = 0; c < this.gridSize; c++) {
        const x = startX + c * (cellSize + 8);
        const y = startY + r * (cellSize + 8);
        const isActive = this.isComputing && (r + c === this.activeStep);

        this.ctx.fillStyle = isActive ? 'rgba(0, 240, 255, 0.3)' : 'rgba(15, 23, 42, 0.85)';
        this.ctx.strokeStyle = isActive ? '#00f0ff' : 'rgba(56, 189, 248, 0.3)';
        this.ctx.lineWidth = isActive ? 2 : 1;
        this.ctx.beginPath();
        this.ctx.roundRect(x, y, cellSize, cellSize, 6);
        this.ctx.fill();
        this.ctx.stroke();

        // Mac value
        this.ctx.fillStyle = isActive ? '#00f0ff' : '#ffffff';
        this.ctx.font = 'bold 11px "JetBrains Mono", monospace';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(`${this.accumulators[r][c]}`, x + cellSize / 2, y + cellSize / 2 + 4);
      }
    }
  }
}

// -------------------------------------------------------------
// 7. SYNTHESIZED WEB AUDIO ENGINE
// -------------------------------------------------------------
const AudioEngine = {
  ctx: null,
  enabled: false,

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
    }
  },

  toggleSound() {
    this.init();
    this.enabled = !this.enabled;
    return this.enabled;
  },

  playClick() {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(400, this.ctx.currentTime + 0.04);
      gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.04);
    } catch (e) {}
  },

  playBeep(freq = 440, duration = 0.08) {
    if (!this.enabled || !this.ctx) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, this.ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {}
  }
};

// Export to window
window.BackgroundNetwork = BackgroundNetwork;
window.ArchitectureSimulator = ArchitectureSimulator;
window.ArduinoSandbox = ArduinoSandbox;
window.ESP32Simulator = ESP32Simulator;
window.STM32DMASimulator = STM32DMASimulator;
window.SystolicArraySimulator = SystolicArraySimulator;
window.AudioEngine = AudioEngine;
