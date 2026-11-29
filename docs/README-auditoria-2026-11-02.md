# Auditoría del 2 de noviembre de 2026

## Estado consolidado al 3 de noviembre

**175 pruebas aprobadas**, TypeScript y compilación de producción aprobados. La integración dirigida y la integración conjunta completa terminaron con salida 0, usando bases temporales eliminadas al finalizar. Se verificaron en navegador catálogo, acceso, alta, Excel, POS, devoluciones, historial, chat, borradores de campañas, ocultos, duplicados y etiquetas; los bloques siguientes detallan el alcance real de cada recorrido.

Mejoras principales: validación y seguridad de sesiones/API, operaciones y registros atómicos, protección contra repeticiones, información clara ante errores, recuperación de escrituras del historial de mensajería, índices de consultas, diálogos con manejo de foco y paginación de movimientos antiguos. El catálogo y la tasa del POS cargan de forma independiente.

Los cambios están en el proyecto local y se conservaron las modificaciones previas. No hay despliegue realizado, comunicaciones reales enviadas ni pruebas de impresoras físicas. La auditoría sigue activa: estos resultados no son una garantía de ausencia total de defectos. Próximo recorrido: formularios de ajuste/edición/eliminación del inventario y cierre de su accesibilidad.

## Cambios de esta revisión

- **Acceso administrativo:** errores de configuración, base de datos o firma de sesión devuelven 503; JSON inválido devuelve 400 y contraseña incorrecta 401. El bloqueo por intentos incluye `Retry-After`. Cerrar sesión informa un fallo de revocación sin afirmar que terminó correctamente.
- **Feedback del panel:** muestra el motivo recibido del servidor, distingue problemas de conexión y evita repetir el envío mientras verifica el acceso. Las comprobaciones de sesión y acceso tienen un límite de espera de 15 segundos.
- **Limitador concurrente:** recupera colisiones al crear el primer contador de una ventana; cuenta el intento y conserva el límite. Otros errores no se silencian.
- **Seguridad:** rechaza peticiones identificadas por el navegador como `cross-site`, incluso sin `Origin`; valida el formato numérico de la caducidad de las sesiones. Cabeceras contra interpretación de MIME y enmarcado, restricciones de objetos/base URI, permisos de cámara/micrófono/geolocalización y política de referencia. Las páginas administrativas llevan instrucciones para evitar indexación y caché compartida.
- **Recuperación:** pantalla de error con reintento y enlace al catálogo; recuerda revisar el estado de una operación antes de repetirla. No expone detalles internos del error.
- **Mantenimiento:** workflow de GitHub Actions con permisos de lectura, Node 24, instalación reproducible de web y puente, pruebas y compilación. Está preparado localmente; no se ha ejecutado en GitHub.
- **Verificación aislada:** `NEXT_DIST_DIR` permite compilar y arrancar en otro directorio, evitando mezclar artefactos de desarrollo y producción. El valor normal sigue siendo `.next`. Los directorios alternativos quedan fuera de Git y del envío a Vercel.

## Evidencia

- Estado inicial: 148 pruebas aprobadas.
- Estado posterior: **151 pruebas aprobadas, cero fallos**. Se agregaron casos de origen, carrera del limitador y errores de autenticación.
- `npm run typecheck`: aprobado.
- Compilación inicial de producción: aprobada, 17 páginas generadas. La comprobación HTTP detectó después artefactos mezclados con desarrollo; se preparó una compilación aislada para repetirla.
- `npm audit` de web: **0 vulnerabilidades conocidas reportadas** (203 dependencias).
- `npm audit` del puente: **0 vulnerabilidades conocidas reportadas** (217 dependencias). Esto no garantiza ausencia de vulnerabilidades desconocidas ni sustituye la revisión del código.
- Registros de ejecución: `scratch/audit-2026-11-02-*`.
- Compilación aislada posterior: aprobada. Ocho comprobaciones HTTP aprobadas sobre el servidor de producción local: portada y acceso administrativo 200, página inexistente 404, tres APIs privadas 401, redirección administrativa 307 y login desde origen ajeno 403. Se verificó también `nosniff` en las siete primeras respuestas.
- Integración con Atlas: finalizó correctamente en base temporal aislada, incluyendo la limpieza final (código de salida 0).

## Pendientes y límites

La conexión inicial a Atlas desde el entorno restringido falló. La revisión automática rechazó el primer reintento ampliado; después de aportar evidencia del aislamiento (nombre aleatorio nuevo, sustitución previa del nombre de base y comprobaciones antes de operar/eliminar), autorizó la prueba. La ejecución posterior conectó y verificó ventas y anulaciones concurrentes, rollback, roles, categorías, importación, idempotencia de cobros/devoluciones, historial paginado, cierre de caja, recibos y fotos contra esa base temporal. El resultado final y la limpieza se registran en `scratch/audit-2026-11-02-integration-retry.log`.

