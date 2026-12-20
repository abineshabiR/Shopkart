# ShopKart — Full-Stack MERN E-Commerce Platform

ShopKart is a full-stack e-commerce web application built with the MERN stack (**MongoDB**, **Express**, **React**, **Node.js**) and **Socket.IO**. It includes a responsive customer storefront (Desktop & Mobile LAN), account-isolated Cart, Wishlist, and Order History, separated Cart & Direct Buy Now checkout, backend-verified UPI/Card/COD payment flows, real-time Customer & Admin Notifications, live Customer Support Chat + AI ShopKart Assistant, PDF Tax Invoice generation, and WhatsApp integration.

---

## Key Features

### Customer Storefront
- **Authentication & Isolation:** JWT-based customer registration, login, WhatsApp OTP / security-question password reset, and per-account isolation across carts, wishlists, addresses, orders, support threads, and notifications.
- **Product Catalogue & Filtering:** Category browsing, live autocomplete search, attribute filtering, variant selection (color, storage, pricing, stock), and mobile-responsive product views.
- **Wishlist Price & Stock Alerts:** Automatic customer alerts (in-app inbox, header badge, and WhatsApp) for price drops, price increases, out-of-stock transitions, and restocks.
- **Checkout & Verified Online Payments:** Isolated **Cart Checkout** and **Direct Buy Now** flows, coupon validation, reward coins redemption, multiple delivery speeds, and backend-verified **UPI (VPA & Intent QR)**, **Credit/Debit Card**, and **Cash on Delivery** (`/api/payments`).
- **Real-Time Orders & Tracking:** Persistent MongoDB order history, live shipment status tracking synced over Socket.IO (`orders:created`, `orders:updated`), cancellations, returns/replacements, and PDF tax invoices (`PDFKit`).
- **Real-Time Notifications & Deep Linking:** Clickable customer notification cards & header badge synced in real time via Socket.IO (`notification:created`, `notification:updated`), navigating directly to the corresponding order, product, support thread, or reward section.
- **Customer Support Chat & AI Assistant:** Live Socket.IO conversation room with ShopKart Admin, persistent MongoDB message history, delivery/retry states, offline queueing, and independent AI ShopKart Assistant replies.

### Admin Portal
- **Dashboard & Analytics:** Real-time order metrics, revenue summaries, category/inventory controls, coupons, reviews, and customer management.
- **Orders, Shipments & Payments Ledger:** Manage all orders, update shipment statuses with automatic WhatsApp updates, and audit Paid/Pending/Failed/Cancelled/Refunded payments (`/api/payments`).
- **Admin Support Hub & Notification Inbox:** Instant real-time ticket escalation queues, clickable notification routing to exact Orders / Support Threads / Payments / Inventory, and persistent unread counters.

### WhatsApp Integration
- Powered by `whatsapp-web.js` (`LocalAuth` session persistence excluded from Git):
  - Registration & password-reset OTP messages
  - Order confirmation & automated PDF tax invoice attachment delivery
  - Shipment status alerts and wishlist price/stock notifications

---

## Technologies Used

### Frontend (`client/`)
- **React 19** (`react`, `react-dom`) & **Vite 8**
- **React Router DOM 7** (`react-router-dom`)
- **Socket.IO Client 4** (`socket.io-client`)
- **Lucide React** (`lucide-react`) & ESLint

### Backend (`server/`)
- **Node.js** & **Express 5** (`express`, `cors`, `dotenv`)
- **MongoDB** & **Mongoose 9** (`mongoose`)
- **Socket.IO 4** (`socket.io`)
- **Authentication & Crypto:** `jsonwebtoken`, `bcryptjs`, Node `crypto` (HMAC-SHA256 payment/webhook verification)
- **PDF & Messaging:** `pdfkit`, `whatsapp-web.js`, `qrcode-terminal`

---

## Project Structure

