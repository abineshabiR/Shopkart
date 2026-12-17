const fs = require('fs');
const path = require('path');
const puppeteer = require('../../server/node_modules/puppeteer');

const outputDir = __dirname;

// ====================================================================
// 1. FIGURE 4.2: LEVEL 0 DFD (CONTEXT LEVEL)
// ====================================================================
const level0Svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" width="1200" height="720" style="background-color: #ffffff; font-family: 'Segoe UI', Arial, sans-serif;">
  <defs>
    <filter id="shadow0" x="-6%" y="-6%" width="118%" height="118%">
      <feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.22"/>
    </filter>
    <linearGradient id="entityGrad0" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e5e9"/>
    </linearGradient>
    <marker id="arrow0" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>

  <!-- Title & Figure Subtitle -->
  <text x="600" y="38" text-anchor="middle" font-size="22" font-weight="700" fill="#0f172a">ShopKart E-Commerce Web Application</text>
  <text x="600" y="64" text-anchor="middle" font-size="15" font-weight="600" fill="#475569">Figure 4.2 – Level 0 Data Flow Diagram (Context Level)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITIES -->
  <!-- ======================================================== -->

  <!-- Customer Entity (Left Top) -->
  <g filter="url(#shadow0)">
    <rect x="50" y="140" width="180" height="90" rx="5" fill="url(#entityGrad0)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="140" y="185" text-anchor="middle" font-size="16" font-weight="700" fill="#0f172a">Customer</text>
    <text x="140" y="206" text-anchor="middle" font-size="11.5" fill="#475569">(Buyer / Web Client)</text>
  </g>

  <!-- Administrator Entity (Left Bottom) -->
  <g filter="url(#shadow0)">
    <rect x="50" y="470" width="180" height="90" rx="5" fill="url(#entityGrad0)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="140" y="515" text-anchor="middle" font-size="16" font-weight="700" fill="#0f172a">Administrator</text>
    <text x="140" y="536" text-anchor="middle" font-size="11.5" fill="#475569">(Staff / Store Admin)</text>
  </g>

  <!-- WhatsApp Web Service Entity (Right Middle) -->
  <g filter="url(#shadow0)">
    <rect x="960" y="295" width="190" height="95" rx="5" fill="url(#entityGrad0)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="1055" y="337" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0f172a">WhatsApp Web</text>
    <text x="1055" y="357" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0f172a">Service</text>
    <text x="1055" y="376" text-anchor="middle" font-size="11" fill="#475569">(External Gateway)</text>
  </g>

  <!-- ======================================================== -->
  <!-- CENTRAL PROCESS 0.0 -->
  <!-- ======================================================== -->
  <g filter="url(#shadow0)">
    <ellipse cx="580" cy="345" rx="165" ry="115" fill="#ffffff" stroke="#0f172a" stroke-width="2.2"/>
    <text x="580" y="320" text-anchor="middle" font-size="19" font-weight="800" fill="#0f172a">0.0</text>
    <text x="580" y="346" text-anchor="middle" font-size="17" font-weight="700" fill="#0f172a">ShopKart E-Commerce</text>
    <text x="580" y="368" text-anchor="middle" font-size="17" font-weight="700" fill="#0f172a">System</text>
    <text x="580" y="390" text-anchor="middle" font-size="11.5" fill="#64748b">(React Client + Express Backend + MongoDB)</text>
  </g>

  <!-- ======================================================== -->
  <!-- DATA FLOWS: CUSTOMER <-> SYSTEM -->
  <!-- ======================================================== -->

  <!-- Flow 1: Auth & OTP (Customer Right -> System Top-Left) -->
  <path d="M 230 155 C 320 135, 410 165, 465 240" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="250" y="128" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="340" y="143" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">1. Credentials, Registration &amp; OTP</text>

  <!-- Flow 2: JWT & Profile (System -> Customer Right) -->
  <path d="M 445 265 C 385 205, 310 185, 230 175" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="250" y="180" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="340" y="195" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">2. JWT Token &amp; Customer Profile</text>

  <!-- Flow 3: Search Queries (Customer Right -> System) -->
  <path d="M 230 200 C 290 215, 350 240, 425 285" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="250" y="225" width="175" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="337" y="240" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">3. Product Queries &amp; Filters</text>

  <!-- Flow 4: Catalog Details (System -> Customer Right) -->
  <path d="M 418 312 C 350 280, 290 255, 230 220" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="250" y="270" width="175" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="337" y="285" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">4. Products, Stock &amp; Pricing Info</text>

  <!-- Flow 5: Checkout & Payment (Customer Bottom -> System Middle-Left) -->
  <path d="M 180 230 C 200 310, 280 345, 415 350" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="235" y="325" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="325" y="340" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">5. Checkout &amp; Simulated Payment</text>

  <!-- Flow 6: Invoices & Tracking (System -> Customer Bottom) -->
  <path d="M 425 380 C 310 395, 170 340, 130 230" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="215" y="375" width="185" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="307" y="390" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">6. Invoices, Alerts &amp; Tracking</text>

  <!-- ======================================================== -->
  <!-- DATA FLOWS: ADMINISTRATOR <-> SYSTEM -->
  <!-- ======================================================== -->

  <!-- Flow 7: Admin Auth -->
  <path d="M 230 485 C 310 470, 365 440, 425 405" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="250" y="435" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="340" y="450" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">7. Admin Auth &amp; Operations</text>

  <!-- Flow 8: Dashboard & Reports -->
  <path d="M 445 435 C 385 480, 310 500, 230 505" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="255" y="480" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="345" y="495" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">8. Dashboard &amp; Analytics Reports</text>

  <!-- Flow 9: Product & Order Updates -->
  <path d="M 230 530 C 315 550, 400 525, 475 450" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="260" y="525" width="195" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="357" y="540" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">9. Product, Order &amp; Coupon Updates</text>

  <!-- Flow 10: Orders Queue & Support -->
  <path d="M 505 460 C 445 565, 335 580, 225 550" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="265" y="570" width="185" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="357" y="585" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">10. Orders Queue &amp; Support Tickets</text>

  <!-- ======================================================== -->
  <!-- DATA FLOWS: SYSTEM <-> WHATSAPP WEB SERVICE -->
  <!-- ======================================================== -->

  <!-- Flow 11: System -> WhatsApp -->
  <path d="M 745 325 C 810 300, 885 305, 960 320" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="780" y="290" width="160" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="860" y="305" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">11. OTPs, Confirms &amp; PDF</text>

  <!-- Flow 12: WhatsApp -> System -->
  <path d="M 960 365 C 885 380, 820 375, 745 355" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow0)"/>
  <rect x="780" y="370" width="160" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="860" y="385" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">12. Delivery Ack &amp; Status</text>

  <!-- Academic Note Box with Multi-Line Text Wrapping -->
  <rect x="50" y="625" width="1100" height="68" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="65" y="647" font-size="11.5" font-weight="700" fill="#0f172a">Academic Boundary &amp; Implementation Integrity Note:</text>
  <text x="65" y="665" font-size="10.5" fill="#475569">
    <tspan x="65" dy="0">Figure 4.2 presents the Context Level (Level 0) Data Flow Diagram for ShopKart. Customer and Administrator act as primary external entities.</tspan>
    <tspan x="65" dy="16">WhatsApp Web Service represents the external messaging integration via Puppeteer and LocalAuth. Internal data stores (MongoDB collections,</tspan>
    <tspan x="65" dy="16">browser localStorage, server disk PDF invoices) are completely encapsulated within Process 0.0.</tspan>
  </text>
