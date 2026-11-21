# EuroTapa — Sistema de diseño «Plató»

> Concurso de tapas entre amigos con votación desde el móvil y gala en directo en la pantalla
> grande. Este documento es la autoridad visual del proyecto: si el código y este documento no
> coinciden, se corrige el código.

---

## 1. Producto

- **Qué es**: la web que organiza una cena-concurso. Cada equipo cocina una tapa secreta, la
  pantalla del salón la presenta cuando llega su turno y cada persona reparte sus puntos desde su
  móvil. Después, la gala revela los votos jurado a jurado, como en Eurovisión.
- **Quién la usa**: grupos de 8–25 personas, en el salón de una casa, con una TV o proyector y un
  organizador que lleva el mando desde el móvil.
- **Superficies**:
  - **TV del salón** (`/tv` o enlace TV): solo muestra. Sin controles, sin scroll, se lee a 4 metros.
  - **Móvil del participante**: ficha secreta, cata, papeleta y segunda pantalla de la gala.
  - **Mando del organizador**: fases, sorteo, equipos, configuración de la gala y accesos.
- **Stack**: React 19 + TypeScript + Vite, CSS Modules sobre tokens, Firebase (Firestore) para la
  sincronización en tiempo real. Modo sandbox (`npm run dev:sandbox`) para probar sin tocar datos.

---

## 2. Dirección de diseño

**Un plató de televisión sobrio, no una fiesta de cumpleaños.** Carbón cálido, líneas de un píxel y
un único acento —latón— para los puntos y las cifras. La jerarquía la llevan la tipografía, la
escala y el espacio; no las sombras, ni los degradados, ni los bordes gruesos.

Sustituye a la dirección anterior («fiesta»: crema, tomate y azafrán, sombras de pegatina), que se
conserva en la rama `rediseno-fiesta`. Aquella trataba el producto como un cartel; esta lo trata
como un programa de televisión bien producido.

Principios:

1. **La foto es el contenido; la interfaz es el marco.** Se muestra **entera, nunca recortada**: las
   fotos las sube la gente desde el móvil y llegan en cualquier formato. Lo que sobra de lámina lo
   rellena la misma foto desenfocada, y un hilo de luz de 1px separa la imagen del relleno. Pie de
   foto discreto y sin velos que laven la imagen.
2. **Una sola idea por pantalla.** En la TV, la cifra o el nombre del plato; en el móvil, la
   siguiente acción.
3. **Línea antes que sombra.** Las superficies se separan con `1px` y con espacio, nunca con
   elevación falsa ni degradados sobre el contenido.
4. **El acento es información.** El latón marca puntos, cifras y la acción principal. El rojo de
   señal se reserva para «en directo / votación abierta». Nada más se colorea.
5. **Sin emojis en la interfaz.** Iconos SVG (`Icons.tsx`) y confeti en CSS, solo latón, hueso y
   cobre.

---

## 3. Fundamentos

### 3.1 Color (`src/styles/tokens.css`)

| Rol | Token | Valor |
| --- | --- | --- |
| Lienzo | `--color-canvas` | `#12100D` |
| Superficie | `--color-surface` | `#1B1815` |
| Superficie elevada / activa | `--color-surface-active` | `#2A251F` |
| Línea | `--border-color` / `--border-color-strong` | `#2C2722` / `#453D33` |
| Tinta | `--text-primary` / `--text-body` / `--text-muted` | `#F5F0E7` / `#D2CBBF` / `#938B7E` |
| Acento | `--accent` (`--accent-brass`) | `#D9A24B` |
| Sobre el acento | `--on-accent` | `#16130E` |
| Señal en directo | `--live` | `#DE5A43` |
| Estados | `--state-ok` / `--state-warn` / `--state-danger` | `#9DBE7C` / `#E0B467` / `#E58C7C` |

- Los estados usan siempre **fondo translúcido + texto del mismo tono**, nunca bloques saturados.
- Los nombres históricos (`--accent-saffron`, `--accent-tomato`, `--pastel-*`, `--medal-*`) siguen
  existiendo como alias: ningún módulo antiguo se rompe y el re-skin es global.
