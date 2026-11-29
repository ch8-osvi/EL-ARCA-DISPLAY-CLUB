# Calidades por categoría y alta contextual — 30/10/2026

## Opciones del formulario

| Categoría | Calidades predefinidas |
| --- | --- |
| Baterías | ORIGINAL, AAA, EVERIZ CERTIFICADAS, NEXCORE DIAGNOSTICO |
| Repuestos | ORIGINAL, AAA |
| Accesorios y herramientas | ORIGINAL, AAA |
| Pantallas | ORIGINAL C/M, ORIGINAL, INCELL C/M, INCELL, OLED, AMOLED y especificación personalizada |

Se retiran COMPATIBLE y las denominaciones genéricas de las opciones predefinidas. Los nuevos productos fuera de Pantallas utilizan únicamente las opciones de su categoría. Al editar un producto histórico con otra calidad, su valor actual se muestra explícitamente para que editar el precio o el stock no sustituya su identidad sin intención.

No se modifican masivamente los productos existentes, no se fusionan variantes y no se cambian sus cantidades ni precios.

## Corrección del alta de baterías

Después de guardar, el formulario restablecía siempre ORIGINAL C/M. Si conservaba Baterías como categoría, la calidad seleccionada internamente podía no coincidir con las opciones visibles. Ahora abrir, cambiar de categoría y restablecer después de guardar utilizan la calidad inicial correspondiente: ORIGINAL para baterías, repuestos y accesorios.

Al pulsar Agregar producto se abre un formulario nuevo con la categoría del filtro activo. Todo el catálogo utiliza Pantallas. Los campos del alta anterior se limpian y el stock inicial vuelve a una unidad. La categoría sigue siendo editable antes de guardar.

## Etiquetas

NEXCORE DIAGNOSTICO usa la misma familia violeta que OLED, incluido OLED SOFT 120HZ DIAG. La regla es compartida por las tarjetas públicas, la tabla del catálogo, las tarjetas administrativas, el inventario y la selección de productos del POS. La calidad escrita sigue visible: el color no sustituye el nombre de la variante.

Las reglas anteriores para ORIGINAL, C/M e INCELL se conservan.

## Verificación

- 98 pruebas aprobadas, incluidas las opciones exactas de cada categoría, los valores iniciales al alternar filtros y los colores de calidad.
- TypeScript aprobado.
- Comprobación local de abrir/cancelar el formulario desde las cinco categorías y de cambiar de Pantallas a Baterías dentro del formulario.
- Baterías ofrece exactamente las cuatro opciones solicitadas y selecciona ORIGINAL; Repuestos y Accesorios ofrecen ORIGINAL/AAA.
- Formulario a 390 px sin desbordamiento horizontal; NEXCORE muestra el color violeta en inventario.
- Estas comprobaciones del navegador no crearon productos ni cambiaron stock comercial.
- Compilación de Vercel aprobada y cambios publicados. Verificado en producción: alta desde Baterías con ORIGINAL y sus cuatro opciones; NEXCORE y OLED SOFT 120HZ DIAG comparten la etiqueta violeta. Consola sin errores observados.

Capturas: [alta de batería](qa-alta-bateria-2026-10-30.png) y [variantes NEXCORE/EVERIZ del mismo modelo](qa-baterias-calidades-2026-10-30.png).
