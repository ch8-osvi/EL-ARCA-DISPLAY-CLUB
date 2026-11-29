# WhatsApp: capacidad actual y apertura a clientes

Revisión del 31/10/2026. Este trabajo añade una prueba aislada y este informe; no cambia la concurrencia, las cuotas ni la configuración de producción.

## Conclusión

El bot puede atender a distintos clientes con contexto separado, pero actualmente prepara las respuestas **una consulta a la vez**. Conviene abrirlo progresivamente y mejorar la cola antes de una promoción amplia. El número de contactos no determina la capacidad: importa cuántos mensajes llegan al mismo tiempo y cuántos requieren IA.

Ya admite chats individuales válidos que no estén bloqueados; compartir el número aumenta la demanda, no activa un modo especial de escalado. Los grupos se ignoran. Una conversación pausada para atención humana conserva ese comportamiento.

## Evidencia obtenida

En la lectura de producción realizada durante esta revisión, el puente estaba conectado y no había entradas ni salidas pendientes. Se observaron 71 entradas completadas y 70 salidas con confirmación de entrega o lectura. La diferencia entre ambos contadores no demuestra pérdida: no toda entrada requiere una respuesta. Es una fotografía puntual, no una prueba de capacidad bajo carga.

De 61 registros disponibles de clientes, 51 tenían modelo de IA registrado. La mediana de su tiempo de procesamiento fue 2.437 ms y el máximo 25.378 ms. Esos tiempos no incluyen espera en cola ni entrega por WhatsApp y corresponden mayormente al flujo histórico, anterior a las respuestas directas recientes del catálogo. No había muestras de ese nuevo flujo con las que medir su rendimiento real en producción.

Se ejecutó `scripts/verify-bot-capacity.cjs` con una base MongoDB temporal, productos y teléfonos ficticios. Se usaron la recepción, el procesador de catálogo y la creación de salidas reales del código; Gemini y el transporte de WhatsApp quedaron excluidos.

| Comprobación | Resultado |
| --- | --- |
| Usuarios simulados | 20 |
| Mensajes únicos | 40 |
| Retransmisiones adicionales del mismo identificador | 5 |
| Entradas completadas / respuestas en cola | 40 / 40 |
| Conversaciones mezcladas | 0 |
| Respuestas adicionales por retransmisión | 0 |
| Llamadas a Gemini | 0 |
| Stock alterado | 0 productos |
| Tiempo de procesamiento secuencial | 143.591 ms, aproximadamente 2 min 24 s |
| Servicio medio / percentil 95 por mensaje | 3.585 ms / 5.334 ms |

La base temporal se eliminó al terminar. No se enviaron mensajes a clientes. Los datos están en [qa-bot-capacity-2026-10-31.json](qa-bot-capacity-2026-10-31.json).

**Esta prueba no certifica 20 conexiones simultáneas de WhatsApp ni un máximo de producción.** Su tasa local de 16,71 mensajes/minuto mide únicamente este recorrido de aplicación contra Atlas. Excluye el sondeo del puente, el transporte, sus confirmaciones, audios, Gemini y diferencias de red/infraestructura.

## Cómo se comporta hoy con una ráfaga

1. El puente guarda los mensajes recibidos en archivos locales y los registra en la cola de la nube. Hay deduplicación por identificador y reintentos.
2. Un único trabajador del puente solicita trabajo. El endpoint prepara una entrada por llamada; las respuestas pendientes tienen prioridad de envío.
3. Cada chat tiene contexto y un bloqueo propio. Eso ayuda a separar conversaciones, pero no hace que el trabajador actual responda en paralelo.
4. Una consulta compleja o un fallo lento puede retrasar a quienes escribieron después, incluso si solo preguntan un precio. Las consultas verificadas del catálogo ya evitan Gemini cuando procede, pero siguen pasando por la misma cola.
5. Si la PC se apaga o suspende, el puente deja de procesar y enviar. Las colas ya persistidas sobreviven; no se verificó que todos los mensajes recibidos durante una desconexión se recuperen automáticamente al volver.

Como ejemplo aritmético, si cada consulta tardara tres segundos y no hubiera otros costes, veinte consultas secuenciales necesitarían aproximadamente un minuto y cien, cinco minutos. Es una ilustración del efecto de la cola, no una predicción ni un compromiso de respuesta.

## Límites y riesgos concretos

