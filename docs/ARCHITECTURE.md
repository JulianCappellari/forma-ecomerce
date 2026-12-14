# Arquitectura de la demo

El navegador ejecuta una SPA en React 19 y TypeScript. main gestiona rutas por hash y un diálogo nativo. Showroom vincula fotos con productos. Products lista, busca y ordena. useShop valida al restaurar estado local. Bag arma el pedido. catalog comparte las reglas entre navegador y Node. Vite empaqueta, Fontsource ofrece fuentes locales OFL, Lucide los iconos y Sharp exporta los WebP. Los avisos de Vite sobre directivas de cliente de Lucide no afectan la SPA observada. No hay componentes de servidor.
 
## Datos y límites de confianza

- Node escucha en loopback. Solo sirve la portada, la marca y ficheros de assets y media de dist mediante lista permitida. Política de contenido de origen propio. Validación de Host, Origin cuando está presente, tipo JSON y tamaño máximo de 4096 bytes. Límite global de 100 operaciones por minuto apropiado solo para uso local.
- Visitante anónimo con permiso exclusivo de creación. POST /api/orders recibe key UUID v4, lines con id y qty, delivery pickup o shipping y total entero ARS esperado. El servidor no acepta pagos, precios unitarios, datos de contacto ni estados del cliente. Comprueba los artículos y recalcula precios y envío.
- SQLite almacena un snapshot inmutable de precios, piezas, entrega e importes en una única inserción parametrizada. Clave primaria por intento y referencia única. La recuperación verifica que la instantánea no cambió. 201 al crear, 200 al repetir, 400 datos erróneos, 403 origen, 405 método, 409 total o intento incompatible, 413 tamaño, 415 formato, 429 frecuencia y 500 persistencia. No se expone una vista de pedidos. Quien accede al directorio local puede ver los datos de demostración.
- No hay reserva real de stock, transacción financiera ni identidad verificada. La idempotencia se aplica al mismo intento. El carrito depende del almacenamiento de ese navegador, sin sincronización entre pestañas. No se guardan secretos. No exponer el servidor directamente a internet.
- Dependencias de ejecución revisadas en npm, sin scripts de instalación ejecutados. Sharp, Playwright, axe y Prettier son herramientas locales de desarrollo. Node 24 y SQLite evitan una base externa. Para producción evaluar inventario, autenticación y permisos de operador, pasarela con confirmación de servidor, gestión de datos y costos de hosting. No se desplegó nada.

## T-002: varias tiendas y panel (reemplaza lo anterior sobre rutas y permisos)

- Superficies separadas por chunk: `/` y `/t/:tienda` (Store), `/admin/:tienda` (Admin), `/estudio` (Studio con GSAP ScrollTrigger, SplitText y Lenis; se omiten con movimiento reducido).
- SQLite: stores, products (versión y stock), photos, orders, leads. Migración aditiva e idempotente en `server/data.ts`.
- API: `GET /api/store/:s`, `POST .../orders|login|logout`, `GET .../admin`, `PUT .../admin/product|brand`, `PATCH .../admin/order`, `POST .../admin/photo`, `POST /api/lead`.
- Claves con scrypt y sal; sesiones en memoria de 8 h (reiniciar cierra sesión); cookie HttpOnly, SameSite=Strict, limitada a la ruta de la tienda. Escrituras con Origin propio. Límite de intentos por tienda.
- Concurrencia: transacciones `BEGIN IMMEDIATE`, descuento condicional de stock y versión optimista (409).
- Fotos: JPG, PNG o WebP por firma, 2 MB, 100 por tienda, nombre generado por el servidor.
- Riesgos aceptados solo en local: sin TLS ni atributo Secure; un tercero con acceso podría bloquear temporalmente el login; las fotos se sirven públicas por URL no adivinable; sin retención ni borrado automático de consultas.

## T-004: funciones de tienda completa (reemplaza lo anterior sobre datos del comprador, pagos y rutas)

- Servidor: `app` (rutas), `data` (esquema, productos, marca), `orders` (cotización, pedidos, arrepentimiento), `settings`, `accounts`, `payments`, `mail`, `seo`. Los pedidos ya contienen datos personales.
- Tablas nuevas: customers, tokens, outbox, withdrawals. Columnas nuevas: stores.settings, orders.customer|method|paid|account.
- Precios, envío y cupón se calculan en el servidor; el cliente manda el total esperado y recibe 409 si cambió.
- Una cuenta solo ve pedidos hechos con su sesión, nunca por coincidencia de correo (no se verifica).
- Enlaces de recuperación: aleatorios, 30 minutos, un solo uso, solo se guarda su hash. El cuerpo de un correo se borra al enviarse; sin proveedor queda en la base.
- Mercado Pago: el aviso solo dispara una consulta a la API; se marca pagado si coinciden referencia, estado, moneda y total. Token por variable de entorno.
- `PUBLIC_URL` habilita el host público, cookies Secure y HSTS. Publicación: ver DEPLOY.md.

## T-005 · Administración y catálogo

La primera clave se habilita en el ejemplo Forma cuando el proceso escucha en 127.0.0.1 con la base predeterminada, sin PUBLIC_URL ni modo de pruebas. GET /api/store/forma/admin puede responder con setup. POST /api/store/forma/setup valida el origen, limita intentos y guarda el hash solo si secret sigue nulo. El alta simultánea tiene un único ganador. Las demás tiendas conservan su acceso por CLI.

server/collection.ts agrega 24 referencias a la semilla de nuevas tiendas. scripts/expand-demo.ts aplica la misma colección solo a Forma en una transacción, comprueba las categorías y omite claves existentes. Hacer una copia antes de aplicar. Para revertir, restaurar la copia con servicio detenido solo si no hay operaciones posteriores que preservar.

Admin.tsx y PanelWidgets.tsx usan los datos de la tienda autenticada. La edición rápida comparte las validaciones y el control de versión del editor completo.

## T-006 · Imágenes de catálogo y Estudio

src/collections.ts define once escenas, una general y diez de categoría. scripts/images.mjs exporta los originales. La asociación con la galería de cada ficha exige la foto original de muestra y ausencia de fotos secundarias propias. No se escriben registros de tiendas para adjuntar campañas. Se respetan las galerías personalizadas.

La grilla completa muestra todas las coincidencias. Solo las fotos locales de muestra se solicitan de inmediato en el catálogo, con un costo aproximado de 2,12 MB para las 72 fotos antes de caché. Las subidas de clientes mantienen carga diferida. Studio.tsx lee el catálogo público de Forma, enlaza las piezas publicadas y ofrece reintento si falla la consulta.

## T-008 · Variantes con transparencia

El componente ProductPhoto conserva la foto provista por la API y selecciona el WebP transparente solo si la URL coincide con la foto local de muestra del mismo identificador. Al fallar el recorte, vuelve a la foto original sin reiterar la solicitud. No requiere migración ni cambios de claves o datos. Se mantienen los originales con fondo en el editor. La grilla de 72 variantes suma 3,61 MB antes de caché. Ver [recortes](RECORTES.md).
