# SHOPKART E-COMMERCE PLATFORM — DATA FLOW DIAGRAM (DFD) TECHNICAL REPORT

**Document Version:** 1.0.0  
**Project Name:** ShopKart — Modern E-Commerce Web Application  
**Project Root:** `E:\Shortkart vs\ShopKart_Shipments_Fixed\shopkart`  
**Target Inclusion:** Academic Engineering College Project Report (Chapter 4: System Design & Architecture)  
**Primary Visual Reference:** Figure 4.2 & Figure 4.3 (Uploaded College Report Context & Functional Decomposition Diagrams)

---

## 1. EXECUTIVE SUMMARY & VISUAL CONVENTIONS

This technical report delivers the complete **Data Flow Diagram (DFD)** documentation suite for the **ShopKart E-Commerce Web Application**, prepared strictly according to academic software engineering standards (Gane & Sarson / DeMarco notations) and aligned with the provided project report reference image.

### 1.1 Reference Image Analysis & Architectural Adaptation
The uploaded reference was scrutinized to determine its diagramming conventions, symbol semantics, and visual presentation:
1. **Diagram Hierarchy & Naming:**
   - **Figure 4.2 – Level 0 Data Flow Diagram (Context Level):** Represents the entire application boundary as a single central process interacting with external actors.
   - **Figure 4.3 – Level 1 Data Flow Diagram (Functional Decomposition):** Decomposes the central process into major numbered subsystems (`1.0`, `2.0`, `3.0`, etc.) and exposes the underlying persistent data stores.
2. **Symbol Notation (Gane & Sarson Standard):**
   - **External Entities:** Shaded rectangles with dark outlines and subtle drop shadows (`Customer`, `Administrator`, `WhatsApp Web Service`).
   - **Processes:** Ellipses/circles containing a prominent process identification number (e.g., `0.0`, `1.0`, `2.0`) in bold at the top, with the functional descriptive name centered below.
   - **Data Stores:** Open-ended horizontal rectangles with a dedicated left identification compartment (`D1`, `D2`, `D3`, etc.) and the collection or storage name in the main open body.
   - **Data Flows:** Directional arrows indicating the exact movement of data with clean, readable, collision-free text labels.
3. **ShopKart Codebase Adaptation:**
   - The reference diagram (which modeled an HR Resume Matcher) was adapted to the **actual implemented architecture** of ShopKart (React + Vite client, Express.js backend, MongoDB database `shopkart`, PDFKit invoice generator, and WhatsApp Web Service via Puppeteer).
   - Real persistent collections were mapped (`users`, `products`, `orders`, `notifications`, `coupons`, `addresses`, `supporttickets`, `whatsappdeliveries`).
   - Client-side storage (`localStorage: shopkartCart`) was accurately distinguished from database collections.
   - Checkout payment processing was accurately documented as **simulated client-side verification** rather than fabricating an external third-party payment gateway entity (e.g. Stripe or Razorpay webhooks).

---

## 2. DELIVERABLES INDEX & ARTIFACT DIRECTORY

All diagram artifacts, scalable vector files, high-resolution raster images for Microsoft Word, and editable sources are located in `documentation/dfd/`:

| Artifact | File Format | Resolution / Size | Purpose | Clickable Link |
| :--- | :--- | :--- | :--- | :--- |
| **Figure 4.2 (Level 0 DFD)** | PNG (High-Res) | 2400 × 1440 (2x Crisp) | Word Report Image | [View PNG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_2_dfd_level_0_context.png) |
| **Figure 4.2 (Level 0 DFD)** | SVG (Scalable) | Vector XML | Scalable Vector Graphic | [View SVG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_2_dfd_level_0_context.svg) |
| **Figure 4.3 (Level 1 DFD)** | PNG (High-Res) | 3200 × 2400 (2x Crisp) | Word Report Image | [View PNG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_3_dfd_level_1_decomposition.png) |
| **Figure 4.3 (Level 1 DFD)** | SVG (Scalable) | Vector XML | Scalable Vector Graphic | [View SVG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_3_dfd_level_1_decomposition.svg) |
| **Figure 4.4 (Level 2 DFD)** | PNG (High-Res) | 2880 × 1860 (2x Crisp) | Subsystem Decomposition | [View PNG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_4_dfd_level_2_order_processing.png) |
| **Figure 4.4 (Level 2 DFD)** | SVG (Scalable) | Vector XML | Scalable Vector Graphic | [View SVG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/figure_4_4_dfd_level_2_order_processing.svg) |
| **College Report Composite** | HTML Page | Formatted A4 Report | Browser Preview / Print | [View HTML](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/shopkart_dfd_college_report_sheet.html) |
| **College Report Composite** | PNG (High-Res) | 2000 × 5200 (2x Crisp) | Word Multi-Page Insert | [View PNG](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/shopkart_dfd_college_report_sheet.png) |
| **Level 0 Editable Source** | Mermaid (.mmd) | Plain text source | Diagram-as-Code Edit | [View MMD](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/dfd_context_level_0.mmd) |
| **Level 1 Editable Source** | Mermaid (.mmd) | Plain text source | Diagram-as-Code Edit | [View MMD](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/dfd_level_1_decomposition.mmd) |
| **Level 2 Editable Source** | Mermaid (.mmd) | Plain text source | Diagram-as-Code Edit | [View MMD](file:///e:/Shortkart%20vs/ShopKart_Shipments_Fixed/shopkart/documentation/dfd/dfd_level_2_order_processing.mmd) |

---

## 3. TECHNICAL EXPLANATION: ENTITIES, PROCESSES & DATA STORES

### 3.1 External Entities

An external entity represents an actor, person, or external service residing outside the boundary of the core application process that supplies data to or receives data from the system:

1. **Customer (Buyer / Web Client):**
   - The end user accessing the React frontend (`client/src/pages/customer/`).
   - Submits credentials, verification OTPs, product queries, cart/wishlist updates, shipping addresses, coupon redemption requests, and payment details.
   - Receives JSON responses, signed JWT authentication tokens, real-time product catalogs, order confirmation states, PDF invoices, in-app notifications, and customer support responses.
2. **Administrator (Staff / Store Admin):**
   - The store manager accessing the administrative dashboard (`client/src/pages/admin/`).
   - Submits administrative credentials, catalog additions/modifications/deletions, inventory adjustments, discount coupon configurations, shipment tracking status updates, and support ticket resolutions.
   - Receives real-time analytics reports, sales metrics, customer orders queues, low-stock warnings, and WhatsApp transmission logs.
3. **WhatsApp Web Service (External Gateway Integration):**
   - The automated messaging bridge implemented via `whatsapp-web.js` running on Node.js/Puppeteer with `LocalAuth` session caching (`server/services/whatsappService.js`).
   - Receives outbound dispatch tasks from the Express backend, including OTP verification codes, order confirmations with attached PDF tax invoices, and shipment status update broadcasts.
   - Returns message delivery receipts, status flags (`sent`, `failed`, `processing`), and QR authentication state.
4. **Note on Payment Gateway:**
   - As verified in `client/src/pages/customer/Payment.jsx` and `server/controllers/orderController.js`, ShopKart employs **client-side simulated payment processing** (UPI ID/QR, Credit/Debit card with simulated 3D-secure authorization, and Cash on Delivery). No third-party gateway webhook (e.g., Stripe, Razorpay) is connected. In accordance with technical accuracy rules, payment is represented as an internal subsystem process (`4.0 / 4.3`) rather than an external banking entity.

---

### 3.2 Major Processes & Decomposition

```
[Level 0: Process 0.0]
       │
       ├── 1.0 User Authentication & Profile Management
       ├── 2.0 Product Catalog & Inventory Management
       ├── 3.0 Cart & Wishlist State Management
       ├── 4.0 Checkout & Simulated Payment Processing
       │      ├── 4.1 Validate Cart & Apply Coupon
       │      ├── 4.2 Address Selection & Shipping Fee Calculation
       │      └── 4.3 Execute Simulated Payment (UPI / Card / COD)
       ├── 5.0 Order Management & Invoice Generation
       │      ├── 5.1 Persist Verified Order & Safe Stock Decrement
       │      ├── 5.2 Generate PDF Tax Invoice via PDFKit
       │      └── 5.3 Dispatch In-App Alert & Queue WhatsApp Dispatch
       ├── 6.0 Customer Support & Helpdesk Service
       └── 7.0 In-App & WhatsApp Notification Dispatch
```

#### Detailed Process Descriptions:
- **0.0 ShopKart E-Commerce System (Context Level):**
  Encapsulates the entire web application, including the React frontend, Express REST API, MongoDB database `shopkart`, local disk invoice store, and background notification services.
- **1.0 User Authentication & Profile Management:**
  Handles user sign-up, bcrypt password hashing, OTP generation and verification, JWT token issuance, login validation, password resets, and customer profile updates (`server/controllers/authController.js`).
- **2.0 Product Catalog & Inventory Management:**
  Manages the retrieval, filtering, and searching of products and variants. Allows administrators to create, update, or remove products and adjust inventory quantities (`server/controllers/productController.js`).
- **3.0 Cart & Wishlist State Management:**
  Coordinates client-side cart items in `localStorage` (`shopkartCart`), syncs wishlist items between local state (`shopkartWishlist`) and MongoDB (`users.wishlist`), and verifies dynamic product pricing and stock availability before checkout.
- **4.0 Checkout & Simulated Payment Processing:**
  Consolidates cart items, verifies discount coupon codes, assigns customer shipping addresses, computes shipping costs, and executes simulated payment authorizations across UPI, Card, and COD modes (`client/src/pages/customer/Payment.jsx`).
- **5.0 Order Management & Invoice Generation:**
  Enforces server-side price and stock validation, atomically saves confirmed orders to MongoDB, decrements product/variant inventory, triggers PDF tax invoice generation via PDFKit, and enables administrators to update order/shipment status (`server/controllers/orderController.js`).
- **6.0 Customer Support & Helpdesk Service:**
  Facilitates customer inquiries, return/replacement requests, and two-way ticketing/chat messaging between customers and administrators (`server/controllers/supportController.js`).
- **7.0 In-App & WhatsApp Notification Dispatch:**
  Creates in-app notification records for customers and admins, connects to `whatsapp-web.js`, delivers automated WhatsApp notifications with attached PDF invoices, and logs delivery telemetry with deduplication and retry tracking (`server/services/whatsappService.js`).

---

### 3.3 Persistent Data Stores

The data stores identified in the implementation are mapped as follows:

| Data Store ID | Data Store Name | Storage Engine / Physical Location | Primary Schema / Fields | Controller / Access Point |
| :--- | :--- | :--- | :--- | :--- |
| **D1** | `users / otps` | MongoDB `users` & `otps` collections | `name`, `email`, `password`, `phone`, `role`, `wishlist`, `otp`, `expiresAt` | `authController.js` |
| **D2** | `products` | MongoDB `products` collection | `productId`, `name`, `category`, `price`, `discountPrice`, `stock`, `variants` | `productController.js`, `orderController.js` |
| **D3** | `Client LocalStorage` | Browser Web Storage (`shopkartCart`, `shopkartWishlist`, `shopkartToken`) | Cart items array, variant selections, quantities, offline wishlist cache | `Cart.jsx`, `Wishlist.jsx`, `Payment.jsx` |
| **D4** | `coupons` | MongoDB `coupons` collection | `code`, `discountType`, `discountValue`, `minOrderAmount`, `validUntil`, `isActive` | `couponController.js` |
| **D5** | `addresses` | MongoDB `addresses` collection | `userId`, `fullName`, `mobileNumber`, `houseNumber`, `street`, `city`, `pincode` | `addressController.js` |
| **D6** | `orders` | MongoDB `orders` collection | `orderId`, `userId`, `customer`, `products`, `totalAmount`, `orderStatus`, `paymentStatus` | `orderController.js` |
| **D7** | `invoices/` | Server Local File System (`server/invoices/*.pdf`) | Binary PDF invoice documents generated by PDFKit (`ShopKart_Invoice_<orderId>.pdf`) | `invoiceService.js`, `orderController.js` |
| **D8** | `supporttickets` | MongoDB `supporttickets` collection | `ticketId`, `userId`, `customerName`, `status`, `priority`, `messages` array | `supportController.js` |
| **D9** | `notifications` | MongoDB `notifications` & `productnotifications` | `recipientId`, `recipientRole`, `title`, `message`, `orderId`, `read` | `notificationController.js` |
| **D10** | `whatsappdeliveries`| MongoDB `whatsappdeliveries` collection | `eventKey`, `type`, `orderId`, `phone`, `status`, `attempts`, `lastError`, `sentAt` | `whatsappService.js`, `orderController.js` |

---

### 3.4 Summary of Data Flows

| Flow ID | Source | Destination | Data Content Transferred | Description |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Customer | Process 1.0 | Email, password, registration OTP | User registration and authentication request |
| **2** | Process 1.0 | Customer | Signed JWT token, user profile data | Successful authorization response |
| **3** | Customer | Process 2.0 | Search keywords, category, price range | Catalog search and filter parameters |
| **4** | Process 2.0 | Customer | Product lists, variant pricing, stock counts | Current product catalog data |
| **5** | Customer | Process 3.0 | Product ID, variant attributes, quantities | Add, update quantity, or delete cart item |
| **6** | Process 3.0 | Process 4.0 | Validated cart items and pricing subtotal | Cart items handed off for checkout |
| **7** | Customer | Process 4.0 | Shipping address selection, payment option | Delivery location and payment credentials |
| **8** | Process 4.0 | Data Store D4 | Coupon code | Lookup coupon validity and discount value |
| **9** | Process 4.0 | Data Store D5 | Customer address record | Read/write saved shipping addresses |
| **10** | Process 4.0 | Process 5.0 | Authorized order payload with payment outcome | Hand-off of verified purchase to backend |
| **11** | Process 5.0 | Data Store D6 | Complete order document | Persistence in MongoDB `orders` collection |
| **12** | Process 5.0 | Data Store D2 | Purchased product IDs and quantities | Inventory decrement for purchased items |
| **13** | Process 5.0 | Data Store D7 | Compiled order invoice stream | PDFKit writes `ShopKart_Invoice_<id>.pdf` |
| **14** | Process 5.0 | Customer | Order confirmation, PDF invoice download link | Post-order acknowledgment and tax invoice |
| **15** | Admin | Process 5.0 | Order ID, new status ("Shipped", "Delivered") | Administrative order status update |
| **16** | Process 5.0 | Process 7.0 | Order confirmation and shipment event payloads | Trigger automated notifications |
| **17** | Process 7.0 | Data Store D9 | Notification documents | Save in-app notification records |
| **18** | Process 7.0 | Data Store D10| Delivery status, attempt count, timestamp | Audit trail of WhatsApp dispatch attempts |
| **19** | Process 7.0 | WhatsApp Web | Text message, recipient phone, attached PDF | Puppeteer message and document transmission |
| **20** | WhatsApp Web | Process 7.0 | Delivery status ("sent" / "failed"), session state | WhatsApp Web delivery confirmation |
| **21** | Customer | Process 6.0 | Support inquiry, order return/replacement request | Customer ticket or live chat message |
| **22** | Admin | Process 6.0 | Ticket reply message, return approval status | Administrator helpdesk response |

---

## 4. DFD LEVEL COMPARISON (HIERARCHY RATIONALE)

| Dimension | Context Level (Level 0) | Level 1 DFD (Decomposition) | Level 2 DFD (Subsystem) |
| :--- | :--- | :--- | :--- |
| **Focus** | System boundary and external actors | Major functional subsystems and data stores | Step-by-step logic within core processes |
| **Process Count** | 1 process (`0.0`) | 7 numbered processes (`1.0` to `7.0`) | 6 subprocesses (`4.1`–`4.3`, `5.1`–`5.3`) |
| **Data Stores** | Hidden (encapsulated within boundary) | Fully visible (D1 through D10) | Localized stores relevant to checkout & orders |
| **Audience** | High-level architects, examiners, stakeholders | Technical examiners, software engineers | Backend developers, database administrators |
| **Purpose** | Establishes scope of interaction with external world | Explains module relationships and database schema | Documents critical e-commerce transactional pipeline |

---

## 5. VERIFICATION REPORT & IMPLEMENTATION AUDIT

### 5.1 Project Files Inspected
The following files across the ShopKart repository were examined in detail:
- **Server Entry & Configuration:**
  - `server/server.js` (Route mounting, CORS whitelist, MongoDB connection, WhatsApp startup and shutdown handlers).
  - `server/config/db.js` (Mongoose connection logic).
- **Backend Models (`server/models/`):**
  - `User.js` (Customer/admin schema, roles, wishlist array).
  - `Product.js` (Product schema, variants, inventory stock counts, dynamic discount prices).
  - `Order.js` (Order schema, item sub-schemas, payment methods, order statuses, return/replacement IDs).
  - `Notification.js` & `ProductNotification.js` (In-app alerts, price drop and back-in-stock notifications).
  - `Coupon.js` (Coupon codes, discount limits, expiration dates).
  - `Address.js` (Saved shipping addresses, default address indicators).
  - `SupportTicket.js` (Ticket schema, messages array, read flags).
  - `WhatsAppDelivery.js` (Deduplication keys, attempt limits, delivery error logs).
  - `Otp.js` & `PasswordResetRequest.js` (Transient authentication tokens).
- **Backend Controllers & Routes (`server/controllers/` & `server/routes/`):**
  - `authController.js` & `authRoutes.js` (Registration, OTP verification, JWT login, profile edits).
  - `productController.js` & `productRoutes.js` (Catalog listing, search, inventory updates).
  - `orderController.js` & `orderRoutes.js` (Strict token-based order creation, stock decrements, cancellations, return requests, PDF downloads, WhatsApp triggers).
  - `couponController.js` & `couponRoutes.js` (Coupon validation endpoint).
  - `addressController.js` & `addressRoutes.js` (CRUD delivery addresses).
  - `supportController.js` & `supportRoutes.js` (Support tickets and live chat keys).
  - `notificationController.js` & `notificationRoutes.js` (Inbox retrieval and mark-as-read endpoints).
  - `whatsappRoutes.js` (Development status, manual tests, direct OTP dispatches).
- **Backend Services (`server/services/`):**
  - `whatsappService.js` (`whatsapp-web.js` client, Puppeteer headless instance, LocalAuth strategy, message deduplication, PDF document transmission).
  - `invoiceService.js` (PDFKit document compilation, A4 invoice formatting, disk stream persistence in `server/invoices/`).
- **Frontend Architecture (`client/src/`):**
  - `client/src/pages/customer/Cart.jsx` (Client-side `shopkartCart` in `localStorage`, event-driven cross-tab synchronization).
  - `client/src/pages/customer/Wishlist.jsx` (Client `shopkartWishlist` synchronized with live catalog).
  - `client/src/pages/customer/Payment.jsx` (Client-side simulated payment processing for UPI, Card, and COD; countdown timers; timed simulation; fallback redirect).
  - `client/src/pages/customer/Checkout.jsx` (Address selection, shipping options, coupon validation).
  - `client/src/pages/admin/` (`AdminDashboard.jsx`, `AdminProducts.jsx`, `AdminOrders.jsx`, `AdminShipments.jsx`, `AdminSupport.jsx`).

### 5.2 Implementation Details Verified
1. **Cart Persistence:** Verified that shopping cart state is kept in browser `localStorage` (`shopkartCart`) rather than a dedicated MongoDB collection. The DFD correctly models `D3 Client LocalStorage`.
2. **Payment Architecture:** Verified that payment execution is a realistic client-side simulation. No live external payment gateway (e.g. Stripe, Razorpay) is integrated. The DFD accurately denotes Process 4.0 as *Simulated Payment Processing*.
3. **WhatsApp Integration:** Verified that WhatsApp operates via `whatsapp-web.js` running Puppeteer with local session storage (`.wwebjs_auth`). It transmits real text messages and attaches generated PDF invoices. It is modeled as an external gateway entity with asynchronous acknowledgment.
4. **PDF Invoice Storage:** Verified that PDF invoices are generated via PDFKit and written directly to `server/invoices/`. The DFD accurately documents `D7 invoices/ (Disk Storage)`.
5. **Inventory Synchronization:** Verified that order creation in `orderController.js` actively executes `Product.findOne` and decrements stock for both parent products and nested variants. This stock decrement flow is represented between Process 5.0 and Store D2.

### 5.3 Excluded / Unimplemented Features
To preserve technical integrity, the following theoretical or incomplete components were deliberately excluded:
- **No Third-Party Payment Gateway Entity:** Razorpay, Stripe, or PayPal entities were omitted because payment is simulated.
- **No Cloud Object Store (AWS S3):** Invoices and product images are stored locally on the filesystem and MongoDB string URLs; external cloud bucket entities were not fabricated.
- **No SMS Gateway:** OTP delivery is handled via WhatsApp and email simulation; third-party SMS providers (e.g. Twilio) were not included.

---

## 6. VALIDATION CHECKLIST (10/10 PASSED)

| # | Validation Item | Status | Verification Detail |
| :---: | :--- | :---: | :--- |
| **1** | All labels readable | **PASSED** | High-contrast sans-serif typography with generous spacing and white label pills. |
| **2** | Arrows point in correct direction | **PASSED** | Directional markers verify data source and sink logic. |
| **3** | Every process logically connected | **PASSED** | No dangling processes; every process connects to entities, stores, or adjacent processes. |
| **4** | No disconnected data stores | **PASSED** | Every data store (D1–D10) has explicit read and/or write flows. |
| **5** | No overlapping shapes or text | **PASSED** | Renderings inspected via image tools; text collisions eliminated. |
| **6** | Matches reference image conventions | **PASSED** | Shaded entity boxes, numbered process ovals, Gane & Sarson data store compartments, and academic figure captions. |
| **7** | Matches actual ShopKart code | **PASSED** | Direct correspondence to routes, controllers, Mongoose schemas, and client state. |
| **8** | Logical consistency across levels | **PASSED** | Inputs and outputs of Process 0.0 decompose consistently into 1.0–7.0 and 4.1–5.3. |
| **9** | Rendered outputs visually verified | **PASSED** | Generated PNGs and composite HTML report sheet rendered with Puppeteer and inspected. |
| **10** | Strict project safety preserved | **PASSED** | Zero application code modified; zero database records altered; all output isolated in `documentation/dfd/`. |

---

*Report prepared and validated for ShopKart E-Commerce Academic Documentation.*