No se ha desplegado esta entrega ni enviado mensajes de WhatsApp. Se conservaron los numerosos cambios locales anteriores; el diff completo del repositorio incluye trabajo previo a esta revisión. La auditoría integral sigue abierta: estos resultados no certifican que todo el código esté perfecto.

Próximas áreas de revisión: interacción visual en escritorio y móvil, accesibilidad de formularios y modales, perfilado del catálogo y las consultas agregadas, recorridos de campañas/chat y revisión detallada de entradas de cada API. Las ocho comprobaciones HTTP no sustituyen estos recorridos.

## Cómo revisar

1. En el panel administrativo, probar contraseña incorrecta y servidor no disponible: los mensajes deben distinguir ambos casos.
2. Ejecutar `npm test` y `npm run typecheck`.
3. Para aislar una compilación en PowerShell: `$env:NEXT_DIST_DIR='.next-audit'; npm run build`; arrancar con la misma variable y `npm start -- --port 3101`.
4. Verificar catálogo, páginas administrativas, móvil y flujos con datos antes de publicar.

## Segundo bloque: catálogo, accesibilidad y rendimiento

- Los selectores de calidad y orden tienen nombres accesibles. Limpiar búsqueda es un botón explícito, con nombre para lectores de pantalla.
- El contador anuncia cambios mediante un estado accesible y muestra «Actualizando catálogo…» mientras carga.
- Se distinguen los estados de conexión fallida, catálogo sin existencias y búsqueda sin coincidencias; el texto utiliza «repuestos» para cubrir todas las categorías.
- «Restablecer Búsqueda» también reinicia la categoría. Antes podía dejar al usuario atrapado en un filtro de categoría sin resultados.
- El ranking de popularidad se comparte entre peticiones concurrentes y se conserva 30 segundos por proceso. Precios, stock, visibilidad y productos se leen de la base en cada solicitud. Los errores del ranking no se guardan. Las etiquetas de popularidad pueden reflejar las ventas de hasta 30 segundos antes.

Verificación del segundo bloque: **153 pruebas aprobadas**, TypeScript y compilación de producción aprobados. Las dos pruebas nuevas verifican concurrencia, caducidad y recuperación tras fallo del ranking. Navegación real: catálogo recuperado tras reintento con 227 referencias, búsqueda XR, búsqueda inexistente dentro de Baterías y restablecimiento completo comprobado (227 resultados y categoría Todo seleccionada). Los nuevos nombres de los selectores aparecen en el árbol accesible. Sin errores ni advertencias en consola durante la revisión. Sin desbordamiento horizontal en las medidas de 390 y 1440 píxeles. Esto no equivale todavía a revisar todas las pantallas administrativas.

Medición HTTP local posterior al cambio: 4463 ms, 1329 ms y 1287 ms para tres consultas consecutivas, todas con 227 referencias. La primera incluye el cálculo inicial; las posteriores reutilizan el ranking. No se atribuye toda la variación a la caché ni se extrapolan estos tiempos a producción. Evidencia en `scratch/audit-2026-11-02-b2-performance.json`, `scratch/audit-2026-11-02-b2-tests.log` y `scratch/audit-2026-11-02-b2-build.log`.

La integración completa del primer bloque se ejecutó antes de este cambio de ranking. La nueva caché tiene pruebas aisladas y comprobación HTTP con datos reales de lectura; no se repitió toda la integración de escrituras por este cambio.

## Tercer bloque: entradas de inventario y coherencia de auditoría

- **Reintentos de entradas manuales:** el formulario conserva un identificador mientras el contenido no cambia. La API lo guarda con la huella de la solicitud en el movimiento de stock. Dos solicitudes iguales devuelven la misma operación y suman una sola vez; reutilizar el ID con otra cantidad devuelve 409. Se conserva la compatibilidad con clientes anteriores que no envíen identificador; esos clientes deben migrar al nuevo mecanismo para obtener esta garantía.
- **Feedback de conexión:** una respuesta perdida invita a reintentar en el mismo formulario. Si se cierra o recarga el formulario, el identificador se pierde y se debe revisar primero el historial. El mensaje de la pantalla explica esta limitación. No se afirma protección entre recargas completas.
- **Integridad:** se valida que el stock resultante sea un entero seguro. El índice único y disperso del identificador conserva los movimientos anteriores sin ese campo.
- **Información comercial del bot:** el cambio de datos y su registro de auditoría se guardan en una transacción. Un fallo del registro revierte el cambio en lugar de devolver un error después de haberlo guardado parcialmente.
- **Validación:** stock, tasa, chat y conocimiento comercial rechazan JSON malformado o estructuras inválidas con 400. El chat limita los identificadores de conversación y operación antes de llamar a los servicios.

