# Implementación y verificación de El Arca — 22 y 23/11/2026

Se implementaron las correcciones locales de fiabilidad, seguridad, recuperación y usabilidad del plan. El estado local previo se preservó antes de editar. No se desplegó, no se hicieron ventas reales ni se enviaron mensajes a clientes.

Continuación del 29/11: [desplazamiento interno y foco del formulario de edición de inventario](qa-2026-11-29/desplazamiento-inventario.md), atendiendo la captura del formulario publicado. Después de la autorización del usuario, la versión consolidada se sincronizó con GitHub y se publicó en Vercel. El formulario real pasó el recorrido de rueda y teclado en el tamaño de la captura y con altura reducida, sin guardar cambios del negocio.

La consolidación textual con producción se completó el 23/11: se recuperaron íntegros 203 archivos, se verificaron sus hashes y el despliegue que sigue asociado al dominio. Se conservaron las mejoras locales y se integraron el acceso profundo, las etiquetas manuales, su selección rápida con teclado y los saltos de línea. El detalle por archivo está en [consolidación de fuentes](qa-2026-11-23/consolidacion.md). La publicación permanece como etapa posterior.

## Cambios

- Alta con recibo persistente dentro de la misma transacción del producto y su movimiento. Repetir ID y contenido devuelve la operación ya registrada; cambiar el contenido devuelve 409. El recibo no caduca y un producto eliminado no reaparece al repetir una solicitud antigua. Consumidores anteriores sin `requestId` mantienen su contrato.
- Identificadores y contenido de altas, entradas, ventas y devoluciones guardados antes del envío en el navegador. Una respuesta perdida conserva el comprobante tras recargar o cerrar. La nueva lectura privada `/api/operations` permite comprobar el resultado antes de reintentar con el mismo identificador. «No confirmado» no equivale a «no ejecutado».
- Si el almacenamiento del navegador falla, se bloquea el envío que no podría recuperarse. Una operación pendiente no se transforma silenciosamente en otra al cambiar el formulario. Recuperar una venta no imprime ni envía mensajes automáticamente.
- Stock y mermas cargan de forma independiente, con plazo máximo y protección frente a respuestas antiguas. Un fallo no oculta el inventario válido ni se presenta como cero mermas.
- Duplicados idénticos cortos detectados conservando restricciones de marca, categoría, calidad, marco y variantes.
- Formularios de inventario en el diálogo común: foco contenido y restaurado, Escape, nombres accesibles y etiquetas asociadas. Accesos rápidos a POS, inventario, caja/historial y seguimiento. Errores importantes persistentes en las operaciones críticas.
- Recibos del puente sin regresiones de estado ni sustitución de la primera fecha de lectura. Los eventos repetidos reparan un historial incompleto sin reenviar mensajes; campañas conservan el estado más avanzado.
- Acceso profundo administrativo recupera el destino original tras iniciar sesión. Etiquetas manuales con texto libre y logo, borrador persistente y cantidades enteras, sin modificar catálogo ni inventario.
- Cabeceras de seguridad conservadas en páginas, APIs y denegaciones. Analítica pública excluye toda el área administrativa. Next.js actualizado a 15.5.29 y Mongoose a 9.11.4.
- Outfit servido como archivo local con su licencia OFL: la compilación ya no depende de descargar la fuente desde Google.
- Correcciones de ancho a 320 px en catálogo administrativo y etiquetas. Texto secundario más legible en fondos oscuros y productos ocultos sin atenuar el texto completo.

## Evidencia

El [inventario de rutas](qa-2026-11-23/rutas.md) recoge **14 pantallas, 32 rutas API y 52 métodos HTTP**. La [matriz actualizada por acción](qa-2026-11-23/acciones.md) describe resultados esperados, pruebas y pendientes, sin confundir protección de acceso con cobertura funcional.

Las regresiones verifican transacciones reales en bases nuevas con limpieza final; proveedores de WhatsApp, IA, OCR y almacenamiento se simulan según cada suite. Las pruebas de navegador usan la aplicación compilada con una base nueva, contraseña ficticia y sesión propia. Nunca apuntan un segundo puente a esa base.

