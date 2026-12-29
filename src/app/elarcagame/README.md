# EL ARCA TYCOON

Abre `/elarcagame` con `npm run dev`. La demo usa React y transiciones CSS para tres estaciones con trayectos fijos. Esto evita cargar un motor adicional en móvil. No hay API del juego ni acceso a datos comerciales. Los dos componentes de analítica excluyen la ruta.

1. Toca la nevera y después la burbuja cuando aparezca la marca verde. También puedes usar 1, 2 y 3 y la barra espaciadora con el foco fuera de los botones.
2. Tras cinco ventas abre Mejoras y gasta 150 monedas en confituras. Repón en Stock. Si no puedes pagar cinco unidades, puedes comprar una.
3. Con doce ventas y 160 monedas abre Accesorios. Las fundas, los cables y los cargadores consumen el mismo stock. Recoge todos los productos antes de entregar.
4. Pausa permite cambiar sonido y calidad o borrar la partida con confirmación. El progreso depende del navegador y del dominio. Borrar los datos locales lo elimina.

## Recursos y validación

Las láminas originales quedan fuera del repositorio. Los WebP individuales en `public/elarcagame` se recortaron por objeto. Conserva el anclaje inferior central al sustituir las poses. Los SVG de cable y cargador son propios. Hay dos modelos de cliente con variantes de color. Las animaciones son provisionales.

Ejecuta `node scripts/tycoon-test.mjs` con Node 24, `npm run lint` y `npm run build`. Con Chrome instalado y el servidor en 127.0.0.1:3428 ejecuta `node scripts/tycoon-browser.mjs`. Puedes indicar otra dirección mediante GAME_ORIGIN. Las capturas se guardan en la carpeta temporal. Falta validar dispositivos físicos.

## Vista previa

La rama feature/arca-tycoon desactiva la publicación automática por Git. Tras una compilación limpia ejecuta `node scripts/tycoon-preview.mjs` con el proyecto Vercel vinculado y la carpeta de salida vacía. Desde .vercel/tycoon usa `vercel deploy --prebuilt` en modo preview con el SHA como metadato. El paquete contiene HTML estático, archivos del cliente y recursos gráficos. No subir la aplicación completa ni promover la demo a producción.

Para retirar la prueba, desactiva la vista previa y vuelve a main. Si en el futuro se integra, revierte los commits del juego en orden inverso y comprueba catálogo, administración e inventario.
