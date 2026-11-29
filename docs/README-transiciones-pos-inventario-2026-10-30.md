# Transiciones del POS y del inventario — 30/10/2026

## Selectores

USD/CUP, tanto en la cabecera como en la orden, y Stock/Mermas utilizan un indicador dorado único que se desliza entre dos opciones de tamaño estable. El desplazamiento dura 220 ms y se puede invertir durante la animación: no hay una cola de cambios pendientes.

Los botones conservan sus nombres accesibles, `aria-pressed`, navegación nativa de teclado y bloqueo durante el registro de una venta.

## Precios y total

Antes, intercambiar un importe corto en USD por otro más largo en CUP cambiaba la distribución de los precios y podía desplazar tarjetas o controles. Ahora se reserva el espacio de ambas presentaciones, incluyendo número y unidad, manteniendo sus medidas al alternar.

Solo se muestra y anuncia el importe vigente. Las medidas auxiliares son invisibles y están excluidas de lectores de pantalla. La cifra y su unidad permanecen juntas. La aparición del nuevo importe utiliza una transición de 160 ms.

Los valores financieros y la moneda seleccionada se actualizan inmediatamente. No se interpolan cifras, no se retrasa el estado y no se modifican tasas, redondeos, stock ni el registro de ventas.

## Vistas del inventario

El contenido de Stock y Mermas entra durante 200 ms con un desplazamiento de 5 px y una aparición gradual. El selector permanece fuera de esa región para conservar foco y posición. La región reserva al menos una altura de viewport para evitar que una vista corta encoja bruscamente la página.

No se conservan dos formularios o dos listas activas simultáneamente. Las búsquedas y filtros mantienen su comportamiento y sus valores al volver a Stock.

## Accesibilidad y compatibilidad

`prefers-reduced-motion: reduce` desactiva los movimientos y las animaciones de importes. Se utiliza CSS, sin añadir dependencias ni exigir APIs experimentales del navegador.

## Verificación

- TypeScript y 99 pruebas aprobados, incluyendo comprobación del importe visible principal y equivalente para USD/CUP.
- En el catálogo cargado durante la revisión, 227 tarjetas conservaron altura y posición al alternar moneda a 320, 390, 556, 903, 1024 y 1280 px. Sin desbordamiento horizontal observado.
- Total de una orden temporal: 20 USD / 17.400 CUP. La altura del resumen fue idéntica antes y después del cambio en todos los tamaños comprobados: unos 143 px a 320, 97 px a 390 y 103 px a 903/1280.
- Alternar rápidamente la moneda conserva el último valor seleccionado y el importe correcto.
- Alternar rápidamente Stock/Mermas conserva la última vista, el foco en su botón y las dimensiones/posición del selector.
- El carrito temporal se vació sin registrar ventas ni imprimir tickets.
- Compilación de Vercel aprobada y cambios publicados. En producción se comprobaron de nuevo 227 tarjetas: ninguna cambió de altura o posición al alternar moneda; el indicador utiliza 220 ms.

Capturas: [POS](qa-transiciones-pos-2026-10-30.png) y [vistas del inventario](qa-transiciones-inventario-2026-10-30.png).

La revisión visual se realizó en navegador Chromium con distintos tamaños de viewport. No sustituye una comprobación en dispositivos físicos Android/iOS.
