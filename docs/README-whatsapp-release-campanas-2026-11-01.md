# Verificación de apertura y propuestas — 01/11/2026

> Informe previo a la implementación de fotos y campañas. El estado vigente, protocolo 3 y resultados de entrega están en [Fotos y campañas](README-whatsapp-fotos-campanas-2026-11-01.md).

## Estado comprobado en aquella revisión

El bot productivo está conectado con protocolo 2 y dos conversaciones en preparación como límite. La revisión administrativa de salud encontró cero entradas pendientes, cero salidas pendientes y cero entradas fallidas. La configuración de IA está presente; esto no prueba cuota de proveedor ni capacidad ilimitada.

No hay registros conservados de consultas reales de clientes posteriores a la activación del 01/11/2026 a las 15:12 UTC. Por eso la recomendación es una apertura gradual con supervisión, no certificar una campaña masiva o una carga pública sostenida a partir de pruebas sintéticas. La PC y la sesión del puente siguen siendo dependencias de disponibilidad. La conexión mediante Baileys es un transporte no oficial.

## Realme C21Y frente a C21

Se localizó la respuesta equivocada del 31/10/2026: una consulta «realmi c21 y» fue contestada con la ficha del C21. Es anterior a la última publicación. En el catálogo consultado son referencias distintas:

- `0923-1HHM`: C11 2021 / C20 / C21 / NARZO 5I, ORIGINAL, 13 USD, stock 4.
- `0923-WEHN`: C25Y / C21Y, ORIGINAL, 12 USD, stock 0.

La lógica actual exige el sufijo completo y normaliza C21 Y a C21Y. Se añadieron pruebas explícitas para ambas escrituras y para C21 sin sufijo. No se modificaron modelos, precios ni stock para «resolver» la consulta.

## Cambios de respuesta

- Modelo y calidad, disponibilidad y precios en negrita con un solo asterisco, como requiere WhatsApp.
- Los agotados siguen siendo consultables: se indica **Agotado** y «Precio registrado de referencia; no disponible para entrega». No se ofrece reserva ni se presenta ese importe como precio histórico.
- Protección adicional para retirar invitaciones a reservar o apartar en texto generado, conservando negativas explícitas como «No podemos reservar».
- 138 pruebas unitarias correctas, incluidos C21/C21Y, negrita, agotados y reservas. No se enviaron mensajes de prueba a clientes.

## Publicación de las correcciones

Activadas en [producción](https://elarca-displayclub.vercel.app/admin/whatsapp), despliegue `7xX4nGoDeZexuDMy1WdeLjM46YMd`, estado READY. Se verificaron 11 comprobaciones administrativas en el despliegue preparado antes de promoverlo y 48 comprobaciones HTTP después en el dominio principal. La comprobación final encontró el puente conectado, protocolo 2, límite de preparación 2 y colas vacías. No fue necesario reiniciar el puente: estas correcciones se componen en el servidor.

La integración específica ejecutó el servicio real de catálogo en una base temporal con C21, C21Y e iPhone XR sintéticos. Confirmó ambas escrituras de C21Y, consulta separada de C21, rechazo de reservas, negritas y conversión a CUP que mantiene **Agotado**. La base temporal se eliminó. Evidencias: `qa-whatsapp-release-cases-2026-11-01.json`, `qa-whatsapp-release-staged-2026-11-01.json` y `qa-whatsapp-release-review-2026-11-01.json`. No se reescribieron respuestas históricas ni se hicieron envíos de prueba a clientes.

## Campañas: propuesta, no activación de envíos

Es viable añadir «Campañas» junto a/debajo de «Abrir conversaciones», con una pantalla independiente:

1. Importación CSV o lista de teléfonos, normalización de código de país, deduplicación y vista de rechazados.
2. Mensaje editable, imagen opcional y vista previa. El mensaje explica que se trata de un asistente automático y que se puede solicitar atención humana.
3. Selección de contactos que aceptaron recibir comunicaciones; registro de esa autorización y exclusión de bloqueados/bajas. Tener un número en un CSV no demuestra consentimiento.
4. Resumen de destinatarios y confirmación explícita para cada campaña. Un borrador o una importación no envía nada.
5. Cola de campaña separada de consultas, pausa/cancelación de pendientes y estados aceptado/enviado/entregado/leído/fallido sin confundirlos.
6. Baja de campañas separada de atención: dejar de recibir anuncios no debe impedir consultar un producto ni pedir una persona.

Para difusión amplia, evaluar WhatsApp Business Platform o las herramientas oficiales de campañas. No se propone automatizar listas masivas con el puente Baileys, inventar una frecuencia «segura» ni prometer que espaciar envíos evita restricciones.

La política oficial exige autorización del destinatario y respetar bajas; en Business Platform, el inicio de conversaciones utiliza plantillas aprobadas. Las condiciones y disponibilidad de la cuenta y el coste deben verificarse antes de conectar el módulo de envío:

- [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/), consultada el 01/11/2026.
- [Uso responsable de WhatsApp](https://faq.whatsapp.com/361005896189245/?locale=en_US), consultada el 01/11/2026.

No se implementó un botón que prometa envíos todavía inexistentes ni se lanzó ninguna campaña. Faltan definir volumen, contactos autorizados y canal de campañas antes de implementar su entrega.

## Fotos solicitadas por el cliente: propuesta

La aplicación ya tiene imágenes opcionales de producto, pero el puente actual entrega mensajes de texto. El envío de fotos por WhatsApp aún necesita una ampliación específica de extremo a extremo:

- Detectar una petición de foto y resolver exactamente producto, versión, categoría y calidad. Si hay varias coincidencias, aclarar antes de adjuntar.
- Consultar la imagen real asociada a esa referencia. Usar únicamente activos del catálogo, sin buscar fotografías externas ni sustituirla por la de otro modelo.
- Si tiene foto, enviar una imagen con pie breve: modelo/calidad, precio y disponibilidad actuales; agotado siempre explícito.
- Si no tiene imagen, responder con información útil del producto, sin anunciar espontáneamente su ausencia ni afirmar que se adjuntó una foto.
- Extender outbox y protocolo firmado para medios, descarga autenticada de imágenes y persistencia del mensaje multimedia preparado; reintentos con identificador estable, pausa humana y recibos como en texto.
- Mantener el acceso privado de fotos de productos ocultos. No adjuntar automáticamente varias imágenes ambiguas ni dar acceso genérico a URLs externas.
- Verificar con imágenes sintéticas y un destinatario de prueba autorizado antes de habilitar la función para clientes.

Esta es una propuesta de implementación: la presencia de miniaturas en la web no significa que el bot ya pueda adjuntarlas.
