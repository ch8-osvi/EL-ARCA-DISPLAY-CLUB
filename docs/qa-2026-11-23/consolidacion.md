# Consolidación de fuentes publicada y local

Se recuperaron completos 203 archivos y se verificó su SHA-1 contra el manifiesto de Vercel. El alias publicado sigue apuntando al despliegue `dpl_9GJPBC7Ygk6jsWN12LWZ38Kmggr5`. La comparación textual que estaba bloqueada por sesión caducada quedó completada. No se realizó despliegue.

La base consolidada conserva las mejoras locales comprobadas e integra el acceso profundo, las etiquetas manuales, el texto rápido con teclado y los saltos de línea de la versión publicada. Los contratos de sesión y de borradores siguen siendo compatibles.

El registro completo de hashes y decisiones para los 203 archivos está en [fuentes.json](fuentes.json). Los archivos locales adicionales, como recuperación de operaciones, recibos, índices, caché y fuente tipográfica local, se mantienen.

## Decisiones en archivos diferentes o incorporados

| Archivo                                             | Decisión                                                                                                                |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `.vercelignore`                                     | Conservar exclusiones locales de credenciales, puente, respaldos y resultados QA.                                       |
| `package.json`                                      | Conservar dependencias corregidas y herramientas QA; la diferencia previa era el orden de propiedades.                  |
| `src/app/admin/acceso/page.tsx`                     | Integrar acceso profundo publicado, con errores de conexión y controles accesibles locales.                             |
| `src/app/admin/duplicados/page.tsx`                 | Conservar diálogo accesible, catálogo verificado, validaciones y recuperación de resultados inciertos.                  |
| `src/app/admin/etiquetas/labels-print.css`          | Diferencia de comentario; las reglas de impresión se conservan.                                                         |
| `src/app/admin/etiquetas/page.tsx`                  | Conservar advertencia de respaldo, carga autenticada y recuperación de borradores locales.                              |
| `src/app/admin/ocultos/page.tsx`                    | Conservar estados de error, exclusión de reintentos inciertos y stock intacto al reactivar.                             |
| `src/app/admin/page.tsx`                            | Conservar importación no destructiva, controles de acceso, diálogos y validaciones locales.                             |
| `src/app/admin/pos/historial/page.tsx`              | Conservar devolución única, cierre del formulario tras guardar y error de impresión separado del registro.              |
| `src/app/admin/pos/inventario/page.tsx`             | Conservar entradas recuperables, historial completo con cursor y cargas independientes.                                 |
| `src/app/admin/pos/page.tsx`                        | Conservar tasas/precios verificados y recuperación de ventas sin repetir descuentos.                                    |
| `src/app/admin/whatsapp/page.tsx`                   | Conservar carga con plazos, errores de sesión y archivo recuperable sin alterar retención.                              |
| `src/app/api/ai/chat/route.ts`                      | Conservar validación de cuerpo, conversación e identificador y errores JSON diferenciados.                              |
| `src/app/api/analytics/route.ts`                    | Conservar conteo en servidor sin transferir todos los identificadores únicos a memoria.                                 |
| `src/app/api/auth/session/route.ts`                 | Conservar rechazo de entradas inválidas, errores de infraestructura y revocación comprobada.                            |
| `src/app/api/exchange-rate/route.ts`                | Conservar validación de cuerpo y JSON inválido sin escrituras.                                                          |
| `src/app/api/products/route.ts`                     | Conservar caché de ranking, validaciones e idempotencia persistente del alta.                                           |
| `src/app/api/stock/route.ts`                        | Conservar IDs de entrada, validación numérica y paginación estable del historial.                                       |
| `src/app/api/whatsapp/admin/campaigns/route.ts`     | Conservar validación de página y orden estable con desempate por ID.                                                    |
| `src/app/api/whatsapp/admin/conversations/route.ts` | Conservar validaciones y transacción de perfil/pausa con su auditoría.                                                  |
| `src/app/api/whatsapp/admin/knowledge/route.ts`     | Conservar información comercial y auditoría en una transacción.                                                         |
| `src/app/api/whatsapp/admin/send/route.ts`          | Conservar mensaje manual deduplicado, hash del contenido y cola/atención/auditoría atómicas.                            |
| `src/app/api/whatsapp/admin/stats/route.ts`         | Conservar páginas válidas, archivo idempotente y bloqueo de recuperación de registros vencidos.                         |
| `src/app/api/whatsapp/webhook/route.ts`             | Conservar recibos Meta sin regresión y reparación del historial.                                                        |
| `src/app/page.tsx`                                  | Conservar distinción entre carga, error y ausencia real de resultados, y restablecer todas las categorías.              |
| `src/components/SearchBar.tsx`                      | Conservar nombres accesibles y botón de limpieza con tipo explícito.                                                    |
| `src/components/labels/SingleStickerLabel.tsx`      | Integrar texto manual y saltos de línea publicados, manteniendo ajuste de texto y medidas.                              |
| `src/components/labels/SingleStickersManager.tsx`   | Integrar texto rápido y foco con teclado publicados; conservar formulario manual, cantidades válidas y límites locales. |
| `src/lib/auth-client.ts`                            | Conservar plazos y separación de contraseña, conectividad y cierre de sesión incierto.                                  |
| `src/lib/catalogCache.ts`                           | Conservar validación del respaldo y agotados solo en consumidores administrativos.                                      |
| `src/lib/catalogImport.ts`                          | Conservar validación de todo el lote, tipos y longitudes antes de escribir.                                             |
| `src/lib/manualSticker.ts`                          | Conservar el contrato publicado sticker-manual: y su compatibilidad con borradores.                                     |
| `src/lib/models/BotState.ts`                        | Conservar hash de solicitud manual, reparación pendiente e índices de recibos.                                          |
| `src/lib/models/StockHistory.ts`                    | Conservar índice de solicitud única y cursor compuesto estable.                                                         |
| `src/lib/models/WhatsAppLog.ts`                     | Conservar índices del historial y búsquedas por contacto.                                                               |
| `src/lib/security/limits.ts`                        | Conservar recuperación de carreras al crear el contador de límite.                                                      |
| `src/lib/security/session.ts`                       | Conservar formato de expiración y bloqueo de sec-fetch-site externo.                                                    |
| `src/lib/whatsapp/attention.ts`                     | Conservar reconocimiento ampliado de solicitudes explícitas de atención humana.                                         |
| `src/lib/whatsapp/customer.ts`                      | Conservar contexto por pieza/variante y política local de no cotizar agotados.                                          |
| `src/lib/whatsapp/customerCatalog.ts`               | Conservar normalización de modelo y respuesta verificada sin precios de agotados.                                       |
| `src/lib/whatsapp/customerPolicy.ts`                | Conservar detección precisa de consultas comerciales sin confundir modelos con contacto/local.                          |
| `src/lib/whatsapp/inbox.ts`                         | Conservar toma de atención atómica y exclusión de contactos bloqueados.                                                 |
| `src/lib/whatsapp/productPhotos.ts`                 | Conservar exclusión de fotografías de productos agotados en respuestas a clientes.                                      |
| `src/lib/whatsapp/providers.ts`                     | Conservar recibos e historial reparables sin repetir un envío aceptado.                                                 |
| `src/lib/whatsapp/service.ts`                       | Conservar búsquedas por pieza, aclaración 4G/5G y cotizaciones actualizadas sin arrastre.                               |
| `src/middleware.ts`                                 | Combinar acceso profundo publicado con cabeceras y controles locales en éxito y denegación.                             |
| `tsconfig.json`                                     | Conservar tipos de la aplicación y excluir respaldos y artefactos QA de la compilación.                                 |

## Evidencia y límites

Las fuentes descargadas y el punto de control previo a consolidar permanecen en `scratch/implementation-2026-11-23-followup` y `scratch/implementation-2026-11-22/production`, excluidos del despliegue. No incluyen archivos `.env`. La versión local se verifica por pruebas, TypeScript, compilación y navegador; las comprobaciones publicadas posteriores y la rotación de credenciales siguen siendo etapas separadas.
