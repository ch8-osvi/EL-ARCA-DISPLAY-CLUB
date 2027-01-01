# EL ARCA Tycoon 2.5 · Laboratorio

Base publicada 11caa2df1d1580913e9b9ec30ca4c1e9b455a9dd. Solo /tycoon. No hay integración con el catálogo, POS, usuarios del negocio, cobros, correo ni servicios de terceros. El guardado es personal y editable. La validación de forma, referencias y rangos no es un sistema antitrampas. Nunca usar estos saldos para premios reales.

## Probar en local

Con Node 24, npm ci, Chrome y WebKit de Playwright instalados, ejecutar desde la raíz sin archivos de entorno del comercio.

1. npm run build
2. node scripts/tycoon/lab.mjs en una terminal interactiva inicia MongoDB 8.0.12 temporal en loopback y Next en http://localhost:3525/tycoon. El programa ignora las URI del entorno. Usa el binario local .vercel/local-mongod.exe si existe. Si falta, mongodb-memory-server-core descarga MongoDB para la plataforma. Escribir stop para destruir la base efímera. Nunca usar este laboratorio con datos privados o un equipo compartido.
3. node scripts/tycoon/accounts.mjs comprueba cuentas, validación de cuerpo y origen, sesión y administración separadas, repetición, concurrencia, límites y eliminación. Iniciar un laboratorio nuevo si se alcanza el límite entre corridas.
4. node scripts/tycoon/profile.mjs full prueba Chrome táctil de 390 y teclado de 1280 con perfiles ficticios. Cambiar full por webkit para migración en WebKit 320, ios para probar también cuentas en WebKit con un certificado HTTPS temporal en memoria de PowerShell 7 para localhost:3526 (solo en contexto de pruebas), offline para comprobar reinicio del invitado sin red. Las capturas quedan solo en .vercel.
5. node scripts/tycoon/restart.mjs y, cuando indique que espera, escribir restart en la terminal del laboratorio. Reinicia Next con la misma base. El test verifica la cookie y el saldo sin persistir credenciales en archivos.
6. node scripts/tycoon/test.mjs, node scripts/tycoon/season.mjs y node scripts/tycoon/casa.mjs ejecutan estrategias diferentes de 100 días con semilla 20261229. La última valida instantáneas durante el juego.

7. node scripts/tycoon/rewards.mjs comprueba el premio semanal, la exportación, el ambiente desbloqueado, la restauración de Noé y el recurso de Cristal.

## Protocolo y privacidad

GET /tycoon/player lee solo el jugador de la cookie __Host-tycoon25. POST requiere JSON, origen de la aplicación y cabecera x-tycoon con valor 25. Las operaciones admitidas son signup, login, logout, save y delete. El identificador de vista x-player-view evita escribir con la pestaña de otra sesión. Solo la sesión resuelve el propietario. Se requiere contraseña de nuevo para eliminar la cuenta. Sin recuperación por correo hasta contar con un canal autorizado. Usar un gestor de contraseñas. La cookie Secure, HttpOnly y SameSite Strict expira en 14 días. El cierre invalida la sesión actual. El borrado elimina jugador y sesiones. Las exportaciones, copias de invitado y otros navegadores son responsabilidad del jugador.

- players usa un _id derivado del usuario normalizado, uid aleatorio por alta, hash Argon2id con sal, rev, op, checksum, data y backup. Los campos de autenticación y el resumen de la operación quedan fuera de la partida. Se actualiza en una operación condicional por revisión. Un op repetido no suma nada. Un conflicto devuelve 409. La copia de servidor conserva una revisión anterior rotativa.
- data tiene schema 1, at en milisegundos, look y state de motor versión 2. Incluye posición, tienda ficticia, citas, recepciones, pedidos, progreso, estadísticas, preferencias y personaje. Máximo 65536 bytes por petición. Las rutas se reconstruyen al cargar.
- sessions guarda solo la huella del token, owner, uid y expires. limits mantiene contadores atómicos por ventana y huellas de identificadores. La aplicación comprueba vencimiento incluso antes de la limpieza TTL.
- El invitado conserva arca.tycoon.v2 y arca.tycoon.profile. La cola guarda solo el estado pendiente y su revisión bajo una clave por jugador. El perfil ofrece reintento y copia anterior. En equipos compartidos cerrar sesión antes de salir. Sin conexión, terminar de sincronizar al recuperar internet antes de cambiar de dispositivo.
- En Mi perfil → Copias y dispositivos se puede exportar JSON o importar un archivo del motor 2.4 o exportación 2.5. La importación solicita confirmación y conserva copia local previa. Para la versión anterior que aún no exporta, en el navegador del dominio de origen usar las herramientas del navegador, Aplicación → Almacenamiento local, copiar solo el valor de arca.tycoon.v2 a un archivo JSON local, sin compartirlo. No acceder a cookies ni a otras claves. Los dominios no comparten almacenamiento.
- La preparación opcional para invitado almacena únicamente el documento público de juego y recursos estáticos. No almacena la cuenta ni la API. No se ofrece en la vista previa protegida. Repetir la preparación tras actualizar el juego.

## Antes de habilitar la conexión remota

Pendiente de aprobación separada. No cambiar la red ni los usuarios existentes. Confirmar clúster, capacidad gratuita, política de acceso y costes antes de crear nada. Usar un entorno de prueba exclusivo, sin partidas reales.

1. Un responsable autorizado debe preparar arca_tycoon con las colecciones players, sessions y limits. Conservar índices únicos _id. Añadir en sessions índice uid ascendente y en sessions y limits índices TTL expires ascendente con expireAfterSeconds 0. Revisarlos antes de activar el acceso. El proceso web no administra índices.
2. Limitar tycoon_player al clúster y a estas tres colecciones. players requiere FIND, INSERT, UPDATE, REMOVE. sessions requiere FIND, INSERT, REMOVE. limits requiere FIND, INSERT, UPDATE. Sin permisos heredados, administración ni acceso comercial. Confirmar aislamiento con el responsable de Atlas.
3. Solo el propietario introduce TYCOON_MONGO_URI en el gestor de secretos de Vercel, marcado sensible, solo Preview de feature/tycoon-25. URI mongodb+srv con usuario tycoon_player, contraseña codificada para URL, host autorizado de Atlas, ruta /arca_tycoon y sin parámetros. No pegarla en chat, archivos del repositorio, cliente ni logs. No usar MONGODB_URI. Si requiere ampliar permisos, cambiar red o contratar recursos, detenerse.
4. Volver a desplegar únicamente la vista previa protegida. Probar rechazo anónimo de Vercel, aislamiento de sesiones, persistencia con dos dispositivos y restauración de respaldo. Verificar límites y registros sin exponer credenciales. Probar teléfonos físicos y evaluar costes. Solicitar aprobación de Osvi antes de cualquier promoción. Mantener 2.4 disponible y conservar las copias de invitado.