- **Temas de la TV** (`ContestState.tvTheme`):
  - `dark` (`[data-theme='tv']`, **por defecto**): escenario un punto más profundo que la interfaz,
    para sala a media luz o a oscuras.
  - `light` (`[data-theme='tv-light']`): papel hueso cálido con el latón bajado a ocre, para salas
    con todas las luces encendidas. Se elige en el mando del organizador.

### 3.2 Tipografía

| Familia | Uso | Pesos |
| --- | --- | --- |
| **Archivo** (`--font-display`) | Cifras del marcador, números de turno, botones de la TV | 500–700, `tabular-nums` |
| **Instrument Serif** (`--font-serif`, `--font-editorial`) | Nombre del plato, nombre del jurado, títulos de pantalla | 400 (nunca en negrita sintética) |
| **Geist** (`--font-sans`) | Interfaz, párrafos, mando del organizador | 300–600 |
| **Geist Mono** (`--font-mono`) | Micro-etiquetas, horas, PINs, cifras pequeñas | 400–500 |

Reglas:

- Micro-etiqueta (`.micro`, `.kicker`, `.label`): mono, `10–11px`, `letter-spacing: .16–.22em`,
  mayúsculas, color `--text-muted` o `--text-subtle`.
- Titulares serif con `text-wrap: balance` para evitar palabras huérfanas.
- Cifras siempre con `font-variant-numeric: tabular-nums`.
- En la TV todo se mide en `cqw` / `cqh` con `clamp()`: la composición es idéntica en 1920×1080,
  2560×1440 y dentro de la pestaña «Ver en TV».

### 3.3 Forma y movimiento

- Radios: `2px` (etiquetas y chips), `4px` (botones, tarjetas), `8–12px` (paneles). Nada de
  píldoras salvo contadores de progreso y el punto de «en directo».
- Sin sombras de pegatina. Elevación solo en hojas y diálogos (`--shadow-float`).
- Movimiento corto y sin rebote: `130ms` / `240ms` con `cubic-bezier(.2,0,0,1)`. Todo respeta
  `prefers-reduced-motion` (que además apaga el confeti).
- Se animan `transform` y `opacity`. El ancho nunca se anima: las barras se escalan con
  `transform: scaleX()` y origen a la izquierda.

### 3.4 Componentes base (`src/styles/main.css`)

`.btn` (`-primary` latón, `-secondary` contorno, `-ghost`, `-danger`, `-sm`), `.card`, `.panel`,
`.badge` (`-green`, `-yellow`, `-blue`, `-red`, `-neutral`), `.input` / `.select`, `.micro`,
`.label`, `.icon`, `.confetti`. Altura táctil mínima 44px (48px en el móvil del participante).

---

## 4. La TV del salón

- Ocupa el 100 % del monitor, **sin scroll**, con `container-type: size` en el escenario.
- La TV pública no tiene controles: un raíl fino aparece solo al mover el ratón (pantalla completa,
  cerrar). Cuando el organizador abre «Ver en TV», el mismo escenario muestra la barra de mando
  inferior.
- **Fotos de cualquier formato**: una foto vertical de móvil, una panorámica o una ficha escaneada
  se ven completas. La imagen se ajusta por dentro de la lámina (`object-fit` por tamaño natural,
  con `max-width`/`max-height`), el hueco se rellena con la misma foto desenfocada y oscurecida, y
  la foto lleva un hilo de luz de 1px para separarse del relleno. Nunca se recorta.
- Composición por pantalla:
  - **Sorteo** (`DrawView`): rejilla de turnos. Antes del sorteo cada tarjeta es una plaza con
    «Turno por sortear» arriba y el equipo centrado; después, número a dos dígitos en latón,
    nombre en serif y hora en mono.
  - **Degustación** (`TastingView`): la tapa a la izquierda (56 %), mostrada entera; a la derecha,
    etiqueta «En la mesa ahora», turno enorme, equipo, nombre del plato, descripción e ingredientes.
  - **Votación** (`VotingTVView`): la tapa entera con pie de foto (`TAPA 02` + equipo) y, a la
    derecha, el marcador de la votación: estado (abierto/cerrado), papeletas selladas `5/13`, modo
    de voto, reparto `7·6·5·4·3·2·1` una barra por papeleta, ficha del plato y tira de tapas con la
    que está en pantalla.
  - **Gala** (`GalaTVView`): marcador a la izquierda —filas de un píxel, rango, miniatura, nombre
    en serif, puntos en Archivo— y el jurado en el aire a la derecha, con la última revelación
    (+puntos) y lo ya entregado.
  - **Podio** (`PodiumView`): tres pedestales (2º · 1º · 3º) alineados por arriba con el pedestal
    anclado al suelo; el primero en latón macizo. Clasificación completa en la columna lateral.