Evidencia: **158 pruebas aprobadas**, TypeScript y compilación aprobados. La integración completa volvió a terminar con salida 0 e incluye ahora una entrada concurrente real de stock, un solo movimiento y rechazo de reutilización con distinta cantidad. Además, `scripts/verify-admin-resilience.cjs` verificó en otra base temporal la concurrencia del stock y el rollback real de conocimiento comercial al simular un fallo de auditoría; después comprobó el guardado correcto con un único registro de auditoría. Ambas bases temporales se eliminaron al finalizar. No se enviaron mensajes ni se modificaron los datos del negocio.

Registros: `scratch/audit-2026-11-02-b3-tests-final.log`, `scratch/audit-2026-11-02-b3-build.log`, `scratch/audit-2026-11-02-b3-integration.log`, `scratch/audit-2026-11-02-b3-admin-integration.log`. La prueba dirigida se puede repetir con `node scripts/verify-admin-resilience.cjs` en un entorno autorizado con Atlas.

## Cuarto bloque: diálogos y feedback administrativo

- El cierre de sesión solo redirige cuando el servidor confirma la revocación. Un fallo conserva la pantalla y comunica que hay que reintentar; no afirma que la sesión ya terminó.
- El acceso alternativo de WhatsApp muestra el error del servidor y bloquea envíos repetidos mientras comprueba el acceso.
- Alta de producto e importación Excel utilizan un diálogo modal nativo: foco contenido, Escape cuando no está ocupado, devolución del foco al cerrar, bloqueo del scroll de fondo y altura limitada con scroll interno.
- Los avisos de una operación aparecen dentro del diálogo, por encima del fondo modal. Durante el guardado se bloquean los campos y los botones de cierre.
- Las etiquetas del alta se asocian a sus campos; se añaden límites de longitud, nombre accesible de búsqueda y estados anunciados. La selección de Excel admite teclado.
- Un fallo o cancelación de lectura de archivo Excel libera el estado de procesamiento y permite seleccionar de nuevo el archivo.

Pruebas: 160 aprobadas, incluyendo confirmación estricta del cierre de sesión y errores de acceso por límite de intentos/conexión. La verificación visual se realiza con `scripts/verify-admin-ui-server.cjs`, que usa una base temporal nueva y una contraseña sintética exclusivamente en su proceso, escucha solo en loopback y se excluye del despliegue mediante la regla `scripts/verify-*` existente. Nunca debe utilizarse ese servidor como servidor del negocio. Tras la revisión se cierra mediante su endpoint local de limpieza para eliminar la base temporal.

El formulario de alta del panel estaba sin acceso desde la interfaz. Se añadió «Nuevo producto», que abre el diálogo con la categoría del filtro activo, sin alterar el acceso existente desde Inventario. Las primeras pruebas de teclado detectaron que el diálogo nativo permitía sacar el foco de sus controles al recorrerlos en sentido inverso; se añadió un ciclo explícito de Tab/Shift+Tab entre el primero y el último.

Verificación final del bloque: compilación aprobada y 160 pruebas aprobadas. Se inició sesión con una contraseña sintética en el servidor QA, se abrió el alta, se comprobó el ciclo de foco en ambas direcciones y el retorno al botón de apertura con Escape. En 390×844, el diálogo quedó dentro del viewport (bordes horizontales 16 y 374; documento de 390 píxeles). Se creó un producto sintético de 9,50 USD y dos unidades: se observó el bloqueo de campos durante el guardado y después su aparición en la lista con dos unidades. El diálogo Excel conservó el foco al recorrerlo en sentido inverso y devolvió el foco a «Cargar Excel» al cerrar con Escape. Salir redirigió al catálogo tras la confirmación; navegar después al POS redirigió a la pantalla de acceso. Sin errores ni advertencias de consola en ese recorrido. La base QA se eliminó con confirmación HTTP 200 y el proceso terminó con salida 0.

La URL de navegación de ese servidor de prueba es `http://localhost:3102`: Next valida ese origen. Acceder mediante `127.0.0.1` permite leer la pantalla pero la comprobación de origen rechaza sus mutaciones. El servidor sigue escuchando exclusivamente en la dirección de loopback. No se relajó la protección de origen para la prueba.

Registros: `scratch/audit-2026-11-02-b4-tests-final.log`, `scratch/audit-2026-11-02-b4-build-verified.log`, `scratch/audit-2026-11-02-b4-ui-final.log`. No se probó todavía una importación completa de Excel mediante navegador ni un dispositivo móvil físico.

## Quinto bloque: Excel y conteo de visitantes

