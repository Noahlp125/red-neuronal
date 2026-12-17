// =====================================================
//  PASO 6: ver lo que la red ha aprendido
// =====================================================

const lienzo = document.getElementById("lienzo");
const ctx = lienzo.getContext("2d");

// Un color por capa (colores del sistema de macOS)
const coloresCapa = ["#64d2ff", "#0a84ff", "#5e5ce6", "#63e6be"];

// Colores de los pesos y del error
const COLOR_POSITIVO = "#64d2ff";   // cian: la conexión "empuja a favor"
const COLOR_NEGATIVO = "#ff9f0a";   // naranja: la conexión "frena"
const COLOR_ERROR    = "#ff375f";   // rosa: el error viajando hacia atrás

// Colores de las respuestas en la vista de datos
const COLOR_SI = "#63e6be";         // menta: la red dice SÍ (1)
const COLOR_NO = "#ff9f0a";         // naranja: la red dice NO (0)

// Cuánto tarda la señal en ir de una capa a la siguiente (milisegundos)
const DURACION_CAPA = 700;

let posiciones = [];       // posición (x, y) de cada neurona
let radioNeurona = 15;     // se hace más pequeño si hay muchas neuronas
let hayHuecoTexto = true;  // ¿cabe el valor escrito debajo de cada neurona?
let vista = "red";         // "red" o "datos"


// =====================================================
//  LAS TAREAS
//  Cada una trae sus ejemplos, la red que necesita y su tasa de aprendizaje
// =====================================================

