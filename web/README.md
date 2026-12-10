# Web de baffyapp.com

Página de presentación de Baffy, en español e inglés. Se publica sola en Cloudflare Pages (proyecto `baffy-web`, carpeta `web/`) al fusionar en `main`.

- `index.html`: toda la página (estilos y textos dentro). El inglés está en el diccionario `EN` del final.
- `shots/es` y `shots/en`: capturas reales de la app (393 × 852, la pantalla de un iPhone), hechas corriendo la app con un vídeo de prueba. El marco del iPhone, la hora y la isla se dibujan con CSS encima.
- Para renovar las capturas cuando cambie la app: correr la app en un navegador a 393 × 852 con 54 px de margen arriba y 30 px abajo (lo que ocupa la barra de estado y la raya de inicio), capturar cada pantalla y guardarla a 640 px de ancho con el mismo nombre.
- `og.jpg`: imagen que sale al compartir el enlace.
