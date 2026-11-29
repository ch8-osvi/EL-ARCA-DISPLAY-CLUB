# WhatsApp: bot y bandeja de atención — 01/11/2026

## Resultado

Nueva ruta `/admin/whatsapp/chat`, enlazada junto a «Ver Pantalla QR». La card de clientes abre el directorio de clientes únicos de hoy. La bandeja usa la identidad visual de El Arca: fondo oscuro, selección dorada, bordes discretos, controles compactos y transiciones sin escalados. En escritorio muestra lista y conversación; en móvil, una vista a la vez con regreso a la lista.

Incluye búsqueda por nombre/número/alias, paginación, filtros de atención y periodo, mensajes anteriores, borrador independiente por contacto, atención humana, respuesta manual, seguimiento Revisar/Resuelto e información verificada del negocio. Enviar una respuesta manual desde la bandeja pausa primero el bot y no lo reactiva automáticamente.

Los clientes **no crean órdenes, reservas ni pagos**. El administrador mantiene sus operaciones con confirmación. No se contrataron servicios ni se aumentó el presupuesto.

## Auditoría de registros conservados

Se leyeron 116 registros en páginas de 100 y 16, sin truncamiento comunicado por el conector: 65 de clientes —13 números distintos— y 51 administrativos/manuales. Fechas UTC: 24/10/2026 18:48:31 a 01/11/2026 02:22:49. Son registros conservados, no todo el historial nativo del teléfono. Tres registros de clientes estaban marcados como fallo de IA; también había textos de error históricos sin esa marca, por lo que no se presenta como la tasa completa de fallos.

Hallazgos y medidas:

| Hallazgo observado                                        | Tratamiento                                                                               |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A03G respondido mediante A03S                             | Comparación estricta y prueba de modelos múltiples; no corregir silenciosamente el sufijo |
| Versiones Note 11/Pro/4G mezcladas entre alias            | Mantener variantes dentro de la misma compatibilidad verificada                           |
| Precio actual presentado como precio pasado               | Respuesta explícita cuando no existe historial verificado                                 |
| Reserva o instalación inmediata ofrecida sin autorización | Consultas comerciales verificadas y límite explícito de funciones del cliente             |
| Firma duplicada y demasiadas instrucciones genéricas      | Saludos breves, firma controlada y respuestas directas de catálogo                        |
| Respuesta contradictoria a «???»                          | Reutilizar la consulta del cliente y consultar otra vez los datos actuales                |
| Agotar «con marco» proponiendo referencia sin marco       | Validación adicional antes de proponer ajustes/precios/ocultación                         |
| «CONFIRMAR» sin código generando otra propuesta           | Recordatorio del código vigente, sin crear otra operación                                 |
| Lotes mostrados como JSON                                 | Propuestas legibles, secciones numeradas y un solo código                                 |

No se exportaron teléfonos, nombres ni conversaciones originales al informe. Los casos de prueba utilizan productos/contactos ficticios. Los registros no modifican automáticamente instrucciones ni permisos.

## Cambios de procesamiento

- Recepción persistida recuperable: un evento a medio registrar puede completarse al reintentarlo; deduplicación por identificador nativo.
- Preparación independiente del envío, una sola sesión de transporte y dos conversaciones simultáneas por defecto. Orden dentro de cada conversación, selección justa y prioridad administrativa limitada a tres consultas antes de un cliente pendiente.
- Bloqueos con propietario único, renovación y verificación antes de publicar. Un trabajador antiguo no puede publicar tras perder el bloqueo.
- Solicitud HUMANO con admisión independiente de la cuota normal; pausa prioritaria e invalidación de respuestas automáticas pendientes. La autorización se vuelve a comprobar antes del envío.
- Agrupación de hasta cinco fragmentos cortos del mismo cliente: dos segundos de silencio y máximo cinco segundos de espera total. Audios y comandos administrativos se excluyen. Se conservan los originales y la respuesta compartida.
- Máximo de cinco intentos con espera progresiva. Una operación administrativa interrumpida queda para revisión, sin repetirse automáticamente.
- Admisión con límites de acumulación, espacio adicional para administradores y conservación local de eventos rechazados temporalmente. Aviso de espera limitado a uno por cliente cada cinco minutos cuando procede.
- Presupuesto de IA reservado antes de las llamadas mediante un documento atómico, incluyendo reserva para respaldo. Se ajusta al consumo comunicado; los intentos fallidos conservan una estimación prudente porque pueden haber consumido cuota. No equivale al importe facturado por Google.
- Contexto estructurado durante 24 horas: consulta, modelo, variantes, categoría, calidad, marco y cantidades explícitas. Los precios y existencias siempre se vuelven a consultar.
- Consultas de varios productos resueltas individualmente. Listados generales limitados a cinco coincidencias, identificados como resultados parciales.
- Los hechos comerciales de catálogo se componen en servidor. Las respuestas libres de clientes se restringen cuando contienen cifras o afirmaciones comerciales que necesitan verificación.

