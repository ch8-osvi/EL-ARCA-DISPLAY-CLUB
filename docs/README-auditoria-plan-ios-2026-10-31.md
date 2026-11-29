# Auditoría de la aplicación, WhatsApp y plan de evolución — 31/10/2026

## Alcance y evidencia

Se inventariaron 184 archivos de código propios, 23 rutas API y 10 páginas. La auditoría combina lectura de rutas y lógica sensible, búsquedas estáticas, pruebas automatizadas, consultas de lectura en producción y revisión del historial de WhatsApp. No significa que cada línea tenga prueba específica ni sustituye pruebas con dispositivos e impresoras físicos.

- Producción: 41 comprobaciones HTTP correctas sobre catálogo, páginas administrativas, sesiones, protección de origen y configuración de imágenes.
- Productos: 344 registros revisados, 227 disponibles, sin precios negativos/no numéricos ni stocks negativos/fraccionarios; sin grupos de duplicados de identidad exacta. Esto no descarta similitudes comerciales que requieran revisión humana.
- WhatsApp: todos los 60 registros de clientes disponibles y no eliminados, agrupados por 10 remitentes, entre el 24 y el 31 de octubre. Incluyen 17 consultas nuevas desde la revisión anterior. Tres registros contienen `ERROR_IA`; dos son antiguos y uno del día 31. No se atribuyen todos a una misma causa sin trazas del proveedor.
- Se verificaron catálogo, variantes/calidades, caché, inventario, guardados, ventas/devoluciones, historial, comprobantes, etiquetas, sesiones, colas, puente y empaquetado. Las transacciones y sus reintentos se comprueban en una base nueva y desechable.
- No se enviaron mensajes de prueba a clientes. No se copiaron teléfonos, nombres, credenciales ni conversaciones completas a estos documentos.

## Hallazgos corregidos

| Prioridad | Hallazgo                                                                                                                                                  | Corrección y prueba                                                                                                                                                                                                        |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alta      | Tras un error de IA, un «???» perdió el modelo y el bot negó una pantalla que sí tenía existencias.                                                       | Los reintentos breves conservan la consulta. Precios y disponibilidad sencillos se componen en el servidor con productos verificados, sin llamar a Gemini. Caso probado incluso con el proveedor desactivado.              |
| Alta      | Una búsqueda parcial sin coincidencias terminaba en «no tenemos» o «no contamos».                                                                         | La respuesta distingue falta de coincidencia verificada de inexistencia; solicita confirmar modelo, versión y pieza. No declara que todo el catálogo esté vacío.                                                           |
| Alta      | Números y versiones podían coincidir en segmentos diferentes de una ficha: «11» en un modelo y «4G» en otro.                                              | La comparación exige modelo y variantes dentro del mismo alias separado por `/`. Se distinguen Note 9/Note 9 Pro, Pro/Pro Max y 4G/5G. La búsqueda general de la web no se modificó.                                       |
| Media     | Calidades y marco solicitados no restringían adecuadamente la búsqueda; «120HZ» podía tratarse como modelo.                                               | Se filtran tecnología, marco y calidades explícitas; los Hz no son identificadores de teléfono. Al cambiar de pieza no se arrastra una calidad incompatible.                                                               |
| Media     | «Cuántas unidades quedan» podía perder el contexto, y «Dímelo» inicial inducía una respuesta sobre catálogo inexistente.                                  | Se conserva el modelo en preguntas de cantidad; se responde disponibilidad sin revelar stock exacto. Sin contexto, se pide pieza/modelo. Confirmaciones como «Está bien» no consumen IA ni generan otra pregunta de venta. |
| Alta      | El puente tenía `follow-redirects` 1.16.1 con una vulnerabilidad conocida.                                                                                | Actualizado a 1.16.2; Baileys permanece en 6.7.24. Auditoría posterior sin vulnerabilidades conocidas. Reinicio ordenado mediante control autenticado; `/health` confirmó reconexión, sin error ni actividad bloqueada.    |
| Media     | El Dockerfile copiaba solo tres JS aunque `server.js` requiere varios módulos locales adicionales.                                                        | Se incluyen todos los JS del puente; `.dockerignore` excluye credenciales, sesión, spool, caché y dependencias locales. Prueba de cierre de dependencias del contenedor. No se ejecutó un despliegue Docker.               |
| Media     | El panel aceptaba JSON de caché sin validar su estructura; una excepción de `localStorage` podía convertir una operación confirmada en un aparente error. | Lectura/escritura tolerante a almacenamiento bloqueado o lleno, catálogo validado y exclusión de ocultos/agotados. Se preserva el nombre de pieza en tapas heredadas.                                                      |
| Media     | Bluetooth elegía escritura sin respuesta por la existencia del método, aunque la característica no la admitiera.                                          | Se comprueban sus propiedades y se utiliza escritura con respuesta cuando corresponde. Prueba con característica que rechaza el otro método.                                                                               |
| Media     | Un fallo al escribir USB podía dejar el bloqueo o puerto abiertos.                                                                                        | Liberación y cierre en `finally`, incluso ante errores. Mensajes de compatibilidad más claros, sin prometer que cambiar de navegador en iPhone habilite estas APIs.                                                        |

