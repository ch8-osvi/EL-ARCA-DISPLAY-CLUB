# EL ARCA TYCOON

Abre `/elarcagame` con `npm run dev`. La demo usa React, TypeScript y animación CSS. Todo el estado de la tienda es ficticio. No hay API del juego y se excluye esta ruta de los dos sistemas de analítica comercial.

## Controles

- Toca suelo libre para dirigir a Noé. Otro toque cambia el destino. El buscador de rutas usa una cuadrícula con ocho vecinos, sin cortar esquinas. Los pies determinan la profundidad. Si apuntas a un obstáculo se elige el suelo accesible más cercano.
- Toca la nevera, el estante o el expositor para recoger una unidad. Puedes cargar cuatro y ampliar la bolsa a ocho. Para un pedido doble toca la estación por cada unidad y espera a que la recoja. Fundas, cables y cargadores usan el mismo stock de accesorios.
- Cada cliente tiene 45 segundos desde su llegada. Una burbuja verde indica que tienes todos sus productos. Toca la que prefieras. Si alguien se va, puedes vender lo que llevas a otra persona o devolverlo en Tienda. Las teclas 1 a 5 seleccionan estaciones y espacio entrega el primer pedido cubierto con el foco en el suelo.
- Ventas muestra pedidos y bolsa. Tienda repone mercancía. Mejoras permite abrir trabajos de taller y CNC, ampliar puestos o conseguir una segunda sucursal con ingresos pasivos. La sucursal se simula, sin un segundo mapa. Las inversiones dejan 10 monedas de reserva. Personal contrata un dependiente o un técnico que atienden automáticamente si hay pedidos compatibles.
- Pausa y los menús detienen el reloj. El progreso se guarda en el navegador por origen. Si se encuentra una partida v1 en el mismo origen se conservan el saldo, las ventas, la reputación, la experiencia y las existencias, se devuelven los productos en mano y se renuevan los pedidos. Se puede reiniciar con confirmación.

## Recursos y pruebas

`public/elarcagame/local.svg` es el suelo con paredes de 400 × 440 unidades. `marble.svg`, cristales, columnas y estaciones se superponen al mapa. Actualiza también los obstáculos y los puntos de servicio de engine.ts al cambiar muebles. Los WebP proceden de las láminas del proyecto. La marcha usa poses alternadas y una vista posterior articulada por capas. Faltan ciclos de animación dibujados para cada dirección.

Ejecuta `node scripts/tycoon-test.mjs` con Node 24, `npm run lint` y `npm run build`. Con Chrome instalado y el servidor en 127.0.0.1:3431 ejecuta `node scripts/tycoon-browser.mjs`. Puedes indicar otra dirección en GAME_ORIGIN. Las capturas quedan en la carpeta temporal. Las pruebas con pantalla táctil simulada no cubren Safari iOS ni los dispositivos Android físicos.

## Vista previa y reversión

La rama feature/arca-tycoon tiene desactivado el despliegue automático. Tras una compilación limpia ejecuta `node scripts/tycoon-preview.mjs` con el proyecto Vercel vinculado. Desde el directorio que imprime usa `vercel deploy --prebuilt` en modo preview con el SHA como metadato. Solo se incluyen HTML estático, archivos del cliente y recursos gráficos. No promover a producción.

Para volver a la primera demo utiliza su vista previa anterior o revierte en orden inverso los commits posteriores a 8dfb146 en la rama de trabajo. La versión anterior utiliza otra clave de guardado.
