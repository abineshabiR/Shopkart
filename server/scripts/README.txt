SHOPKART - LEGACY PRODUCT CATALOG EXPANSION

Purpose:
Add 500 products to the existing shopkart.products MongoDB collection.

IMPORTANT:
This version is designed for the EXISTING collection structure shown in MongoDB Compass:
- productName
- brand
- category
- description
- specifications
- price
- currency
- originalPrice
- discountPercentage
- rating
- ratingCount
- reviewCount
- purchaseCount
- stock
- deliveryDays
- offerTags
- imageUrls
- isActive
- createdAt
- updatedAt

It uses the MongoDB collection directly, so it does not require the newer Product Mongoose schema.

Categories:
- Smartphones: 50
- Speakers: 50
- Laptops: 50
- Televisions: 50
- Headphones: 50
- Smart Watches: 50
- Cameras: 50
- Home Appliances: 50
- Fashion: 50
- Shoes: 50

Expected result:
169 existing + 500 new = 669 products.

SAFETY:
- Existing documents are not deleted.
- Existing documents are not updated.
- The script checks generated SKUs before inserting.
- Running the script again will not duplicate the generated SKUs.

INSTALL:
Copy:
    expandProductCatalogLegacy.js

to:
    shopkart\server\scripts\expandProductCatalogLegacy.js

RUN:
Open PowerShell:

cd "E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart\server"

Then:

node scripts\expandProductCatalogLegacy.js

The terminal should show:
Existing products before: 169
Generated: 500
To insert: 500
Products after: 669

If some generated products already exist, the "To insert" number will be lower.

AFTER RUNNING:
Open MongoDB Compass:
ShopKart
  -> shopkart
  -> products

Confirm the collection count.

Do not delete the existing 169 products.
