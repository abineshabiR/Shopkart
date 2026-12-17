# ShopKart — Full-Stack MERN E-Commerce Platform

ShopKart is a full-stack e-commerce web application built with the MERN stack (**MongoDB**, **Express**, **React**, **Node.js**). It includes a complete customer storefront, isolated Cart and Buy Now checkout flows, real-time wishlist price/stock alerts (in-app and via WhatsApp), PDF tax invoice generation, order tracking, customer support ticketing/chat, and a dedicated Admin Management Portal.

---

## Key Features

### Customer Storefront
- **Authentication & Security:** JWT-based customer registration, login, security-question & WhatsApp OTP verification, and password reset flows.
- **Product Discovery:** Category browsing, keyword search, multi-attribute filtering, product variant selection (color, storage, options), and protection plans.
- **Account-Isolated Cart & Wishlist:** Persistent per-user cart and wishlist synchronized with MongoDB and isolated per account.
- **Wishlist Price & Stock Alerts:** Automatic customer notifications (both in-app inbox/bell badge and WhatsApp messages) when wishlisted products undergo price drops, price increases, out-of-stock transitions, or restocks.
- **Checkout & Payments:** Separated **Cart Checkout** and **Direct Buy Now** flows (preserving existing cart items during Buy Now), multiple delivery options, coupon validation, reward coins redemption, and COD / UPI / Card payment flows.
- **Orders, Tracking & Invoices:** Order history, live shipment status tracking, order cancellation and return requests, and downloadable PDF tax invoices (`PDFKit`).
- **Customer Support:** Integrated customer support ticket creation and live chat widget.

### Admin Panel
- **Dashboard & Analytics:** Overview of store activity, orders, revenue, and reports.
- **Product & Inventory Management:** Create/update products, variants, pricing, and stock quantities with automated wishlist alert triggers.
- **Order & Shipment Management:** Manage order statuses, tracking IDs, returns, and automated WhatsApp order/shipment updates.
- **Coupons, Reviews, Customers & Support:** Manage discount coupons, customer accounts, product reviews, notifications, and support tickets.

### WhatsApp Integration
- Powered by `whatsapp-web.js` with `LocalAuth` session persistence for:
  - Registration and password-reset OTPs
  - Order confirmation and PDF invoice delivery
  - Shipment status updates
  - Wishlist price-drop, price-update, out-of-stock, and back-in-stock alerts

---

## Technologies Used

### Frontend (`client/`)
- **React 19** (`react`, `react-dom`)
- **Vite 8** (`vite`, `@vitejs/plugin-react`)
- **React Router DOM 7** (`react-router-dom`)
- **Lucide React** (`lucide-react`)
- **ESLint**

### Backend (`server/`)
- **Node.js** & **Express 5** (`express`, `cors`, `dotenv`)
- **MongoDB** & **Mongoose 9** (`mongoose`)
- **Authentication:** `jsonwebtoken`, `bcryptjs`
- **PDF Generation:** `pdfkit`
- **WhatsApp Messaging:** `whatsapp-web.js`, `qrcode-terminal`

---

## Project Structure

```text
shopkart/
├── client/                 # React + Vite frontend
│   ├── public/             # Static public assets & routing config
│   ├── src/
│   │   ├── api/            # Frontend API helpers
│   │   ├── components/     # Shared, customer, and admin UI components
│   │   ├── config/         # API base URL configuration
│   │   ├── pages/          # Customer & admin pages
│   │   └── utils/          # Storage isolation, variants, invoices, theme helpers
│   ├── .env.example        # Frontend environment template
│   └── package.json
├── server/                 # Node.js + Express + MongoDB backend
│   ├── config/             # MongoDB connection setup
│   ├── controllers/        # Route controllers (auth, products, orders, notifications, support, etc.)
│   ├── invoices/           # Runtime directory for generated PDF invoices (gitignored)
│   ├── middleware/         # JWT auth & admin role middleware
│   ├── models/             # Mongoose schemas & models
│   ├── routes/             # Express API route definitions
│   ├── services/           # WhatsApp, PDF invoice, and product notification services
│   ├── .env.example        # Backend environment template
│   ├── server.js           # Express application entry point
│   └── package.json
├── documentation/          # Architecture DFDs and UI screenshots
├── .gitignore
├── start_mongo.bat         # Windows helper script to start local MongoDB service
└── README.md
```

---

## Prerequisites

- **Node.js** (v18+ recommended) and **npm**
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas cluster)
- **Git**

---

## Database Configuration

ShopKart uses MongoDB via Mongoose (`server/config/db.js`), reading the connection URI from `MONGO_URI` in `server/.env`.

- **Local MongoDB:**
  ```env
  MONGO_URI=mongodb://localhost:27017/shopkart
  ```
  On Windows, if MongoDB is installed as a Windows service, you can start it with `start_mongo.bat` or `net start MongoDB`.

- **MongoDB Atlas (Cloud):**
  ```env
  MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/shopkart?retryWrites=true&w=majority
  ```

---

## Setup & Installation

### 1. Clone the Repository

```bash
git clone https://github.com/abineshabiR/Shopkart.git
cd Shopkart
```

### 2. Backend Setup (`server/`)

1. Navigate to the backend directory and install dependencies:
   ```bash
   cd server
   npm install
   ```
2. Create a `.env` file from the template:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*
3. Configure `server/.env` with your environment values:
   ```env
   MONGO_URI=mongodb://localhost:27017/shopkart
   PORT=5000
   JWT_SECRET=replace_with_a_secure_random_secret
   CLIENT_URL=http://localhost:5173
   ```

### 3. Frontend Setup (`client/`)

1. Open a new terminal, navigate to the frontend directory, and install dependencies:
   ```bash
   cd client
   npm install
   ```
2. *(Optional for production/custom backend URLs)* Create `client/.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Set `VITE_API_URL` if your backend is hosted separately (in local development, `client/src/config/api.js` automatically targets port `5000` on the current hostname):
   ```env
   VITE_API_URL=http://localhost:5000
   ```

---

## Running the Application

1. **Start MongoDB** (ensure your local MongoDB service is running or your Atlas URI is configured in `server/.env`).
2. **Start the Backend Server:**
   ```bash
   cd server
   npm run dev
   ```
   *(Or `npm start` for production mode.)*
   The API server starts on `http://localhost:5000` (health check available at `GET /health`).
   - On first startup, `whatsapp-web.js` displays a QR code in the backend terminal if no saved `.wwebjs_auth` session is present. Scan it with WhatsApp to enable WhatsApp OTP and order/wishlist notifications. The API server continues running normally even if WhatsApp is not connected.

3. **Start the Frontend Development Server:**
   ```bash
   cd client
   npm run dev
   ```
   The React application runs on `http://localhost:5173`.

4. **Build Frontend for Production:**
   ```bash
   cd client
   npm run build
   ```