---

## 5. El móvil del participante

- Una columna de 620px como máximo, objetivos de 44–48px y la acción principal fija abajo, al
  alcance del pulgar (`.bottomBar`), con 104px de aire para que nada quede tapado.
- Progreso del voto pegado arriba: `0/7`, la frase que dice qué toca y una barra por tapa.
- Papeleta: las tapas ordenadas son filas con miniatura, puntos en la esquina y nombre en serif;
  las que faltan, una rejilla de fotos con `+7`.
- Estados: ficha secreta plegable, voto sellado (sello circular en latón), votación cerrada y
  segunda pantalla de la gala (puesto propio en serif, puntos recibidos y clasificación en vivo).

---

## 6. El mando del organizador

- Cabecera fija con marca, conmutador `Mando / Ver en TV`, fase y ayuda. El conmutador es un raíl
  segmentado con etiquetas mono, no dos píldoras.
- Una columna de paneles con línea fina: fase, configuración de la gala (modo de revelado, tipo de
  voto, aspecto de la TV), métricas, sorteo y horario, equipos.
- Cada tapa se edita dentro de su tarjeta: el **nombre** de cada persona es un campo editable
  (corregir una errata no afecta a nada, está permitido también con votos), y se pueden **añadir o
  quitar cocineros** con «Añadir persona» y la papelera mientras no haya votos sellados. Una tapa
  conserva siempre al menos una persona y nunca pasa de tres; para dejarla sin nadie se borra la
  tapa entera.
- Avisos (PIN por defecto, nube caída, servidor local) con fondo translúcido del estado y borde del
  mismo tono.

---

## 7. Accesibilidad

- Contraste mínimo AA sobre el lienzo: `--text-body` sobre `--color-canvas` supera 9:1; el latón se
  usa para cifras grandes y nunca para párrafos.
- Foco visible propio (`:focus-visible`, 2px latón con separación) en todos los controles.
- Estados con texto, no solo color (`«Votación cerrada»`, `«Falta foto»`).
- `aria-*` en barras de progreso, pestañas y diálogos; la tira de miniaturas de la TV va
  `aria-hidden` porque duplica información ya escrita.

---

## 8. Arreglos de la pantalla de votación en TV

Fallos detectados en la versión anterior y cómo quedan:

1. **Etiqueta gigante «TAPA 3»** que se comía la foto y se cortaba contra el borde → sustituida por
   un pie de foto (`TAPA 02` + equipo) sobre un velo inferior, legible y sin tapar el plato.
2. **Contador `3/3` con el total diminuto y una leyenda a la derecha que rompía en dos líneas
   mayúsculas** → el contador es ahora una cifra grande con su etiqueta encima, el modo de voto al
   lado y el reparto completo como escala numérica.
3. **«TODOS HAN VOTADO» conviviendo con la etiqueta roja «Votación en curso»** → dos estados
   explícitos: «Votación abierta» (señal) y «Votación cerrada» (latón), con el aviso de que la gala
   puede empezar.
4. **Degradado que lavaba el 30 % derecho de la foto** → fuera; solo queda un velo inferior para el
   pie de foto y una línea de separación.
5. **Foto sin marco ni jerarquía, con animación de escala agresiva** → lámina a sangre con borde
   derecho y entrada de 640ms suave.
6. **Miniaturas de 9cqh, apagadas e ilegibles** → tira de fotogramas de 8.2cqh con marco de latón en
   la activa, y «10 s por tapa» como expectativa del carrusel.
