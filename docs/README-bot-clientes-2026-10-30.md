# Atención a clientes por WhatsApp — 30/10/2026

Se revisaron 43 registros de consultas de clientes del 24 al 30 de octubre mediante acceso de lectura a MongoDB Atlas. Son interacciones, no necesariamente 43 personas o conversaciones diferentes. No se copiaron teléfonos, nombres ni conversaciones completas a este documento y no se enviaron mensajes a clientes.

## Hallazgos y ajustes

| Hallazgo observado                                                         | Cambio                                                                                                                                                                                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ofrecía reservar sin disponer de esa función.                              | Instrucciones explícitas para no ofrecer reservas ni tramitar pedidos; si el cliente lo solicita, remitir al equipo.                                                                                   |
| Preguntaba si debía verificar existencias que ya estaban verificadas.      | Indicar disponibilidad, calidad y precio juntos; distinguir Agotado de Disponible y Bajo stock.                                                                                                        |
| «Y los precios» perdía la última marca y podía retomar un modelo anterior. | Reconstruir referencias de los últimos turnos del cliente; conservar la última consulta relevante, incluyendo marcas sin números. No tomar modelos sugeridos por el bot como una petición del cliente. |
| «4G» se interpretaba como una consulta nueva.                              | Conservar el modelo de la consulta anterior en respuestas cortas sobre versión.                                                                                                                        |
| XR podía mezclarse con otros iPhone.                                       | Añadir restricciones de modelo completo XR/XS y de marca en consultas públicas. Reconocer iPhone SE sin interpretar el pronombre español «se» como un modelo.                                          |
| Repetía aclaraciones de categoría pese al contexto.                        | Comprobar la categoría de la consulta resuelta, además de la pregunta actual.                                                                                                                          |
| Mezclaba versiones o afirmaba compatibilidad exclusiva sin evidencia.      | Exigir compatibilidad explícita en la ficha; distinguir Note 11/11S/Pro/4G/5G y pedir una aclaración concreta ante ambigüedad.                                                                         |
| Presentaba el precio registrado como un precio histórico.                  | Explicar que es el precio registrado; no inferir precios anteriores.                                                                                                                                   |
| Algunas respuestas incluían la firma duplicada.                            | El servidor elimina la firma generada por el modelo y la agrega una sola vez al primer turno cuando corresponde.                                                                                       |
| Podía mostrar errores técnicos del proveedor al cliente.                   | Respuesta breve para reintentar o solicitar HUMANO, conservando el diagnóstico para administradores.                                                                                                   |

La búsqueda y las herramientas del administrador conservan su recorrido. No se modificaron productos, existencias, ventas, permisos ni conversaciones de clientes para efectuar la auditoría. La pausa HUMANO y el catálogo oculto siguen protegidos.

## Verificación

- `npm test`: 105 pruebas, incluidas regresiones de contexto, XR/SE, privacidad, firma y errores.
- `npm run typecheck`: validación TypeScript.
- `npm run test:integration`: rutas reales y consultas MongoDB en una base nueva `codex_bot_verification_<aleatorio>`, eliminada al terminar. Verifica XR frente a iPhone 11, categoría batería, seguimiento de precios, productos ocultos y ausencia de stock exacto en el contexto del cliente. Gemini se sustituye por un doble de prueba; no existe envío a WhatsApp.

Las restricciones de búsqueda, la firma y el tratamiento de errores se verifican en código. Las mejoras de redacción y compatibilidad dependen también del modelo generativo: no equivalen a una garantía de respuesta perfecta. No se pudo validar la redacción con Gemini real: el entorno local carece de su clave y la revisión automática rechazó descargar la configuración sensible de producción. No se creó el archivo temporal solicitado ni se copiaron esas credenciales.

Los errores antiguos de «IA no disponible» están presentes en el historial; este ajuste no cambia de proveedor ni pretende resolver una eventual falta de cuota. Conviene revisar nuevas interacciones después del despliegue para evaluar las respuestas reales.