- Un Excel con encabezados reconocidos pero sin columna de stock ya no toma por defecto la columna G. Las existencias existentes se conservan y las altas reciben una unidad. El formato heredado sin encabezados mantiene su interpretación anterior.
- La importación de servidor rechaza campos de marca/modelo/calidad que sean objetos, listas, números, nulos o textos excesivos, antes de escribir. El límite del modelo sigue siendo 2000 caracteres; marca y calidad, 200. Se conserva la compatibilidad de valores omitidos y la normalización anterior.
- Los visitantes únicos se cuentan mediante agregación en MongoDB, con permiso para utilizar disco si hace falta; el servidor recibe los contadores, sin descargar la lista completa de identidades. Los recuentos totales y del día conservan el mismo contrato y la zona horaria de La Habana.

Verificación: **161 pruebas aprobadas**, TypeScript y compilación de producción aprobados. La integración dirigida verificó cuatro visitas con tres identidades distintas, tres visitas de hoy con dos identidades, además de los casos anteriores de stock y rollback. Terminó con salida 0 y limpieza de la base temporal.

Se completó ahora la importación real de Excel mediante navegador en otra base QA. El archivo inválido fue rechazado por un precio inválido en la fila 3: el producto anterior continuó en 12 USD y tres unidades y el selector volvió a estar disponible. El archivo válido llevaba columnas reordenadas y una columna NOTAS con 777 y 888, sin columna de stock: el producto existente quedó en 14 USD y tres unidades; el nuevo, en 8 USD y una unidad. Se exportó el catálogo desde la pantalla y se leyó el XLSX descargado: ambos IDs, precios y cantidades coincidieron. Se movió ese archivo sintético desde Descargas a `scratch/qa-export-verified-2026-11-02.xlsx` para que no se confunda con un catálogo comercial. La base QA se eliminó con confirmación HTTP 200 y el servidor terminó con salida 0.

Evidencia: `scratch/audit-2026-11-02-b5-tests.log`, `scratch/audit-2026-11-02-b5-admin-integration.log`, `scratch/audit-2026-11-02-b5-build.log`, `scratch/audit-2026-11-02-b5-ui.log`, los archivos de prueba `scratch/qa-import-valid.xlsx` y `scratch/qa-import-invalid.xlsx`, y la captura siguiente. Los productos de la imagen son datos sintéticos eliminados al finalizar.

![Panel QA tras importar Excel, con stock preservado](qa-auditoria-excel-2026-11-02.jpg)

## Sexto bloque: POS, devoluciones y resultado de impresión

- Las devoluciones esperan ahora el resultado del transporte de impresión Bluetooth/USB. La operación financiera se cierra y el historial se actualiza antes de solicitar la impresión. Un fallo de impresora se comunica como «Devolución registrada; no se pudo imprimir», sin invitar a registrar otra devolución.
- Se controla también una excepción al preparar el comprobante; nunca se atribuye a un fallo de registro financiero después de que la API confirmó el guardado. La función de impresión no modifica ventas.
- El diálogo de devolución utiliza el mismo control modal de teclado, Escape y foco que el alta. Los campos y cierres se bloquean durante la petición, el motivo tiene etiqueta y límite de 1000 caracteres y los botones de cantidad tienen nombres accesibles. El modo de impresión expone su selección mediante `aria-pressed`.
- Un cerrojo inmediato evita dos envíos simultáneos desde el formulario de devolución. Las funciones del carrito también respetan el envío en curso, además de los botones ya deshabilitados. El vaciado tras éxito sigue funcionando.
- Los avisos de respuestas no confirmadas en ventas y devoluciones indican revisar el historial antes de cambiar el contenido o salir; los reintentos conservan su identificador mientras no cambie el contenido. No se afirma conservación del identificador tras recargar la página.

Verificación: **163 pruebas aprobadas**, TypeScript y compilación aprobados. Las nuevas pruebas verifican que la impresión espera al transporte, conserva un resultado fallido, captura una desconexión y dirige los datos al modo elegido. No se probó una impresora física ni se equipara la aceptación de una solicitud con papel impreso.

Recorrido real de navegador en otra base temporal: venta pagada de una unidad a 12 USD con tasa 900, sin imprimir ni enviar WhatsApp; el stock pasó de 3 a 2 y caja mostró 12 USD netos con una sola orden. La devolución completa a stock, con «Sin Ticket», dejó la orden Devuelta, neto de caja cero y stock de nuevo en 3. El historial de movimientos mostró exactamente la salida de una unidad (3→2) y la entrada de la devolución (2→3), con referencia a la orden y motivo. Durante las peticiones se observaron los controles deshabilitados. No aparecieron errores ni advertencias en consola en el recorrido comprobado.

El diálogo de devolución cabe en 390×844: bordes horizontales 16–374 y verticales aproximadamente 58–786, sin desbordamiento horizontal. Se guardaron capturas de ese diálogo y del historial tras devolver. La base temporal se eliminó con HTTP 200 y el servidor terminó con salida 0.

