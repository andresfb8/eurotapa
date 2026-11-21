# Rediseño «Plató» y arreglos de la votación en TV

Fecha: 2026-11-21
Rama: `master` (la dirección anterior sigue en `rediseno-fiesta`)

## Qué se ha hecho

Sustituir la dirección visual «fiesta» (crema, tomate y azafrán, sombras de pegatina) por una
dirección de **plató de televisión sobrio**: carbón cálido, líneas de un píxel y latón como único
acento. La documentación viva del sistema está en `DESIGN.md`.

- `src/styles/tokens.css` y `src/styles/main.css` reescritos. Se mantienen los nombres históricos de
  los tokens (`--accent-saffron`, `--pastel-*`, `--font-serif`, `--shadow-sticker`…) como alias, así
  que ningún módulo antiguo se rompe y el cambio de piel es global.
- Tipografía nueva: **Archivo** para cifras y números de turno, **Instrument Serif** para nombres de
  plato y titulares, **Geist / Geist Mono** para interfaz y micro-etiquetas. Fuera Bricolage
  Grotesque.
- Radios contenidos (2–12 px), sin sombras duras, sin degradados sobre el contenido y animaciones
  cortas con `ease-out` (nada de rebote). Todo respeta `prefers-reduced-motion`.
- TV nueva por completo: sorteo, degustación, votación, gala y podio, con el escenario medido en
  `cqw`/`cqh` y el tema oscuro como predeterminado.
- Móvil: entrada editorial, papeleta, cata, voto sellado y segunda pantalla de la gala.
- Mando del organizador y modales con el sistema nuevo.

## Arreglos de la pantalla de votación en TV

La pantalla anterior acumulaba fallos reales, no solo estéticos:

1. La etiqueta «TAPA 3» era un bloque enorme que tapaba la foto y se cortaba contra el borde.
2. El contador `3/3` tenía el total diminuto y una leyenda en mayúsculas que rompía en dos líneas
   contra el número.
3. «TODOS HAN VOTADO» convivía con la etiqueta roja «Votación en curso».
4. Un degradado lavaba el 30 % derecho de la foto.
5. Las miniaturas de la tira medían 9cqh y estaban tan apagadas que no se distinguían.
6. Título, descripción e ingredientes se recortaban con `overflow: hidden` sin reservar espacio.
7. El botón «Comenzar la Gran Gala» se podía pulsar sin un solo voto.
8. El contador sumaba papeletas de personas que ya no existían.
9. No había estado para una lista de tapas vacía.

Y una incoherencia de sistema: las etiquetas de estado de las fichas de voto eran píldoras
amarillas y azules de la dirección anterior, sin relación con el resto de la interfaz.

Ahora: dos estados explícitos («Votación abierta» / «Votación cerrada»), contador grande con
etiqueta encima, modo de voto y escala de reparto `7·6·5·4·3·2·1`, una barra por papeleta, ficha del
plato con límites de línea y contador `+n` en los ingredientes, tira de fotogramas de 8.2cqh y pie
de foto discreto sobre la lámina.

## Cambios de comportamiento (pequeños, a propósito)

- `TvTheme` sin definir ahora significa **oscuro** (`TVShell.themeAttr`). El selector del mando
  enseñaba «Claro» mientras la TV se pintaba oscura; ya no.
- `VotingTVView` recibe `voteMode` para poder decir si el reparto es combinado por tapa.
- El contador de papeletas se acota al total de jurados.
- La barra de puntuación del marcador se anima con `transform: scaleX()` en vez de `width` (evita
  recálculo de layout en cada revelación).
- Las barras de progreso del móvil se pintan con `color-mix` para funcionar en los dos temas.
- `vite.config.ts`: el watcher ignora `**/.*.tmpdir/**`, `shots/` y `dist/` (Vite se caía con EBUSY
  en Windows al guardar ficheros con editor atómico).

No se ha tocado el cálculo de puntos, el reparto de votos ni la sincronización con Firestore.

## Editar equipos: nombres, añadir y quitar cocineros

Antes solo se podía crear un equipo entero y borrarlo entero; si alguien se apuntaba tarde o había
una errata en un nombre, no había forma de arreglarlo sin recrear el equipo (y, con votos, ni eso).

En el mando, dentro de la tarjeta de cada tapa:

- **Corregir un nombre** — el nombre de cada persona es un campo editable. Se guarda al salir del
  campo o con Intro. No afecta a los puntos, así que está permitido incluso con votos sellados.
- **Añadir una persona** — «Añadir persona» abre un campo en la propia tarjeta. El nuevo cocinero
  recibe un PIN libre del rango 1001-1099 y aparece con su botón «Mensaje» para enviarle el enlace.
- **Quitar una persona** — la papelera de su fila. Si esa persona tenía un voto sellado, la
  papeleta se borra también en Firestore.

Reglas que impone el store (no solo la interfaz):

- Máximo **3 personas por tapa** (el formato del voto depende de cuántos cocineros tiene cada una).
- Una tapa conserva **al menos una persona**; para dejarla sin nadie se borra la tapa entera.
- Añadir o quitar cocineros queda bloqueado con la **primera papeleta sellada**, igual que añadir o
  quitar equipos: cambiar la composición a mitad del voto cambiaría cuántos votos recibe cada tapa
  y el modo automático individual/combinado. Las acciones deshabilitadas explican el motivo en su
  `title`.
- Los cambios viajan a los móviles y a la TV por el camino normal del documento del concurso.

## Fotos: se ven enteras, nunca recortadas

Las fotos las sube cada equipo desde el móvil y llegan en cualquier formato. La lámina de la TV
usaba `object-fit: cover` en un panel casi cuadrado, así que una imagen panorámica perdía la mitad
por los lados y una vertical se comía por arriba y por abajo. Con una ficha escaneada (2,2:1) se
perdía más de la mitad del texto.

Ahora:

- La imagen se muestra **completa**: `max-width`/`max-height` al 100 % con tamaño natural, sin
  recorte.
- El hueco que queda lo rellena **la misma foto desenfocada** (blur 34px, oscurecida), así que la
  lámina sigue llena y el formato raro no parece un error.
- Un hilo de luz de 1px (`box-shadow`) separa la foto del relleno, en la línea del resto del sistema.
- Se aplica en la TV de degustación, en la de votación (con su pie de foto encima) y en la foto
  grande de la cata en el móvil. Las miniaturas de la tira y la ficha del móvil siguen recortando:
  son pequeñas y decorativas.
- El velo inferior que oscurecía la foto en la degustación se ha retirado: solo se queda en la
  pantalla de votación, donde hay un pie de foto que necesita contraste.

## Verificación
- `npm run build` (tsc + vite) pasa.
- Detector de Impeccable sobre `index.html`, `src/styles` y `src/components`: **0 hallazgos**.
- Capturas reales en el sandbox a 1920×1080, 2560×1440 y 390×844, en los dos temas de TV. Están en
  `docs/preview/`. Para mobiliario de captura se usó un iframe del tamaño exacto, porque Chrome en
  Windows no baja de ~500 px de ventana; ese andamiaje (`public/__seed.html`, `public/__frame.html`,
  `scripts/shot.ps1`) se ha borrado después.

## Pendiente / siguiente

- Sustituir los `window.confirm` y `alert` del mando por `ConfirmDialog` (hoy rompen el tono).
- Code-splitting del bundle (950 kB, casi todo Firebase).
- Revisar el tema papel en la gala y el podio con la sala muy iluminada.