Los resultados actuales se registran en [resultados.json](qa-2026-11-23/resultados.json). La [continuación del 23/11](qa-2026-11-23/continuacion.md) documenta la consolidación, las mejoras adicionales y el OCR real. Se conserva el [registro de la primera ejecución](qa-2026-11-22/resultados.json). Evidencia visual sintética: [inventario a 390 px](qa-2026-11-22/inventario-390.png) y [etiquetas a 320 px](qa-2026-11-22/etiquetas-320.png).

La ejecución consolidada aprobó 217 pruebas unitarias y 94 de navegador. Incluye 18 comprobaciones automáticas de accesibilidad de pantallas y diálogos, además de los estados de error y etiquetas manuales. Los tamaños comprobados son 320, 390, 768 y 1440 px. TypeScript y compilación de producción aprobaron. Los resultados individuales están en [navegador.json](qa-2026-11-23/navegador.json); estas comprobaciones automáticas no constituyen una certificación completa de accesibilidad.

Seis suites de integración aislada aprobaron. Las auditorías finales de dependencias web y puente reportaron cero avisos. Una lectura de `/health` al cerrar confirmó el puente local conectado, protocolo 3 y sin error informado; no se reinició ni se enviaron mensajes reales.

## Repetición local

Instalar dependencias con `npm ci` y `npm ci --prefix whatsapp-bridge`. Para las integraciones se necesita `MONGODB_URI` hacia un servidor que soporte transacciones; se recomienda una instancia aislada o réplica local de pruebas. Los scripts cambian el nombre de la base por uno aleatorio y comprueban ese nombre antes de eliminarla. No imprimir la URI en los registros.

```powershell
npm test
npm run typecheck
npm run build
node --check whatsapp-bridge/server.js
npm run test:integration
node scripts/verify-admin-resilience.cjs
npm run test:recovery
node scripts/verify-competition.cjs
node scripts/verify-competition-ocr.cjs
$env:QA_REPORT_PATH='test-results/campaigns.json'
node scripts/verify-whatsapp-campaigns.cjs
$env:QA_REPORT_PATH='test-results/workspace.json'
node scripts/verify-whatsapp-workspace.cjs
npm run test:e2e
node scripts/audit-route-matrix.cjs
```

Crear `test-results` antes de guardar allí informes de integración. En Windows el navegador usa Chrome instalado; en CI utiliza Chromium instalado con `npx playwright install --with-deps chromium`. El puerto 3102 debe estar libre. El servidor QA confirma que usa una base aislada y su cierre elimina únicamente esa base. No tocar el puente activo del puerto 7860.

El workflow `.github/workflows/quality.yml` prepara MongoDB 8 como réplica local, ejecuta integraciones sin secretos de producción y conserva resultados de navegador. Está preparado; su ejecución remota en GitHub no forma parte de esta entrega. Las cookies QA y las capturas de pruebas no entran en el despliegue web.

## Pendientes externos

1. Revisar la versión consolidada y la evidencia de la continuación. La comparación de fuentes ya quedó resuelta; los respaldos y las descargas permanecen excluidos de Git y del despliegue.
2. Ejecutar la [propuesta de rotación coordinada](qa-2026-11-22/rotacion-y-publicacion.md) de la credencial histórica de MongoDB. No se expuso su valor, no se revocó ninguna credencial y no se reescribió el historial.
3. Completar la configuración local de pruebas de almacenamiento e IA y verificar sus recorridos reales. El OCR local ya se comprobó en PNG/JPEG sintéticos; quedan capturas representativas y mensajería con destinatarios acordados.
4. Verificar Safari/iPhone, teclado virtual, Bluetooth/USB, papel y controladores de impresión. La emulación de tamaño y la reducción de altura no prueban esos dispositivos.
5. Publicar solo en una etapa posterior, con revisión de versión concreta, verificación publicada y reversión. Las protecciones locales todavía no cambian las respuestas de producción.

Reposición, arqueo nuevo, diagnóstico general y otras funciones opcionales permanecen fuera de esta ejecución hasta que se elijan.
