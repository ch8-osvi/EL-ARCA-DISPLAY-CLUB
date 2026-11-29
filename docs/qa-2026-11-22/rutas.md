# Inventario de rutas

Generado: 2026-11-23T06:50:09.490Z. 14 pantallas, 32 rutas API y 52 métodos.

Los estados son respuestas reales de la comprobación HTTP sin sesión, con cuerpos vacíos cuando corresponde. 200 en una lectura pública y 400/403/404/503 en entradas deliberadamente inválidas o servicios sin configurar son resultados esperados. La cobertura funcional se detalla en [acciones.md](acciones.md).

## Pantallas

| Ruta                     | Fuente                                                   |
| ------------------------ | -------------------------------------------------------- |
| /admin/acceso            | [fuente](../../src/app/admin/acceso/page.tsx)            |
| /admin/duplicados        | [fuente](../../src/app/admin/duplicados/page.tsx)        |
| /admin/etiquetas         | [fuente](../../src/app/admin/etiquetas/page.tsx)         |
| /admin/ia                | [fuente](../../src/app/admin/ia/page.tsx)                |
| /admin/ocultos           | [fuente](../../src/app/admin/ocultos/page.tsx)           |
| /admin                   | [fuente](../../src/app/admin/page.tsx)                   |
| /admin/pos/historial     | [fuente](../../src/app/admin/pos/historial/page.tsx)     |
| /admin/pos/inventario    | [fuente](../../src/app/admin/pos/inventario/page.tsx)    |
| /admin/pos               | [fuente](../../src/app/admin/pos/page.tsx)               |
| /admin/seguimiento       | [fuente](../../src/app/admin/seguimiento/page.tsx)       |
| /admin/whatsapp/campanas | [fuente](../../src/app/admin/whatsapp/campanas/page.tsx) |
| /admin/whatsapp/chat     | [fuente](../../src/app/admin/whatsapp/chat/page.tsx)     |
| /admin/whatsapp          | [fuente](../../src/app/admin/whatsapp/page.tsx)          |
| /                        | [fuente](../../src/app/page.tsx)                         |

## API

| Ruta                                | Métodos y estado observado        | Acciones declaradas                                                                                                          | Fuente                                                              |
| ----------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| /api/admin/seguimiento              | GET: 401; POST: 401               | addText, confirm, createCompetitor, createDraft, discard, metadata, processPart, removePart, rereadPart, reviewPart, saveRow | [fuente](../../src/app/api/admin/seguimiento/route.ts)              |
| /api/ai/chat                        | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/ai/chat/route.ts)                        |
| /api/analytics                      | POST: 400; GET: 401               | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/analytics/route.ts)                      |
| /api/auth/session                   | GET: 200; POST: 400; DELETE: 200  | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/auth/session/route.ts)                   |
| /api/duplicados/ignored             | GET: 401; POST: 401; DELETE: 401  | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/duplicados/ignored/route.ts)             |
| /api/eltoque                        | GET: 503                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/eltoque/route.ts)                        |
| /api/exchange-rate                  | GET: 200; POST: 401               | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/exchange-rate/route.ts)                  |
| /api/operations                     | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/operations/route.ts)                     |
| /api/product-images/upload          | GET: 401; POST: 401               | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/product-images/upload/route.ts)          |
| /api/product-images/[id]/[size]     | GET: 404                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/product-images/[id]/[size]/route.ts)     |
| /api/products/bulk-add              | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/products/bulk-add/route.ts)              |
| /api/products/hidden                | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/products/hidden/route.ts)                |
| /api/products/merge                 | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/products/merge/route.ts)                 |
| /api/products/repair                | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/products/repair/route.ts)                |
| /api/products                       | GET: 200; POST: 401; DELETE: 401  | add, delete, delete-permanent, restore, sync, unhide, update                                                                 | [fuente](../../src/app/api/products/route.ts)                       |
| /api/sales/close                    | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/sales/close/route.ts)                    |
| /api/sales/receipt                  | GET: 401; POST: 401               | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/sales/receipt/route.ts)                  |
| /api/sales                          | GET: 401; POST: 401               | create, refund, toggle-paid                                                                                                  | [fuente](../../src/app/api/sales/route.ts)                          |
| /api/stock                          | GET: 401; POST: 401               | add                                                                                                                          | [fuente](../../src/app/api/stock/route.ts)                          |
| /api/whatsapp/admin/campaigns/image | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/campaigns/image/route.ts) |
| /api/whatsapp/admin/campaigns       | GET: 401; POST: 401               | cancel, clone, create, pause, preview, restore_consent, resume, save, skip_failed, start, test                               | [fuente](../../src/app/api/whatsapp/admin/campaigns/route.ts)       |
| /api/whatsapp/admin/config          | GET: 401; POST: 401               | add_admin, add_blacklist, pause, remove_admin, remove_blacklist, resume                                                      | [fuente](../../src/app/api/whatsapp/admin/config/route.ts)          |
| /api/whatsapp/admin/conversations   | GET: 401; PATCH: 401              | pause, photo, photos, profile, resume                                                                                        | [fuente](../../src/app/api/whatsapp/admin/conversations/route.ts)   |
| /api/whatsapp/admin/health          | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/health/route.ts)          |
| /api/whatsapp/admin/knowledge       | GET: 401; PUT: 401                | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/knowledge/route.ts)       |
| /api/whatsapp/admin/photo           | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/photo/route.ts)           |
| /api/whatsapp/admin/send            | POST: 401                         | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/send/route.ts)            |
| /api/whatsapp/admin/stats           | GET: 401; DELETE: 401; PATCH: 401 | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/admin/stats/route.ts)           |
| /api/whatsapp/bridge/media          | GET: 401                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/bridge/media/route.ts)          |
| /api/whatsapp/bridge                | POST: 401                         | ack, authorize_send, delivery_failure, heartbeat, media_fallback, process, profile_pull, profile_result, pull, receipt, work | [fuente](../../src/app/api/whatsapp/bridge/route.ts)                |
| /api/whatsapp/contact               | GET: 200                          | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/contact/route.ts)               |
| /api/whatsapp/webhook               | GET: 200; POST: 403               | Lectura o contrato directo                                                                                                   | [fuente](../../src/app/api/whatsapp/webhook/route.ts)               |

No se incluyen valores de credenciales, cookies ni contenidos de mensajes reales.
