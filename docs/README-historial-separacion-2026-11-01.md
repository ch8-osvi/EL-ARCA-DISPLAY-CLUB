# Separación visual de órdenes

Cada orden del historial tiene ahora su propio borde completo, fondo y esquinas redondeadas, con 12 px de separación entre tarjetas. Se elimina el contenedor común que hacía parecer que varias ventas pertenecían a una sola orden. La cabecera de columnas de escritorio permanece alineada y separada del contenido.

El interior conserva su tamaño compacto. El borde interno de productos continúa distinguiendo las piezas del encabezado de su propia orden. Los menús desplegables no se recortan; los datos, estados PAGADA/PENDIENTE/DEVUELTA, impresión, pagos y devoluciones mantienen su comportamiento.

Cambio limitado a clases de presentación en `SaleHistoryRow.tsx` y `/admin/pos/historial/page.tsx`. Sin cambios en consultas, importes o escrituras.

Verificación: suite existente, tipos y compilación; vista estática generada desde el componente real con órdenes sintéticas pagada, devuelta y pendiente. No se escriben ventas ni se envían mensajes. La revisión responsive comprueba bordes individuales y separación sin desbordamientos.

Resultados: 148 pruebas aprobadas y compilación con tipos correcta. Se verificaron 360, 390, 629, 768, 1024 y 1440 px: sin desbordamientos y con 12 px entre órdenes. Publicación `EVhPTTRTiBfRJ4ga2S7pRGWoBvgu`, dominio habitual. Captura de datos sintéticos: `qa-historial-tarjetas-separadas-2026-11-01.png`; medidas: `qa-historial-separacion-responsive-2026-11-01.json`. Sin cambios de lógica ni datos reales.
