# Revisión de Forma

Chrome 159 en Windows. Capturas de la aplicación compilada servida en loopback, con datos ficticios. Dos rondas de corrección. Se ajustó el espacio entre letras, contraste de flechas, nombre accesible de tarjetas, posición de titulares móviles y el destello táctil sobre el panel.

| Criterios | Resultado observado |
| --- | --- |
| S1, S2 y S3 | Cumple en inicio-1440 e inicio-390. El sillón ocupa el foco de luz, el titular se lee sobre la pared y la llamada principal queda libre. En móvil la foto cambia a vertical. |
| S4 y S11 | Cumple en inicio-375, producto y checkout. Titulares serif con cursiva, datos y acciones en sans, cuerpo de lectura de 14 a 16 px. Etiquetas auxiliares más pequeñas. |
| S5 y S6 | Cumple en inicio-768 y tienda-1440. Ejes comunes en cabecera y grilla, texto oscuro sobre marfil, precio separado y controles visibles. |
| S7 y S8 | Cumple en Ámbar, Lava, movil-luz y movil-objetos. Materiales y sombras legibles, el marcador cae sobre la pieza. Las imágenes ilustrativas tienen variaciones de forma entre ambiente y ficha. |
| S9 y S10 | Cumple en inicio-1024 y producto. El arco del logotipo y la silueta del sillón relacionan marca y escena. El signo más abre la pieza, también disponible desde la tienda. |
| S12 | Cumple en pagina-1440 y pagina-390. La foto completa da paso al catálogo, al bloque de iluminación y a los servicios. Sin necesidad de 3D. |
| Flujo | bolsa, checkout, error, exito y vacio muestran compra y recuperación. Sin superposiciones persistentes detectadas. |

CSS con transición a pedido y reducción de movimiento. Sin secuencias narrativas. Axe en inicio, detalle, bolsa y checkout, sin infracciones de las reglas A/AA seleccionadas. No constituye certificación WCAG.

## Rendimiento en laboratorio local

Una corrida final por ancho con Playwright y PerformanceObserver antes de navegar, sin simular una red móvil. Suma de transferSize de recursos cargados hasta la captura. LCP observado a ese punto y suma de desplazamientos sin interacción. Son muestras locales tempranas, no percentiles de campo.

| Ancho | LCP ms | Desplazamiento acumulado | Bytes |
|---|---:|---:|---:|
|375|132|0,00138|862847|
|390|104|0,00051|862847|
|768|116|0,00081|954347|
|1024|132|0,00034|954347|
|1440|616|0,00004|954347|

Build de Vite con JS 78,80 kB y CSS 4,86 kB estimados en gzip. El servidor local entrega sin compresión HTTP. Fuentes 316 kB, portada 237 kB en escritorio y 146 kB en móvil. Presupuestos locales cumplidos. INP de campo, lector de pantalla, otros motores, zoom manual y dispositivos físicos NOT_RUN.

## T-002 (Claude Code): panel, 48 productos y /estudio

Chrome local, app compilada. Una ronda de corrección: en /estudio las piezas en arco quedaban bajo el primer pantallazo (ahora van junto al titular) y las tarjetas de portada se veían lavadas por la animación de scroll (ahora solo se desplazan). Capturas: estudio-1440, estudio-390, estudio-*-completa, estudio-probar-*, estudio-reacomodo, pagina-*, tienda-*, panel-pedidos, panel-productos. Axe A/AA sin infracciones en tienda, acceso, panel, editor, pedidos, identidad y estudio.

Última corrida local sin red simulada: LCP 424–712 ms, CLS menor a 0,002, 0,99–1,20 MB transferidos sin compresión. NOT_RUN: dispositivos físicos, otros motores, lector de pantalla, zoom, INP, y medición de rendimiento de /estudio y del panel.

## T-003 (2026-12-13)
Revisado en Chrome a 1440 y 390 px: inicio, ficha, categoría, índice, /estudio y panel de pedidos. Corregido: título de destacadas sin margen, base de lámpara apagada por el difuminado, estilos de cabecera de la tienda filtrándose al panel. E2E 15 PASS con axe A/AA. NOT_RUN: otros navegadores, dispositivos físicos, lector de pantalla.

## T-005 · 2026-12-13

Revisión de acceso, panel de escritorio y móvil, inventario y plancha de 24 imágenes nuevas. Chrome local, anchos de 375 a 1440 px. Ajustados contraste, semántica de métricas y nombre accesible de Pedidos con contador. 18 pruebas de navegador aprobadas, incluidas verificaciones axe. Inicio de tienda con LCP de 424 a 788 ms, CLS 0 y menos de 942 kB en esta corrida. Pendientes dispositivos reales, lector de pantalla, otros motores y pruebas de campo.

## T-006 · 2026-12-13

Identificadas 72 fotos individuales en la plancha de contacto. Vista de estudio, galería y catálogo revisadas. Ajustes de alineación, foco, etiqueta accesible de escena, clic de muestras y finalización de Flip al elegir la foto de ambiente. El aviso border-accent-on-rounded en src/studio.css era un falso positivo sobre la línea del campo editable de radio cero. Excepción para esa regla y ese archivo.

Build, 23 pruebas de servidor y 20 de navegador PASS. Inicio con CLS 0 y LCP de 408 a 840 ms en Chrome local. En el servidor 4173, selección táctil de color y rubro, 72 imágenes de producto únicas y 10 portadas decodificadas. Sin dispositivos físicos ni otros motores.

## T-008 · 2026-12-14

Contacto sobre cuatro fondos en recortes-72.jpg. Corrección de la división entre sujetalibros y carpeta. Ficha, Estudio y tienda inspeccionadas en Chrome. Recortes verificados para 72 identificadores en el servidor local, junto con sus márgenes y transparencia mediante Sharp. Pruebas de teclado, puntero, respaldo y movimiento reducido en tests/visual.spec.ts. Inicio con CLS 0 y LCP 404–532 ms en cinco anchos locales. Sin pruebas de dispositivos físicos. Las imágenes editadas por IA pueden presentar leves variaciones de textura respecto de las originales.
