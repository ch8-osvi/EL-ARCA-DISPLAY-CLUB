// Synthetic fixture, never a customer/product photograph.
require("sharp")(
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#f3f4f6"/><rect x="150" y="120" width="300" height="520" rx="24" fill="#202432"/><rect x="245" y="95" width="110" height="30" rx="6" fill="#d4af37"/><text x="300" y="370" text-anchor="middle" font-family="sans-serif" font-size="30" fill="#e5c158">EL ARCA</text><text x="300" y="415" text-anchor="middle" font-family="sans-serif" font-size="18" fill="white">FOTO DE PRUEBA</text></svg>`,
  ),
)
  .png()
  .toFile("docs/qa-product-image-fixture.png");
