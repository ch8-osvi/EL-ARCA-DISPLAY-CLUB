# Fotos de perfil en conversaciones

La lista, la cabecera y la ficha de contacto usan el mismo avatar de 40 × 40 px. Una imagen disponible aparece suavemente; si falta, está restringida, caducó o falla, permanecen las iniciales o el icono sin mover la fila.

El panel solicita las fotos de los contactos de la página visible en un único lote de hasta 40. El servidor verifica sesión, origen y existencia de una conversación antes de encolar la consulta. El puente actual obtiene las fotos según las restricciones de WhatsApp. No se envían mensajes, no se cambia la sesión del bot y no se exponen enlaces externos de perfiles.

Se reutiliza la caché privada de 24 horas, también cuando WhatsApp no permite una foto. Las solicitudes pendientes no se reinician al actualizar la lista. Solo los metadatos de disponibilidad y caducidad llegan con el listado; la imagen se descarga por el endpoint administrativo protegido. Los perfiles anteriores sin foto siguen funcionando. Las imágenes corruptas se tratan como ausencia opcional, sin mantener un trabajo fallando indefinidamente.

La primera consulta puede tardar mientras el puente procesa su cola de perfiles; las fotos disponibles irán apareciendo sin recargar toda la lista. No se garantiza acceso a perfiles privados.

Verificación: 148 pruebas automáticas, tipos y compilación; integración con MongoDB temporal y seis comprobaciones de caché, privacidad, contactos conocidos y deduplicación, sin llamadas al puente ni mensajes. Evidencia en `qa-whatsapp-avatars-2026-11-01.json`. La revisión visual utiliza contactos sintéticos, foto disponible, iniciales y número sin nombre.

Recuperación: volver a la versión anterior del servidor y panel restaura los avatares de iniciales; la sesión y colas del puente no cambian. Los campos de foto existentes y la caché mantienen compatibilidad.

Publicación comprobada: `22FDtkyJTLuVR8C72QSpyaVHChj5`. Doce comprobaciones administrativas en la versión preparada. En producción: 12 contactos en la página, 4 fotos vigentes ya almacenadas y descarga privada validada; se solicitaron las restantes del mismo listado, sin mensajes. Puente conectado, protocolo 3, colas de atención vacías y cero fallos en la métrica consultada. Seis anchos de 360 a 1440 px sin desbordamientos; cambio entre contactos con y sin imagen sin mostrar fotos ajenas. Evidencia: `qa-whatsapp-avatar-production-2026-11-01.json`, `qa-whatsapp-avatar-responsive-2026-11-01.json` y captura `qa-whatsapp-avatar-lista-2026-11-01.png` (datos sintéticos). Pruebas en dispositivos físicos Android/iOS pendientes.
