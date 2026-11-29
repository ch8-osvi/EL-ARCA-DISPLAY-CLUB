# Panel, inventario y POS compacto — 30/10/2026

## Panel administrativo

- Se elimina el contador de modelos de la cabecera. Los recuentos del catálogo y de sus filtros se conservan.
- Texto del bloque principal: «Gestión del catálogo. Administra productos, precios y existencias. Importa o exporta el catálogo en Excel (.xlsx).»

## Vistas del inventario

- Agregar Producto es una acción separada del selector de vistas.
- Stock Activo y Mermas y Bajas forman un selector único. La opción activa tiene fondo dorado sólido, texto oscuro, icono de selección y `aria-pressed`; la inactiva tiene un estilo neutro.
- Se retira la animación de escala de estos controles.
- Se corrige un filtro oculto: las mermas dependían de la búsqueda escrita en Stock Activo, aunque en la vista de mermas no había un buscador para verla o borrarla. Ahora Mermas muestra sus registros completos. Volver a Stock Activo conserva la búsqueda del inventario.
- El cambio de vista sigue siendo local y no solicita una recarga de los datos.

## POS

- Se retiran los accesos a Inventario e Historial de su cabecera. Se conserva el regreso al panel administrativo.
- En la distribución de una sola columna, la orden tiene un ancho máximo de 672 px y queda centrada, para evitar campos excesivamente anchos.
- Moneda de pago, estado de pago, conexión de impresora y copias están en un único bloque. Usa cuatro columnas cuando el panel dispone de al menos 560 px y dos en espacios menores. La adaptación depende del ancho del panel, no solo del tamaño de la pantalla.
- Observaciones empieza con una fila y puede ampliarse manualmente.
- Total principal y equivalente se muestran juntos, en dos columnas, conservando la jerarquía de la moneda elegida. El resumen ocupa alrededor de 100 px con los importes comprobados.
- Los botones de registrar se colocan juntos cuando el panel tiene espacio y se apilan en móvil.
- Se mantienen los datos de cliente y WhatsApp, las opciones de impresión, las confirmaciones y el comprobante digital. Las observaciones continúan excluidas del mensaje de WhatsApp.

## Verificación

- TypeScript y 98 pruebas aprobados.
- Revisión del POS a 320, 390, 556, 768, 903, 1024, 1280 y 1440 px sin desbordamiento horizontal observado.
- En el ancho de 903 px señalado por el usuario, el panel de la orden dispone de unos 631 px interiores y los cuatro controles se muestran en una fila.
- Comprobación de un carrito temporal: alternar a CUP muestra 9.600 CUP como total y 11 USD como equivalente; se conservan el estado Pendiente, impresora Sistema y tres copias. El carrito se vació sin registrar la venta.
- No se realizaron ventas comerciales, envíos de WhatsApp ni impresiones físicas para esta revisión.
- Compilación de Vercel aprobada y cambios publicados. Comprobación en producción del texto del panel, ausencia del contador de modelos en su cabecera, ausencia de los accesos del POS, cuatro controles alineados a 903 px y selección mutuamente excluyente entre Stock y Mermas.
- Prueba del filtro oculto: escribir una búsqueda sin coincidencias en Stock y cambiar a Mermas sigue mostrando sus registros; regresar a Stock conserva la búsqueda. Se comprobaron las 27 unidades de merma existentes durante la revisión.

Capturas: [panel administrativo](qa-panel-cabecera-2026-10-30.png), [POS a 903 px](qa-pos-compacto-903-2026-10-30.png), [Stock Activo](qa-inventario-vista-stock-2026-10-30.png) y [Mermas y Bajas](qa-inventario-vista-mermas-2026-10-30.png).

La revisión responsive se realizó con tamaños de navegador; no se presenta como una prueba en hardware físico Android/iOS.