```text
shopkart/
├── client/                         # React + Vite frontend
│   ├── public/                     # Static icons & SPA routing (_redirects)
│   ├── src/
│   │   ├── api/                    # Product & catalogue API helpers
│   │   ├── assets/                 # Storefront static media assets
│   │   ├── components/             # Admin layout & customer UI/support widgets
│   │   ├── config/                 # Dynamic Desktop + Mobile LAN API base URL config
│   │   ├── data/                   # Static location/catalog helper data
│   │   ├── pages/                  # Customer & Admin pages (Home, Orders, Payment, Notifications, Support, Admin*)
│   │   ├── services/               # Socket.IO client (socketClient.js) & chat services
│   │   └── utils/                  # Account-isolated storage, invoice downloader, notifications, theme
│   ├── .env.example                # Frontend environment template
│   ├── vite.config.js              # Vite config (0.0.0.0:5173 LAN binding)
│   ├── package.json
│   └── package-lock.json
├── server/                         # Node.js + Express + MongoDB backend
│   ├── config/                     # MongoDB connection (db.js)
│   ├── controllers/                # Auth, products, orders, payments, coupons, addresses, notifications, support
│   ├── data/                       # Catalog helper scripts
│   ├── invoices/                   # Runtime PDF tax invoices directory (PDFs gitignored)
│   ├── middleware/                 # JWT verifyToken & requireAdmin role guards
│   ├── models/                     # Mongoose schemas (User, Product, Order, Payment, Coupon, Notification, SupportTicket, etc.)
│   ├── routes/                     # Express routes including /api/payments & /api/support
│   ├── services/                   # WhatsApp, PDF invoice, product alerts, Socket.IO & AI support services
│   ├── .env.example                # Backend environment template
│   ├── server.js                   # Express + Socket.IO server entry point (0.0.0.0:5000)
│   ├── package.json
│   └── package-lock.json
├── documentation/                  # Architecture DFDs and screenshots
├── .gitignore                      # Root excludes (.env, node_modules, .wwebjs_auth, dist, backups, PDFs)
├── start_mongo.bat                 # Windows MongoDB service helper
└── README.md
```

---

## Database Configuration

ShopKart connects to MongoDB via `MONGO_URI` in `server/.env` (`server/config/db.js`).

> **Existing Database Note:** If you already have an existing populated `shopkart` MongoDB database (e.g., containing your products, customer accounts, orders, and notifications), point `MONGO_URI` to that database (`mongodb://localhost:27017/shopkart`). **Do not drop collections or run seed scripts** against an existing live database.

- **Local MongoDB:**
  ```env
  MONGO_URI=mongodb://localhost:27017/shopkart
  ```
- **MongoDB Atlas (Cloud):**
  ```env
  MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/shopkart?retryWrites=true&w=majority
  ```

---

## Windows Installation & Setup Instructions

### Prerequisites
- **Node.js** (v18+ or v20+/v22 LTS) and **npm**
- **MongoDB** running locally (or a MongoDB Atlas connection string)
- **Git**

### 1. Clone the Repository

```powershell
git clone https://github.com/abineshabiR/Shopkart.git
cd Shopkart
```

### 2. Backend Setup (`server/`)

```powershell
cd server
npm install
Copy-Item .env.example .env
```

Edit `server/.env` with your local values (never commit `server/.env` to Git):

```env
MONGO_URI=mongodb://localhost:27017/shopkart
PORT=5000
JWT_SECRET=your_random_local_jwt_secret
PAYMENT_WEBHOOK_SECRET=your_random_local_payment_secret
CLIENT_URL=http://localhost:5173
```

### 3. Frontend Setup (`client/`)

Open a second PowerShell terminal in the project root:

```powershell
cd client
npm install
```

- For **local Desktop & Mobile LAN usage**, you do **not** need a `client/.env` file (`client/src/config/api.js` automatically resolves port `5000` on whichever hostname opens the site).
- For **separate production hosting** (e.g., Vercel frontend + Render backend), copy `client/.env.example` to `client/.env` and set `VITE_API_URL`.

---

## Running ShopKart on Windows

1. **Start MongoDB** (if using a local Windows MongoDB service):
   ```powershell
   .\start_mongo.bat
   ```
2. **Start the Backend Server** (Terminal 1, from `server/`):
   ```powershell
   cd server
   node server.js
   ```
   *(Or `npm run dev` with `nodemon`.)*
   - Runs on `http://localhost:5000` and binds to `0.0.0.0:5000` for LAN access.
   - Health check: `http://localhost:5000/health`
   - WhatsApp QR authentication (if enabled and not yet paired) appears in this backend terminal; API routes remain available even before WhatsApp pairs.
3. **Start the Frontend Dev Server** (Terminal 2, from `client/`):
   ```powershell
   cd client
   npm run dev
   ```
   - Desktop URL: `http://localhost:5173`
   - Mobile LAN URL (same Wi-Fi network): `http://<YOUR_COMPUTER_LAN_IP>:5173` (listed by Vite as `Network: http://...:5173/`)
4. **Verify Production Build (`client/`):**
   ```powershell
   cd client
   npm run build
   ```

> **Sandbox Payment Gateway Note:** Out of the box (without external `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` or `STRIPE_SECRET_KEY` credentials in `server/.env`), ShopKart executes online Card & UPI payments via its backend-verified Sandbox Gateway (`POST /api/payments/initiate` and `POST /api/payments/verify`) with HMAC-SHA256 verification and zero real-money charges.
