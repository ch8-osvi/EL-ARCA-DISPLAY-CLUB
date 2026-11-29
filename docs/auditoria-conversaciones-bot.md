# Auditoría de conversaciones del bot

Primera revisión del historial conservado en Atlas. La extracción incluyó **154 registros y 19 contactos**, del 24 de octubre al 3 de noviembre de 2026 en UTC. Hay 85 registros con rol cliente repartidos en 17 hilos. Los registros archivados se incluyeron. Los identificadores C01–C19 y números de registro se asignaron durante la lectura en orden cronológico. Se omitieron nombres, teléfonos y enlaces del informe.

La unidad del análisis es el intercambio visible. La acción registrada y la ruta del código sirven para reconstruir la decisión observable. La reacción de un cliente se atribuye únicamente a sus mensajes. Por ejemplo, volver a escribir un modelo demuestra que tuvo que reformular la consulta. El estado «leído» acredita lectura registrada y no mide satisfacción.

La evaluación de cada uno de los 85 registros con rol cliente está en la [revisión por intercambio](auditoria-bot-por-intercambio.md).

| Hilo | Observaciones del historial |
| --- | --- |
| C01 | La prueba que pidió una respuesta breve recibió un aviso de inventario. Conviene reconocer el saludo y distinguir una consulta de catálogo de una prueba informal. |
| C03 | Contestó la consulta Redmi 9A con precio y compatibilidades. Añadió instalación, garantía y ofrecimiento de apartado sin evidencia suficiente en el intercambio. |
| C04 | Interpretó una frase ambigua como un diagnóstico de pantalla. La respuesta al mensaje no textual sí pidió datos por escrito, con texto adicional innecesario. |
| C06 | Respondió sobre Redmi 9A y Samsung A12. Repitió firmas y políticas, eludió una consulta concreta de dirección y horarios y volvió a invitar a solicitar atención humana después de haberla solicitado. En una consulta múltiple devolvió una variante A03S sin verificar que correspondiera a lo pedido. |
| C07 | Contestó consultas de Itel, iPhone 8, XR y batería XS Max. Tras la derivación volvió a pedir HUMANO. Un ofrecimiento de reserva excedió la función. En iPhone 13 Pro Max repitió el precio de una pieza agotada. La consulta de batería de iPhone 11 recibió una aclaración genérica pese a indicar modelo y pieza. |
| C08 | Pedir la versión del Note 11 fue razonable. Después de recibir «4G», mezcló variantes Pro y una agotada. Para iPhone 12 Pro Max el cliente volvió a pedir precio y recibió una opción agotada junto a la disponible. Repitió la consulta de batería XR antes y después de pedir atención humana. |
| C09 | Llegaron dos mensajes de un servicio de remesas. El bot reconoció que estaban fuera de alcance y contestó dos veces con explicaciones largas. No hay evidencia de una compra o consulta de repuestos. |
| C10 | Alternó respuestas útiles con una lista de iPhone incompleta, una afirmación absoluta sobre Itel A50C y precios de piezas agotadas. En iPhone 14 Plus sí pidió la categoría y el cliente respondió «Pantallas». |
| C11 | Dos consultas recibieron un fallo de IA. El cliente repitió A70 y recibió precio. Otras consultas se resolvieron de forma concisa, aunque algunas volvieron a pedir confirmar disponibilidad después de cotizar. |
| C12 | Tras un fallo, el cliente escribió «???». La respuesta siguiente afirmó que no había Redmi 9A. Cuando repitió el modelo, el bot confirmó disponibilidad. Es un caso concreto de respuesta contradictoria tras un fallo. |
| C13 | Ante un saludo informal, afirmó que no tenía información del catálogo. Bastaba preguntar qué pieza y modelo buscaba. |
| C14 | La primera nota decía «Samsung A05» sin indicar pieza. El bot preguntó la categoría y conservó el modelo cuando la segunda nota pidió pantalla y precio. La cotización incluyó una variante agotada junto a la disponible. |
| C15 | El cliente ya había indicado marca, modelo y pantalla al repetir Note 10 Pro. La misma pregunta genérica no resolvió la consulta. Después, la transcripción «Pantalla de A03 Core» produjo una coincidencia correcta, junto a una variante agotada que añadía ruido. |
| C16 | Contestó que Note 9 estaba agotado e incluyó precio de referencia. La regla actual del código ya prevé omitir ese precio. |
| C17 | Identificó correctamente los tres modelos del pedido múltiple y presentó opciones verificadas. En el primer modelo incluyó una variante agotada junto a una disponible. |
| C18 | Preguntó la marca del A70. Al recibir «Samsung», perdió pieza y modelo. Rechazó «SM-A70» y reconoció «SM a70». Se corrigieron ambos casos en el código local y se añadió una regresión. |
| C19 | El cliente pidió todos los centros de carga disponibles. El bot exigió un modelo exacto, y volvió a pedirlo ante «Todas». Es una petición de exploración por tipo de pieza. |

