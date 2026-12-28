# baffy-voz

Conversar con Baffy de viva voz mientras practicas, con [Retell](https://docs.retellai.com). Es una prueba: solo entran los socios con `members.voice_ok`.

- `prompt.ts`: cómo habla Baffy de viva voz y la ficha corta. Entre instrucciones, ficha y lo hablado conviene no pasar de 4.000 tokens: Retell cobra más.
- `index.ts`: crea el agente de Retell la primera vez (y lo actualiza si cambia algo aquí), abre llamadas, le cuenta cada swing a Baffy y guarda lo que apunta.

Secreto necesario: `RETELL_API_KEY`. Se despliega con `verify_jwt` en falso porque Retell no manda JWT: el móvil se identifica con la llave del socio y Retell con el secreto `voice_config.hook`.

Límites: 20 minutos por conversación y 6 conversaciones cada 24 horas. Retell borra lo suyo al cabo de un día; aquí queda la transcripción en `voice_calls` para revisar la prueba.

En el móvil: `voz.js` (la llamada) y `app.js` (`startChat`, `tellSwing`, `saidToBaffy`). `vendor/retell-3.0.5.js` es la librería web de Retell empaquetada con esbuild.
