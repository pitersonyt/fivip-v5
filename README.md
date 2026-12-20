# FIVIP V5

### API oficial ZOOM (consulta supervisada)

En el panel administrativo **Encomiendas → Guías ZOOM**, se puede comprobar una guía V6 ya registrada cuando estén configuradas estas variables del servidor: `ZOOM_TRACKING_ENDPOINT` (URL HTTPS de producción del método `getInfoTracking` confirmada por ZOOM) y `ZOOM_CUSTOMER_CODE` (código numérico del cliente titular de las guías). No usar valores de ejemplo ni sandbox con envíos reales. La consulta no registra ni cambia estados y no envía notificaciones. No se habilitará la sincronización periódica hasta comprobar respuestas reales y los datos de ubicación/fecha necesarios para los hitos. Documentación: https://zoom.red/api-documentacion-zoom-envios/ y https://documenter.getpostman.com/view/6789630/S1Zz6V2v.