Se cotejaron las tres notas de voz con sus transcripciones conservadas. Las políticas del código actual ya cubren varias respuestas históricas. Cada corrección adicional se reproduce con la versión actual antes de atribuirle un fallo.

## Centros de carga y trazabilidad

- La petición C19 ahora lista centros de carga con existencias y conserva ese contexto ante «Todas». La consulta filtra por visibilidad, categoría y nombre de pieza. Con el mismo filtro, Atlas devolvió 18 referencias disponibles. La respuesta presenta hasta 40 y avisa cuando hay más para acotar por marca. La prueba del servicio cubre los dos mensajes y comprueba que la respuesta no requiere IA.
- Los 95 registros de entrada conservados enlazan con exactamente un registro del historial por ID de mensaje. Las 96 salidas conservadas enlazan con al menos un registro por ID de salida o de mensaje. De esas salidas, 95 están marcadas como leídas y una como entregada. Dos pertenecen a pruebas de campaña. El cruce mide los registros conservados por el sistema.
- Cinco entradas se registraron como manuales. Cuatro corresponden al hilo administrativo C02, entre ellas un comprobante de venta. La entrada manual de C06 consta como entregada y su texto breve no demuestra resolución de la consulta de dirección y horario. Para medir una derivación, conviene buscar una respuesta del equipo que resuelva lo solicitado.
- La comprobación del inventario confirmó dos fichas de pantalla con redes distintas para Note 10 Pro y no devolvió una ficha de batería iPhone 11 con los filtros consultados. Conviene reproducir ambas consultas y distinguir una aclaración concreta de variante de una respuesta de catálogo sin coincidencia.

## Variantes y respuestas sin coincidencia

- La búsqueda de Note 10 Pro examina las fichas verificadas que ya recuperó. Cuando existen coincidencias separadas 4G y 5G, y falta la red en la consulta, pregunta «¿Tu teléfono es la versión 4G o 5G?». Responder con otra red sustituye la anterior. Atlas conserva una ficha 4G disponible y una 5G agotada en la fecha de revisión.
- Si la consulta identifica una batería y un modelo de iPhone y el catálogo público no devuelve coincidencias, el bot indica el resultado de la búsqueda y ofrece HUMANO. Así evita pedir de nuevo los datos ya aportados. La respuesta de agotado se conserva cuando sí existe una ficha con stock cero.
- En 84 de los 85 intercambios con clientes se registró un tiempo de preparación mayor que cero. La mediana fue 1,42 s y el percentil 95 fue 20,72 s. Trece duraron al menos 10 s y seis al menos 20 s. El máximo fue 38,04 s. Tres registros se etiquetaron como ERROR_IA. Estos tiempos son de preparación registrada. La espera hasta recibir el mensaje requiere medir el transporte por separado.
- En C07, «Okey» tuvo un tiempo de preparación registrado de 20,11 s. Esa grafía ahora entra en la misma ruta breve que «OK» y «Okay», que responde «De acuerdo.» sin invocar al proveedor. La prueba del servicio verifica la respuesta y cero llamadas de IA.

