# Recortes de producto · Forma

Los originales de catálogo se conservan en `originals` y en los WebP de `public/media`. Se generaron versiones de las planchas con **ImageGen integrado**, en modo de edición con `transparent_background=true`. La carpeta `originals/recortes` contiene esas planchas RGBA. El proceso es generativo y puede variar los matices, detalles o texturas. Para evaluar colores y especificaciones comerciales hay que revisar las fotos del proveedor.

## Archivos para uso en la página

- La carpeta [public/media/recortes](../public/media/recortes) contiene los archivos WebP individuales. Cada uno usa el identificador de la pieza como nombre. La versión para animar el sillón es `/media/recortes/nube.webp`.
- Las fotos de ambiente, capturas de interfaz y subidas de comercios mantienen sus fondos. El editor conserva la referencia al original. La tienda usa `ProductPhoto` para seleccionar la variante y volver al original si no se puede cargar.
- Las sombras se aplican en CSS y siguen la silueta. El archivo no incluye una superficie ni una sombra de suelo. La interacción de elevación respeta la preferencia de movimiento reducido.

## Exportación reproducible

Con Node y las dependencias del proyecto instaladas, ejecutar `npm run cutouts` para separar los cuadrantes, comprobar el canal alfa y exportar cada pieza. Se usa [el mismo orden de cuadrantes](../scripts/sheets.mjs) que en las planchas con fondo. La salida PNG se prepara en `.data/recortes-png`. Compartir solo las imágenes exportadas. La carpeta superior contiene datos privados.

Ejecutar `node scripts/preview-cutouts.mjs` para crear la [vista de control en cuatro fondos](visual-review/recortes-72.jpg). Luego ejecutar `npm run build` para actualizar la tienda.

## Prompt común de edición

Se usó cada plancha original como única referencia para su propia edición.

> Background extraction only, preserve the original product photos. This is a square catalog sprite sheet with four independent product photos in a 2 x 2 grid. Remove ALL of the beige background, ground plane, ALL cast shadows and reflections on the ground. Return true RGBA transparency, including any empty space between legs, handles, stems, wires and leaves. NO checkerboard, no borders, no drop shadows, no floor. Preserve EXACTLY each object, all contours, material, colors and details, original angle, lighting, size, shape and location. Keep all FOUR isolated objects fully visible, centered on their original quadrants, with a completely transparent gap running through BOTH centerlines of the canvas. No changes or additions. Retain fine details and smooth antialiased edges.
