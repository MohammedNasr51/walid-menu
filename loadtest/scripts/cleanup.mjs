import { createRequire } from "node:module";
import {
  AnalyticsBucket,
  AuditLog,
  Branding,
  Category,
  Feedback,
  Location,
  MenuPublication,
  Offer,
  Order,
  Product,
  Role,
  Tenant,
  User,
} from "../../api-server/dist/models.js";

const require = createRequire(new URL("../../api-server/package.json", import.meta.url));
const mongoose = require("mongoose");

const MONGO_URI = process.env.MONGODB_URI || "";
const TENANT_SLUG = process.env.LOADTEST_TENANT_SLUG || "loadtest-patisserie";
const OWNER_EMAIL = (process.env.LOADTEST_OWNER_EMAIL || "loadtest-owner@example.invalid").toLowerCase();
const MODE = process.argv.includes("--between-runs") ? "between-runs" : "full";

if (!MONGO_URI) {
  console.error("ERROR: MONGODB_URI is required.");
  process.exit(1);
}
if (TENANT_SLUG === "waleed-eltantawy") {
  console.error("ERROR: Refusing to clean up production tenant slug 'waleed-eltantawy'.");
  process.exit(1);
}

async function main() {
  await mongoose.connect(MONGO_URI);
  const tenant = await Tenant.findOne({ slug: TENANT_SLUG }).lean();
  if (!tenant) {
    console.log(`No synthetic tenant '${TENANT_SLUG}' found; nothing to clean up.`);
    await mongoose.disconnect();
    return;
  }

  const tenantId = tenant._id;
  if (MODE === "between-runs") {
    const [ordersRes, auditRes] = await Promise.all([
      Order.deleteMany({ tenantId, orderNote: { $regex: /^\[LOADTEST\]/ } }),
      AuditLog.deleteMany({ tenantId }),
    ]);
    console.log(
      `Between-runs cleanup for '${TENANT_SLUG}': deleted ${ordersRes.deletedCount} loadtest orders and ${auditRes.deletedCount} audit logs.`,
    );
  } else {
    const results = await Promise.all([
      User.deleteMany({ $or: [{ tenantId }, { email: OWNER_EMAIL }] }),
      Role.deleteMany({ tenantId }),
      Branding.deleteMany({ tenantId }),
      Category.deleteMany({ tenantId }),
      Product.deleteMany({ tenantId }),
      Location.deleteMany({ tenantId }),
      MenuPublication.deleteMany({ tenantId }),
      Offer.deleteMany({ tenantId }),
      Order.deleteMany({ tenantId }),
      AnalyticsBucket.deleteMany({ tenantId }),
      Feedback.deleteMany({ tenantId }),
      AuditLog.deleteMany({ tenantId }),
    ]);
    await Tenant.deleteOne({ _id: tenantId });
    const totalDeleted = results.reduce((sum, r) => sum + (r.deletedCount || 0), 1);
    console.log(`Full cleanup complete for '${TENANT_SLUG}': removed ${totalDeleted} synthetic documents.`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Cleanup failed:", err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
