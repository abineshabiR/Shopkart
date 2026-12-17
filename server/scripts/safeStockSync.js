const mongoose = require('mongoose');

async function run() {
  await mongoose.connect('mongodb://localhost:27017/shopkart');
  const db = mongoose.connection.db;
  const col = db.collection('products');

  const products = await col.find({}).toArray();
  console.log(`Auditing inventory across all ${products.length} products...`);

  let updatedCount = 0;
  let verifiedCount = 0;
  let flaggedCount = 0;
  let zeroStockCount = 0;

  for (const p of products) {
    let actualStock = null;
    let isVerified = true;

    if (typeof p.stock === 'object' && p.stock !== null) {
      const q = p.stock.quantity ?? p.stock.count ?? p.stock.stock;
      if (typeof q === 'number' && Number.isFinite(q)) {
        actualStock = Math.max(0, Math.floor(q));
      } else if (typeof q === 'string' && !isNaN(Number(q))) {
        actualStock = Math.max(0, Math.floor(Number(q)));
      } else {
        // Real inventory quantity unknown!
        actualStock = 0;
        isVerified = false;
      }
    } else if (typeof p.stock === 'number' && Number.isFinite(p.stock)) {
      actualStock = Math.max(0, Math.floor(p.stock));
    } else if (typeof p.stock === 'string' && !isNaN(Number(p.stock))) {
      actualStock = Math.max(0, Math.floor(Number(p.stock)));
    } else {
      actualStock = 0;
      isVerified = false;
    }

    if (!isVerified) {
      flaggedCount++;
    } else if (actualStock === 0) {
      zeroStockCount++;
    } else {
      verifiedCount++;
    }

    // Update product stock to the verified number and record isVerified flag
    await col.updateOne(
      { _id: p._id },
      {
        $set: {
          stock: actualStock,
          isVerified: isVerified,
          inStock: actualStock > 0
        }
      }
    );
    updatedCount++;
  }

  console.log(`\nInventory audit & sync complete:`);
  console.log(`- Total products updated: ${updatedCount}`);
  console.log(`- Verified available products (stock > 0): ${verifiedCount}`);
  console.log(`- Genuinely out of stock (stock === 0): ${zeroStockCount}`);
  console.log(`- Flagged for verification (unknown stock): ${flaggedCount}`);

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
