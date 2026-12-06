# Baffy

Tu profesor de golf para los días que practicas solo.

Esta es la **prueba técnica de cámara**: comprueba el encuadre con la cámara delantera, detecta el swing y mide si la cabeza sube entre la postura inicial, lo alto del swing y el golpe. Todo se analiza en el propio móvil con [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker); los vídeos no salen del teléfono.

## Probarlo en el iPhone

1. Abre la dirección de GitHub Pages en Safari.
2. Compartir → "Añadir a pantalla de inicio".
3. Permite la cámara cuando lo pida.

## Archivos

- `index.html`: las cuatro pantallas (bienvenida, colocar, cámara, resultado).
- `styles.css`: estilo claro (marfil, verde de campo, Newsreader + Inter).
- `app.js`: checks de encuadre, detección del swing y medida de la cabeza.

## Cómo mide

- **Postura inicial**: manos por debajo de la cadera y quietas medio segundo.
- **Lo alto del swing**: punto más alto de las manos.
- **Golpe**: las manos vuelven a la altura de la cadera.
- La subida de la cabeza se pasa a centímetros con la altura que indicas (nariz a tobillo ≈ 90 % de la altura). Es aproximada.