La reproducción con una base MongoDB temporal pasó por el servicio normal. Probó Note 10 Pro sin red, elección 4G y cambio a 5G agotada. Verificó centros de carga y «Todas» con una referencia visible y exclusiones de flex, ocultos y agotados. También verificó la respuesta de batería sin coincidencia. La integración terminó con salida 0 y limpió su base. El proveedor de IA estuvo desactivado para esos casos.

Antes de abrir el bot al público queda cotejar la versión que atiende en WhatsApp con esta versión local y verificar una entrega controlada, incluida la derivación al equipo. Los tiempos del historial muestran dónde priorizar. La prueba de preparación no sustituye la medición de recepción en WhatsApp.

## Derivación y versión en producción

El dominio principal resuelve en Vercel al despliegue de producción `dpl_EVhPTTRTiBfRJ4ga2S7pRGWoBvgu`, listo y asociado al commit `438740e7e98a235346d6ed9f715805c702cd5b3c`. El ping de Atlas del 3 de noviembre a las 16:26 UTC mostró el puente conectado con protocolo 3. Los cambios de respuesta y derivación de esta auditoría siguen en el árbol local. El árbol tiene otros cambios acumulados que también requieren delimitarse para preparar una versión publicable.

La solicitud de atención humana del cliente ahora registra pausa, acuse y auditoría en una transacción. Si el registro falla, la entrada queda disponible para reintento y la pausa y el acuse se revierten juntos. Si el cliente pide una persona cuando la atención automática ya está pausada, el bot informa ese estado y conserva la misma derivación. Acepta frases completas como «¿Puedo hablar con una persona?» además de «HUMANO».

La integración en base temporal provocó el fallo de registro. Comprobó que la entrada siguiera disponible, con cero acuses y sin pausa persistida. El reintento del mismo ID guardó una pausa y un solo acuse. Una solicitud posterior con otro ID recibió el estado actual sin reiniciar la derivación. La ejecución terminó con salida 0 y eliminó la base temporal. Las 179 pruebas y TypeScript también pasaron.

## Casos de aceptación para WhatsApp

La segunda comprobación de cobertura en Atlas mantuvo los 85 registros de cliente y el último registro del 3 de noviembre a las 13:56 UTC. Para medir la versión corregida queda reproducir estos intercambios en un contacto de prueba y cotejar lo que ve en WhatsApp con el historial administrativo.

| Enviar desde el contacto de prueba | Resultado esperado |
| --- | --- |
| «Pantalla A70» y, si pregunta la marca, «Samsung». En otra consulta, «SM-A70». | Mantiene pieza y modelo tras la aclaración y reconoce ambas grafías. La ficha debe corresponder a Samsung. |
| «Pantalla de Xiaomi Redmi Note 10 Pro», «4G», «5G». | Si las fichas de ambas redes existen, pide solo la red. Al cambiarla, responde con la ficha de esa red y su estado actual. |
| «Dime todas las regiones de cargas que hay disponibles», «Todas». | Lista centros de carga visibles con existencias y conserva la búsqueda al continuar. |
| «Batería d iPhone 11?» | Si sigue sin coincidencia, lo explica brevemente y ofrece HUMANO. |
| «Pantalla 13 Pro Max», «¿Tienes?», «Rienes», «Okey». | Reconsulta el mismo modelo. Si está agotado, responde sin precio. Confirma «Okey» con «De acuerdo.». |
| «¿Puedo hablar con una persona?», detalle de la consulta, respuesta del equipo y reanudación desde el panel. | El cliente recibe un acuse, el detalle aparece en el historial y la atención automática permanece pausada hasta reanudarla. Confirmar una respuesta del equipo por el mismo chat. |

Registrar la revisión que atiende el dominio, el tiempo de preparación y la hora de recepción de cada caso. La señal de acuse es el mensaje recibido. La señal de resolución de la derivación es la intervención del equipo que contesta la consulta.

## Validación local de la revisión

Una consulta breve de disponibilidad como «¿Tienes?» conserva el último modelo identificado. El caso histórico «Rienes» se interpreta del mismo modo cuando existe ese contexto. La prueba reprodujo la pantalla de iPhone 13 Pro Max agotada y comprobó que el bot mantuviera el estado sin cotizar.