## Perfiles y privacidad

Se guarda el nombre declarado cuando WhatsApp lo proporciona; el alias administrativo se conserva por separado. Ninguno concede identidad verificada ni permisos.

La foto se solicita al abrir la ficha. El puente consulta la foto previa, admite solo los dominios HTTPS esperados de WhatsApp/CDN, limita bytes y no sigue redirecciones. El servidor la normaliza a WebP de 96 × 96, elimina metadatos y la sirve mediante una ruta administrativa privada. Caché de 24 horas y eliminación del contenido caducado al consultar trabajos de perfil. Si no está disponible, aparecen iniciales. No se publica una URL externa ni se importa la agenda completa.

Las fotos anteriores no se pueden reconstruir. Los contactos históricos pueden aparecer inicialmente solo con número; el nombre se actualizará al recibir nuevos mensajes con ese dato. La sesión no sincroniza automáticamente todos los mensajes escritos directamente desde la aplicación nativa.

## APIs y compatibilidad

- `/api/whatsapp/admin/conversations`: listado paginado, conversación con cursor cronológico y cambios de atención/ficha.
- `/api/whatsapp/admin/knowledge`: lectura y edición de horario, dirección, contacto, garantía y entrega; campo vacío significa dato desconocido.
- `/api/whatsapp/admin/photo`: imagen privada de un contacto conocido, sin URLs arbitrarias.
- `/api/whatsapp/admin/health`: conexión del puente, configuración de IA, pendientes, antigüedad, fallos y percentiles de muestras recientes.
- Protocolo firmado del puente versión 2: preparación independiente, envío autorizado y trabajos de perfil. El servidor conserva compatibilidad con el puente anterior.

Todos los endpoints administrativos exigen sesión; las mutaciones verifican origen. Esquemas aditivos; no se inventan tiempos, fotos ni nombres para registros antiguos. «IA configurada» no significa que el proveedor tenga cuota disponible. Entrega desde cola no equivale al tiempo total desde que escribió el cliente.

## Pruebas y límites

Los resultados automatizados están en los archivos `qa-whatsapp-*` y `qa-bot-capacity-2026-11-01.json` de esta carpeta.

- Suite unitaria: 134 pruebas correctas en la última pasada completa. La comprobación focalizada posterior incluye fragmentos con saludo y consultas de piezas diferentes, evitando respuestas duplicadas o arrastrar una categoría incorrecta.
- Regresión integral existente en base temporal: ventas, stock, devoluciones, rollback, confirmación concurrente, permisos, historial, imágenes, caja y catálogo correctos.
- Integración específica: chats independientes, orden por teléfono, deduplicación, atención humana durante procesamiento, trabajador antiguo, fragmentos originales, presupuesto y perfiles temporales. Se añaden propuesta de 50 líneas y rechazo de marco incorrecto.
- HTTP en vista local aislada: 24 comprobaciones de autenticación, CSRF, directorio, cursor sin duplicados, alias, pausa/reanudación, envío manual deduplicado, información del negocio y fotos inaccesibles.
- Chromium: anchos 360, 390, 768, 1024 y 1440 sin desbordamiento horizontal. Navegación móvil y borradores independientes comprobados. No equivale a una prueba física de Safari/iOS o Android, ni de sus teclados.
- Compilación de producción y tipos comprobados. Ninguna prueba envió mensajes de WhatsApp a clientes ni llamó a Gemini real.

La prueba de catálogo completó 40 mensajes de 20 usuarios ficticios y cinco retransmisiones, sin mezclas ni respuestas adicionales por retransmisión. Con dos trabajadores midió 179.406 ms de procesamiento local, 13,38 mensajes/minuto. Se ejecutó mientras había otras verificaciones contra Atlas y una vista de prueba; **no es una comparación controlada de velocidad con la medición anterior ni una capacidad garantizada de producción**. Excluye transporte, sondeo y Gemini. La prueba de concurrencia verifica que un usuario lento permite avanzar a otro; no certifica una carga pública ilimitada.