Registros: `scratch/audit-2026-11-02-b6-tests.log`, `scratch/audit-2026-11-02-b6-build.log`, `scratch/audit-2026-11-02-b6-ui.log`. Capturas: [diálogo móvil](qa-auditoria-devolucion-movil-2026-11-02.jpg) e historial siguiente. Todos los datos mostrados son sintéticos y se eliminaron al finalizar.

![Historial QA: devolución completa y neto cero](qa-auditoria-historial-devuelto-2026-11-02.jpg)

## Séptimo bloque: cola manual y recibos de WhatsApp

- Los recibos de Meta recibidos tarde o repetidos ya no hacen retroceder un mensaje leído a entregado, ni uno entregado/leído a fallido. Se validan el tipo y la longitud del identificador antes de construir la consulta. Se sigue verificando la firma del proveedor antes de procesarlos.
- Una respuesta manual guarda una huella de destinatario, texto normalizado, proveedor y toma de atención. Repetir el mismo ID devuelve la solicitud existente con su estado real; reutilizarlo con distinto contenido devuelve 409. Los registros antiguos sin huella siguen comprobando destinatario, texto y proveedor.
- Cola, pausa del bot y registro del mensaje se guardan en una transacción. Si el registro falla, se revierten también la cola y la toma de atención, evitando una respuesta parcial que parezca no guardada.
- Los identificadores manuales proporcionados pero inválidos se rechazan; ya no se convierten silenciosamente en otra operación. Se rechazan estructuras JSON inválidas y tipos incorrectos de toma de atención. Los fallos de infraestructura responden 503, en lugar de atribuirse a un mensaje inválido.
- El aviso de la pantalla utiliza el resultado del servidor para no afirmar siempre «en cola» al recuperar una solicitud que ya existe. La garantía de reintento requiere que el cliente conserve y envíe el identificador; se mantiene compatibilidad con solicitudes antiguas sin ID.

Verificación: **165 pruebas aprobadas**, TypeScript y compilación aprobados. En una base temporal se enviaron dos peticiones concurrentes al handler manual: hubo una cola, un registro y una sola toma de atención (epoch 1). Un reintento recuperó el estado simulado «sent»; cambiar texto, destinatario o toma de atención produjo 409. Se provocó un fallo del registro y se comprobó la ausencia de cola y pausa. Se comprobaron recibos Meta en MongoDB: entregado no bajó a fallido y leído no bajó a entregado/fallido. El proceso terminó con salida 0 y eliminó la base temporal. No se invocaron transportes ni se procesó esa cola.

También se revisaron las firmas HMAC, el límite temporal de la firma del puente, las rutas de lectura de fotos privadas, la autorización de medios mediante lease/token, la escucha del puente solo en loopback y sus defensas de origen y cabeceras. El listado de archivos versionados no incluye `.env` privados ni las carpetas de sesiones/cola local; sí los archivos `.env.example`. Esto no representa un escaneo certificado de todo el historial de Git. No se arrancó ni se cambió la sesión real de WhatsApp del negocio.

Registros: `scratch/audit-2026-11-02-b7-tests-final.log`, `scratch/audit-2026-11-02-b7-integration.log`, `scratch/audit-2026-11-02-b7-build-final.log`. Pendiente: revisión visual completa de campañas y chat y verificación con proveedores externos reales, sin enviar comunicaciones de prueba a clientes.

## Octavo bloque: validación de registros, paginación y pantallas de WhatsApp

- La recuperación de registros valida que el ID sea una cadena hexadecimal de 24 caracteres. Objetos como `{ "$ne": null }`, valores nulos y estructuras inválidas se rechazan antes de construir la consulta. La recuperación general con `{}` se mantiene para el botón existente del panel.
- Archivar todos requiere exactamente `clearAll=true`; no basta la presencia del parámetro. Las peticiones ambiguas con ID y operación general se rechazan. Volver a archivar un registro ya archivado no reinicia su plazo de conservación.
- Se recuperan únicamente registros archivados cuyo vencimiento aún esté en el futuro. Un registro vencido pendiente del barrido TTL de MongoDB no puede revivir mediante esta ruta.
- Las rutas responden con errores JSON de infraestructura y cantidades modificadas. El panel captura los fallos, bloquea solicitudes repetidas y muestra las cantidades del resultado en lugar de afirmar éxito ante cualquier respuesta.
- Campañas, conversaciones y estadísticas comparten validación de páginas enteras de 1 a 10.000. Fracciones, notación científica, valores no numéricos y páginas fuera de rango devuelven 400. Los listados de campañas y registros tienen `_id` como desempate estable de fecha.

