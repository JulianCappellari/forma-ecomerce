# Forma · Demo comercial local
**Hipótesis**. Un comercio que evalúa contratar una tienda quiere recorrer la misma experiencia que su comprador. Para mostrar diseño y utilidad en minutos, usamos una casa de diseño argentina ficticia y un catálogo de 12 productos. Sin resultados de mercado atribuidos.
## MVP y aceptación
El visitante anónimo es el único actor web. El operador local cambia el catálogo en código.
- RF-01. Al recorrer ambientes o categorías puede abrir la pieza señalada, ver precio ARS, materiales y medidas y volver. Puede consultar servicios antes de comprar.
- RF-02. Al buscar sin tildes, filtrar u ordenar obtiene coincidencias o una forma de volver a empezar. Favoritos y bolsa sobreviven a recarga si hay almacenamiento disponible.
- RF-03. Al agregar, quitar o cambiar cantidades se actualizan total y entrega. Solo referencias conocidas y cantidades enteras de 1 a 9 por pieza.
- RF-04. El visitante elige retiro o envío, revisa y confirma una demostración sin cargos. Formulario de ejemplo validado localmente. Solo se mandan referencias, cantidades, entrega, total esperado y clave de intento. El servidor comprueba el importe, persiste un pedido anónimo y entrega comprobante. Repetir el intento no duplica. Un error conserva la bolsa. Ningún visitante puede leer o editar pedidos persistidos por API.
- RNF. Teclado y táctil de 375 a 1440 px, meta WCAG AA, movimiento reducido. Objetivo inicial JS comprimido <150 kB y recursos iniciales <1.5 MB. Sin secretos ni servicios pagos.
## Decisiones y evolución
React y TypeScript con Vite para compartir dominio y mantener estado entre paneles. HTML estático complicaría el flujo. SSR puede sumar SEO cuando exista un catálogo público. Node local y SQLite permiten probar persistencia y reintentos con una sola instalación. Sin integraciones, IA en ejecución, cuentas, búsqueda compleja ni escala distribuida.
Antes de comercializar, definir marca, derechos, inventario real, políticas, privacidad y canales de contacto. Después integrar pagos, logística y gestión autenticada con pruebas específicas, SEO y despliegue presupuestado aparte.

## Incremento T-002 (reemplaza los límites anteriores sobre panel, stock y catálogo)

Actores: visitante, administrador de una tienda (clave propia) y prospecto del servicio.

- RF-05. El administrador entra con la clave de su tienda y gestiona productos, fotos, precios, stock, publicación e identidad. No accede a otra tienda.
- RF-06. Cada pedido descuenta stock una sola vez; no se vende más de lo disponible; cancelar lo devuelve.
- RF-07. Estados de pedido: Pendiente, En preparación, Enviado o Entregado, Cancelado, sin saltos.
- RF-08. En /estudio el prospecto recorre la propuesta, previsualiza su marca y deja una consulta con consentimiento. El operador la lee con `npm run leads`.
- Catálogo de muestra: 48 productos en 10 categorías.

Fuera de alcance: cobros, envíos, correos, despliegue y cuentas de comprador.

## Incremento T-004 (reemplaza el «fuera de alcance» anterior)

Pedido del usuario: «aplica todas» las funciones faltantes.

- RF-08. El pedido guarda nombre, correo, teléfono y domicilio; medio de pago (transferencia, efectivo solo con retiro, Mercado Pago) y aceptación de términos.
- RF-09. Envío por rango de código postal con tarifa general y gratis desde un monto; cupones por porcentaje o monto; total calculado en el servidor.
- RF-10. Categorías, variantes con stock, hasta 7 fotos, precio anterior, contacto, envíos y textos legales editables por tienda.
- RF-11. Cuentas, recuperación de clave, seguimiento por código y correo, botón de arrepentimiento, WhatsApp, enlaces por producto y SEO.
- RF-12. Métricas, exportación CSV, registro de pagos y lista de correos en el panel.

Fuera de alcance: facturación electrónica, operadores logísticos, despliegue. Sin verificar contra proveedores reales: Mercado Pago y envío de correos.

## T-005 · Continuación del panel

- RF-13. En Forma local, crear la primera clave una sola vez. Mantener el acceso separado por cliente.
- RF-14. Consultar ventas, cobros y ticket medio en períodos de 7, 30 y 90 días. Mostrar la distribución del inventario publicado y avisar cuando queden tres unidades o menos.
- RF-15. Filtrar productos, editar precios y existencias desde el celular, buscar y exportar pedidos filtrados y previsualizar la marca.
- RF-16. Entregar 72 productos ilustrados en 10 categorías. Mantener sin cambios los productos existentes al ampliar la demo.