La orden HUMANO respeta el bloqueo del contacto. La integración comprobó que esa entrada quede registrada sin crear una pausa ni una salida de acuse. Terminaron correctamente las 180 pruebas, la compilación local con sus comprobaciones de tipos y la integración completa con limpieza de la base temporal.

El build local `FCbR9JZwMifeK9sRh47qd` se produjo sobre el árbol de trabajo de `438740e`. Hay 257 rutas con cambios según Git, incluidas modificaciones de inventario, POS, documentación y otras áreas. La compilación comprueba ese árbol completo. La selección de archivos para publicar solo el bot y la aceptación real en WhatsApp siguen pendientes.

## Candidato aislado y prueba de cambio de tema

Se partió del commit de producción y se seleccionaron 61 archivos del servidor y panel del bot con sus dependencias, más seis archivos de pruebas. La selección conserva el puente de escritorio y las pantallas ajenas al bot de la revisión base. Incluye dependencias compartidas por inventario y caja. El listado exacto distingue estos cambios de los 257 elementos del árbol de trabajo.

La primera prueba HTTP del build aislado encontró una regresión que las consultas independientes no detectaron. Tras seleccionar un Note 10 Pro 5G agotado, la consulta general de centros de carga heredó el modelo anterior. La corrección hace que una petición explícita de ese listado inicie una consulta nueva. La regresión comprueba tanto el cambio desde la pantalla como el seguimiento «Todas».

La revisión aislada pasó **117 pruebas** y su build `oemgFQWW-iA2O2SdPRc-K` generó 16 páginas. La batería del candidato usa las pruebas heredadas junto con seis archivos actualizados o añadidos y las dependencias instaladas del proyecto. La primera ejecución necesitó actualizar dobles de prueba y resolver Baileys de la misma versión fijada en el lockfile.

El build corregido respondió los 13 intercambios por HTTP mediante webhook firmado, cola y recibos sintéticos. Una espera de 20 s interrumpió un intento y dejó un registro sintético residual, ya eliminado. En el siguiente recorrido pasaron las respuestas y el acuse, y el servidor rechazó el acceso del verificador porque no se había configurado el puerto local en Next.js. Con ese puerto fijado, una comprobación separada del mismo build completó el acuse único, el detalle visible en el historial, la respuesta manual sintética y la reanudación. Atlas confirmó cero bases temporales de estos recorridos al terminar. Los primeros dos intercambios HTTP de una ejecución tardaron 57,67 y 44,44 s contando las peticiones del verificador y la base remota. Esas cifras no representan el tiempo de entrega en WhatsApp.

El [paquete de revisión](../scratch/candidato-bot-438740e.zip) contiene los 67 archivos seleccionados y un manifiesto con el hash de cada archivo. Se superpone al commit base indicado en el manifiesto. SHA-256 del ZIP: `87f60a60fd236e9e6d2e820f4c50034ef3d9609d5e2c78777dcfe20114344c88`. Se comprobó la integridad del ZIP y se retiró la copia temporal de compilación del árbol de trabajo.

Registros locales: `scratch/bot-candidate-tests-replay.log`, `scratch/bot-candidate-build-final.log`, `scratch/bot-candidate-http-retry.log` y `scratch/bot-candidate-http-handoff.log`. La aceptación pendiente es la entrega real y la derivación en una cuenta de WhatsApp de prueba con esta revisión desplegada. El alcance del paquete es el servidor y el panel del bot con dependencias compartidas. El puente de escritorio permanece en la versión de la base del paquete.

## Preparación frente a entrega en el historial

El cruce entre entradas y salidas conservadas permite observar etapas distintas de los 85 intercambios auditados. Se encontraron 58 entradas enlazadas al historial de cliente y 57 con una salida aún conservada. De las 58 entradas, 18 tienen fecha de recepción explícita. En las demás, el cálculo parte de la creación de la entrada en la aplicación.

