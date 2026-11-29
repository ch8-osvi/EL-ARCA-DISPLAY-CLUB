# Reducción de consultas de WhatsApp

El puente aumenta la espera sin trabajo de 0,5 segundos hasta 30 segundos. Ante errores aumenta hasta 60 segundos. También aplica espera cuando WhatsApp está desconectado. Los mensajes locales y la finalización de trabajo de IA despiertan el puente. Se conserva el límite de presencia de 60 segundos: el intervalo normal máximo es 30 segundos.

En reposo, la consulta `work` pasa de unas 864.000 a 86.400 solicitudes por 30 días de ejecución continua. Esto no incluye `process`, perfiles, mensajes, confirmaciones ni errores. El puente también lanza hasta dos solicitudes `process` por ciclo: su frecuencia baja junto con la del ciclo. No se puede deducir el consumo histórico exacto sin métricas por ruta y periodo.

El panel consulta estadísticas cada 30 segundos. La configuración se carga al entrar, al actualizar manualmente y cada cinco minutos durante el sondeo. Oculto y sin sonido no consulta; con sonido consulta una vez por minuto. En ocho horas visibles se esperan aproximadamente 960 consultas de estadísticas y 96 de configuración, frente a las 19.200 combinadas anteriores; las acciones manuales y los cambios de filtros añaden solicitudes.

Un envío iniciado remotamente, por ejemplo desde el panel o una campaña, puede esperar hasta 30 segundos para ser recogido cuando el puente está inactivo. Las alertas del panel también pueden retrasarse hasta el siguiente sondeo. No se ha implementado una conexión push.

## Activación

Publicar los cambios del panel mediante el flujo habitual del proyecto. Reiniciar el puente local para cargar `whatsapp-bridge/server.js`, conservando `auth_session`, `spool` y `message-cache`. Si el supervisor está activo, detener su tarea antes de detener el proceso y volver a iniciarla después. Este cambio de código no publica ni reinicia servicios automáticamente.

Comparar después de la activación las invocaciones por ruta durante periodos equivalentes, con el mismo número de pestañas y horas de puente encendido. El ahorro estimado se refiere al sondeo en reposo, no al consumo total de la aplicación.
