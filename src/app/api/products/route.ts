import { randomUUID } from "node:crypto";
import { MutationReceipt } from "@/lib/models/MutationReceipt";
import { requestFingerprint } from "@/lib/security/request-fingerprint";
import { atomicResponse } from "@/lib/security/atomic-response";
import { requireAdmin } from "@/lib/security/admin";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongoose";
import { Product } from "@/lib/models/Product";
import { StockHistory } from "@/lib/models/StockHistory";
import { Sale } from "@/lib/models/Sale";
import seedProducts from "@/data/products_seed.json";
import {
  productCategory,
  productQuality,
  catalogProduct,
  productDisplayModel,
  productIdentityFilter,
  categoryFilter,
  assertProductNumbers,
} from "@/lib/categories";
import { importCatalog } from "@/lib/catalogImport";
import { ProductImage } from "@/lib/models/ProductImage";
import { recentCatalogRanking } from "@/lib/catalogRanking";
import { validateProductImageReference } from "@/lib/productImages";

export const dynamic = "force-dynamic"; // Evita que Next.js guarde la respuesta en caché

// Make sure we connect to the DB
async function handleGET(request: Request) {
  try {
    await connectToDatabase();

    const { searchParams } = new URL(request.url);
    const includeEmpty = searchParams.get("all") === "true";

    // Por defecto solo repuestos activos con stock > 0 (para catálogo comercial y /admin)
    // Los agotados viven en /admin/pos/inventario
    const baseFilter = includeEmpty
      ? { isHidden: false }
      : { isHidden: false, stock: { $gt: 0 } };
    let queryFilter: any = baseFilter;
    if (searchParams.has("categoria")) {
      try {
        queryFilter = {
          $and: [
            baseFilter,
            categoryFilter(productCategory(searchParams.get("categoria"))),
          ],
        };
      } catch {
        return NextResponse.json(
          { success: false, error: "Categoría inválida" },
          { status: 400 },
        );
      }
    }

    // Fetch active products
    const [activeProducts, deletedCount, topSales] = await Promise.all([
      Product.find(queryFilter).sort({ createdAt: -1 }).lean(),
      Product.countDocuments({ isHidden: true, stock: { $gt: 0 } }),
      recentCatalogRanking(async () =>
        Sale.aggregate([
          { $match: { status: { $nin: ["CANCELLED", "REFUNDED"] } } },
          { $unwind: "$items" },
          {
            $group: {
              _id: "$items.productId",
              totalSold: {
                $sum: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        "$items.qty",
                        { $ifNull: ["$items.returnedQty", 0] },
                      ],
                    },
                  ],
                },
              },
            },
          },
          { $match: { totalSold: { $gt: 0 } } },
          {
            $lookup: {
              from: Product.collection.name,
              localField: "_id",
              foreignField: "id",
              as: "currentProduct",
            },
          },
          {
            $match: {
              currentProduct: {
                $elemMatch: { isHidden: false, stock: { $gt: 0 } },
              },
            },
          },
          { $sort: { totalSold: -1, _id: 1 } },
          { $limit: 15 },
        ]),
      ).catch(() => []),
    ]);

    const topSoldMap = new Map<string, number>();
    if (Array.isArray(topSales)) {
      for (const item of topSales) {
        if (item._id && item.totalSold > 0) {
          topSoldMap.set(String(item._id), item.totalSold);
        }
      }
    }

    const enrichedProducts = activeProducts.map((p) => ({
      ...catalogProduct(p),
      salesCount: topSoldMap.get(p.id) || 0,
      isTopSeller: topSoldMap.has(p.id),
    }));

    return NextResponse.json({
      success: true,
      count: enrichedProducts.length,
      deletedCount,
      products: enrichedProducts,
    });
  } catch (error) {
    console.error("API GET Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Error obteniendo productos de la base de datos",
      },
      { status: 500 },
    );
  }
}