| Intervalo medible | Casos | Mediana | Mayor tiempo |
| --- | ---: | ---: | ---: |
| Recepción registrada o creación de entrada hasta creación de salida | 57 | 2,99 s | 40,76 s |
| Creación de salida hasta el recibo de entrega | 8 | 5,15 s | 140,57 s |
| Recepción registrada o creación de entrada hasta el recibo de entrega | 8 | 9,84 s | 156,09 s |

Los ocho casos con marca de entrega son una muestra parcial. El estado «leído» puede registrarse días después y se excluyó de la medición de entrega. En la prueba real conviene registrar la hora de envío en el teléfono de prueba, la creación de la salida y la recepción visible en ese teléfono. Eso permite distinguir la espera de preparación de la espera del puente y WhatsApp.

## Evidencia para la apertura

| Hallazgo del historial | Comprobación disponible |
| --- | --- |
| Marca y modelo perdidos en A70, versión 4G/5G, búsqueda de centros de carga y batería sin coincidencia | Conversación encadenada por HTTP sobre el build del candidato, con datos sintéticos. |
| Cotización de agotados, mezcla de variantes y compatibilidad | Pruebas de catálogo y reproducción del servicio con MongoDB temporal. |
| Confirmaciones breves y preguntas de disponibilidad con erratas | Pruebas de servicio sin llamadas al proveedor y recorrido HTTP del candidato. |
| Derivación, detalle del cliente, respuesta manual y reanudación | Prueba HTTP local con recibos sintéticos. La recepción en un teléfono de prueba sigue pendiente. |
| Dirección y horario solicitados en C06 | Atlas no contiene la ficha comercial `business`. El código del candidato responde con los campos confirmados y ofrece HUMANO para los que faltan. Las pruebas de políticas comprobaron ambas respuestas. |

Para resolver la consulta de C06 hacen falta la dirección y el horario que la tienda autorice a compartir. El candidato permite introducirlos desde **Conversaciones → Información del negocio → Guardar información**. La prueba de aceptación consiste en preguntar por ambos y comprobar que el bot devuelve los datos aprobados. Para completar la comprobación de entrega y atención humana hace falta una cuenta separada de WhatsApp que se pueda conectar al entorno de prueba.

## Prueba real con el administrador

El 3 de noviembre se envió un mensaje de prueba al número administrador autorizado. El número corresponde a una cuenta distinta de la del bot. La API de producción aceptó el mensaje con HTTP 202 y WhatsApp registró `delivered` en un intento. Pasaron 7,86 s desde la creación de la salida hasta el recibo. Referencia de la prueba `manual:qa-admin-audit-20261103-1`. La prueba usó la revisión que atiende producción y verificó la entrega saliente. El número conserva su rol de administrador, así que sus mensajes entrantes siguen la ruta administrativa. Para verificar el comportamiento de cliente del candidato se necesita conectarlo al entorno de prueba y usar un remitente con rol cliente.

## Continuidad y precisión en preguntas breves

La revisión de los 85 intercambios de clientes se convirtió en pruebas de conversación con varios turnos. El bot conserva la última consulta de producto cuando el cliente intercala una pregunta sobre la tienda. Una corrección de marco, generación de red o sufijo del modelo sustituye la selección anterior. Si el cliente pasa de una pantalla A12 OLED con marco a «¿Y del Redmi Note 11?», conserva la pieza y vuelve a verificar las calidades y marcos para el modelo nuevo. «El número del modelo es A12» permanece en la ruta de catálogo.

Para ampliar la inteligencia del bot, la próxima validación debe medir por separado identificación de modelo y pieza, fidelidad de precio y disponibilidad, compatibilidad respaldada por la ficha, claridad de la pregunta de seguimiento y latencia. Los casos sin información verificada deben pedir el dato mínimo o derivar al equipo. Conviene reproducir los casos históricos en la versión candidata y comprobar que el buscador web y WhatsApp distingan las mismas variantes.

La aplicación de este repositorio incluye un manifiesto web para la presentación instalable. La validación en Android físico y el comportamiento ante pérdida y recuperación de conexión quedan pendientes. Las correcciones de este apartado están en el código local.
