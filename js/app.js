/**
 * ANTIGRAVITY - APLICACIÓN PRINCIPAL DE ARQUITECTURAS Y SISTEMAS EMBEBIDOS
 * Gestión de UI, Asistente de Proyectos, Planificador de SO y Simuladores
 */

document.addEventListener('DOMContentLoaded', () => {
  // 1. Inicializar Background Network
  if (window.BackgroundNetwork) {
    new BackgroundNetwork('bg-canvas');
  }

  // 2. Inicializar Simulador Von Neumann vs Harvard
  if (window.ArchitectureSimulator) {
    new ArchitectureSimulator('arch-canvas');
  }

  // 3. Inicializar Arduino Sandbox & Osciloscopio
  if (window.ArduinoSandbox) {
    new ArduinoSandbox();
  }

  // 4. Inicializar ESP32 Dual Core Simulator
  if (window.ESP32Simulator) {
    new ESP32Simulator();
  }

  // 5. Inicializar STM32 DMA Simulator
  if (window.STM32DMASimulator) {
    new STM32DMASimulator();
  }

  // 5.1 Inicializar NPU Systolic Array Simulator
  if (window.SystolicArraySimulator) {
    new SystolicArraySimulator('npu-canvas');
  }

  // 6. Barra de Progreso de Scroll
  window.addEventListener('scroll', () => {
    const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
    const progress = (window.scrollY / totalHeight) * 100;
    const bar = document.getElementById('scroll-progress-bar');
    if (bar) bar.style.width = `${progress}%`;
  });

  // 7. Toggle de Sonido Web Audio
  const soundBtn = document.getElementById('sound-toggle');
  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      const enabled = window.AudioEngine.toggleSound();
      soundBtn.classList.toggle('active', enabled);
      soundBtn.innerHTML = enabled ? '🔊' : '🔇';
      if (enabled) window.AudioEngine.playBeep(880, 0.1);
    });
  }

  // 8. Buscador Rápido de Contenido
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      const query = e.target.value.toLowerCase().trim();
      const sections = document.querySelectorAll('.section-block');
      sections.forEach((sec) => {
        const text = sec.innerText.toLowerCase();
        if (query === '' || text.includes(query)) {
          sec.style.display = 'block';
        } else {
          sec.style.display = 'none';
        }
      });
    });
  }

  // 9. Gestor de Estados de Proceso de SO
  initProcessStateMachine();

  // 10. Asistente Selector de Plataforma ("Project Matcher")
  initProjectMatcherWizard();

  // 11. Comparador Dinámico de Especificaciones
  initSpecTableFilter();
});

// -------------------------------------------------------------
// GESTIÓN DE PROCESOS (SO) - MÁQUINA DE ESTADOS INTERACTIVA
// -------------------------------------------------------------
function initProcessStateMachine() {
  const nodes = document.querySelectorAll('.state-node');
  const logEl = document.getElementById('os-state-log');
  const btnNext = document.getElementById('os-btn-next-state');
  const btnReset = document.getElementById('os-btn-reset-state');

  const stateFlow = ['new', 'ready', 'running', 'blocked', 'ready', 'running', 'terminated'];
  const stateDescriptions = {
    new: '1. NUEVO (New): El proceso se crea en memoria y se asigna un PCB (Process Control Block).',
    ready: '2. LISTO (Ready): Esperando turno en la cola del planificador de CPU (Scheduler).',
    running: '3. EJECUTANDO (Running): La CPU está ejecutando las instrucciones del proceso.',
    blocked: '4. BLOQUEADO (Blocked/Waiting): El proceso espera un evento de E/S o interrupción externa.',
    terminated: '5. TERMINADO (Terminated): El proceso finalizó y libera sus recursos en memoria.'
  };

  let currentIndex = 0;

  function updateStateUI() {
    const currentState = stateFlow[currentIndex];
    nodes.forEach((n) => {
      if (n.dataset.state === currentState) {
        n.classList.add('active');
      } else {
        n.classList.remove('active');
      }
    });

    if (logEl) {
      logEl.innerHTML = `<span style="color:var(--accent-cyan);font-weight:bold;">${stateDescriptions[currentState]}</span>`;
    }
  }

  nodes.forEach((n) => {
    n.addEventListener('click', () => {
      const state = n.dataset.state;
      const idx = stateFlow.indexOf(state);
      if (idx !== -1) {
        currentIndex = idx;
        updateStateUI();
        window.AudioEngine.playClick();
      }
    });
  });

  if (btnNext) {
    btnNext.addEventListener('click', () => {
      currentIndex = (currentIndex + 1) % stateFlow.length;
      updateStateUI();
      window.AudioEngine.playClick();
    });
  }

  if (btnReset) {
    btnReset.addEventListener('click', () => {
      currentIndex = 0;
      updateStateUI();
      window.AudioEngine.playClick();
    });
  }

  updateStateUI();
}

