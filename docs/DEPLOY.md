# Publicar la tienda

Nada de esto se ejecutó todavía: no hay dominio, hosting ni cuentas de proveedores. El contenedor no se construyó.

## Requisitos

- Un servidor con Docker (o Node 24.14+) y un disco persistente para la base.
- Un dominio con HTTPS delante (Caddy, Nginx o el proxy del proveedor) que conserve el encabezado `Host`.

## Variables

| Variable | Para qué |
| --- | --- |
| `PUBLIC_URL` | Dirección pública, por ejemplo `https://tienda.ejemplo.com`. Obligatoria fuera de este equipo: habilita ese host, cookies `Secure` y HSTS |
| `HOST`, `PORT` | Dónde escucha. En contenedor, `0.0.0.0` |
| `DATABASE` | Archivo SQLite. En contenedor, `/data/forma.sqlite` |
| `RESEND_API_KEY`, `MAIL_FROM` | Envío de correos con Resend, desde un dominio verificado |
| `MP_TOKEN_<TIENDA>` | Token de Mercado Pago por tienda: `MP_TOKEN_FORMA`, `MP_TOKEN_CASA_SUR` |

Los secretos se cargan en el panel del proveedor. No van en el repositorio ni en la base.

## Contenedor

```powershell
docker build -t forma-tienda .
```

```powershell
docker run -d -p 127.0.0.1:4173:4173 -v forma-data:/data -e PUBLIC_URL=https://tienda.ejemplo.com forma-tienda
```

Crear o renovar la clave de una tienda dentro del contenedor:

```powershell
docker exec -it <contenedor> node scripts/store.ts forma "Forma"
```

## Copias de seguridad

`npm run backup` escribe una copia consistente en `.data/backups/` (o en `BACKUPS`) sin detener la tienda. Programalo a diario y copiá el archivo a otro lugar. Para restaurar: detener la tienda, reemplazar el archivo de `DATABASE` y volver a iniciar.

## Antes de abrir

1. Completar en «Ajustes» correo, WhatsApp, datos de transferencia, envíos y **textos legales revisados por un profesional**: los incluidos son modelos.
2. Confirmar con un contador facturación, impuestos y los requisitos vigentes de defensa del consumidor (incluido el botón de arrepentimiento).
3. Hacer una compra real de bajo monto con Mercado Pago y comprobar que el pedido pasa a «pagado» y que llegan los correos.
4. Borrar o reemplazar el catálogo de muestra.

## Límites conocidos

- Una sola instancia: sesiones y límites de frecuencia viven en memoria, y son por tienda, no por visitante. Con tráfico alto, sumar límite por IP en el proxy.
- Sin facturación electrónica ni integración con operadores logísticos: las tarifas son por rango de código postal.
- Mercado Pago no verifica la firma del aviso; vuelve a consultar el pago a la API antes de marcarlo.