Aviso de la dependencia: [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p). Una dependencia vulnerable no demuestra que se haya producido una explotación.

También se añadió `.vercelignore` para separar explícitamente el contexto de la web del puente local y sus datos de sesión, spool y caché. El puente mantiene su despliegue independiente. Esta mejora de empaquetado no es evidencia de una filtración previa.

## Revisión de los mensajes de clientes

Los códigos siguientes son identificadores de auditoría, sin teléfonos. Un remitente puede contener varias conversaciones de distintos días. Se leyó la secuencia completa disponible para conservar contexto; no se juzga el stock histórico a partir del inventario actual.

| Grupo | Registros | Observaciones principales                                                                                                                                                                                                                          |
| ----- | --------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01   |         9 | Dos errores antiguos de IA; preguntas innecesarias para volver a verificar existencias; afirmación tajante sobre batería sin coincidencia. Consultas recientes A10E y C21Y con datos concretos.                                                    |
| C02   |         3 | Saludo, Note 9 agotado y precio de A12. La distinción Note 9/Pro debe protegerse aunque esta respuesta concreta fuera correcta.                                                                                                                    |
| C03   |         1 | «Dímelo» inicial fue interpretado como ausencia de productos; ahora solicita los datos necesarios.                                                                                                                                                 |
| C04   |         6 | Error de proveedor, reintento «???» contradictorio, consulta explícita 9A correcta, compatibilidad A12, ligas sin coincidencia y confirmación final.                                                                                               |
| C05   |        11 | Preguntas sucesivas sobre modelos, precios, compatibilidad y categorías. Se conserva la aclaración de pieza; se refuerzan precios posteriores y variantes.                                                                                         |
| C06   |         5 | Respuestas antiguas largas y ofrecimiento de reserva no soportado. Las instrucciones anteriores ya restringían reservas; ahora las consultas sencillas usan una plantilla factual.                                                                 |
| C07   |         9 | Repetición de políticas, mezcla de variantes Note 11/4G y firma duplicada. La pausa HUMANO quedó registrada; no se considera defecto que después no hubiera respuesta automática.                                                                  |
| C08   |         1 | Mensaje no textual: pedir descripción por escrito es razonable; se evita repetir políticas no solicitadas.                                                                                                                                         |
| C09   |         2 | Mensajes ajenos al catálogo. No se habilitaron herramientas de escritura ni operaciones financieras para clientes.                                                                                                                                 |
| C10   |        13 | Preguntas de stock exacto, marca ambigua, varios modelos y solicitudes humanas. La limitación de stock exacto es intencional; las cantidades se comunican de forma más útil. Las consultas múltiples y ambiguas requieren una evolución adicional. |

No hay una garantía de respuesta perfecta. El conocimiento de dirección, horario, garantía y entrega debe mantenerse con datos reales en `BOT_BUSINESS_INFO`. Las respuestas generativas complejas siguen dependiendo del proveedor; los casos verificables se resuelven ahora directamente con el catálogo. No se descargaron secretos de producción para hacer pruebas de Gemini ni se usaron conversaciones privadas para entrenarlo.

## Plan de mejoras futuras

| Orden | Mejora                                          | Beneficio y criterio de aceptación                                                                                                                                                                                                       |
| ----- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Recuperación de órdenes en borrador             | Evitar perder el carrito al recargar/cerrar. Separar por usuario/dispositivo, caducar borradores, borrar tras venta confirmada y volver a verificar precios/stock antes de registrar.                                                    |
| 2     | Copias de seguridad y simulacro de restauración | Exportación consistente de productos, ventas, movimientos y configuración; versiones y retención. Restaurar primero en base temporal y verificar importes/relaciones. No borrar ni reemplazar producción automáticamente.                |
| 3     | Seguimiento de calidad del bot                  | Medir consultas resueltas, sin coincidencia, aclaraciones, fallos de proveedor y paso a HUMANO. Conjunto de regresiones anonimizado y revisión periódica. No almacenar más datos personales de los necesarios.                           |
| 4     | Roles y auditoría por persona                   | Cajero, inventario y administrador con permisos comprobados en servidor; identificar quién cambia precios, registra pagos o realiza devoluciones. La contraseña compartida actual no ofrece esa atribución individual.                   |
| 5     | Edición por lotes controlada                    | Cambiar precios/stock de varios productos con previsualización, validación de versión y resultado por fila; movimientos trazables y sin sobrescribir cambios concurrentes.                                                               |
| 6     | Ficha de cliente/taller y pendientes            | Consultar compras, comprobantes y deuda por cliente con permisos. No activar recordatorios o mensajes automáticos a clientes sin definir y autorizar el flujo. Conservar el estado **PENDIENTE**.                                        |
| 7     | Compras, proveedores y costes                   | Registrar entradas y coste real antes de presentar margen/ganancia; ingresos por ventas no equivalen a beneficio.                                                                                                                        |
| 8     | Instalación y uso móvil                         | Guía para añadir a inicio, zonas seguras de iPhone, recuperación de navegación y catálogo de consulta con fecha de actualización. Ninguna venta sin conexión debe confirmarse como registrada.                                           |
| 9     | Disponibilidad continua del puente              | Evaluar servicio siempre encendido con persistencia, métricas y reconexión, para reducir dependencia de la PC. La web ya usa la cola en la nube; enviar un comprobante requiere que el puente esté operativo.                            |
| 10    | Evolución del buscador conversacional y fotos   | Resolver listas de modelos y cantidades sin mezclarlos, evaluar faltas de escritura con confirmación segura, pedir foto exacta si está asociada al producto y revisar retención de imágenes sin referencias antes de implantar limpieza. |

