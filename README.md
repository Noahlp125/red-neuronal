# Red neuronal desde cero

Una red neuronal programada **sin librerías de inteligencia artificial**, solo con JavaScript, con una visualización interactiva de cómo piensa y cómo aprende.

**[Ver la demo en directo](https://TU-USUARIO.github.io/red-neuronal/)**

![Captura de la red neuronal](captura.png)

## Qué se puede ver

- **La red pensando:** la señal viaja como pulsos de luz de la entrada a la salida, y cada neurona se enciende según su activación.
- **La red aprendiendo:** el error vuelve hacia atrás (retropropagación) y se ve qué neuronas y conexiones tienen más "culpa".
- **Lo que ha aprendido:** un mapa muestra la frontera de decisión de la red sobre el plano y cómo se forma en directo durante el entrenamiento.
- **Cuatro tareas** de dificultad creciente: círculo, dos grupos, XOR y espiral.

## Qué está implementado a mano

| Concepto | Dónde |
|---|---|
| Propagación hacia delante (suma ponderada + activación tanh/sigmoide) | `pensar()` |
| Función de pérdida: entropía cruzada binaria | `evaluar()` |
| Retropropagación con la regla de la cadena | `calcularErrores()` |
| Descenso del gradiente estocástico | `aplicarAprendizaje()` |
| Frontera de decisión evaluando la red en una rejilla de 96 × 96 | `dibujarMapa()` |

## Tecnologías

- JavaScript puro, sin frameworks ni librerías
- Canvas 2D para el dibujo y las animaciones (curvas de Bézier, degradados, `requestAnimationFrame`)
- HTML y CSS con un diseño inspirado en macOS

## Ejecutar en local

Descarga el repositorio y abre `index.html` en el navegador. No hace falta instalar nada.

## Próximos pasos

Este proyecto es la primera fase de un sistema de IA para **cumplimiento normativo**: detección de datos personales (RGPD), asistente sobre la Ley de IA europea y una capa de seguridad para modelos de lenguaje.