Verificación: **167 pruebas aprobadas**, TypeScript y compilación aprobados. La integración dirigida comprobó páginas fraccionarias en las tres rutas, archivo repetido sin ampliar vencimiento, recuperación de un registro vigente y rechazo de recuperación de uno vencido. Las pruebas aisladas también comprobaron que los objetos de consulta como ID no ejecutan escrituras. La base temporal se eliminó y el proceso terminó con salida 0.

Recorrido de navegador en otra base QA: lectura de una conversación sintética con alias, consulta y respuesta guardada; estado desconectado y cola cero; sin desbordamiento horizontal observado a 390 píxeles. Se creó y guardó un borrador sintético, se comprobó su contenido en la revisión y cero destinatarios; «Enviar prueba» e «Iniciar campaña» permanecieron deshabilitados. No se pulsaron ni se transmitieron mensajes. El registro sintético se archivó (contador 1→0) y se recuperó (0→1); se observaron los controles bloqueados durante la recuperación. Sin errores ni advertencias de consola en ese recorrido. La base QA se eliminó con HTTP 200 y el servidor terminó con salida 0.

Registros: `scratch/audit-2026-11-02-b8-tests.log`, `scratch/audit-2026-11-02-b8-integration.log`, `scratch/audit-2026-11-02-b8-build.log`, `scratch/audit-2026-11-02-b8-ui.log`. Capturas: [chat móvil](qa-auditoria-chat-movil-2026-11-02.jpg) y [borrador sin envío](qa-auditoria-campana-borrador-2026-11-02.jpg). El borrador y la conversación son sintéticos; la pantalla de campaña puede mostrar el teléfono del propietario enmascarado procedente de la configuración del entorno. No se ha utilizado para enviar pruebas.

La auditoría sigue abierta. Las pruebas externas con cuentas de mensajería y las impresoras físicas no se sustituyen por las pruebas simuladas ni se presentan como realizadas.

## Noveno bloque: etiquetas, ocultos y revisión de duplicados

- Estas tres pantallas esperan a resolver la sesión antes de mostrar el acceso denegado. Las lecturas usan un plazo máximo de 12 segundos y evitan la caché HTTP.
- Ocultos conserva un aviso de error y permite reintentar; un fallo de consulta ya no parece un archivo vacío. La restauración exige una respuesta de éxito, bloquea solicitudes simultáneas y diferencia los errores de las confirmaciones. El contador y la descripción aclaran que esta lista contiene ocultos con existencias.
- Etiquetas valida el respaldo local antes de usarlo: JSON corrupto, estructuras inválidas y productos ocultos no pasan al selector. Puede recuperar productos agotados válidos. Un aviso persistente indica cuándo no se pudo verificar el inventario remoto.
- Duplicados exige verificar catálogo y sugerencias ignoradas antes de fusionar. El diálogo usa la infraestructura común de foco, desplazamiento y bloqueo durante el guardado; los avisos aparecen dentro del diálogo. Se valida el precio completo y la longitud del modelo. «Sin sugerencias» sustituye la afirmación injustificable «100% limpio».

Verificación: **168 pruebas aprobadas**, TypeScript y compilación aprobados. En el navegador se restauró un producto sintético oculto; después se comprobó en Inventario que conservaba sus 4 unidades. El producto usado en etiquetas conservaba sus 3 unidades después de preparar un borrador de 2 piezas. El borrador y su vista previa A4 persistieron al recargar. No se abrió impresión física.

El detector encontró el par exacto sintético de stocks 1 y 2 y mostró 3 unidades combinadas. Se abrió y canceló la revisión, sin confirmar la fusión en este recorrido. A 390×844, el diálogo ocupó aproximadamente x=16–374 e y=42–802, con desplazamiento interno. Etiquetas no mostró desbordamiento horizontal observado a 390 píxeles. No hubo advertencias ni errores de consola capturados en ese recorrido. La base temporal se eliminó con HTTP 200 y el servidor terminó con salida 0.

Registros: `scratch/audit-2026-11-02-b9-tests.log`, `scratch/audit-2026-11-02-b9-build.log`, `scratch/audit-2026-11-02-b9-ui.log`. Capturas: [restauración de visibilidad](qa-auditoria-ocultos-2026-11-02.jpg), [revisión de fusión móvil](qa-auditoria-fusion-movil-2026-11-02.jpg) y [etiqueta móvil](qa-auditoria-etiquetas-movil-2026-11-02.jpg). Todos los productos son sintéticos.

Pendiente tras ese bloque: selección mediante teclado de las tarjetas de fusión y atomicidad de perfiles (resueltos en el bloque siguiente); propagación de recibos de mensajería, consultas grandes y verificación conjunta. No hay despliegue realizado.

## Décimo bloque: perfiles y atención humana sin escrituras parciales