// Número al azar con forma de campana (para nubes de puntos)
function azarNormal() {
  const u = 1 - Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

const TAREAS = {
  circulo: {
    descripcion: "¿Está el punto dentro del círculo?",
    arquitectura: [2, 4, 4, 1],
    tasa: 0.1,
    generar: () => {
      const x = Math.random() * 2 - 1;
      const y = Math.random() * 2 - 1;
      return { entrada: [x, y], objetivo: x * x + y * y < 0.65 * 0.65 ? 1 : 0 };
    },
  },
  grupos: {
    descripcion: "¿A qué grupo pertenece el punto?",
    arquitectura: [2, 4, 4, 1],
    tasa: 0.1,
    generar: (i) => {
      const grupo = i % 2;                 // la mitad de cada grupo
      const centro = grupo ? 0.4 : -0.4;
      return { entrada: [centro + azarNormal() * 0.22, centro + azarNormal() * 0.22], objetivo: grupo };
    },
  },
  xor: {
    descripcion: "¿Tienen x e y el mismo signo?",
    arquitectura: [2, 4, 4, 1],
    tasa: 0.1,
    generar: () => {
      const x = Math.random() * 2 - 1;
      const y = Math.random() * 2 - 1;
      return { entrada: [x, y], objetivo: x * y > 0 ? 1 : 0 };
    },
  },
  espiral: {
    descripcion: "¿En qué brazo de la espiral está el punto?",
    arquitectura: [2, 10, 10, 10, 1],   // la tarea más difícil necesita una red más grande
    tasa: 0.03,
    generar: (i, total) => {
      const brazo = i % 2;
      const k = Math.floor(i / 2) / (total / 2);   // de 0 (centro) a 1 (fuera)
      const radio = 0.1 + k * 0.8;
      const angulo = k * 3 * Math.PI + (brazo ? 0 : Math.PI);
      return {
        entrada: [radio * Math.sin(angulo) + azarNormal() * 0.02, radio * Math.cos(angulo) + azarNormal() * 0.02],
        objetivo: brazo,
      };
    },
  },
};

let tarea, arquitectura, datos, red, CAPAS;


// =====================================================
//  EL CEREBRO: pesos, sesgos y cómo piensa
// =====================================================

function crearRed(arq) {
  const pesos = [];
  const sesgos = [];
  for (let capa = 1; capa < arq.length; capa++) {
    const capaPesos = [];
    const capaSesgos = [];
    for (let destino = 0; destino < arq[capa]; destino++) {
      const fila = [];
      for (let origen = 0; origen < arq[capa - 1]; origen++) {
        fila.push(Math.random() * 2 - 1);
      }
      capaPesos.push(fila);
      capaSesgos.push(Math.random() * 0.4 - 0.2);
    }
    pesos.push(capaPesos);
    sesgos.push(capaSesgos);
  }
  return { pesos, sesgos };
}

function tanh(z)     { return Math.tanh(z); }
function sigmoide(z) { return 1 / (1 + Math.exp(-z)); }

// PENSAR (propagación hacia delante)
function pensar(entrada) {
  const activaciones = [entrada];
  for (let capa = 0; capa < red.pesos.length; capa++) {
    const anterior = activaciones[capa];
    const nueva = [];
    const esSalida = capa === red.pesos.length - 1;
    for (let n = 0; n < red.pesos[capa].length; n++) {
      let suma = red.sesgos[capa][n];
      for (let i = 0; i < anterior.length; i++) {
        suma += anterior[i] * red.pesos[capa][n][i];
      }
      nueva.push(esSalida ? sigmoide(suma) : tanh(suma));
    }
    activaciones.push(nueva);
  }
  return activaciones;
}

// APRENDER 1: repartir la culpa del error hacia atrás
function calcularErrores(activaciones, objetivo) {
  const errores = activaciones.map(capa => capa.map(() => 0));
  const ultima = activaciones.length - 1;
  errores[ultima][0] = activaciones[ultima][0] - objetivo;

  for (let capa = ultima - 1; capa >= 1; capa--) {
    for (let j = 0; j < activaciones[capa].length; j++) {
      let culpa = 0;
      for (let i = 0; i < activaciones[capa + 1].length; i++) {
        culpa += red.pesos[capa][i][j] * errores[capa + 1][i];
      }
      const a = activaciones[capa][j];
      errores[capa][j] = culpa * (1 - a * a);
    }
  }
  return errores;
}

// APRENDER 2: corregir cada peso un poquito (descenso del gradiente)
function aplicarAprendizaje(activaciones, errores) {
  for (let capa = 0; capa < red.pesos.length; capa++) {
    for (let d = 0; d < red.pesos[capa].length; d++) {
      const error = errores[capa + 1][d];
      for (let o = 0; o < red.pesos[capa][d].length; o++) {
        red.pesos[capa][d][o] -= tarea.tasa * error * activaciones[capa][o];
      }
      red.sesgos[capa][d] -= tarea.tasa * error;
    }
  }
}

function epoca() {
  const orden = [...datos].sort(() => Math.random() - 0.5);
  for (const ejemplo of orden) {
    const act = pensar(ejemplo.entrada);
    aplicarAprendizaje(act, calcularErrores(act, ejemplo.objetivo));
  }
  numEpoca++;
}

function evaluar() {
  let perdida = 0;
  let aciertos = 0;
  for (const ejemplo of datos) {
    const salida = pensar(ejemplo.entrada).at(-1)[0];
    const p = Math.min(Math.max(salida, 1e-7), 1 - 1e-7);
    perdida += -(ejemplo.objetivo * Math.log(p) + (1 - ejemplo.objetivo) * Math.log(1 - p));
    if ((salida > 0.5 ? 1 : 0) === ejemplo.objetivo) aciertos++;
  }
  return { perdida: perdida / datos.length, acierto: aciertos / datos.length };
}

let activaciones = null;
let errores = null;
let numEpoca = 0;
let historial = [];

// Prepara todo para una tarea nueva: datos, red vacía y contadores a cero
function cargarTarea(nombre) {
  tarea = TAREAS[nombre];
  arquitectura = tarea.arquitectura;
  CAPAS = arquitectura.length - 1;

  datos = [];
  for (let i = 0; i < 200; i++) datos.push(tarea.generar(i, 200));

  red = crearRed(arquitectura);
  activaciones = null;
  errores = null;
  numEpoca = 0;
  historial = [];
}


// =====================================================
//  ANIMACIÓN
// =====================================================

let inicioAnimacion = null;
let progreso = Infinity;
let idAnimacion = null;

function empezarAnimacion() {
  cancelAnimationFrame(idAnimacion);
  inicioAnimacion = performance.now();
  idAnimacion = requestAnimationFrame(fotograma);
}

function fotograma(ahora) {
  progreso = Math.max(0, (ahora - inicioAnimacion) / DURACION_CAPA);

  if (progreso >= CAPAS && progreso < CAPAS * 2) {
    ponerEstado("Corrigiendo el error hacia atrás…");
  }

  dibujar();

  if (progreso < CAPAS * 2 + 0.6) {
    idAnimacion = requestAnimationFrame(fotograma);
  } else {
    aplicarAprendizaje(activaciones, errores);
    progreso = Infinity;
    errores = null;
    activaciones = null;
    actualizarEstado();
    ponerEstado("Pesos ajustados · ha aprendido un poco");
    dibujar();
  }
}

function suavizar(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function puntoEnCurva(origen, destino, t) {
  const medio = (origen.x + destino.x) / 2;
  const u = 1 - t;
  return {
    x: u * u * u * origen.x + 3 * u * u * t * medio + 3 * u * t * t * medio + t * t * t * destino.x,
    y: u * u * u * origen.y + 3 * u * u * t * origen.y + 3 * u * t * t * destino.y + t * t * t * destino.y,
  };
}


// =====================================================
//  DIBUJO: utilidades
// =====================================================

function rgba(hex, alfa) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alfa})`;
}

function aRGB(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}

function colorDe(capa) {
  if (capa === arquitectura.length - 1) return coloresCapa[coloresCapa.length - 1];
  return coloresCapa[capa % (coloresCapa.length - 1)];
}

function ajustarLienzo() {
  const escala = window.devicePixelRatio || 1;
  lienzo.width = lienzo.clientWidth * escala;
  lienzo.height = lienzo.clientHeight * escala;
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
}

function calcularPosiciones() {
  const ancho = lienzo.clientWidth;
  const alto = lienzo.clientHeight;
  const margen = Math.min(110, ancho * 0.13);
  const numCapas = arquitectura.length;
  let menorSeparacion = 96;

  posiciones = arquitectura.map((numNeuronas, capa) => {
    const x = margen + capa * (ancho - 2 * margen) / (numCapas - 1);
    const separacion = Math.min(96, (alto - 160) / numNeuronas);
    menorSeparacion = Math.min(menorSeparacion, separacion);
    const inicioY = alto / 2 + 14 - separacion * (numNeuronas - 1) / 2;

    const capaPos = [];
    for (let i = 0; i < numNeuronas; i++) {
      capaPos.push({ x: x, y: inicioY + i * separacion });
    }
    return capaPos;
  });

  // Con muchas neuronas por capa, las hacemos más pequeñas para que no se pisen
  radioNeurona = Math.max(7, Math.min(15, menorSeparacion * 0.3));
  hayHuecoTexto = menorSeparacion >= 70;
}

function dibujarFondo() {
  const ancho = lienzo.clientWidth;
  const alto = lienzo.clientHeight;

  const halo = ctx.createRadialGradient(ancho / 2, alto / 2, 0, ancho / 2, alto / 2, ancho * 0.6);
  halo.addColorStop(0, "rgba(10, 132, 255, 0.10)");
  halo.addColorStop(1, "rgba(10, 132, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, ancho, alto);

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  for (let x = 12; x < ancho; x += 24) {
    for (let y = 12; y < alto; y += 24) {
      ctx.fillRect(x, y, 1.2, 1.2);
    }
  }
}

function curva(origen, destino) {
  const medio = (origen.x + destino.x) / 2;
  ctx.beginPath();
  ctx.moveTo(origen.x, origen.y);
  ctx.bezierCurveTo(medio, origen.y, medio, destino.y, destino.x, destino.y);
}


// =====================================================
//  VISTA "RED"
// =====================================================

function dibujarConexiones() {
  // Con muchas conexiones, cada una se dibuja más fina para no saturar
  const finura = arquitectura.some(n => n > 6) ? 0.5 : 1;

  for (let capa = 0; capa < posiciones.length - 1; capa++) {
    const recorrida = activaciones && progreso >= capa + 1;
    const corregida = errores && progreso >= CAPAS * 2 - capa;

    posiciones[capa + 1].forEach((destino, d) => {
      posiciones[capa].forEach((origen, o) => {
        const peso = red.pesos[capa][d][o];
        const fuerza = Math.min(Math.abs(peso), 2);

        let alfa = 0.1 + fuerza * 0.18;
        if (recorrida) {
          const senal = Math.abs(activaciones[capa][o] * peso);
          alfa = 0.06 + Math.min(senal, 1) * 0.75;
        }

        ctx.strokeStyle = rgba(peso > 0 ? COLOR_POSITIVO : COLOR_NEGATIVO, alfa);
        ctx.lineWidth = (0.6 + fuerza * 1.6) * finura;
        curva(origen, destino);
        ctx.stroke();

        if (corregida) {
          const culpa = Math.min(Math.abs(errores[capa + 1][d] * activaciones[capa][o]) * 3, 1);
          ctx.strokeStyle = rgba(COLOR_ERROR, culpa * 0.6);
          ctx.lineWidth = (1 + culpa * 2) * finura;
          curva(origen, destino);
          ctx.stroke();
        }
      });
    });
  }
}

function dibujarPulso(origen, destino, t, color, fuerza, haciaAtras) {
  for (let k = 5; k >= 0; k--) {
    const tk = t - k * 0.025;
    if (tk < 0) continue;
    const p = puntoEnCurva(origen, destino, haciaAtras ? 1 - tk : tk);
    const desvanecer = 1 - k / 6;
    const radio = (2 + fuerza * 4) * desvanecer;

    const brillo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radio * 3);
    brillo.addColorStop(0, rgba(color, 0.9 * desvanecer));
    brillo.addColorStop(0.35, rgba(color, 0.35 * desvanecer));
    brillo.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = brillo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radio * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const p = puntoEnCurva(origen, destino, haciaAtras ? 1 - t : t);
  ctx.fillStyle = rgba("#ffffff", 0.5 + fuerza * 0.5);
  ctx.beginPath();
  ctx.arc(p.x, p.y, 1 + fuerza * 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function dibujarPulsos() {
  if (!activaciones || progreso === Infinity) return;

  if (progreso < CAPAS) {
    const capa = Math.floor(progreso);
    const t = suavizar(progreso - capa);
    posiciones[capa + 1].forEach((destino, d) => {
      posiciones[capa].forEach((origen, o) => {
        const peso = red.pesos[capa][d][o];
        const senal = Math.min(Math.abs(activaciones[capa][o] * peso), 1);
        if (senal < 0.03) return;
        dibujarPulso(origen, destino, t, peso > 0 ? COLOR_POSITIVO : COLOR_NEGATIVO, senal, false);
      });
    });
  } else if (errores && progreso < CAPAS * 2) {
    const tramo = Math.floor(progreso - CAPAS);
    const capa = CAPAS - 1 - tramo;
    const t = suavizar(progreso - CAPAS - tramo);
    posiciones[capa + 1].forEach((destino, d) => {
      posiciones[capa].forEach((origen, o) => {
        const culpa = Math.min(Math.abs(errores[capa + 1][d] * red.pesos[capa][d][o]) * 3, 1);
        if (culpa < 0.03) return;
        dibujarPulso(origen, destino, t, COLOR_ERROR, culpa, true);
      });
    });
  }
}

function dibujarNeurona(x, y, color, intensidad) {
  const radio = radioNeurona;

  const halo = ctx.createRadialGradient(x, y, radio * 0.5, x, y, radio * (1.8 + intensidad * 1.8));
  halo.addColorStop(0, rgba(color, 0.15 + intensidad * 0.45));
  halo.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radio * 3.6, 0, Math.PI * 2);
  ctx.fill();

  const cuerpo = ctx.createRadialGradient(x - radio * 0.4, y - radio * 0.4, 1, x, y, radio);
  cuerpo.addColorStop(0, rgba(color, 0.25 + intensidad * 0.6));
  cuerpo.addColorStop(1, "#0d0d10");
  ctx.fillStyle = cuerpo;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = rgba(color, 0.5 + intensidad * 0.5);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, (2 + intensidad * 4) * radio / 15, 0, Math.PI * 2);
  ctx.fill();
}

function dibujarDestello(x, y, color, edad, intensidad) {
  ctx.lineWidth = 2;
  ctx.strokeStyle = rgba(color, (1 - edad) * (0.3 + intensidad * 0.7));
  ctx.beginPath();
  ctx.arc(x, y, radioNeurona + edad * 22, 0, Math.PI * 2);
  ctx.stroke();
}

function dibujarNeuronas() {
  ctx.font = "500 11px Inter, -apple-system, Segoe UI, sans-serif";
  ctx.textAlign = "center";

  posiciones.forEach((capa, i) => {
    const alcanzada = activaciones && progreso >= i;
    const edad = progreso - i;
    const llegadaError = CAPAS * 2 - i;
    const conError = errores && i > 0 && progreso >= llegadaError;
    const edadError = progreso - llegadaError;

    capa.forEach((n, j) => {
      let intensidad = 0.2;
      if (alcanzada) {
        const valor = Math.min(Math.abs(activaciones[i][j]), 1);
        const golpe = edad < 0.5 ? (1 - edad * 2) * 0.5 : 0;
        intensidad = Math.min(valor + golpe, 1);
      }
      dibujarNeurona(n.x, n.y, colorDe(i), intensidad);

      if (alcanzada && edad < 1) dibujarDestello(n.x, n.y, colorDe(i), edad, intensidad);

      if (conError) {
        const culpa = Math.min(Math.abs(errores[i][j]) * 3, 1);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = rgba(COLOR_ERROR, 0.25 + culpa * 0.75);
        ctx.beginPath();
        ctx.arc(n.x, n.y, radioNeurona + 5, 0, Math.PI * 2);
        ctx.stroke();
        if (edadError < 1) dibujarDestello(n.x, n.y, COLOR_ERROR, edadError, culpa);
      }

      if (alcanzada && hayHuecoTexto) {
        ctx.fillStyle = "#c7c7cc";
        ctx.fillText(activaciones[i][j].toFixed(2), n.x, n.y + radioNeurona + 23);
      }
    });
  });
}

function dibujarEtiquetas() {
  ctx.textAlign = "center";
  posiciones.forEach((capa, i) => {
    let nombre = "Oculta " + i;
    if (i === 0) nombre = "Entrada";
    if (i === posiciones.length - 1) nombre = "Salida";
    const n = arquitectura[i];

    ctx.fillStyle = "#f5f5f7";
    ctx.font = "600 12px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(nombre, capa[0].x, 36);

    ctx.fillStyle = "#98989f";
    ctx.font = "11px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(n + (n === 1 ? " neurona" : " neuronas"), capa[0].x, 52);
  });
}


// =====================================================
//  VISTA "DATOS": el mapa de lo que la red cree
// =====================================================

const RESOLUCION = 96;   // el mapa se calcula en una rejilla de 96 × 96 puntos
const mapa = document.createElement("canvas");   // lienzo pequeño, fuera de la pantalla
mapa.width = mapa.height = RESOLUCION;

// Dónde va el cuadro del mapa dentro del lienzo
function zonaMapa() {
  const ancho = lienzo.clientWidth;
  const alto = lienzo.clientHeight;
  const hayHueco = ancho > alto + 220;   // ¿cabe la gráfica de pérdida a la derecha?
  const lado = Math.min(alto - 110, (hayHueco ? ancho - 300 : ancho) - 60);
  const x = hayHueco ? (ancho - 260 - lado) / 2 : (ancho - lado) / 2;
  return { x, y: 70, lado };
}

function dibujarMapa() {
  const { x, y, lado } = zonaMapa();

  // 1. Preguntar a la red en cada punto de la rejilla y pintarlo
  const si = aRGB(COLOR_SI), no = aRGB(COLOR_NO), fondo = [14, 14, 18];
  const imagen = mapa.getContext("2d").createImageData(RESOLUCION, RESOLUCION);
  for (let fila = 0; fila < RESOLUCION; fila++) {
    for (let col = 0; col < RESOLUCION; col++) {
      const px = -1 + 2 * (col + 0.5) / RESOLUCION;
      const py = 1 - 2 * (fila + 0.5) / RESOLUCION;     // la y crece hacia arriba
      const salida = pensar([px, py]).at(-1)[0];

      // Cuanto más segura está la red, más intenso el color
      const seguridad = Math.abs(salida - 0.5) * 2;
      const color = salida > 0.5 ? si : no;
      const k = (fila * RESOLUCION + col) * 4;
      for (let c = 0; c < 3; c++) {
        imagen.data[k + c] = fondo[c] + (color[c] - fondo[c]) * seguridad * 0.45;
      }
      imagen.data[k + 3] = 255;
    }
  }
  mapa.getContext("2d").putImageData(imagen, 0, 0);

  // 2. Dibujarlo grande y suavizado, con las esquinas redondeadas
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, lado, lado, 12);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(mapa, x, y, lado, lado);
  ctx.restore();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, lado, lado, 12);
  ctx.stroke();

  // 3. Los ejemplos de entrenamiento encima
  for (const ejemplo of datos) {
    const [ex, ey] = ejemplo.entrada;
    const cx = x + (ex + 1) / 2 * lado;
    const cy = y + (1 - ey) / 2 * lado;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = ejemplo.objetivo ? COLOR_SI : COLOR_NO;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#0b0b0d";
    ctx.stroke();
  }

  // 4. Título y leyenda
  ctx.textAlign = "left";
  ctx.fillStyle = "#f5f5f7";
  ctx.font = "600 13px Inter, -apple-system, Segoe UI, sans-serif";
  ctx.fillText("Lo que la red cree", x, 40);
  ctx.fillStyle = "#98989f";
  ctx.font = "11px Inter, -apple-system, Segoe UI, sans-serif";
  ctx.fillText("Cada punto es un ejemplo. El fondo es la respuesta de la red en cada lugar.", x, 56);

  [["SÍ", COLOR_SI], ["NO", COLOR_NO]].forEach(([texto, color], i) => {
    const lx = x + lado - 90 + i * 48;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(lx, 36, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5f5f7";
    ctx.font = "500 12px Inter, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(texto, lx + 10, 40);
  });
}


// =====================================================
//  GRÁFICA DE PÉRDIDA (en las dos vistas)
// =====================================================

function dibujarGrafica() {
  if (historial.length < 2) return;
  if (vista === "datos" && lienzo.clientWidth <= lienzo.clientHeight + 220) return;   // no cabe

  const w = 220, h = 84;
  const x0 = lienzo.clientWidth - w - 18;
  const y0 = lienzo.clientHeight - h - 18;

  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#98989f";
  ctx.font = "11px Inter, -apple-system, Segoe UI, sans-serif";
  ctx.fillText("Pérdida", x0 + 12, y0 + 20);
  ctx.textAlign = "right";
  ctx.fillStyle = "#f5f5f7";
  ctx.font = "600 12px Inter, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(historial.at(-1).toFixed(3), x0 + w - 12, y0 + 20);

  const max = Math.max(...historial);
  const gx = x0 + 12, gy = y0 + 32, gw = w - 24, gh = h - 44;
  const degradado = ctx.createLinearGradient(gx, 0, gx + gw, 0);
  degradado.addColorStop(0, "#ff375f");
  degradado.addColorStop(1, "#63e6be");
  ctx.strokeStyle = degradado;
  ctx.lineWidth = 2;
  ctx.beginPath();
  historial.forEach((v, i) => {
    const x = gx + i / (historial.length - 1) * gw;
    const y = gy + gh - v / max * gh;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.stroke();
}


// =====================================================
//  PANEL LATERAL
// =====================================================

function actualizarPanel() {
  let conexiones = 0;
  let sesgos = 0;
  for (let i = 1; i < arquitectura.length; i++) {
    conexiones += arquitectura[i - 1] * arquitectura[i];
    sesgos += arquitectura[i];
  }
  document.getElementById("txtArquitectura").textContent = arquitectura.join(" · ");
  document.getElementById("txtConexiones").textContent = conexiones;
  document.getElementById("txtParametros").textContent = conexiones + sesgos;
  document.getElementById("subtitulo").textContent =
    "Tarea: " + tarea.descripcion + " · " + datos.length + " ejemplos";
}

function actualizarEstado() {
  const { perdida, acierto } = evaluar();
  historial.push(perdida);
  if (historial.length > 300) historial = historial.filter((_, i) => i % 2 === 0);
  document.getElementById("txtEpoca").textContent = numEpoca;
  document.getElementById("txtPerdida").textContent = perdida.toFixed(3);
  document.getElementById("txtAcierto").textContent = Math.round(acierto * 100) + " %";
}

function ponerEstado(texto) {
  document.getElementById("txtEstado").textContent = texto;
}


// =====================================================
//  DIBUJAR UN FOTOGRAMA
// =====================================================

function dibujar() {
  ctx.clearRect(0, 0, lienzo.clientWidth, lienzo.clientHeight);
  dibujarFondo();
  if (vista === "red") {
    dibujarConexiones();
    dibujarPulsos();
    dibujarNeuronas();
    dibujarEtiquetas();
  } else {
    dibujarMapa();
  }
  dibujarGrafica();
}

function redimensionar() {
  ajustarLienzo();
  calcularPosiciones();
  dibujar();
}


// =====================================================
//  ENTRENAMIENTO CONTINUO
// =====================================================

const btnEntrenar = document.getElementById("entrenar");
const ICONO_PLAY  = '<svg viewBox="0 0 16 16"><path d="M4 2.5v11l9-5.5z"/></svg>';
const ICONO_PAUSA = '<svg viewBox="0 0 16 16"><path d="M4 2.5h3v11H4zM9 2.5h3v11H9z"/></svg>';

let entrenando = false;
let ultimoVistazo = 0;

function bucleEntrenamiento(ahora) {
  if (!entrenando) return;

  epoca();
  actualizarEstado();

  if (ahora - ultimoVistazo > 400) {
    const ejemplo = datos[Math.floor(Math.random() * datos.length)];
    activaciones = pensar(ejemplo.entrada);
    ultimoVistazo = ahora;
  }

  dibujar();
  idAnimacion = requestAnimationFrame(bucleEntrenamiento);
}

function cambiarEntrenamiento(activar) {
  entrenando = activar;
  cancelAnimationFrame(idAnimacion);
  progreso = Infinity;
  errores = null;
  if (activar) {
    btnEntrenar.innerHTML = ICONO_PAUSA + " Pausar";
    ponerEstado("Aprendiendo…");
    idAnimacion = requestAnimationFrame(bucleEntrenamiento);
  } else {
    btnEntrenar.innerHTML = ICONO_PLAY + " Entrenar";
    ponerEstado("En pausa");
    dibujar();
  }
}


// =====================================================
//  BOTONES
// =====================================================

btnEntrenar.addEventListener("click", () => cambiarEntrenamiento(!entrenando));

document.getElementById("pensar").addEventListener("click", () => {
  if (entrenando) cambiarEntrenamiento(false);
  cambiarVista("red");   // el viaje de la señal se ve en la vista de la red

  const ejemplo = datos[Math.floor(Math.random() * datos.length)];
  activaciones = pensar(ejemplo.entrada);
  errores = calcularErrores(activaciones, ejemplo.objetivo);

  const salida = activaciones.at(-1)[0];
  ponerEstado("Dice " + salida.toFixed(2) + " · lo correcto era " + (ejemplo.objetivo ? "SÍ (1)" : "NO (0)"));
  empezarAnimacion();
});

// Pestañas "Red" y "Datos"
function cambiarVista(nueva) {
  vista = nueva;
  document.getElementById("vistaRed").classList.toggle("activo", vista === "red");
  document.getElementById("vistaDatos").classList.toggle("activo", vista === "datos");
  dibujar();
}
document.getElementById("vistaRed").addEventListener("click", () => cambiarVista("red"));
document.getElementById("vistaDatos").addEventListener("click", () => cambiarVista("datos"));

// Menú de tareas
document.getElementById("tarea").addEventListener("change", (e) => {
  cambiarEntrenamiento(false);
  cargarTarea(e.target.value);
  actualizarPanel();
  actualizarEstado();
  ponerEstado("Tarea nueva · lista para entrenar");
  redimensionar();
});


// =====================================================
//  ARRANQUE
// =====================================================

cargarTarea("circulo");
actualizarPanel();
actualizarEstado();
redimensionar();
window.addEventListener("resize", redimensionar);
document.fonts.ready.then(redimensionar);