- La recepción admite hasta 60 mensajes/minuto por teléfono. El servicio aplica además 15/minuto para clientes y 40/minuto para administradores al procesarlos. Esto frena abuso individual, pero no limita una ráfaga conjunta de muchos teléfonos ni garantiza capacidad suficiente.
- La IA tiene un contador global de aplicación de 60 consultas/minuto. Los reintentos, modelos alternativos y transcripciones pueden generar llamadas adicionales al proveedor. No equivale a la cuota real del proyecto Google.
- El presupuesto predeterminado es de 200.000 tokens en una ventana móvil de 24 horas, compartido entre usos. La configuración puede cambiarlo. Con la media histórica observada de unos 1.748 tokens, equivaldría aproximadamente a 114 consultas de IA si todo el presupuesto se destinara a ellas; no limita del mismo modo las respuestas directas del catálogo ni constituye una capacidad diaria garantizada.
- El presupuesto se comprueba antes de la petición sin reserva atómica. Antes de añadir paralelismo hay que evitar que varias solicitudes consuman simultáneamente el mismo saldo disponible.
- La subida del conjunto de archivos entrantes precede al procesamiento del trabajo. Una acumulación grande o un fallo al registrar una entrada puede retrasar las demás. Los archivos tienen nombres derivados de un hash: su enumeración no garantiza orden cronológico por chat.
- Los bloqueos por teléfono ya existen, pero el procesamiento necesita una selección justa: un chat ocupado no debe impedir avanzar a los demás. También hacen falta reintentos con espera progresiva y control de propiedad de los bloqueos.
- Administradores y clientes comparten la cola. Un pico puede retrasar confirmaciones administrativas que tienen caducidad. La petición de atención humana también debe poder adelantarse y detener respuestas que estén preparándose.

Las cuotas activas de Gemini dependen del proyecto, modelo y nivel de servicio; deben verificarse antes de aumentar la carga: [documentación oficial de límites](https://ai.google.dev/gemini-api/docs/rate-limits). No se modificaron cuotas ni presupuestos en esta revisión.

## Plan recomendado

### 1. Preparar respuestas de varios chats sin perder el orden

Separar recepción, preparación y envío. Empezar con un límite pequeño de dos a cuatro conversaciones distintas en preparación, manteniendo una sola sesión de WhatsApp y envíos regulados. Antes, asegurar una secuencia explícita por chat, selección justa, bloqueos renovables y pruebas de duplicación, recuperación y pausa humana. Las consultas lentas de IA no deberían bloquear todas las consultas rápidas del catálogo.

### 2. Controlar la acumulación y el presupuesto

Añadir límites de cola globales basados en longitud y antigüedad, reserva atómica de tokens, prioridad administrativa equilibrada y reintentos con espera progresiva. Mostrar un único aviso de espera cuando sea necesario; evitar una respuesta de advertencia por cada mensaje de un usuario insistente. Dar tratamiento inmediato y seguro a la solicitud de atención humana.

### 3. Mejorar la comprensión de mensajes habituales

Agrupar fragmentos consecutivos del mismo cliente durante una ventana corta y limitada, por ejemplo «hola», «pantalla», «A12». No agrupar confirmaciones administrativas ni comandos de modificación. Conservar intención, modelo, categoría y calidad en contexto estructurado, consultando siempre de nuevo precios y disponibilidad. Ampliar pruebas con errores de escritura, varios modelos, cantidades, cambios de categoría y peticiones ambiguas.

### 4. Medir el servicio completo y asegurar continuidad

Registrar espera en cola, tiempo de preparación y tiempo hasta entrega por separado; medir percentiles, pendientes, antigüedad del más antiguo, fallos y presupuesto. Preparar operación continua del puente y verificar recuperación tras cortes reales. Mantener una sola sesión de transporte; aumentar trabajadores no significa abrir varias sesiones con la misma autenticación. Evaluar infraestructura y, si el volumen lo justifica, la plataforma oficial de WhatsApp Business.

### 5. Abrir por etapas

Invitar primero a un grupo pequeño, por ejemplo 20–30 clientes distribuidos durante varios días, y medir antes de ampliar. Es una propuesta de piloto, no un límite de usuarios concurrentes certificado. Probar expresamente ráfagas, audios lentos, retransmisiones, desconexiones y transferencia a una persona.

Como objetivos iniciales del piloto: ninguna mezcla de chats ni duplicación observada; percentil 95 de respuestas sencillas cercano a diez segundos o menos; cola habitualmente por debajo de treinta segundos de antigüedad y fallos por debajo del 1 %. Son objetivos para validar y ajustar, no resultados ya obtenidos.

## Alcance de esta entrega

Se revisó el flujo actual, se consultaron métricas sin copiar datos personales al informe y se añadió una prueba reproducible. No se cambió el comportamiento del bot, no se hicieron envíos, no se aumentaron costes y no se desplegó una nueva arquitectura. El siguiente cambio de implementación recomendado es la separación de preparación y envío con concurrencia limitada y orden garantizado por conversación.
