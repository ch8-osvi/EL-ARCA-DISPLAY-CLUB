# Rotación coordinada y publicación posterior

## Credencial MongoDB histórica

Se detectó una URI con credencial en versiones antiguas de `.env.local` del historial de Git. No se reproduce su valor. No se comprobó si esa credencial sigue siendo válida. Este trabajo no rota usuarios, edita secretos de producción ni reescribe historial.

Propuesta de ejecución coordinada:

1. Identificar privadamente dónde se usa el usuario histórico: web publicada, entorno local y puente. Inventariar consumidores sin copiar la URI en incidencias, capturas o registros.
2. Crear en Atlas un usuario nuevo con los permisos mínimos de las bases que realmente utilice cada servicio. Para QA, preferir un usuario separado limitado a bases de pruebas. Conservar temporalmente el usuario anterior durante el cambio.
3. Actualizar la URI nueva en el entorno de pruebas y comprobar conexión, transacciones e índices. Las pruebas de este repositorio generan nombres temporales; el usuario de QA debe poder crear y eliminar únicamente esas bases.
4. Preparar la nueva configuración de web y puente y coordinar una ventana corta. Publicar la web en una etapa posterior autorizada; reiniciar el puente con la configuración nueva y comprobar autenticación, heartbeat, cola y una operación ficticia acordada.
5. Comprobar que todos los consumidores usan el usuario nuevo; revocar el anterior. La rotación pierde su efecto si se deja activo indefinidamente el secreto expuesto.
6. Verificar que la credencial revocada ya no conecta y registrar solo el resultado, nunca su valor. Revisar accesos de Atlas durante el periodo relevante.
7. Valorar limpieza del historial en una tarea separada y coordinada con todos los clones. Revocar el secreto es previo; eliminarlo del historial por sí solo no lo invalida.

Si el nuevo usuario falla antes de revocar el anterior, restaurar temporalmente la configuración anterior y corregir permisos. Después de revocarlo, la reversión debe usar otra credencial válida y privada.

## Fuentes y publicación

El despliegue publicado examinado es `dpl_9GJPBC7Ygk6jsWN12LWZ38Kmggr5` del proyecto `prj_OAwMsX1fgR6Q76SDK1lWMTf823Gt`. El 23/11 se recuperó el acceso, se descargaron íntegros 203 archivos y se confirmó que ese despliegue continúa asociado al dominio. La comparación textual y las decisiones están documentadas en [consolidación de fuentes](../qa-2026-11-23/consolidacion.md).

El descargador privado de `scratch/implementation-2026-11-22/download-source.cjs` recupera fuentes a una carpeta separada y verifica SHA-1. No descarga `.env` ni publica. Se preservaron los respaldos y el punto de control previo a consolidar, sin reescribir Git.

Orden de publicación una vez concluida esa revisión:

1. Crear una revisión versionada y revisable con fuentes consolidadas, lockfile y evidencia. El estado de trabajo existente se preservó sin commits, resets ni limpieza automática.
2. Ejecutar la comprobación automática completa con MongoDB desechable y transportes simulados. El workflow preparado no necesita secretos de producción.
3. Crear preview con base y secretos de prueba. Comprobar sesión, cabeceras de éxito/error, fotografías, OCR/IA y mensajería solo con destinatarios acordados.
4. Comprobar impresoras, papel, Safari/iPhone y teclado virtual en sus dispositivos. No declarar esas verificaciones aprobadas mediante emulación de escritorio.
5. Aprobar una versión concreta para producción. Registrar el despliegue anterior y cómo promoverlo de nuevo; mantener una copia de seguridad de datos antes de cualquier cambio de configuración o migración.
6. Después de publicar, ejecutar el verificador de lectura y repetir la comprobación de cabeceras y funciones exclusivas. Ante una regresión, volver al despliegue anterior y revisar operaciones inciertas antes de repetir ventas o stock.

Las nuevas colecciones de recibos son aditivas; no hay migración destructiva. No borrar `MutationReceipt`, `Sale.requestId`, devoluciones ni movimientos: forman parte de la protección persistente contra reintentos.