7. **Texto de altura fija que se recortaba** (título y descripción con `overflow: hidden` y sin
   reserva) → zonas de rejilla con `minmax(0,1fr)`, límites de línea explícitos y hasta cuatro
   ingredientes más un contador `+n`.
8. **Botón «Comenzar la Gran Gala» activo sin ningún voto** → deshabilitado con el texto
   «Esperando votos».
9. **El contador sumaba papeletas de personas que ya no existen** → se acota al total de jurados y
   se lee «papeletas selladas», con el modo combinado indicado aparte.
10. **Sin estado para una lista de tapas vacía** → pantalla propia en lugar de un marco en blanco.
11. **Aspecto claro por defecto con textos pensados para fondo oscuro** → el tema oscuro es el
    predeterminado y el claro es una variante de papel coherente; el selector del mando ya no miente
    sobre cuál está activo.

---

## 9. Registro de decisiones

| ID | Decisión | Alternativas | Por qué |
| --- | --- | --- | --- |
| DEC-01 | Firebase para sincronizar móviles y TV | Local, WebSockets | Sincronización inmediata sin servidores propios. |
| DEC-02 | Regla estricta: nadie vota su tapa | Voto libre | Garantiza imparcialidad en cliente y en base de datos. |
| DEC-03 | Dirección «plató»: carbón, línea de un píxel y latón | «Fiesta» (crema/tomate/azafrán), editorial minimalista | El concurso se juega en una pantalla grande de noche: hacía falta contraste y jerarquía, no colorido. |
| DEC-04 | Estado de la gala en el documento | Coordinación local | El admin mueve `gala.currentVoterIndex` y la TV reacciona sin desincronizaciones. |
| DEC-05 | Papeleta por ranking (de N-1 a 1) | Nota libre por tapa | Evita duplicados y hace la gala predecible. |
| DEC-06 | Texto exportable para WhatsApp | Solo imagen | Se lee en cualquier móvil y no depende de compresión. |
| DEC-07 | Fotos comprimidas en cliente | Solo admin / sin comprimir | Carga inmediata y sin saturar el ancho de banda. |
| DEC-08 | Ranking + ficha en la misma pantalla de gala | Pantallas separadas | Se ve la foto premiada mientras sube la barra del ranking. |
| DEC-09 | Ficha completa (nombre, foto, ingredientes, descripción) | Solo nombre y foto | Ayuda a quien tiene alergias y sirve de chuleta al votar. |
| DEC-10 | Modo degustación previo en la TV | TV solo para resultados | Da protagonismo a cada tapa mientras se sirve. |
| DEC-11 | Desempate por máxima puntuación | Sorteo | Respeta el formato Eurovisión. |
| DEC-12 | El admin puede cerrar la votación | Bloquear hasta el 100 % | Un olvido o un fallo de conexión no puede arruinar la gala. |
| DEC-13 | Tema oscuro por defecto en la TV | Claro por defecto | La gala es de noche y en penumbra; el papel queda como opción para salas muy iluminadas. |
| DEC-14 | Tipografía serif solo para nombres y titulares | Todo en grotesca | Da voz editorial al plato sin ensuciar la legibilidad de cifras y micro-etiquetas. |
| DEC-15 | Escala de reparto visible en la TV de votación | Solo el contador | La sala entiende el formato (7…1) sin explicaciones. |

---

## 10. Casos límite

- **Recarga o pérdida de conexión en la TV**: la suscripción recupera el estado exacto (fase, votos,
  índice de la gala) sin reiniciar nada.
- **Empates**: a igualdad de puntos gana quien tiene más puntuaciones máximas, luego más segundas, y
  así; si coinciden en todo comparten puesto y el podio lo indica.
- **Equipos de tamaños distintos**: el voto combinado por tapa (automático) evita que las tapas con
  más cocineros reciban menos votos.
- **Tapas sin foto**: la lámina muestra una retícula y «Sin fotografía», nunca un hueco roto.
- **Votación vacía**: la pantalla de votación avisa y la gala no se puede arrancar; la de gala
  explica que aún no hay papeletas en lugar de pintar un podio con ceros.
- **Móvil con la pantalla bloqueada**: el borrador del ranking y las notas privadas viven en
  `localStorage`, así que no se pierden.
