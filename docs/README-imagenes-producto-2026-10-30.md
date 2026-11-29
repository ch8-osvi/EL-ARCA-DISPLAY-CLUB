# Imágenes de producto — 30/10/2026

El administrador puede añadir, cambiar o quitar una foto al crear o editar un producto en `/admin/pos/inventario`. La foto es opcional: el icono de categoría se conserva siempre. Cuando existe foto, aparece una miniatura independiente de 40 × 40 píxeles, ampliable al tocarla. Sin foto no se muestra una casilla vacía ni una imagen genérica añadida al producto.

## Uso

1. Abre **Agregar Producto** o **Editar producto**.
2. Pulsa **Añadir foto** o **Cambiar foto** y selecciona una imagen.
3. Espera el mensaje **Foto lista** y guarda el producto. El botón de guardar queda desactivado mientras se sube.
4. **Quitar** prepara la retirada de la foto; solo se aplica al guardar. Cancelar mantiene la foto que tenía el producto.

JPG, PNG, WebP y AVIF son los formatos admitidos. El navegador acepta archivos de hasta 20 MB y prepara una versión de hasta 1200 píxeles antes de enviarla; la API limita el archivo recibido a 3 MB. Si un formato del teléfono no puede abrirse, se informa del error y se conserva la foto anterior.

## Diseño y rendimiento

- Icono y jerarquía de texto existentes, con una miniatura aparte únicamente en los productos que tienen foto.
- Miniatura con dimensiones reservadas antes de cargar, `loading="lazy"`, decodificación asíncrona y aparición por opacidad; la carga de la imagen no cambia su espacio. Se respeta movimiento reducido.
- Dos WebP por imagen: miniatura de hasta 144 píxeles y foto ampliada de hasta 1200 píxeles. Se conserva la proporción y no se recorta el repuesto.
- La imagen grande se solicita al abrirla. El visor usa un diálogo modal nativo, devuelve el foco al cerrar y admite Escape. La miniatura también se abre con teclado.
- Mismo componente en catálogo público, lista, panel administrativo, inventario, POS y artículos de la orden. No se añaden fotos al ticket ni a los importes históricos de ventas.
- El guardado aplica la respuesta confirmada a un solo producto, conservando los filtros y las otras tarjetas montadas.

## Servidor y almacenamiento

Flujo: selección → preparación local → API autenticada → validación y optimización → S3 → referencia de imagen en MongoDB → guardar producto.

- Bucket: `osw-next-ecommerce`; región: `us-east-2`.
- `S3_ACCESS_KEY` y `S3_SECRET_ACCESS_KEY` se configuraron como variables **sensibles de producción** en Vercel. `S3_BUCKET` y `S3_REGION` también están configuradas. No se guardaron claves en el repositorio ni se exponen como `NEXT_PUBLIC_`.
- La subida pasa por el servidor. La revisión automática rechazó modificar CORS y el ciclo de vida del bucket por el alcance de seguridad de esa operación; se cambió el diseño de subida para completar la función sin esas modificaciones. No se alteraron políticas, permisos, CORS ni ciclo de vida del bucket.
- Los objetos quedan dentro de `product-images/ready/<UUID>/thumb.webp` e `image.webp`. El cliente guarda únicamente el identificador emitido por el servidor; no puede introducir URLs externas ni rutas de S3.
- La API exige sesión administrativa vigente, protección de origen y límite de frecuencia. Comprueba tamaño, firma del archivo, decodificación y un máximo de 25 millones de píxeles. Rechaza SVG, archivos corruptos y formatos no admitidos. Reorienta y vuelve a codificar sin conservar metadatos EXIF/GPS.
- El acceso público pasa por `/api/product-images/<UUID>/thumb` o `/image` y requiere asociación a un producto visible. Fotos sin asociar o de productos ocultos requieren sesión administrativa. Las respuestas privadas no se cachean públicamente. Fotos ya publicadas pueden permanecer en la caché durante su vigencia aunque el producto se oculte después.
- Se verificó acceso directo a S3 sin credenciales: **403**. La foto se entrega por la aplicación con caché pública cuando corresponde, sin URL firmada que caduque en el catálogo.
- Los cambios de precio/stock y las importaciones Excel conservan la foto si no se cambia expresamente. Al fusionar duplicados se conserva la foto principal y se hereda la secundaria si la principal no tiene una.

Quitar, reemplazar o cancelar no borra físicamente objetos de S3: se evita eliminar una foto que otro producto pudiera compartir. Los objetos sin referencias requieren una limpieza posterior controlada; no se ha instalado ningún borrado automático del bucket.

## Verificación

- 112 pruebas unitarias, incluidas validación de referencias, conversión WebP real, límites de píxeles, rechazo de archivos falsos, autenticación, errores seguros y middleware público/privado.
- Compilación de producción correcta y 41 comprobaciones HTTP tras publicar, incluida autenticación y configuración activa de S3 en la nueva API.
- TypeScript correcto e integración completa con MongoDB en base temporal: añadir imagen, conservarla al editar precio/importar Excel, rechazar referencias falsas y quitarla sin cambiar existencias ni movimientos.
- Flujo real desde el selector de archivos del formulario hasta S3, guardado en producto y visualización pública, en una base temporal separada del negocio. No se crearon ventas ni se modificaron productos reales.
- Prueba sintética: miniatura WebP de 108 × 144, 420 bytes; foto ampliada de 600 × 800, 3796 bytes. Es un ejemplo controlado, no una promesa de tamaño para todas las fotografías.
- Navegador a 320, 390, 768 y 1280 píxeles: miniatura cargada de 40 × 40, sin desbordamiento horizontal en las tarjetas. Comprobadas vista de lista, catálogo móvil, inventario, foto en la orden y visor con teclado. No se probaron dispositivos físicos Android/iOS.

Evidencias con una imagen sintética de prueba:

![Catálogo móvil con icono conservado y miniatura opcional](qa-product-images-movil-2026-10-30.png)

![Inventario con un producto con foto y otro sin foto](qa-product-images-inventario-2026-10-30.png)

## Archivos principales

- `src/lib/productImages.ts`: contrato compartido e identificadores.
- `src/lib/productImageStorage.ts`: validación, optimización y almacenamiento S3, solo servidor.
- `src/lib/prepareProductImage.ts`: preparación de la fotografía en el navegador.
- `src/components/ProductImageEditor.tsx`: selección y cambios pendientes.
- `src/components/ProductThumbnail.tsx`: miniatura y ampliación accesible.
- `src/lib/models/ProductImage.ts`: metadatos de imágenes procesadas; `Product.imageId` es opcional y compatible con productos existentes.
- `src/app/api/product-images`: subida administrativa y entrega de imágenes.

Referencias: [AWS SDK para S3](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/javascript_s3_code_examples.html), [Sharp: operaciones de salida y metadatos](https://sharp.pixelplumbing.com/api-output/).