// -------------------------------------------------------------
// ASISTENTE DE SELECCIÓN DE HARDWARE EMBEBIDO
// -------------------------------------------------------------
function initProjectMatcherWizard() {
  const form = document.getElementById('wizard-form');
  const resultContainer = document.getElementById('wizard-result');
  if (!form || !resultContainer) return;

  function calculateRecommendation() {
    const connectivity = document.querySelector('input[name="w_conn"]:checked')?.value || 'none';
    const compute = document.querySelector('input[name="w_compute"]:checked')?.value || 'basic';
    const realtime = document.querySelector('input[name="w_realtime"]:checked')?.value || 'soft';
    const power = document.querySelector('input[name="w_power"]:checked')?.value || 'battery';

    // Scores for each board
    let scores = {
      arduino: 50,
      esp32: 50,
      stm32: 50,
      raspberry: 50
    };

    // 1. Conectividad
    if (connectivity === 'wifi_ble') {
      scores.esp32 += 40;
      scores.raspberry += 25;
      scores.arduino -= 15;
      scores.stm32 -= 10;
    } else if (connectivity === 'industrial_can') {
      scores.stm32 += 45;
      scores.esp32 += 20;
      scores.arduino += 10;
      scores.raspberry -= 5;
    } else {
      scores.arduino += 25;
      scores.stm32 += 20;
    }

    // 2. Cómputo / SO
    if (compute === 'heavy_ai_os') {
      scores.raspberry += 55;
      scores.stm32 += 10;
      scores.esp32 -= 20;
      scores.arduino -= 40;
    } else if (compute === 'dsp_math') {
      scores.stm32 += 45;
      scores.esp32 += 25;
      scores.raspberry += 20;
      scores.arduino -= 25;
    } else {
      scores.arduino += 30;
      scores.esp32 += 25;
      scores.stm32 += 20;
    }

    // 3. Tiempo Real
    if (realtime === 'hard_critical') {
      scores.stm32 += 45;
      scores.arduino += 25;
      scores.esp32 += 20;
      scores.raspberry -= 40; // Linux no es hard real-time nativo
    } else if (realtime === 'rtos') {
      scores.esp32 += 35;
      scores.stm32 += 35;
      scores.arduino -= 10;
    } else {
      scores.raspberry += 30;
    }

    // 4. Consumo de Energía
    if (power === 'coin_battery') {
      scores.stm32 += 35;
      scores.arduino += 25;
      scores.esp32 += 10;
      scores.raspberry -= 60; // 5W drena baterías rápidamente
    } else if (power === 'mains') {
      scores.raspberry += 35;
      scores.esp32 += 20;
      scores.stm32 += 20;
      scores.arduino += 20;
    }

    // Normalize scores to max 100
    const maxScore = Math.max(...Object.values(scores));
    const normalized = {
      arduino: Math.max(10, Math.min(100, Math.round((scores.arduino / maxScore) * 100))),
      esp32: Math.max(10, Math.min(100, Math.round((scores.esp32 / maxScore) * 100))),
      stm32: Math.max(10, Math.min(100, Math.round((scores.stm32 / maxScore) * 100))),
      raspberry: Math.max(10, Math.min(100, Math.round((scores.raspberry / maxScore) * 100)))
    };

    // Determine winner
    let winner = 'arduino';
    let highest = 0;
    for (const [board, sc] of Object.entries(normalized)) {
      if (sc > highest) {
        highest = sc;
        winner = board;
      }
    }

    const boardData = {
      arduino: {
        name: 'Arduino Uno / Mega / Nano 33',
        badge: 'Simplicidad & Bare Metal',
        color: '#00f0ff',
        desc: 'Ideal para prototipado rápido, lectura de sensores analógicos básicos, actuadores simples y aprendizaje sin la sobrecarga de un sistema operativo.',
        pros: ['Extrema facilidad de uso', 'Bajo consumo y arranque instantáneo', 'Gran comunidad y librerías']
      },
      esp32: {
        name: 'ESP32 (Xtensa / RISC-V SoC)',
        badge: 'Líder IoT & Conectividad Inalámbrica',
        color: '#38bdf8',
        desc: 'La mejor opción para dispositivos inteligentes con Wi-Fi, Bluetooth BLE, FreeRTOS integrado y excelente relación costo/potencia.',
        pros: ['Wi-Fi 802.11 b/g/n + BLE nativo', 'Doble núcleo a 240 MHz con FreeRTOS', '34 pines GPIO y DACs integrados']
      },
      stm32: {
        name: 'STM32 (ARM Cortex-M0/M4/M7)',
        badge: 'Control Industrial & Tiempo Real Crítico',
        color: '#10b981',
        desc: 'La plataforma profesional de referencia para automatización, control de motores de alta precisión, buses CAN y hardware determinista con DMA.',
        pros: ['Arquitectura ARM Cortex-M con FPU/DSP', 'DMA multi-canal de ultra alta velocidad', 'Ecosistema industrial STM32CubeMX']
      },
      raspberry: {
        name: 'Raspberry Pi 4 / Pi 5 (SBC ARM Cortex-A)',
        badge: 'Computación General & Visión por Computador',
        color: '#f43f5e',
        desc: 'Computadora monoplaca completa ideal para servidores locales, visión artificial con OpenCV, Home Assistant y procesamiento intensivo bajo Linux.',
        pros: ['Sistema operativo Linux completo (Debian)', 'Hasta 8 GB de RAM LPDDR4 y PCIe', 'Salida de video 4K, Gigabit Ethernet y USB 3.0']
      }
    };

    const winData = boardData[winner];

    resultContainer.innerHTML = `
      <div class="result-header">
        <div>
          <span class="badge-tag" style="background:${winData.color}22; color:${winData.color}; border:1px solid ${winData.color}66;">${winData.badge}</span>
          <h3 class="result-name" style="color:${winData.color}; margin-top:0.35rem;">${winData.name}</h3>
        </div>
        <div style="font-size:1.8rem; font-family:var(--font-heading); font-weight:800; color:${winData.color}">
          ${highest}% Match
        </div>
      </div>
      <p style="color:var(--text-muted); font-size:0.92rem;">${winData.desc}</p>
      
      <div style="display:flex; flex-wrap:wrap; gap:0.5rem; margin-top:0.5rem;">
        ${winData.pros.map(p => `<span class="badge-tag badge-cyan">✓ ${p}</span>`).join('')}
      </div>

      <div class="score-bars-container" style="margin-top:1.5rem;">
        <div class="score-bar-row">
          <span class="score-bar-label">Arduino:</span>
          <div class="score-bar-track"><div class="score-bar-fill" style="width:${normalized.arduino}%; background:#00f0ff;"></div></div>
          <span style="font-family:var(--font-mono); font-size:0.8rem; width:40px;">${normalized.arduino}%</span>
        </div>
        <div class="score-bar-row">
          <span class="score-bar-label">ESP32:</span>
          <div class="score-bar-track"><div class="score-bar-fill" style="width:${normalized.esp32}%; background:#38bdf8;"></div></div>
          <span style="font-family:var(--font-mono); font-size:0.8rem; width:40px;">${normalized.esp32}%</span>
        </div>
        <div class="score-bar-row">
          <span class="score-bar-label">STM32:</span>
          <div class="score-bar-track"><div class="score-bar-fill" style="width:${normalized.stm32}%; background:#10b981;"></div></div>
          <span style="font-family:var(--font-mono); font-size:0.8rem; width:40px;">${normalized.stm32}%</span>
        </div>
        <div class="score-bar-row">
          <span class="score-bar-label">Raspberry Pi:</span>
          <div class="score-bar-track"><div class="score-bar-fill" style="width:${normalized.raspberry}%; background:#f43f5e;"></div></div>
          <span style="font-family:var(--font-mono); font-size:0.8rem; width:40px;">${normalized.raspberry}%</span>
        </div>
      </div>
    `;
  }

  form.addEventListener('change', () => {
    calculateRecommendation();
    window.AudioEngine.playClick();
  });

  calculateRecommendation();
}

// -------------------------------------------------------------
// FILTRO DE TABLA DE ESPECIFICACIONES
// -------------------------------------------------------------
function initSpecTableFilter() {
  const filterBtns = document.querySelectorAll('.spec-filter-btn');
  const rows = document.querySelectorAll('.spec-row');

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      filterBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;

      rows.forEach((row) => {
        if (filter === 'all' || row.dataset.category === filter) {
          row.style.display = '';
        } else {
          row.style.display = 'none';
        }
      });

      window.AudioEngine.playClick();
    });
  });
}
