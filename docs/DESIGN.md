# Forma · Una casa, tres miradas
Premium Experience. Una persona amuebla su casa pasando de ver la luz sobre la lana al detalle de cada objeto. La marca toma sus curvas del sillón y de los arcos de un interior. La referencia es una doble página de revista de interiores y su índice de piezas. La misma pieza que da escala al ambiente se compra desde la imagen.
- Encuadres originales con luz lateral, sombra a izquierda, sillón a derecha. Luego luz de mesa y bodegón. Un punto abre la ficha. Sin reproducción automática. El catálogo alterna naturaleza muerta y composiciones ambientales. En móvil se reencuadra la escena y se reservan zonas para título y controles.
- Marfil, tinta café, veta nogal, acento arcilla. Newsreader regular e itálica a escala de portada (60–112 px) y títulos de 32–52 px sobre DM Sans (14–18 px). Iconografía lineal Lucide con controles circulares, CTA largo. Márgenes fluidos, ritmo de 8 px, cuatro columnas que bajan a dos. Fotos sin cajas ni sombras sintéticas.
- Recursos generados en desarrollo, WebP locales, fondos de respaldo y texto vivo. CSS para foco, cambio de escena y panel, 180–500 ms con salida suave, respeta reducción. Diálogos nativos para foco y Escape. Estados vacío, error recuperable y confirmación en el mismo panel. Sin 3D, la comparación visual y el vínculo entre foto y pieza priman.

## T-002: Estudio y panel

`/estudio` (Premium Experience) usa los arcos del logotipo como vidriera: seis piezas en arco junto a un titular editorial sobre café oscuro y ámbar. Movimiento: revelado del titular por líneas, profundidad leve en los arcos y capturas reales que crecen al entrar. «Probá tu marca» es la interacción distintiva. El panel (Product) prioriza lectura y densidad, sin efectos.

## T-003: Paredes pintadas (reemplaza la dirección visual anterior)

El usuario consideró genérica la versión crema + serif + arcilla. Dirección nueva: cada ambiente es una pared pintada y los objetos se apoyan directo sobre el piso de piedra, sin tarjetas.

- Color: pared por defecto borravino `#4a151b` (editable desde Identidad), una por categoría en `src/walls.ts`; piso `#d5cac2` tomado del fondo real de las fotos; tiza `#fbf5ee`; tinta `#1b1411`.
- Tipografía: Bricolage Grotesque variable (una sola familia; títulos condensados 75%, peso 700+).
- Firma: la pared cambia de color con la portada, la categoría y el índice «Recorré la casa». La ficha ocupa la pantalla y la foto viaja desde la grilla (GSAP Flip).
- /estudio: el titular es el configurador (el visitante escribe su marca), muestras de pintura para el color y capturas apiladas. GSAP, SplitText y Lenis, sin movimiento con `prefers-reduced-motion`.
- Fotos: `npm run images` agrega margen de piso para que el difuminado del borde no toque el objeto.
- De la guía del usuario se usó GSAP (Flip, ScrollTrigger, SplitText) y Lenis; se descartaron 3D, shaders y familias de componentes: no aportaban a este producto.

## T-005 · Panel

Barra lateral color ciruela, fondo marfil y cifras destacadas con Bricolage Grotesque. La lectura comienza por las ventas del período y sigue con el inventario y la reposición. Cada color del gráfico se acompaña de etiqueta y cantidad. En móvil el menú se pliega y la edición de precio y stock se abre desde la fila. El acceso retoma la fotografía de la sala. Ver [panel](visual-review/panel-vista-1440.jpg) y [vista móvil](visual-review/panel-vista-375.jpg).

## T-006 · Estudio y colecciones

El configurador mantiene la pared de marca y el título editable. La vista previa combina una escena fotográfica con tres piezas del catálogo publicado de Forma. En móvil, los controles de color y rubro comparten una línea para dejar espacio a la escena. El recorrido permite elegir la pantalla de tienda, administración o identidad y ampliarla.

Las 10 colecciones tienen portadas propias. [Contacto de las 72 fotos](visual-review/catalogo-72.jpg). Las imágenes de ambiente se identifican como ilustraciones secundarias. En la ficha se conserva la proporción íntegra de la foto y se termina el movimiento de entrada al seleccionar otra.

## T-008 · Producto sin fondo

La silueta transparente se apoya sobre el color de cada superficie. Los fondos editoriales se mantienen en la portada y las colecciones. La tienda muestra una sombra de contorno independiente de la foto. En catálogo, el puntero o el foco por teclado elevan la pieza suavemente. El configurador acompaña el recambio de productos con una entrada breve. Se respeta la preferencia de movimiento reducido.

## T-009 · Armá tu rincón

Los recortes permiten componer: pared pintada y piso de piedra donde el visitante apoya piezas, con el tamaño calculado desde sus medidas (escena de 360 cm, 220 cm en móvil). Arrastre táctil y con mouse, flechas y Suprimir con teclado, hasta 12 piezas, color de pared, total y alta conjunta en la bolsa. En inicio y en `#Rincón`. Solo participan las fotos de muestra con recorte; una tienda con menos de cuatro no muestra la sección. La escala sale de la medida mayor del texto de medidas: es orientativa y no reproduce perspectiva.
