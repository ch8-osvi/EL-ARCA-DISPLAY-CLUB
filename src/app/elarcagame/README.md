# EL ARCA TYCOON · Gestión continua

Abre `/elarcagame` con `npm run dev`. La simulación usa React y TypeScript con pasos de 50 ms, transiciones CSS y un plano con ocho direcciones. Los productos y cobros son ficticios. El juego no usa las API del negocio. Se excluye su ruta de los dos sistemas de analítica comercial.

## Primera partida

Noé comienza con un único refresco y sin límite de tiempo. Al tocar la nevera espera a que la burbuja se ilumine y tócala para cobrar. La siguiente visita enseña el pedido doble y los accesorios. Las pistas continúan en Tienda y Mejoras. Las partidas antiguas conservan su progreso. En Pausa puedes omitir la guía o elegir «Practicar con Noé» para repetirla sin guardar encima de tu partida. Al recargar durante la práctica se recupera la partida original.

Cada burbuja indica el precio acordado. En Ventas se conservan los últimos cinco recibos, con coste de reposición, margen, propina, comisiones y premios. A precio normal, el refresco se vende por 25 y cuesta 10. La funda, el cable y el cargador se venden por 40 y cuestan 16. La compra de stock descuenta el coste una sola vez.

## Controles

- Toca el suelo para caminar y cancelar tareas pendientes. Toca estaciones y pedidos para encadenar acciones. Puedes pulsar la nevera, las confituras y las dos burbujas sin esperar entre toques. Noé recoge y entrega en ese orden. La bolsa empieza con cuatro espacios y puede ampliarse a ocho. Las teclas 1 a 5 eligen estaciones. Espacio entrega con el foco fuera de los botones.
- Ventas muestra cada pedido, su importe acordado, la bolsa, el objetivo y la caja de hoy o ayer. Los menús y la pestaña oculta pausan la simulación. El día dura tres minutos de juego activo, con mañana, hora punta y tarde. No hay niveles ni reinicios diarios del negocio.
- Cada cliente tiene su plazo. Las urgencias dan menos tiempo. Una entrega rápida puede generar propina. Completar cinco ventas personales seguidas sin abandonos da 45 monedas una vez por día. Las ventas automáticas no aumentan la racha. Si alguien se marcha, puedes reutilizar los artículos o devolverlos desde Tienda.
- Tienda muestra el margen unitario antes de comisiones. Oferta baja precios un 15 %, aumenta visitas y paciencia. Premium sube un 20 %, espacia visitas y reduce paciencia. Se redondea por unidad. El precio se fija al llegar. Las fundas, los cables y los cargadores usan el mismo inventario. Se puede activar la compra automática, que se revisa cada tres segundos y reserva 20 monedas. La reposición manual puede utilizar esa reserva.
- Mejoras permite invertir conservando al menos 10 monedas. Una segunda sucursal añade 5 por venta y no tiene mapa propio. Personal permite contratar y pausar empleados. La dependienta atiende productos simples y combinados por 5 monedas por encargo. El técnico requiere taller o CNC y cobra 12 por trabajo. Al pausar al personal se termina el encargo en curso. Cada uno tiene su recorrido y pedido reservado.
- La partida se guarda en el navegador por origen. Al cambiar el dominio de la vista previa la anterior sigue en el dominio antiguo. Borrar los datos del sitio elimina la partida. El reinicio pide confirmación. Se leen las partidas anteriores del mismo origen.

## Recursos y pruebas

Los SVG local y marble sirven de referencia para salon.webp y mostrador.webp. El plano lógico mide 400 × 440. Actualiza obstáculos y puntos de servicio en engine.ts al mover muebles. Los pies determinan la profundidad. Los WebP local0 a local7 son seis clientes y dos empleados. Los ocho cuadros stride se alternan para caminar de frente o de espaldas y se reflejan para caminar a la izquierda. Los clientes y empleados usan poses individuales con animación CSS.

Con Node 24 ejecuta `node scripts/tycoon-test.mjs`, `npm run lint` y `npm run build`. Con Chrome instalado y el servidor en 127.0.0.1:3431 ejecuta `node scripts/tycoon-browser.mjs`. Usa GAME_ORIGIN para indicar otra dirección. Las capturas quedan en la carpeta temporal. La emulación táctil no sustituye las pruebas en Safari iOS y Android físicos.

## Vista previa y reversión

La rama feature/arca-tycoon desactiva la publicación automática. Tras compilar, ejecuta `node scripts/tycoon-preview.mjs` con el proyecto Vercel vinculado. Desde el directorio que imprime usa `vercel deploy --prebuilt` para preview con el SHA como metadato. Solo se incluyen HTML, archivos de cliente y recursos gráficos. No promover a producción.

Para volver a la versión anterior conserva su URL de vista previa o revierte los commits posteriores a 4ab9796 en orden inverso sobre la rama de trabajo.
