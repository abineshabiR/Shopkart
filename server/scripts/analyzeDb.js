const mongoose = require('mongoose');

async function run() {
  await mongoose.connect('mongodb://localhost:27017/shopkart');
  const db = mongoose.connection.db;
  const col = db.collection('products');
  
  const phones = await col.find({
    $or: [
      { category: /mobile|phone|smartphone/i },
      { name: /phone|galaxy|pixel|oneplus/i }
    ]
  }).limit(10).toArray();

  console.log(`Found ${phones.length} phones:`);
  phones.forEach(p => {
    console.log(`- ${p.name}`);
    console.log(`  category: ${p.category}, brand: ${p.brand}, options:`, p.options, `specs:`, Object.keys(p.specifications || {}));
  });

  const laptops = await col.find({
    $or: [
      { category: /laptop|computer/i },
      { name: /macbook|thinkpad|dell|laptop/i }
    ]
  }).limit(5).toArray();

  console.log(`\nFound ${laptops.length} laptops:`);
  laptops.forEach(p => {
    console.log(`- ${p.name}`);
    console.log(`  category: ${p.category}, brand: ${p.brand}, options:`, p.options, `specs:`, Object.keys(p.specifications || {}));
  });

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
