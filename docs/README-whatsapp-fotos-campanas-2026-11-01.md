# Fotos solicitadas y campañas de WhatsApp

## Uso

El panel WhatsApp incorpora **Campañas**, debajo de **Abrir conversaciones**. Ruta: `/admin/whatsapp/campanas`.

El editor conserva borradores sin enviar. Permite mensaje, imagen privada opcional, lista pegada o CSV UTF-8 con `telefono,nombre`. Revisa la normalización y los errores; registra el origen del consentimiento antes de guardar. La confirmación de inicio congela contenido y destinatarios. Para cambiar una campaña iniciada, usa **Crear copia**.

Los límites son 1 MB, 1000 filas para revisión y **100 contactos únicos** para guardar; no se recorta ninguna lista. El país local visible es +53, editable. La validez de formato no demuestra que exista una cuenta WhatsApp. Los nombres importados permanecen en la campaña y no reemplazan el nombre de WhatsApp.

La prueba usa exclusivamente `ADMIN_PHONE_NUMBER`, configurado en servidor. Su ID depende de campaña y revisión: repetirla no genera un segundo envío. No se selecciona otro número si falta el propietario, está bloqueado o coincide con el bot.

## Atención y despacho

Una sola campaña puede estar activa, incluso estando pausada. Se comprueban entradas y respuestas pendientes antes de preparar y otra vez antes de transmitir cada destinatario. La preparación no permite adelantar una campaña a la atención de clientes ya persistida. Una entrada recibida después de la última comprobación no puede retirar un mensaje que ya está siendo transmitido.

El intervalo mínimo es diez segundos; se vuelve a contar desde la aceptación o confirmación del envío. Al reconectar se procesa un destinatario, sin recuperar intervalos perdidos. El ritmo organiza recursos y **no garantiza evitar restricciones de WhatsApp**.

**Pausar** conserva la campaña. **Cancelar pendientes** impide futuras transmisiones, sin prometer retirar mensajes aceptados por WhatsApp. Fallos y resultados inciertos pausan para revisión; no hay reenvío ciego. Un administrador puede omitir una entrega revisada y reanudar los restantes. Los estados distinguen pendientes, cola, enviando, aceptados, enviados, entregados, leídos, excluidos, fallidos e inciertos; no se reconstruyen recibos ausentes.

`BAJA`, `STOP` y `NO MÁS NOVEDADES` conservan una baja independiente de los registros temporales y cancelan envíos pendientes del contacto. El cliente puede seguir consultando productos. Importar de nuevo no elimina la baja: la ficha exige registrar una nueva autorización explícita para reactivar novedades.

## Fotos de productos

Solo una solicitud explícita activa las fotos. Se reutiliza la búsqueda verificada con versión, pieza y calidad; ante varias referencias o varios productos se pregunta cuál mostrar primero. «La foto» conserva el contexto. C21 y C21Y siguen siendo distintos.

Se envía como máximo una imagen asociada a la referencia exacta. No se buscan fotos externas ni se usan fotos de otro producto. Un agotado incluye **Agotado** y precio registrado de referencia. Si falta la imagen, se dan datos textuales sin afirmar que hay un adjunto ni anunciar espontáneamente la ausencia.

El transporte descarga el activo privado mediante firma y token del trabajo vigente; no acepta URLs externas. La entrega es JPEG de hasta 1200 px y 3 MB. El puente persiste ID nativo y contenido multimedia preparado, incluidas claves, en su caché cifrada antes del relay. Reiniciar o reintentar reutiliza el mismo ID y contenido. Un resultado incierto no crea una imagen o texto nuevo de sustitución. La bandeja muestra el adjunto con espacio reservado, pie y estado registrado.

## Compatibilidad y seguridad

El puente declara protocolo 3 y capacidades `text`, `image`, `campaigns`; mantiene una única sesión. Servidores nuevos siguen entregando texto a versiones anteriores, sin entregarles imágenes o campañas. Meta/Whapi conservan texto y rechazan explícitamente los trabajos multimedia o de campaña no implementados.

Sesión administrativa y comprobación de origen protegen importaciones, activos y acciones. La descarga del puente exige firma, trabajo activo y permiso vigente; fotos de productos ocultos no se publican. S3 conserva sus permisos privados. El CSV original no se almacena. Consentimientos y campañas no alimentan la memoria del cliente ni cuentan como consultas atendidas. Los mensajes de campaña aparecen identificados como comunicaciones del negocio.