</svg>`;


// ====================================================================
// 2. FIGURE 4.3: LEVEL 1 DFD (FUNCTIONAL DECOMPOSITION)
// ====================================================================
const level1Svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="1600" height="1200" style="background-color: #ffffff; font-family: 'Segoe UI', Arial, sans-serif;">
  <defs>
    <filter id="shadow1" x="-6%" y="-6%" width="118%" height="118%">
      <feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.22"/>
    </filter>
    <linearGradient id="entityGrad1" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e5e9"/>
    </linearGradient>
    <marker id="arrow1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>

  <!-- Title & Figure Subtitle -->
  <text x="800" y="38" text-anchor="middle" font-size="23" font-weight="700" fill="#0f172a">ShopKart E-Commerce Web Application</text>
  <text x="800" y="64" text-anchor="middle" font-size="15" font-weight="600" fill="#475569">Figure 4.3 – Level 1 Data Flow Diagram (Functional Decomposition)</text>

  <!-- ======================================================== -->
  <!-- EXTERNAL ENTITIES -->
  <!-- ======================================================== -->

  <!-- Customer Entity (Left, Upper) -->
  <g filter="url(#shadow1)">
    <rect x="40" y="280" width="170" height="95" rx="5" fill="url(#entityGrad1)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="125" y="325" text-anchor="middle" font-size="16" font-weight="700" fill="#0f172a">Customer</text>
    <text x="125" y="346" text-anchor="middle" font-size="11.5" fill="#475569">(Buyer / Web User)</text>
  </g>

  <!-- Administrator Entity (Left, Lower) -->
  <g filter="url(#shadow1)">
    <rect x="40" y="800" width="170" height="95" rx="5" fill="url(#entityGrad1)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="125" y="845" text-anchor="middle" font-size="16" font-weight="700" fill="#0f172a">Administrator</text>
    <text x="125" y="866" text-anchor="middle" font-size="11.5" fill="#475569">(Staff / Store Admin)</text>
  </g>

  <!-- WhatsApp Web Service Entity (Right, Lower) -->
  <g filter="url(#shadow1)">
    <rect x="1370" y="940" width="190" height="85" rx="5" fill="url(#entityGrad1)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="1465" y="977" text-anchor="middle" font-size="15" font-weight="700" fill="#0f172a">WhatsApp Web</text>
    <text x="1465" y="997" text-anchor="middle" font-size="15" font-weight="700" fill="#0f172a">Service</text>
    <text x="1465" y="1015" text-anchor="middle" font-size="11" fill="#475569">(External Gateway)</text>
  </g>

  <!-- ======================================================== -->
  <!-- MAJOR PROCESSES -->
  <!-- ======================================================== -->

  <!-- Process 1.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="400" cy="130" rx="120" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="400" y="116" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">1.0</text>
    <text x="400" y="136" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">User Authentication &amp;</text>
    <text x="400" y="154" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Profile Management</text>
  </g>

  <!-- Process 2.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="400" cy="330" rx="120" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="400" y="316" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">2.0</text>
    <text x="400" y="336" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Product Catalog &amp;</text>
    <text x="400" y="354" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Inventory Management</text>
  </g>

  <!-- Process 3.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="400" cy="530" rx="120" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="400" y="516" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">3.0</text>
    <text x="400" y="536" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Cart &amp; Wishlist State</text>
    <text x="400" y="554" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Management</text>
  </g>

  <!-- Process 4.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="1060" cy="330" rx="130" ry="56" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1060" y="314" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">4.0</text>
    <text x="1060" y="334" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Checkout &amp; Simulated</text>
    <text x="1060" y="352" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Payment Processing</text>
  </g>

  <!-- Process 5.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="1060" cy="630" rx="130" ry="56" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1060" y="614" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">5.0</text>
    <text x="1060" y="634" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Order Management &amp;</text>
    <text x="1060" y="652" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Invoice Generation</text>
  </g>

  <!-- Process 6.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="400" cy="960" rx="120" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="400" y="946" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">6.0</text>
    <text x="400" y="966" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Customer Support &amp;</text>
    <text x="400" y="984" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Helpdesk Service</text>
  </g>

  <!-- Process 7.0 -->
  <g filter="url(#shadow1)">
    <ellipse cx="1060" cy="960" rx="130" ry="54" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1060" y="944" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">7.0</text>
    <text x="1060" y="964" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">In-App &amp; WhatsApp</text>
    <text x="1060" y="982" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">Notification Dispatch</text>
  </g>

  <!-- ======================================================== -->
  <!-- DATA STORES (Gane & Sarson Notation) -->
  <!-- ======================================================== -->

  <!-- D1: users / otps -->
  <g filter="url(#shadow1)">
    <rect x="680" y="108" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="702" y="135" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D1</text>
    <path d="M 725 108 L 890 108 M 725 152 L 890 152" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="725" y="109" width="165" height="42" fill="#ffffff"/>
    <text x="735" y="135" font-size="13" font-weight="600" fill="#0f172a">users / otps</text>
  </g>

  <!-- D2: products -->
  <g filter="url(#shadow1)">
    <rect x="680" y="308" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="702" y="335" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D2</text>
    <path d="M 725 308 L 890 308 M 725 352 L 890 352" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="725" y="309" width="165" height="42" fill="#ffffff"/>
    <text x="735" y="335" font-size="13" font-weight="600" fill="#0f172a">products</text>
  </g>

  <!-- D3: Client LocalStorage (Fixed y-coordinate bug!) -->
  <g filter="url(#shadow1)">
    <rect x="680" y="508" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="702" y="535" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D3</text>
    <path d="M 725 508 L 910 508 M 725 552 L 910 552" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="725" y="509" width="185" height="42" fill="#ffffff"/>
    <text x="735" y="535" font-size="12" font-weight="600" fill="#0f172a">Client LocalStorage</text>
  </g>

  <!-- D4: coupons -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="250" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="277" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D4</text>
    <path d="M 1355 250 L 1510 250 M 1355 294 L 1510 294" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="251" width="155" height="42" fill="#ffffff"/>
    <text x="1365" y="277" font-size="13" font-weight="600" fill="#0f172a">coupons</text>
  </g>

  <!-- D5: addresses -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="340" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="367" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D5</text>
    <path d="M 1355 340 L 1510 340 M 1355 384 L 1510 384" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="341" width="155" height="42" fill="#ffffff"/>
    <text x="1365" y="367" font-size="13" font-weight="600" fill="#0f172a">addresses</text>
  </g>

  <!-- D6: orders -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="570" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="597" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D6</text>
    <path d="M 1355 570 L 1510 570 M 1355 614 L 1510 614" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="571" width="155" height="42" fill="#ffffff"/>
    <text x="1365" y="597" font-size="13" font-weight="600" fill="#0f172a">orders</text>
  </g>

  <!-- D7: Invoices File Storage -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="660" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="687" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D7</text>
    <path d="M 1355 660 L 1535 660 M 1355 704 L 1535 704" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="661" width="180" height="42" fill="#ffffff"/>
    <text x="1365" y="687" font-size="12" font-weight="600" fill="#0f172a">invoices/ (Disk Storage)</text>
  </g>

  <!-- D8: supporttickets -->
  <g filter="url(#shadow1)">
    <rect x="680" y="938" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="702" y="965" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D8</text>
    <path d="M 725 938 L 890 938 M 725 982 L 890 982" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="725" y="939" width="165" height="42" fill="#ffffff"/>
    <text x="735" y="965" font-size="13" font-weight="600" fill="#0f172a">supporttickets</text>
  </g>

  <!-- D9: notifications -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="850" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="877" text-anchor="middle" font-size="13" font-weight="700" fill="#0f172a">D9</text>
    <path d="M 1355 850 L 1510 850 M 1355 894 L 1510 894" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="851" width="155" height="42" fill="#ffffff"/>
    <text x="1365" y="877" font-size="13" font-weight="600" fill="#0f172a">notifications</text>
  </g>

  <!-- D10: whatsappdeliveries -->
  <g filter="url(#shadow1)">
    <rect x="1310" y="1040" width="45" height="44" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1332" y="1067" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">D10</text>
    <path d="M 1355 1040 L 1545 1040 M 1355 1084 L 1545 1084" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1355" y="1041" width="190" height="42" fill="#ffffff"/>
    <text x="1365" y="1067" font-size="12" font-weight="600" fill="#0f172a">whatsappdeliveries</text>
  </g>

  <!-- ======================================================== -->
  <!-- DATA FLOWS (Carefully Uncrossed Paths) -->
  <!-- ======================================================== -->

  <!-- Customer -> 1.0 (Credentials) -->
  <path d="M 160 280 C 190 190, 240 145, 280 135" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="155" y="175" width="125" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="217" y="189" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Credentials &amp; OTP</text>

  <!-- 1.0 -> Customer (JWT) -->
  <path d="M 295 160 C 255 195, 215 240, 190 280" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="200" y="215" width="115" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="257" y="229" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">JWT Token &amp; User</text>

  <!-- 1.0 <-> D1 -->
  <path d="M 520 120 L 680 120" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <path d="M 680 140 L 520 140" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="545" y="102" width="110" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="600" y="115" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Store / Verify User</text>

  <!-- Customer -> 2.0 (Search) -->
  <path d="M 210 320 L 280 325" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="205" y="302" width="90" height="18" rx="2" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="250" y="315" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Search Queries</text>

  <!-- 2.0 -> Customer (Catalog) -->
  <path d="M 280 345 L 210 345" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="205" y="348" width="90" height="18" rx="2" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="250" y="361" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Catalog Items</text>

  <!-- 2.0 <-> D2 -->
  <path d="M 520 320 L 680 320" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <path d="M 680 340 L 520 340" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="545" y="302" width="110" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="600" y="315" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Query / Filter Data</text>

  <!-- Customer -> 3.0 (Cart / Wishlist) -->
  <path d="M 160 375 C 190 440, 240 500, 285 520" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="175" y="445" width="125" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="237" y="459" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Add/Remove Items</text>

  <!-- 3.0 <-> D3 (LocalStorage) -->
  <path d="M 520 520 L 680 520" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <path d="M 680 540 L 520 540" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="550" y="502" width="100" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="600" y="515" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Read / Write Cart</text>

  <!-- 3.0 -> 4.0 (Validated Cart) -->
  <path d="M 505 505 C 640 450, 780 390, 935 350" fill="none" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow1)"/>
  <rect x="670" y="415" width="145" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="742" y="430" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">Validated Cart for Checkout</text>

  <!-- Customer -> 4.0 (Address & Payment Input via upper curve) -->
  <path d="M 180 280 C 260 215, 600 200, 935 305" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="490" y="210" width="165" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="572" y="224" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Address &amp; Payment Input</text>

  <!-- 4.0 <-> D4 Coupons -->
  <path d="M 1180 300 C 1220 280, 1260 270, 1310 270" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="1200" y="270" width="100" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1250" y="283" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Validate Coupon</text>

  <!-- 4.0 <-> D5 Addresses -->
  <path d="M 1190 350 L 1310 350" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="1205" y="335" width="95" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1252" y="348" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Read/Save Addr</text>

  <!-- 4.0 -> 5.0 (Authorized Order Payload) -->
  <path d="M 1060 386 L 1060 574" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow1)"/>
  <rect x="970" y="470" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1060" y="485" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Authorized Order Payload</text>

  <!-- 5.0 -> D6 Orders -->
  <path d="M 1190 610 L 1310 595" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow1)"/>
  <rect x="1210" y="585" width="85" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1252" y="598" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Save Order</text>

  <!-- 5.0 -> D7 Invoices -->
  <path d="M 1190 650 L 1310 670" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="1205" y="662" width="95" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1252" y="675" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Write PDF Invoice</text>

  <!-- 5.0 -> D2 Stock Decrement (Neatly routed above D3) -->
  <path d="M 970 590 C 930 520, 920 420, 890 350" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="880" y="440" width="115" height="20" rx="2" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="937" y="454" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Decrement Stock</text>

  <!-- 5.0 -> Customer (Order Confirm & Invoice) -->
  <path d="M 935 640 C 650 670, 380 580, 190 375" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="420" y="635" width="180" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="510" y="650" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Order Confirm &amp; Invoice PDF</text>

  <!-- 5.0 -> 7.0 Trigger Notifications -->
  <path d="M 1060 686 L 1060 906" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow1)"/>
  <rect x="975" y="785" width="170" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1060" y="800" text-anchor="middle" font-size="10" font-weight="600" fill="#1e293b">Trigger Notifications + PDF</text>

  <!-- 7.0 -> D9 Notifications -->
  <path d="M 1180 940 C 1225 905, 1265 885, 1310 875" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="1205" y="890" width="95" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1252" y="903" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Save In-App Alert</text>

  <!-- 7.0 -> D10 WhatsApp Delivery Logs -->
  <path d="M 1180 980 C 1225 1015, 1265 1045, 1310 1055" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="1210" y="1015" width="90" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1255" y="1028" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Log WhatsApp</text>

  <!-- 7.0 <-> WhatsApp Web Service -->
  <path d="M 1190 970 L 1370 970" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow1)"/>
  <path d="M 1370 990 L 1190 990" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow1)"/>
  <rect x="1225" y="968" width="115" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1282" y="981" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Send Msg / Return Ack</text>

  <!-- Customer -> 6.0 Support -->
  <path d="M 110 375 C 90 560, 160 850, 290 940" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="120" y="690" width="130" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="185" y="704" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Support &amp; Returns</text>

  <!-- 6.0 <-> D8 Support Tickets -->
  <path d="M 520 950 L 680 950" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <path d="M 680 970 L 520 970" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="555" y="932" width="90" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="600" y="945" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Read / Reply</text>

  <!-- ======================================================== -->
  <!-- ADMINISTRATOR DATA FLOWS -->
  <!-- ======================================================== -->

  <!-- Admin -> 2.0 Catalog Management (Routed cleanly along the left channel) -->
  <path d="M 125 800 C 60 620, 60 460, 280 340" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="80" y="525" width="140" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="150" y="539" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Manage Products &amp; Stock</text>

  <!-- Admin -> 5.0 Update Shipment Status -->
  <path d="M 210 840 C 450 840, 750 780, 940 670" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="480" y="800" width="160" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="560" y="815" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Update Shipment Status</text>

  <!-- Admin -> 6.0 Support Resolution -->
  <path d="M 210 865 C 245 890, 280 920, 310 940" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow1)"/>
  <rect x="215" y="895" width="125" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="277" y="909" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Resolve Support Ticket</text>

  <!-- Academic Note Box with Multi-Line Text Wrapping -->
  <rect x="40" y="1115" width="1520" height="60" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="55" y="1135" font-size="11.5" font-weight="700" fill="#0f172a">Academic Decomposition Note (Gane &amp; Sarson / College Report Standards):</text>
  <text x="55" y="1152" font-size="10.5" fill="#475569">
    <tspan x="55" dy="0">Figure 4.3 decomposes the ShopKart application into 7 major numbered processes. Persistent data stores D1–D10 map directly to MongoDB collections, server disk cache, and browser localStorage.</tspan>
    <tspan x="55" dy="16">Payment processing in 4.0 is simulated client-side/in-app before passing verified orders to 5.0. Invoices are generated as PDFs via PDFKit into disk store D7, and WhatsApp dispatches are logged into D10.</tspan>
  </text>
</svg>`;