async function handlePOST(request: Request) {
  try {
    await connectToDatabase();

    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json(
        { success: false, error: "Solicitud inválida" },
        { status: 400 },
      );
    const { action, id, product, initialList, requestId } = body;
    if (
      requestId !== undefined &&
      (typeof requestId !== "string" ||
        !/^[a-z0-9:_-]{8,100}$/i.test(requestId))
    )
      return NextResponse.json(
        { success: false, error: "Identificador de operación inválido" },
        { status: 400 },
      );
    // Fingerprint the original intent before normalizing any product fields.
    const addHash =
      action === "add" ? requestFingerprint({ action, product }) : "";
    if (action === "add" && requestId) {
      const receipt = await MutationReceipt.findById(
        "product-add:" + requestId,
      );
      if (receipt) {
        if (receipt.requestHash !== addHash)
          return NextResponse.json(
            {
              success: false,
              error:
                "Este identificador corresponde a otra alta. Comprueba su resultado antes de continuar.",
            },
            { status: 409 },
          );
        return NextResponse.json({
          success: true,
          replayed: true,
          entityId: receipt.entityId,
          product: await Product.findOne({ id: receipt.entityId }),
          message: "Alta ya registrada; no se añadieron unidades otra vez.",
        });
      }
    }
    if (
      ["delete", "delete-permanent", "unhide", "update"].includes(action) &&
      (typeof id !== "string" || !id.trim() || id.length > 200)
    )
      return NextResponse.json(
        { success: false, error: "Identificador de producto inválido" },
        { status: 400 },
      );
    if (
      action === "add" &&
      (!product ||
        typeof product !== "object" ||
        Array.isArray(product) ||
        ["marca", "modelo", "calidad"].some(
          (field) =>
            product[field] !== undefined &&
            (typeof product[field] !== "string" ||
              product[field].length > (field === "modelo" ? 2000 : 200)),
        ))
    )
      return NextResponse.json(
        { success: false, error: "Datos de producto inválidos" },
        { status: 400 },
      );
    try {
      const imageId =
        action === "add"
          ? product?.imageId
          : action === "update"
            ? body.imageId
            : undefined;
      if (imageId !== undefined) {
        validateProductImageReference(imageId);
        if (imageId !== null && !(await ProductImage.exists({ _id: imageId })))
          throw new Error(
            "La foto no está lista. Vuelve a subirla antes de guardar.",
          );
      }
      if (action === "add" && product) {
        product.modelo = productDisplayModel(
          String(product.modelo || ""),
          product.categoria,
        );
        product.categoria = productCategory(product.categoria);
        assertProductNumbers(product.precio ?? 0, product.stock ?? 1);
        if (!String(product.modelo || "").trim())
          throw new Error("Modelo obligatorio");
      }
      if (["update", "unhide"].includes(action)) {
        for (const field of ["marca", "modelo", "calidad"]) {
          // A single SKU can list many compatible phone models from Excel.
          const maxLength = field === "modelo" ? 2000 : 200;
          if (
            body[field] !== undefined &&
            (typeof body[field] !== "string" ||
              !body[field].trim() ||
              body[field].length > maxLength)
          )
            throw new Error(
              `${field}: texto obligatorio de hasta ${maxLength} caracteres`,
            );
        }
        if (
          body.expectedUpdatedAt !== undefined &&
          (typeof body.expectedUpdatedAt !== "string" ||
            !Number.isFinite(Date.parse(body.expectedUpdatedAt)))
        )
          throw new Error("Versión del producto inválida");
        assertProductNumbers(body.precio ?? 0, body.stock ?? 0);
        if (body.categoria !== undefined) {
          if (typeof body.modelo === "string")
            body.modelo = productDisplayModel(body.modelo, body.categoria);
          body.categoria = productCategory(body.categoria);
        }
      }
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          error: error instanceof Error ? error.message : "Datos inválidos",
        },
        { status: 400 },
      );
    }

    // -----------------------------------------
    // ACTION: DELETE (SOFT DELETE)
    // -----------------------------------------
    if (action === "delete" && id) {
      await Product.findOneAndUpdate({ id }, { isHidden: true });

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();
      const deletedCount = await Product.countDocuments({
        isHidden: true,
        stock: { $gt: 0 },
      });

      return NextResponse.json({
        success: true,
        message: "Producto ocultado en la base de datos globalmente",
        count: activeProducts.length,
        deletedCount,
        products: activeProducts.map(catalogProduct),
      });
    }

    // -----------------------------------------
    // ACTION: UNHIDE (Restore a hidden product)
    // -----------------------------------------
    if (action === "unhide" && id) {
      const updateData: Record<string, any> = { isHidden: false };
      if (body.stock !== undefined && !isNaN(Number(body.stock))) {
        updateData.stock = Math.max(0, Number(body.stock));
      }

      const previous = await Product.findOne({ id });
      if (!previous)
        return NextResponse.json(
          { success: false, error: "Producto no encontrado" },
          { status: 404 },
        );
      await Product.findOneAndUpdate({ id }, { $set: updateData });
      if (updateData.stock !== undefined && updateData.stock !== previous.stock)
        await StockHistory.create({
          productId: id,
          productName: `[${productCategory(previous.categoria)}] ${previous.marca} ${previous.modelo} ${previous.calidad}`,
          type: updateData.stock > previous.stock ? "entrada" : "salida",
          qty: Math.abs(updateData.stock - previous.stock),
          stockBefore: previous.stock,
          stockAfter: updateData.stock,
          reason: "Ajuste al recuperar producto oculto",
        });

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();
      const deletedCount = await Product.countDocuments({
        isHidden: true,
        stock: { $gt: 0 },
      });

      return NextResponse.json({
        success: true,
        message: "Producto restaurado al catálogo activo",
        count: activeProducts.length,
        deletedCount,
        products: activeProducts.map(catalogProduct),
      });
    }

    // -----------------------------------------
    // ACTION: DELETE-PERMANENT (Hard delete)
    // -----------------------------------------
    if (action === "delete-permanent" && id) {
      if (body.confirmPermanent !== true)
        return NextResponse.json(
          {
            success: false,
            error:
              "Confirma la eliminación definitiva del producto antes de continuar.",
          },
          { status: 409 },
        );
      if (typeof id !== "string")
        return NextResponse.json(
          { success: false, error: "ID de producto inválido" },
          { status: 400 },
        );
      const removed = await Product.findOneAndDelete({ id });
      if (!removed)
        return NextResponse.json(
          { success: false, error: "Producto no encontrado" },
          { status: 404 },
        );
      if (removed.stock > 0)
        await StockHistory.create({
          productId: removed.id,
          productName: `[${productCategory(removed.categoria)}] ${removed.marca} ${removed.modelo} (${removed.calidad})`,
          type: "salida",
          qty: removed.stock,
          stockBefore: removed.stock,
          stockAfter: 0,
          reason:
            "Eliminación definitiva del producto confirmada desde inventario. Ventas y movimientos anteriores conservados.",
        });

      const deletedCount = await Product.countDocuments({
        isHidden: true,
        stock: { $gt: 0 },
      });

      return NextResponse.json({
        success: true,
        message:
          "Producto eliminado del catálogo y del inventario. Su historial se conserva.",
        retainedHistory: true,
        deletedCount,
      });
    }

    // -----------------------------------------
    // ACTION: RESTORE (Reset to Seed)
    // -----------------------------------------
    if (action === "restore") {
      if ((await Sale.exists({})) || (await StockHistory.exists({})))
        return NextResponse.json(
          {
            success: false,
            error:
              "No se puede reiniciar un catálogo con movimientos o ventas. Usa la importación para actualizarlo.",
          },
          { status: 409 },
        );
      // Clear entire collection
      await Product.deleteMany({});

      // Insert Seed Data enforcing uppercase
      const newProducts = seedProducts.map((p: any) => ({
        ...p,
        marca: (p.marca || "VARIOS").toUpperCase().trim(),
        modelo: (p.modelo || "").toUpperCase().trim(),
        calidad: (p.calidad || "ORIGINAL").toUpperCase().trim(),
        isHidden: false,
      }));
      await Product.insertMany(newProducts);

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();

      return NextResponse.json({
        success: true,
        message:
          "Catálogo restaurado al estado original en la base de datos (con marcas y modelos en mayúsculas)",
        count: activeProducts.length,
        deletedCount: 0,
        products: activeProducts.map(catalogProduct),
      });
    }

    // -----------------------------------------
    // ACTION: ADD (with smart duplicate stock sum & auto-unhide)
    // -----------------------------------------
    if (action === "add" && product) {
      const marcaUp = (product.marca || "VARIOS").toUpperCase().trim();
      const modeloUp = (product.modelo || "NUEVO MODELO").toUpperCase().trim();
      const calidadUp = productQuality(
        (product.calidad || "ORIGINAL").toUpperCase().trim(),
      );
      const newStock = product.stock ?? 1;
      const newPrecio = Math.max(0, Number(product.precio) || 0);

      // Check if product already exists (including hidden or stock 0 ones)
      const existingProduct = await Product.findOne(
        productIdentityFilter({
          categoria: product.categoria,
          marca: marcaUp,
          modelo: modeloUp,
          calidad: calidadUp,
        }),
      );

      let savedProduct;
      let wasUpdated = false;

      if (existingProduct) {
        wasUpdated = true;
        const stockBefore = existingProduct.stock || 0;
        const stockAfter = stockBefore + newStock;

        existingProduct.stock = stockAfter;
        if (product.imageId !== undefined)
          existingProduct.imageId = product.imageId;
        if (newPrecio > 0) {
          existingProduct.precio = newPrecio;
        }

        savedProduct = await existingProduct.save();

        if (newStock > 0) {
          await StockHistory.create({
            productId: existingProduct.id,
            productName: `${existingProduct.marca} ${existingProduct.modelo} (${existingProduct.calidad})`,
            type: "entrada",
            qty: newStock,
            stockBefore,
            stockAfter,
            reason:
              "Reingreso de producto existente (Suma automática de stock)",
          });
        }
      } else {
        const customId = `product-${randomUUID()}`;
        savedProduct = await Product.create({
          categoria: product.categoria,
          id: customId,
          ...(product.imageId !== undefined
            ? { imageId: product.imageId }
            : {}),
          marca: marcaUp,
          modelo: modeloUp,
          calidad: calidadUp,
          precio: newPrecio,
          stock: newStock,
          isHidden: false,
        });

        if (newStock > 0) {
          await StockHistory.create({
            productId: customId,
            productName: `${marcaUp} ${modeloUp} (${calidadUp})`,
            type: "entrada",
            qty: newStock,
            stockBefore: 0,
            stockAfter: newStock,
            reason: "Alta de nuevo producto en catálogo",
          });
        }
      }

      if (requestId)
        await MutationReceipt.create({
          _id: "product-add:" + requestId,
          kind: "product-add",
          requestHash: addHash,
          entityId: savedProduct.id,
        });

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();
      const deletedCount = await Product.countDocuments({
        isHidden: true,
        stock: { $gt: 0 },
      });

      return NextResponse.json({
        success: true,
        message: wasUpdated
          ? `Producto existente reconocido: se sumaron +${newStock} uds al stock (Total: ${savedProduct.stock} uds) conservando su visibilidad actual.`
          : "Nuevo producto agregado globalmente a la base de datos",
        product: savedProduct,
        wasUpdated,
        count: activeProducts.length,
        deletedCount,
        products: activeProducts.map(catalogProduct),
      });
    }

    // -----------------------------------------
    // ACTION: UPDATE (Edit existing display)
    // -----------------------------------------
    if (action === "update" && id) {
      const updateData: Record<string, any> = {};
      if (body.imageId !== undefined) updateData.imageId = body.imageId;
      if (body.precio !== undefined)
        updateData.precio = Math.max(0, Number(body.precio));
      if (body.stock !== undefined) {
        const s = Math.max(0, Number(body.stock));
        updateData.stock = s;
      }
      if (body.calidad)
        updateData.calidad = productQuality(
          String(body.calidad).toUpperCase().trim(),
        );
      if (body.modelo)
        updateData.modelo = String(body.modelo).toUpperCase().trim();
      if (body.marca)
        updateData.marca = String(body.marca).toUpperCase().trim();
      if (body.categoria !== undefined) updateData.categoria = body.categoria;

      const previous = await Product.findOne({ id });
      if (!previous)
        return NextResponse.json(
          { success: false, error: "Producto no encontrado" },
          { status: 404 },
        );
      if (
        body.expectedUpdatedAt !== undefined &&
        previous.updatedAt?.getTime() !== Date.parse(body.expectedUpdatedAt)
      )
        return NextResponse.json(
          {
            success: false,
            error:
              "El producto cambió desde que lo abriste. Actualiza el inventario y revisa los cambios antes de guardar.",
          },
          { status: 409 },
        );
      if (
        String(previous.categoria) === "TAPA" &&
        (updateData.modelo === undefined ||
          updateData.modelo === previous.modelo)
      )
        updateData.modelo = productDisplayModel(previous.modelo, "TAPA");
      const identity = {
        marca: updateData.marca ?? previous.marca,
        modelo: updateData.modelo ?? previous.modelo,
        calidad: updateData.calidad ?? previous.calidad,
        categoria: updateData.categoria ?? previous.categoria,
      };
      const collision = await Product.exists({
        id: { $ne: id },
        ...productIdentityFilter(identity),
      });
      if (collision)
        return NextResponse.json(
          {
            success: false,
            error: "Ya existe ese modelo y calidad en la categoría elegida",
          },
          { status: 409 },
        );

      const updatedDoc = await Product.findOneAndUpdate(
        { id },
        { $set: updateData },
        { returnDocument: "after", runValidators: true },
      );

      if (!updatedDoc) {
        return NextResponse.json(
          { success: false, error: "Producto no encontrado para actualizar" },
          { status: 404 },
        );
      }

      if (updateData.stock !== undefined && updateData.stock !== previous.stock)
        await StockHistory.create({
          productId: id,
          productName: `[${productCategory(updatedDoc.categoria)}] ${updatedDoc.marca} ${updatedDoc.modelo} ${updatedDoc.calidad}`,
          type: updateData.stock > previous.stock ? "entrada" : "salida",
          qty: Math.abs(updateData.stock - previous.stock),
          stockBefore: previous.stock,
          stockAfter: updateData.stock,
          reason: "Ajuste desde edición de producto",
        });

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();
      const deletedCount = await Product.countDocuments({
        isHidden: true,
        stock: { $gt: 0 },
      });

      return NextResponse.json({
        success: true,
        message: `Producto ${updatedDoc.modelo} actualizado correctamente en la base de datos`,
        product: updatedDoc,
        count: activeProducts.length,
        deletedCount,
        products: activeProducts.map(catalogProduct),
      });
    }

    // -----------------------------------------
    // ACTION: SYNC (Upload new Excel)
    // -----------------------------------------
    if (action === "sync" && Array.isArray(initialList)) {
      try {
        await importCatalog(initialList);
      } catch (error) {
        return NextResponse.json(
          {
            success: false,
            error: error instanceof Error ? error.message : "Archivo inválido",
          },
          { status: 400 },
        );
      }

      const activeProducts = await Product.find({ isHidden: false })
        .sort({ createdAt: -1 })
        .lean();

      return NextResponse.json({
        success: true,
        message: "Catálogo sincronizado exitosamente con el Excel en la BD",
        count: activeProducts.length,
        deletedCount: await Product.countDocuments({ isHidden: true }),
        products: activeProducts.map(catalogProduct),
      });
    }

    return NextResponse.json(
      { success: false, error: "Acción no válida" },
      { status: 400 },
    );
  } catch (error) {
    if (error instanceof SyntaxError)
      return NextResponse.json(
        { success: false, error: "JSON inválido" },
        { status: 400 },
      );
    console.error("API POST Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Error procesando solicitud en la base de datos",
      },
      { status: 500 },
    );
  }
}

async function handleDELETE(request: Request) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID de producto requerido" },
        { status: 400 },
      );
    }

    await Product.findOneAndUpdate({ id }, { isHidden: true });

    const activeProducts = await Product.find({ isHidden: false })
      .sort({ createdAt: -1 })
      .lean();
    const deletedCount = await Product.countDocuments({
      isHidden: true,
      stock: { $gt: 0 },
    });

    return NextResponse.json({
      success: true,
      message: `Producto ${id} ocultado`,
      count: activeProducts.length,
      deletedCount,
      products: activeProducts.map(catalogProduct),
    });
  } catch (error) {
    console.error("API DELETE Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Error procesando eliminación en la base de datos",
      },
      { status: 500 },
    );
  }
}

export async function GET(req: Request, context: any) {
  if (new URL(req.url).searchParams.has("all")) {
    const denied = await requireAdmin(req);
    if (denied) return denied;
  }
  return (handleGET as any)(req, context);
}

export async function POST(req: Request, context: any) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return atomicResponse(() => (handlePOST as any)(req.clone(), context));
}

export async function DELETE(req: Request, context: any) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return atomicResponse(() => (handleDELETE as any)(req.clone(), context));
}
