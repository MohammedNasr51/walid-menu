import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.ts";
import { Branding, Category, Location, MenuPublication, Product, Tenant } from "../models.ts";

export const publicRouter = Router();

publicRouter.get("/:slug", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const [branding, locations] = await Promise.all([
    Branding.findOne({ tenantId: tenant._id }).lean(),
    Location.find({ tenantId: tenant._id, visible: true }).sort("sortOrder").lean(),
  ]);
  response.json({ tenant, branding, locations });
}));

publicRouter.get("/:slug/menu", asyncHandler(async (request, response) => {
  const tenant = await Tenant.findOne({ slug: request.params.slug, status: "active" }).lean();
  if (!tenant) return void response.status(404).json({ message: "Restaurant not found" });

  const [branding, categories, products, locations, publication] = await Promise.all([
    Branding.findOne({ tenantId: tenant._id }).lean(),
    Category.find({ tenantId: tenant._id, visible: true, deletedAt: null }).sort("sortOrder").lean(),
    Product.find({ tenantId: tenant._id, deletedAt: null }).sort("sortOrder").lean(),
    Location.find({ tenantId: tenant._id, visible: true }).sort("sortOrder").lean(),
    MenuPublication.findOne({ tenantId: tenant._id }).lean(),
  ]);

  response.set("Cache-Control", "public,max-age=60,stale-while-revalidate=300").json({
    tenant, branding, categories, products, locations, publication,
  });
}));