Un mensaje que WhatsApp ya aceptó no puede retirarse mediante una pausa posterior. Los controles cancelan los pendientes y comprueban autorización inmediatamente antes del transporte; existe una ventana inevitable entre esa comprobación y la aceptación remota. La PC debe seguir encendida, con Internet y sin suspensión. Las colas persistidas sobreviven; no se certificó recuperación de todos los mensajes recibidos mientras el puente estaba apagado.

## Activación y recuperación

1. Publicar primero el servidor compatible, verificar sus APIs y después reiniciar ordenadamente el puente existente, conservando sesión y spool.
2. El puente nuevo negocia protocolo 2. Mantiene preparación y envío independientes; solo trabaja conectado.
3. `BOT_CONCURRENCY=2` por defecto, entero limitado entre 1 y 4. `BOT_GROUP_MESSAGES=true` activa agrupación; `false` permite desactivarla. `BOT_DAILY_TOKEN_LIMIT` conserva el límite anterior.
4. Para volver al procesamiento secuencial, configurar concurrencia 1 y publicar esa configuración. No borrar la sesión, conversaciones ni colas.
5. Revisar fallos administrativos antes de reenviar instrucciones. Repetir el mismo código de confirmación conserva la protección existente contra operaciones duplicadas.
6. Abrir a clientes por etapas, observar antigüedad de cola, errores y tiempos, y ampliar según resultados reales. No se añadió un cierre de caja programado.

Los cambios se mantienen en el espacio de trabajo; no se crea commit ni se sube a Git automáticamente. Las bases de pruebas se eliminan tras verificarlas y no se comparte su contenido con clientes.

## Estado de publicación y autorización

Preview final: [el-arca-display-club-gsfyj4h7y-ch8-osvis-projects.vercel.app](https://el-arca-display-club-gsfyj4h7y-ch8-osvis-projects.vercel.app), despliegue `CewbdWay17Krf52mDTRkRK7NBZvC`, estado READY. Base Git `438740e` más los cambios sin commit del espacio de trabajo. La revisión de salud del puente existente al finalizar indicó conectado, sin trabajo activo ni error registrado.

La compilación local y los despliegues preview completaron correctamente. El preview conserva Vercel Authentication; su endpoint público de servicio respondió y la API administrativa rechazó una petición sin sesión. La comprobación del acceso administrativo devolvió 503: en Preview no están configuradas `ADMIN_PASSWORD` ni `ADMIN_SESSION_SECRET` (se verificaron nombres de variables, sin leer valores). No se copiaron credenciales de producción ni se desactivó la protección para forzar esa prueba.

La revisión automática rechazó inicialmente `vercel deploy --prod --skip-domain` por considerar que la publicación productiva requería autorización explícita adicional. El propietario respondió «Sí, activar producción y puente»; con esa autorización se completó la activación descrita a continuación. No se copiaron credenciales de producción al entorno Preview.

### Activación completada — 01/11/2026

- Producción: [Conversaciones de WhatsApp](https://elarca-displayclub.vercel.app/admin/whatsapp/chat).
- Despliegue `DunGaPHCDm52t7FVggBPMm8PZxMz`, [URL inmutable](https://el-arca-display-club-34pc70h9y-ch8-osvis-projects.vercel.app), estado READY. Se preparó con variables productivas y superó 11 comprobaciones de acceso antes de promover el mismo despliegue al dominio principal.
- Tras la promoción: 48 comprobaciones HTTP correctas en el dominio principal, incluidos páginas, APIs administrativas, nueva bandeja, protección de origen y revocación de sesión; 227 productos públicos válidos.
- Reinicio mediante el endpoint local de cierre autenticado y el supervisor existente. No se borraron credenciales de sesión, spool ni caché de mensajes. El puente reconectó y negoció protocolo 2 con límite de preparación 2; tres comprobaciones consecutivas indicaron conexión correcta y sin error de salud.
- La verificación administrativa final confirmó conexión del puente y configuración de IA, con cero entradas pendientes, cero salidas pendientes y cero fallos de entrada en ese instante. «Configurada» no certifica cuota disponible del proveedor.
- Observación Vercel durante 20 segundos: sin registros de error recibidos; una ventana corta no demuestra ausencia de fallos futuros. Baileys registró un timeout transitorio en consultas iniciales durante la reconexión; las comprobaciones posteriores mantuvieron conexión correcta.
- No se enviaron mensajes de prueba a clientes. No se creó commit ni se hizo push a Git.

Evidencia: `qa-whatsapp-production-2026-11-01.json` para el despliegue preparado y `qa-whatsapp-activation-2026-11-01.json` para el estado final. Las pruebas visuales en teléfonos físicos siguen pendientes; las comprobaciones anteriores usaron Chromium y tamaños de viewport.