- Cambiar el alias y seguimiento del contacto guarda el perfil y su auditoría en una transacción. Si el registro falla, el perfil anterior queda intacto.
- Tomar o reanudar atención desde el panel agrupa la conversación, el contador de atención, la cancelación de respuestas automáticas pendientes, sus registros y la auditoría. Un fallo ya no deja una pausa aplicada a medias.
- JSON inválido, cuerpos nulos/listas, acciones desconocidas y perfiles inválidos devuelven 400 antes de conectar. Los fallos de infraestructura siguen devolviendo 503.
- Los resultados de búsqueda manual de fusión son seleccionables con Tab, Enter y Espacio. Los campos de búsqueda y botones de quitar selección tienen nombres accesibles. Las opciones de ID principal anuncian su estado seleccionado y bloquean cambios durante el guardado.

Verificación: **169 pruebas aprobadas**, TypeScript y compilación aprobados. La integración dirigida provocó fallos de auditoría en el perfil y en la toma de atención: alias y seguimiento anteriores, pausa, epoch, cola y registro de mensaje se conservaron. Después comprobó las operaciones exitosas de perfil, pausa y reanudación, tres registros de auditoría, epoch 2 y cancelación de la respuesta automática. No se procesó ninguna cola. La base temporal se eliminó y el proceso terminó con salida 0.

En navegador se eligió un producto con Tab/Enter y otro con Tab/Espacio. Dentro de la revisión se cambió la opción principal con ambas teclas y se comprobó `aria-pressed`; se canceló sin fusionar. Se guardaron el alias sintético «Perfil QA verificado» y seguimiento «Resuelto». Tomar atención mostró «El bot está pausado» y reanudar volvió a «Bot activo». Sin errores ni advertencias de consola capturados. La base visual también se eliminó con HTTP 200 y el servidor terminó con salida 0.

Incidencias de verificación: la primera integración reutilizó un teléfono de otro caso y se detuvo por ID duplicado; se corrigió únicamente el fixture y la repetición completa pasó. El primer arranque visual falló al conectar a Atlas; el reintento conectó. Algunas operaciones visuales tardaron más que la espera de observación; se comprobó el estado posterior sin reenviar la mutación.

Registros: `scratch/audit-2026-11-02-b10-tests.log`, `scratch/audit-2026-11-02-b10-types.log`, `scratch/audit-2026-11-02-b10-build.log`, `scratch/audit-2026-11-02-b10-integration-final.log` y `scratch/audit-2026-11-02-b10-ui-final.log`. Capturas: [fusión por teclado](qa-auditoria-fusion-teclado-2026-11-02.jpg) y [perfil y bot reanudado](qa-auditoria-perfil-atencion-2026-11-02.jpg). Datos sintéticos, sin transmisiones.

Pendientes al cerrar ese bloque: propagación de recibos Meta e índices (abordados a continuación), carga y errores del POS, accesibilidad del historial de inventario y verificación conjunta final. Las cuentas externas y dispositivos físicos siguen fuera de las verificaciones realizadas.

## Undécimo bloque: entrega de proveedores e índices del historial

- Los recibos Meta actualizan también los registros del panel por sus referencias de mensaje o salida. Un evento tardío no baja un mensaje leído o entregado; un evento repetido recupera el estado actual guardado para reparar un historial atrasado. Repetir «leído» conserva su fecha original.
- Meta y Whapi sincronizan el resultado inicial del envío con el historial. Si guardar ese historial falla después de que el proveedor aceptó el mensaje, ya no se transforma el envío en «fallido» por ese error local.
- Una marca `deliveryLogPending` conserva las escrituras locales pendientes. En el siguiente ciclo del proveedor se recupera una de ellas antes de tomar otra salida; se repara el historial sin volver a transmitir el mensaje. La recuperación necesita un nuevo ciclo de procesamiento y no constituye un temporizador independiente.
- Se añadieron índices para orden cronológico con desempate por ID, historial por contacto, recibos por proveedor/ID y búsqueda de escrituras pendientes. No se crearon índices ni se modificaron documentos de la base del negocio durante estas pruebas.

Verificación: **172 pruebas aprobadas**, TypeScript y compilación aprobados. Las pruebas del despacho sustituyeron `fetch` por un transporte simulado: un fallo local dejó el envío aceptado en `sent`, con su ID de proveedor y marca pendiente, sin una segunda transmisión. Otro caso recuperó el historial pendiente y rechazaba cualquier intento de transporte.

En MongoDB temporal se provocó un fallo del historial tras un recibo entregado: la salida conservó `delivered` y la marca pendiente. Un recibo posterior reparó ambos registros asociados; leído y sus eventos tardíos conservaron `read`, y repetir leído no cambió su fecha. Una salida Whapi pendiente recuperó su historial con el transporte bloqueado. Se conservaron también todas las comprobaciones anteriores de rollback, concurrencia y retención. La base temporal se eliminó y el proceso terminó con salida 0.

