# Historial de ventas y cierre de caja — 30/10/2026

## Historial

- Diseño oscuro y dorado existente, con resumen compacto, controles táctiles y distribución adaptable a móvil, tableta y escritorio.
- Búsqueda y filtros sobre todo el historial, con 25 órdenes por página. Se elimina el límite anterior de 200 órdenes visibles. Se conserva el comparador de búsqueda tolerante a errores.
- Filtros rápidos de estado y fecha; moneda, marca y ordenación en «Más filtros». Los importes del resultado abarcan todas las coincidencias, no solo la página visible. USD y CUP se mantienen separados.
- Al actualizar, las órdenes permanecen visibles. Las peticiones anteriores se cancelan para evitar que una respuesta antigua sustituya el filtro actual.
- Cada orden muestra cliente, fecha, estado, productos, cantidades e importe neto directamente, sin desplegarla. El formato de registro compacto distribuye esos datos en columnas en escritorio y los reorganiza en móvil. Impresión, devoluciones y comprobante de WhatsApp se conservan.
- Una orden devuelta o anulada no aparece como crédito pendiente. Registrar o revertir un pago requiere confirmación explícita; cancelar la ventana no modifica datos.
- La consulta del cierre desde el historial es de solo lectura: no envía mensajes, no modifica stock y no bloquea ventas.

## Cierre por WhatsApp

El administrador puede escribir **Cerrar caja hoy**. La respuesta es determinista y no consume Gemini. Un cliente no obtiene información financiera con ese comando.

El resumen incluye:

- USD y CUP cobrados, separados por moneda real de pago.
- Devoluciones/ajustes y neto de caja de cada moneda.
- Número y saldo de créditos pendientes de todas las fechas.
- Pantallas de las ventas de hoy, descontando sus devoluciones registradas al corte.
- Modelo con más unidades netas vendidas hoy; los empates se ordenan por importe y nombre.
- Fecha y hora del corte en `America/Havana`.

Los nuevos movimientos de cobro se fechan al producirse. Por ejemplo, cobrar hoy un crédito vendido hace diez días entra en la caja de hoy, sin cambiar la fecha de la venta. Devolver mercancía de una venta aún no cobrada no simula una salida de efectivo.

Las ventas anteriores a esta mejora carecen de una fecha histórica de cobro verificable. Cuando se incluyen, se utiliza su fecha original de venta y el informe lo advierte. No se inventan fechas ni se reescriben masivamente los documentos existentes.

## Solicitud y disponibilidad

El cierre se solicita **a cualquier hora** escribiendo «Cerrar caja hoy» al bot desde un teléfono administrador. Responde a esa conversación con el corte actualizado del día en Cuba. No hay envíos programados ni una hora de cierre automática; las 8:00 p. m. eran solo un ejemplo de cuándo pedirlo.

La PC del bot debe estar encendida, conectada a Internet y con el servicio ejecutándose para recibir y responder por WhatsApp. Abrir la vista previa desde el historial no envía mensajes.

La web puede utilizarse desde otra PC o teléfono; el envío sale por el puente central del negocio. Abrir la web en cada dispositivo no exige instalar otro bot. La entrega de WhatsApp depende de la conexión y del proveedor; «en cola» no significa «leído».

El cierre es informativo: se puede seguir vendiendo después. Cada solicitud produce un corte actualizado, sin limitar las consultas a una por día.

## Organización y verificación

La página coordina filtros, pagos, impresión y devolución. Los registros de órdenes, filtros, resumen y panel de cierre están separados en componentes. Las consultas paginadas, el cálculo de caja y el comando de consulta tienen módulos independientes.

- 95 pruebas automatizadas aprobadas.
- TypeScript sin errores.
- Integración aprobada en una base temporal aislada: paginación sin solapamientos, búsqueda de órdenes antiguas, monedas, cobro tardío de crédito, devolución, acceso privado y cierre manual exclusivo para administradores.
- Las pruebas de integración no enviaron WhatsApp a contactos reales ni modificaron la base comercial.
- Compilación local y compilación de Vercel aprobadas. Publicado en `https://elarca-displayclub.vercel.app/admin/pos/historial`.
- Revisión visual en anchos de 320, 390, 556, 768, 950 y 1280 px sin desbordamiento horizontal. Son pruebas de viewport de navegador; no sustituyen pruebas en dispositivos físicos Android/iOS ni una impresión física.
- Comprobación en producción: 244 órdenes accesibles, páginas de 25 sin solapamiento, navegación al inicio del resultado, vista previa del cierre y consola sin errores observados. Cancelar la confirmación devuelve el foco al botón original sin cambiar el pago.

Capturas: [escritorio](qa-historial-escritorio-2026-10-30.png), [móvil](qa-historial-movil-2026-10-30.png).

La paginación reduce los documentos completos enviados al navegador. Para conservar exactamente la búsqueda tolerante existente, el servidor recorre los campos resumidos de las órdenes que cumplen los filtros; no se presenta como una búsqueda indexada de coste constante para catálogos ilimitados.


## Revisión de diseño: registro compacto y terminología

- Se recupera **PENDIENTE** como estado de pago y «Pendientes» en los filtros y el resumen. No se cambia el estado almacenado ni las reglas financieras.
- Se sustituyen las tarjetas de ancho completo con contenido oculto por un registro continuo con separadores y columnas alineadas: orden/cliente, productos/cantidades y total/acciones.
- Todos los productos se muestran al cargar la orden, incluidos cantidades, calidad y unidades devueltas. No se recortan nombres ni se limita el listado a los primeros productos.
- La información complementaria y las acciones menos frecuentes están en el botón «Información y acciones». Los productos no dependen de ese botón.
- Resumen superior y filtros más compactos. Los botones de impresión y gestión conservan áreas táctiles de 44 px y nombres accesibles por orden; el selector de impresión se cierra al pulsar Escape o fuera del menú.
- Se conservan las confirmaciones de pago, el cálculo de importes, el buscador, la paginación y las devoluciones. El cierre continúa siendo exclusivamente a petición.