Cambios aditivos: modelos `WhatsAppCampaign`, `CampaignRecipient`, `CampaignConsent`, `CampaignDispatchLock`; campos de transporte y adjuntos en cola/log/configuración. Índices únicos impiden dos campañas activas y destinatarios duplicados. Las ediciones administrativas se serializan en transacciones separadas de las mutaciones del POS.

## Verificación

- `npm test`: pruebas existentes y regresiones de importación, solicitudes de foto, baja, permisos y persistencia del transporte.
- `npm run typecheck` y `npm run build`.
- `node scripts/verify-whatsapp-campaigns.cjs`: MongoDB temporal, S3 simulado, sin WhatsApp ni IA externa. Prueba doble inicio, revisiones, exclusiones, pausa/cancelación antes de relay, prioridad de atención, intervalo, resultado incierto, propietario único, fotos exactas y compatibilidad de texto.
- Evidencia: `qa-whatsapp-campaigns-integration-2026-11-01.json`. La base temporal se elimina únicamente cuando coincide el nombre generado y su patrón de QA.
- Vista local con datos sintéticos a 360, 390, 768, 1024 y 1440 px; importación inválida/duplicada y borrador. Android/iOS físicos pendientes: la emulación de ancho no sustituye esas pruebas.
- `scripts/verify-whatsapp-owner-media.cjs` permite **solo** las dos pruebas aprobadas, una imagen sintética y un texto al propietario. Guarda IDs antes de los pasos siguientes y reutiliza campaña/revisión. Nunca inicia una campaña de clientes. La evidencia diferencia encolado de entrega real.

## Activación y recuperación

Publicar primero servidor compatible, comprobar rutas y luego reiniciar ordenadamente el puente conservando `auth_session`, spool y caché de mensajes. Comprobar salud protocolo 3 y las pruebas al propietario antes de una apertura amplia.

- Pausar desde la campaña detiene lo todavía no transmitido.
- `WHATSAPP_CAMPAIGNS_ENABLED=false` impide iniciar o despachar campañas y conserva atención de texto.
- `WHATSAPP_MEDIA_ENABLED=false` devuelve consultas de fotos a texto y bloquea nuevos envíos de imágenes. Los trabajos de imagen existentes se conservan sin publicar, incluidos los preparados en caché; las nuevas consultas reciben texto. Reactivar la variable permite continuar con los mismos identificadores.
- Antes de volver a puente 2, pausar campañas y dejar terminar los trabajos de imagen preparados. El servidor no entrega multimedia a puentes anteriores; no borrar spool/caché para forzar reenvíos.
- No cambiar cuentas, sesión o identificadores para eludir una restricción. Revisar fallos reales y mantener el piloto antes de ampliar destinatarios.

La exactitud y capacidad requieren observación del piloto. No se garantiza funcionamiento perfecto ni entrega a contactos que restrinjan al negocio.

## Resultados de la publicación

- 146 pruebas automáticas aprobadas; tipos y compilación correctos.
- Integración aislada de campañas y multimedia: diez grupos de comprobaciones, sin transporte externo. Regresión de atención existente: diez grupos adicionales, sin WhatsApp ni Gemini.
- Producción: 51 comprobaciones HTTP correctas y 227 productos públicos válidos. Versión preparada: 12 comprobaciones administrativas correctas.
- Puente conectado con protocolo 3, límite de preparación 2 y sin error de salud.
- Únicamente dos pruebas reales al propietario: una imagen sintética y un texto. Ambos registros recibieron estado **Leído**. IDs y estados en `qa-whatsapp-owner-media-2026-11-01.json`; no se inició ninguna campaña de clientes.
- Imagen privada cargada y sin desbordamiento a 360, 390, 768, 1024 y 1440 px. Teclado Tab y reglas de movimiento reducido comprobados. Evidencia en `qa-campanas-responsive-2026-11-01.json` y capturas de escritorio/móvil.
- La vista previa sintética se cerró y su base se eliminó. No se modificaron productos, stock o ventas reales para estas pruebas.

Quedan pendientes Android/iOS físicos y observación del piloto real. Los resultados sintéticos no certifican capacidad pública sostenida ni ausencia total de errores.

Publicación final: `FMEpiqbZia6CZcbCANjMzmMsoysv`, comprobada a las 22:38 UTC del 01/11/2026. Cola de entrada/salida vacía y cero fallos en la métrica consultada. Resumen de evidencia: `qa-whatsapp-fotos-campanas-final-2026-11-01.json`. Las variables de recuperación en Vercel requieren desplegar su nueva configuración; la pausa de campaña en el panel se aplica a los trabajos pendientes sin ese despliegue.