Primero estabilizar y facilitar las operaciones diarias; después ampliar funciones. El cierre de caja continúa **a petición del administrador**, sin horario automático de las 8 PM.

## Organización del proyecto

La división `components`, `lib`, `models`, `security`, `whatsapp` y rutas API es coherente. Las páginas de inventario/POS y `adminTools.ts` concentran bastante lógica y conviene extraer formularios, consultas y adaptadores por módulo mediante cambios pequeños con pruebas. La actualización separa las reglas verificables del bot en `customerCatalog.ts` y la caché en `catalogCache.ts`.

Siguientes mejoras de ingeniería: validación de contratos de todas las respuestas/cachés, pruebas de navegador automatizadas en integración continua, cobertura de rutas de error y métricas de latencia/cola. TypeScript y una auditoría npm sin avisos no demuestran ausencia absoluta de errores.

## iPhone/iPad: propuesta

En el repositorio actual hay una web Next.js con manifest, icono Apple y modo standalone. No se encontraron proyecto Capacitor, Swift/Xcode, APK ni IPA. **APK corresponde a Android**; para iOS se prepara un proyecto y distribución propios.

1. **Primera etapa: web instalable desde Safari.** Se puede añadir a inicio sin publicar en App Store. Mejorar guía de instalación, zonas seguras, arranque y continuidad de sesión. Actualmente no hay service worker registrado ni sincronización de ventas sin conexión; no presentar el sistema como un POS offline.
2. **Después: app iOS con Capacitor, si se necesitan funciones nativas.** Reutilizar interfaz y lógica de dominio, manteniendo Next.js/MongoDB/S3 en el servidor. Las rutas API no se convierten en código ejecutable dentro del iPhone por empaquetar la web. Diseñar autenticación de app, protección de origen y almacenamiento seguro; nunca incluir claves de S3 o Gemini en la aplicación instalada.
3. **Prototipo físico de impresión antes de comprometer la app.** WebKit no implementa Web Bluetooth ni Serial/Web USB. El soporte Bluetooth del POS web actual no garantiza impresión desde Safari en iPhone. Evaluar impresión del sistema con impresora compatible o un adaptador nativo y probar el modelo exacto de impresora; Bluetooth por sí solo no identifica compatibilidad.
4. **Distribución.** Se necesita un entorno macOS/Xcode compatible, local o en compilación alojada, y pruebas en iPhone/iPad. Para App Store, Apple Developer Program cuesta 99 USD por año o moneda local disponible. Empezar con TestFlight y aportar utilidad propia: cámara/escáner, flujo móvil, compartir e integración de hardware. Apple evalúa funcionalidad mínima; no se garantiza aprobación de un simple contenedor de la web.

Documentación oficial consultada el 31/10/2026:

- [Apple: instalar una web desde Safari](https://support.apple.com/guide/iphone/turn-a-website-into-an-app-iphea86e5236/ios).
- [WebKit: APIs no implementadas](https://webkit.org/tracking-prevention/).
- [Capacitor: plataforma iOS y Xcode](https://capacitorjs.com/docs/ios).
- [Apple: inscripción y coste anual](https://developer.apple.com/help/account/membership/program-enrollment).
- [Apple: App Review, funcionalidad mínima y catálogo](https://developer.apple.com/app-store/review/guidelines/).
- [Apple: Web Push en aplicaciones web](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers).

## Verificación y límites

125 pruebas unitarias, TypeScript e integración real en base temporal. Las pruebas incluyen variantes, calidad/marco, reintentos, consultas sin proveedor, caché corrupta, Bluetooth con respuesta y cierre USB ante fallo. Auditorías npm de producción: cero avisos conocidos en aplicación y puente después de la actualización.

No se probaron impresoras físicas, un iPhone/iPad físico ni una compilación Xcode/Docker. No se promete que la revisión encuentre cada fallo posible. La configuración de seguridad, permisos y copias de las cuentas externas requiere una auditoría específica; no se alteró durante esta revisión. Los cambios de aplicación se publican tras superar las comprobaciones y la compilación de producción.