// ====================================================================
// 3. FIGURE 4.4: LEVEL 2 DFD (ORDER PROCESSING & FULFILLMENT)
// ====================================================================
const level2Svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1440 930" width="1440" height="930" style="background-color: #ffffff; font-family: 'Segoe UI', Arial, sans-serif;">
  <defs>
    <filter id="shadow2" x="-6%" y="-6%" width="118%" height="118%">
      <feDropShadow dx="2" dy="3" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.22"/>
    </filter>
    <linearGradient id="entityGrad2" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="#e2e5e9"/>
    </linearGradient>
    <marker id="arrow2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1e293b"/>
    </marker>
  </defs>

  <!-- Title & Figure Subtitle -->
  <text x="720" y="38" text-anchor="middle" font-size="22" font-weight="700" fill="#0f172a">ShopKart E-Commerce Web Application</text>
  <text x="720" y="64" text-anchor="middle" font-size="15" font-weight="600" fill="#475569">Figure 4.4 – Level 2 Data Flow Diagram (Process 4.0 &amp; 5.0 Order Fulfillment Subsystem)</text>

  <!-- Entities -->
  <g filter="url(#shadow2)">
    <rect x="40" y="160" width="160" height="85" rx="5" fill="url(#entityGrad2)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="120" y="202" text-anchor="middle" font-size="15.5" font-weight="700" fill="#0f172a">Customer</text>
    <text x="120" y="222" text-anchor="middle" font-size="11" fill="#475569">(Checkout Actor)</text>
  </g>

  <g filter="url(#shadow2)">
    <rect x="1220" y="660" width="170" height="85" rx="5" fill="url(#entityGrad2)" stroke="#1e293b" stroke-width="1.8"/>
    <text x="1305" y="698" text-anchor="middle" font-size="14.5" font-weight="700" fill="#0f172a">WhatsApp Web</text>
    <text x="1305" y="718" text-anchor="middle" font-size="14.5" font-weight="700" fill="#0f172a">Service</text>
    <text x="1305" y="736" text-anchor="middle" font-size="10.5" fill="#475569">(External Gateway)</text>
  </g>

  <!-- Subprocesses -->
  <!-- 4.1 Validate Cart & Apply Coupon -->
  <g filter="url(#shadow2)">
    <ellipse cx="360" cy="200" rx="110" ry="50" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="360" y="186" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">4.1</text>
    <text x="360" y="206" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Validate Cart &amp;</text>
    <text x="360" y="224" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Apply Coupon</text>
  </g>

  <!-- 4.2 Select Delivery Address -->
  <g filter="url(#shadow2)">
    <ellipse cx="680" cy="200" rx="110" ry="50" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="680" y="186" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">4.2</text>
    <text x="680" y="206" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Address Selection &amp;</text>
    <text x="680" y="224" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Shipping Fee Calc</text>
  </g>

  <!-- 4.3 Simulated Payment Execution -->
  <g filter="url(#shadow2)">
    <ellipse cx="1020" cy="200" rx="115" ry="50" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1020" y="186" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">4.3</text>
    <text x="1020" y="206" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Simulated Payment</text>
    <text x="1020" y="224" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">(UPI / Card / COD)</text>
  </g>

  <!-- 5.1 Persist Order & Decrement Stock -->
  <g filter="url(#shadow2)">
    <ellipse cx="1020" cy="450" rx="115" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1020" y="434" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">5.1</text>
    <text x="1020" y="454" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Persist Order &amp;</text>
    <text x="1020" y="472" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Decrement Stock</text>
  </g>

  <!-- 5.2 Generate PDF Invoice -->
  <g filter="url(#shadow2)">
    <ellipse cx="680" cy="550" rx="110" ry="50" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="680" y="536" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">5.2</text>
    <text x="680" y="556" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Generate PDF Tax</text>
    <text x="680" y="574" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Invoice (PDFKit)</text>
  </g>

  <!-- 5.3 Dispatch In-App & WhatsApp Alerts -->
  <g filter="url(#shadow2)">
    <ellipse cx="1020" cy="700" rx="115" ry="52" fill="#ffffff" stroke="#0f172a" stroke-width="2"/>
    <text x="1020" y="684" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a">5.3</text>
    <text x="1020" y="704" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">Dispatch In-App &amp;</text>
    <text x="1020" y="722" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0f172a">WhatsApp Alerts</text>
  </g>

  <!-- Data Stores -->
  <!-- D3 LocalStorage -->
  <g filter="url(#shadow2)">
    <rect x="270" y="85" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="290" y="110" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D3</text>
    <path d="M 310 85 L 440 85 M 310 125 L 440 125" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="310" y="86" width="130" height="38" fill="#ffffff"/>
    <text x="320" y="110" font-size="11" font-weight="600" fill="#0f172a">shopkartCart</text>
  </g>

  <!-- D4 coupons -->
  <g filter="url(#shadow2)">
    <rect x="270" y="300" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="290" y="325" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D4</text>
    <path d="M 310 300 L 440 300 M 310 340 L 440 340" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="310" y="301" width="130" height="38" fill="#ffffff"/>
    <text x="320" y="325" font-size="11" font-weight="600" fill="#0f172a">coupons</text>
  </g>

  <!-- D5 addresses -->
  <g filter="url(#shadow2)">
    <rect x="610" y="85" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="630" y="110" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D5</text>
    <path d="M 650 85 L 780 85 M 650 125 L 780 125" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="650" y="86" width="130" height="38" fill="#ffffff"/>
    <text x="660" y="110" font-size="11" font-weight="600" fill="#0f172a">addresses</text>
  </g>

  <!-- D2 products -->
  <g filter="url(#shadow2)">
    <rect x="1240" y="360" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1260" y="385" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D2</text>
    <path d="M 1280 360 L 1410 360 M 1280 400 L 1410 400" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1280" y="361" width="130" height="38" fill="#ffffff"/>
    <text x="1290" y="385" font-size="11" font-weight="600" fill="#0f172a">products (Stock)</text>
  </g>

  <!-- D6 orders -->
  <g filter="url(#shadow2)">
    <rect x="1240" y="460" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="1260" y="485" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D6</text>
    <path d="M 1280 460 L 1410 460 M 1280 500 L 1410 500" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="1280" y="461" width="130" height="38" fill="#ffffff"/>
    <text x="1290" y="485" font-size="11" font-weight="600" fill="#0f172a">orders (MongoDB)</text>
  </g>

  <!-- D7 invoices/ -->
  <g filter="url(#shadow2)">
    <rect x="250" y="530" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="270" y="555" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D7</text>
    <path d="M 290 530 L 460 530 M 290 570 L 460 570" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="290" y="531" width="170" height="38" fill="#ffffff"/>
    <text x="300" y="555" font-size="11" font-weight="600" fill="#0f172a">invoices/ (PDF Disk)</text>
  </g>

  <!-- D9 notifications -->
  <g filter="url(#shadow2)">
    <rect x="740" y="770" width="40" height="40" fill="#e2e8f0" stroke="#1e293b" stroke-width="1.6"/>
    <text x="760" y="795" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0f172a">D9</text>
    <path d="M 780 770 L 930 770 M 780 810 L 930 810" stroke="#1e293b" stroke-width="1.6" fill="none"/>
    <rect x="780" y="771" width="150" height="38" fill="#ffffff"/>
    <text x="790" y="795" font-size="11" font-weight="600" fill="#0f172a">notifications</text>
  </g>

  <!-- Connectors -->
  <!-- Customer -> 4.1 -->
  <path d="M 200 200 L 250 200" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow2)"/>
  <rect x="195" y="180" width="55" height="18" fill="#ffffff"/>
  <text x="222" y="193" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Cart Items</text>

  <!-- D3 -> 4.1 -->
  <path d="M 360 125 L 360 150" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>

  <!-- D4 <-> 4.1 -->
  <path d="M 360 250 L 360 300" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>

  <!-- 4.1 -> 4.2 -->
  <path d="M 470 200 L 570 200" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow2)"/>
  <rect x="475" y="185" width="90" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="520" y="198" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Discount Total</text>

  <!-- D5 <-> 4.2 -->
  <path d="M 680 125 L 680 150" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>

  <!-- 4.2 -> 4.3 -->
  <path d="M 790 200 L 905 200" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow2)"/>
  <rect x="795" y="185" width="105" height="18" rx="2" fill="#ffffff" fill-opacity="0.9" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="847" y="198" text-anchor="middle" font-size="9" font-weight="600" fill="#1e293b">Shipping + Final Due</text>

  <!-- 4.3 -> 5.1 -->
  <path d="M 1020 250 L 1020 398" stroke="#1e293b" stroke-width="1.8" marker-end="url(#arrow2)"/>
  <rect x="935" y="315" width="170" height="22" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="1020" y="330" text-anchor="middle" font-size="10" font-weight="700" fill="#0f172a">Authorized Order Payload</text>

  <!-- 5.1 -> D6 -->
  <path d="M 1135 460 L 1240 475" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>
  <text x="1160" y="458" font-size="9.5" font-weight="600" fill="#1e293b">Save Order</text>

  <!-- 5.1 -> D2 -->
  <path d="M 1115 420 C 1150 395, 1190 380, 1240 375" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>
  <text x="1160" y="388" font-size="9.5" font-weight="600" fill="#1e293b">Stock Decr</text>

  <!-- 5.1 -> 5.2 -->
  <path d="M 940 480 C 860 520, 810 535, 785 545" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>
  <text x="840" y="525" font-size="9.5" font-weight="600" fill="#1e293b">Order Data for PDF</text>

  <!-- 5.2 -> D7 -->
  <path d="M 570 550 L 460 550" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>
  <text x="490" y="542" font-size="9.5" font-weight="600" fill="#1e293b">Save PDF File</text>

  <!-- 5.2 -> Customer Invoice -->
  <path d="M 610 575 C 460 620, 260 550, 140 245" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>
  <rect x="230" y="440" width="140" height="20" rx="3" fill="#ffffff" fill-opacity="0.96" stroke="#cbd5e1" stroke-width="0.8"/>
  <text x="300" y="454" text-anchor="middle" font-size="9.5" font-weight="600" fill="#1e293b">Download Tax Invoice</text>

  <!-- 5.1 -> 5.3 -->
  <path d="M 1020 502 L 1020 648" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow2)"/>
  <text x="1025" y="575" font-size="9.5" font-weight="600" fill="#1e293b">Trigger Alert</text>

  <!-- 5.3 -> D9 -->
  <path d="M 940 735 C 880 760, 840 770, 780 780" fill="none" stroke="#1e293b" stroke-width="1.5" marker-end="url(#arrow2)"/>

  <!-- 5.3 -> WhatsApp Web Service -->
  <path d="M 1135 700 L 1220 700" stroke="#1e293b" stroke-width="1.6" marker-end="url(#arrow2)"/>
  <text x="1150" y="692" font-size="9.5" font-weight="600" fill="#1e293b">Send PDF + Msg</text>

  <!-- Academic Note Box with Multi-Line Text Wrapping -->
  <rect x="40" y="845" width="1360" height="60" rx="4" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
  <text x="55" y="865" font-size="11.5" font-weight="700" fill="#0f172a">Subsystem Decomposition Explanation:</text>
  <text x="55" y="882" font-size="10.5" fill="#475569">
    <tspan x="55" dy="0">Figure 4.4 illustrates the granular execution of ShopKart's checkout sequence. Client-side state in shopkartCart is combined with coupon discount logic (4.1)</tspan>
    <tspan x="55" dy="16">and delivery calculation (4.2). Simulated payment (4.3) feeds the backend order processor (5.1), which restocks/decrements inventory in MongoDB,</tspan>
    <tspan x="55" dy="16">triggers PDF invoice generation via PDFKit (5.2), and invokes WhatsApp Web dispatch with the generated PDF attachment (5.3).</tspan>
  </text>