Los planes `executionStats` de consultas equivalentes a las rutas usaron índices sin etapas `SORT` ni `COLLSCAN` en los datos sintéticos: historial reciente examinó 10 documentos para devolver hasta 10; historial del contacto, 2; recibo por proveedor, 1. Esto prueba el uso de los índices en ese conjunto de datos, no una medición de latencia o capacidad con millones de registros reales.

Registros: `scratch/audit-2026-11-02-b11-tests.log`, `scratch/audit-2026-11-02-b11-types.log`, `scratch/audit-2026-11-02-b11-integration.log` y `scratch/audit-2026-11-02-b11-build.log`. No se enviaron mensajes ni se hicieron llamadas reales a Meta/Whapi. No hay despliegue realizado.

Pendientes al cerrar ese bloque: carga del POS, historial de inventario y verificación conjunta, resueltos a continuación. La auditoría sigue activa.

## Duodécimo bloque: POS y acceso a movimientos antiguos (continuación del 3 de noviembre)

- El catálogo del POS carga independientemente de la tasa, reutilizando el mecanismo existente de actualización de tasa. Una petición fallida ya no descarta un catálogo válido ni aparece como una búsqueda sin resultados. Las lecturas tienen plazo de 12 segundos, validación de respuesta y protección contra respuestas antiguas.
- El POS conserva avisos de catálogo no disponible o desactualizado y tasa no disponible, con reintento. Recuperar la tasa conserva la orden y vuelve a habilitar el cobro; sin tasa activa el cobro permanece bloqueado. Editar tasa es un botón accesible, con campos etiquetados, validación numérica completa y bloqueo durante el guardado.
- El historial de stock utiliza el diálogo común con foco contenido, cierre con Escape y desplazamiento móvil. Los errores aparecen dentro del diálogo con reintento; cerrar o cambiar de consulta impide que una respuesta atrasada reabra o sobrescriba el historial.
- Se eliminó la barrera de acceso a los últimos 50 movimientos: la API devuelve páginas de hasta 50 con cursor de fecha e ID y un desempate estable. «Cargar movimientos anteriores» añade las páginas sin descartar las ya leídas. Se añadió el índice correspondiente y se rechazan cursores inválidos antes de consultar la base.

Verificación: **175 pruebas aprobadas**, TypeScript y compilación aprobados. La integración dirigida recorrió 105 movimientos con idéntica fecha en páginas de 50, 50 y 5, comprobando IDs únicos y orden completo. La base temporal se eliminó y el proceso terminó con salida 0.

Recorrido visual con fallos 503 provocados en el servidor QA: fallo de catálogo mostró aviso y reintento; al recuperar catálogo y fallar tasa aparecieron los tres productos, «Sin tasa» y cobro deshabilitado con una pieza en la orden. Recuperar la tasa a 900 habilitó el cobro y conservó esa pieza; no se registró una venta en este recorrido. El historial fallido mostró un aviso en lugar de «sin movimientos»; reintentar cargó 50 y cargar anteriores completó los 51 registros sintéticos. Tab/Shift+Tab permanecieron dentro del diálogo; Escape lo cerró y el atajo existente del inventario llevó el foco al buscador. A 390×844 el diálogo quedó aproximadamente entre x=16–374 e y=42–802, con desplazamiento interno y sin desbordamiento horizontal observado. Solo se capturó el error de catálogo provocado. La base QA se eliminó con HTTP 200 y el servidor terminó con salida 0.

También se ejecutó de nuevo la integración conjunta completa: rollback, concurrencia de ventas/anulaciones, roles y confirmaciones, Excel, categorías, trazabilidad de fusiones, cobros y devoluciones, historial paginado de órdenes, resumen/cierre de caja, comprobantes, fotos, campañas y consultas de catálogo. Terminó con salida 0 y limpieza de su base aislada. Los mensajes y proveedores de las pruebas no representan comunicaciones reales a clientes.

Registros: `scratch/audit-2026-11-02-b12-tests.log`, `scratch/audit-2026-11-02-b12-types.log`, `scratch/audit-2026-11-02-b12-build.log`, `scratch/audit-2026-11-02-b12-integration.log`, `scratch/audit-2026-11-03-b12-ui.log` y `scratch/audit-2026-11-03-joint-integration.log`. Capturas: [fallo de catálogo](qa-auditoria-pos-error-catalogo-2026-11-03.jpg), [catálogo sin tasa](qa-auditoria-pos-sin-tasa-2026-11-03.jpg), [error de historial](qa-auditoria-historial-error-2026-11-03.jpg) y [51 movimientos en móvil](qa-auditoria-historial-51-movil-2026-11-03.jpg).

Siguiente recorrido: accesibilidad y comportamiento de los demás formularios de inventario. No hay despliegue realizado.