</svg>`;


// Write SVGs
fs.writeFileSync(path.join(outputDir, 'figure_4_2_dfd_level_0_context.svg'), level0Svg, 'utf8');
fs.writeFileSync(path.join(outputDir, 'figure_4_3_dfd_level_1_decomposition.svg'), level1Svg, 'utf8');
fs.writeFileSync(path.join(outputDir, 'figure_4_4_dfd_level_2_order_processing.svg'), level2Svg, 'utf8');
console.log('Saved all SVG files.');

// Render to high-resolution PNG using Puppeteer
async function renderAll() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const files = [
    { svg: 'figure_4_2_dfd_level_0_context.svg', png: 'figure_4_2_dfd_level_0_context.png', width: 1200, height: 720 },
    { svg: 'figure_4_3_dfd_level_1_decomposition.svg', png: 'figure_4_3_dfd_level_1_decomposition.png', width: 1600, height: 1200 },
    { svg: 'figure_4_4_dfd_level_2_order_processing.svg', png: 'figure_4_4_dfd_level_2_order_processing.png', width: 1440, height: 930 },
  ];

  for (const item of files) {
    const page = await browser.newPage();
    await page.setViewport({
      width: item.width,
      height: item.height,
      deviceScaleFactor: 2 // 2x crisp resolution
    });

    const svgPath = path.join(outputDir, item.svg);
    const svgContent = fs.readFileSync(svgPath, 'utf8');
    const html = '<!DOCTYPE html><html><head><style>* { margin: 0; padding: 0; } body { background: #ffffff; display: flex; justify-content: center; align-items: center; }</style></head><body>' + svgContent + '</body></html>';

    await page.setContent(html, { waitUntil: 'networkidle0' });
    const pngPath = path.join(outputDir, item.png);
    await page.screenshot({ path: pngPath, fullPage: true, type: 'png' });
    console.log('Rendered ' + item.png + ' at 2x resolution');
    await page.close();
  }

  // Update composite college report sheet
  const compositeHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>ShopKart - Data Flow Diagrams</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body {
      font-family: "Times New Roman", Times, Georgia, serif;
      background: #ffffff;
      color: #111111;
      padding: 30px;
      line-height: 1.6;
      max-width: 900px;
      margin: 0 auto;
    }
    .figure-container {
      text-align: center;
      margin: 25px 0 15px 0;
    }
    .figure-container img {
      max-width: 100%;
      height: auto;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
    }
    .figure-caption {
      font-size: 15px;
      font-weight: bold;
      text-align: center;
      margin-top: 10px;
      margin-bottom: 12px;
      color: #000000;
    }
    .body-paragraph {
      font-size: 14px;
      text-align: justify;
      margin-bottom: 25px;
      color: #222222;
      line-height: 1.65;
    }
    .page-break {
      page-break-before: always;
      margin-top: 40px;
      border-top: 2px dashed #cbd5e1;
      padding-top: 30px;
    }
    h1 {
      text-align: center;
      font-size: 22px;
      font-weight: bold;
      margin-bottom: 25px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
  </style>
</head>
<body>
  <h1>Chapter 4: System Design &amp; Architecture</h1>

  <div class="figure-container">
    <img src="figure_4_2_dfd_level_0_context.png" alt="Figure 4.2 Level 0 DFD (Context Level)" />
    <div class="figure-caption">Figure 4.2 – Level 0 Data Flow Diagram (Context Level)</div>
  </div>

  <p class="body-paragraph">
    Figure 4.2 displays the Context-Level (Level 0) Data Flow Diagram for the ShopKart e-commerce platform. External entities <b>Customer</b> and <b>Administrator</b> interact directly with the central ShopKart E-Commerce System (Process 0.0), alongside the verified external <b>WhatsApp Web Service</b> integration. Customers submit registration and login credentials, browse products, manage carts and wishlists, and execute simulated checkout payments while receiving authentication tokens, real-time product catalogs, order confirmations, and PDF tax invoices. Administrators manage product inventory, issue discount coupons, update shipment progress, and resolve customer support tickets. The WhatsApp Web Service acts as an external dispatch gateway, receiving outbound authentication OTPs, order confirmation documents, and delivery alerts.
  </p>

  <div class="figure-container">
    <img src="figure_4_3_dfd_level_1_decomposition.png" alt="Figure 4.3 Level 1 DFD (Functional Decomposition)" />
    <div class="figure-caption">Figure 4.3 – Level 1 Data Flow Diagram (Functional Decomposition)</div>
  </div>

  <p class="body-paragraph">
    Figure 4.3 illustrates the Level 1 functional decomposition of the ShopKart system into seven primary processes, mapping each operation to its corresponding persistent data stores in MongoDB and client local storage. Process 1.0 validates user credentials against the <i>users</i> collection (D1) and issues signed JWT tokens. Process 2.0 manages the product catalog and stock levels in <i>products</i> (D2). Process 3.0 handles client-side cart persistence via <i>localStorage</i> (D3) and wishlist synchronization. Process 4.0 performs coupon validation against <i>coupons</i> (D4) and customer address selection from <i>addresses</i> (D5) before authorizing simulated payments. Process 5.0 writes confirmed orders to <i>orders</i> (D6), restocks/decrements inventory in D2, and writes tax invoices to the disk store <i>invoices/</i> (D7). Process 6.0 handles customer inquiries through <i>supporttickets</i> (D8), while Process 7.0 records alerts in <i>notifications</i> (D9) and dispatches automated WhatsApp messages tracked in <i>whatsappdeliveries</i> (D10).
  </p>

  <div class="page-break"></div>

  <div class="figure-container">
    <img src="figure_4_4_dfd_level_2_order_processing.png" alt="Figure 4.4 Level 2 DFD (Order Processing Subsystem)" />
    <div class="figure-caption">Figure 4.4 – Level 2 Data Flow Diagram (Order Fulfillment &amp; Invoicing Subsystem)</div>
  </div>

  <p class="body-paragraph">
    Figure 4.4 depicts the detailed functional breakdown of the Checkout, Payment, and Fulfillment subsystem (Processes 4.0 and 5.0). Subprocess 4.1 validates active cart items against promotional discounts in <i>coupons</i> (D4). Subprocess 4.2 retrieves delivery details from <i>addresses</i> (D5) and computes dynamic shipping fees. Subprocess 4.3 performs realistic payment authorization simulation across UPI, Credit/Debit card, and Cash on Delivery methods. Upon approval, Subprocess 5.1 writes the order to MongoDB (D6) and decrements variant stock in <i>products</i> (D2). Subprocess 5.2 streams the compiled invoice to PDFKit to generate official PDF documents in <i>invoices/</i> (D7), while Subprocess 5.3 queues in-app alerts (D9) and triggers WhatsApp Web document delivery with delivery receipts logged to <i>whatsappdeliveries</i> (D10).
  </p>
</body>
</html>`;

  fs.writeFileSync(path.join(outputDir, 'shopkart_dfd_college_report_sheet.html'), compositeHtml, 'utf8');

  const reportPage = await browser.newPage();
  await reportPage.setViewport({ width: 1000, height: 2600, deviceScaleFactor: 2 });
  await reportPage.goto('file://' + path.join(outputDir, 'shopkart_dfd_college_report_sheet.html').replace(/\\\\/g, '/'), { waitUntil: 'networkidle0' });
  await reportPage.screenshot({ path: path.join(outputDir, 'shopkart_dfd_college_report_sheet.png'), fullPage: true, type: 'png' });
  console.log('Rendered updated shopkart_dfd_college_report_sheet.png at 2x resolution');
  await reportPage.close();

  await browser.close();
  console.log('All renderings updated successfully!');
}

renderAll().catch(err => {
  console.error('Rendering error:', err);
  process.exit(1);
});
