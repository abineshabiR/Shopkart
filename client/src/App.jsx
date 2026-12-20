import {
    BrowserRouter,
    Routes,
    Route,
    Navigate,
} from "react-router-dom";


// ============================================================
// ADMIN COMPONENTS
// ============================================================

import AdminLayout from "./components/admin/AdminLayout";

import AdminLogin from "./pages/admin/AdminLogin";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminProducts from "./pages/admin/AdminProducts";
import AdminCategories from "./pages/admin/AdminCategories";
import AdminInventory from "./pages/admin/AdminInventory";
import AdminOrders from "./pages/admin/AdminOrders";
import AdminOrderDetails from "./pages/admin/AdminOrderDetails";
import AdminShipments from "./pages/admin/AdminShipments";
import AdminCustomers from "./pages/admin/AdminCustomers";
import AdminSupport from "./pages/admin/AdminSupport";
import AdminPayments from "./pages/admin/AdminPayments";
import AdminNotifications from "./pages/admin/AdminNotifications";
import AdminReviews from "./pages/admin/AdminReviews";
import AdminCoupons from "./pages/admin/AdminCoupons";
import AdminReports from "./pages/admin/AdminReports";
import AdminSettings from "./pages/admin/AdminSettings";


// ============================================================
// CUSTOMER COMPONENTS
// ============================================================

import Home from "./pages/customer/Home";
import Login from "./pages/customer/Login";
import Register from "./pages/customer/Register";
import ForgotPassword from "./pages/customer/ForgotPassword";
import ForgotPasswordOtp from "./pages/customer/ForgotPasswordOtp";
import RegisterOtp from "./pages/customer/RegisterOtp";
import ResetPassword from "./pages/customer/ResetPassword";

import Search from "./pages/customer/Search";
import FilterProducts from "./pages/customer/FilterProducts";

import ProductDetails from "./pages/customer/ProductDetails";
import Wishlist from "./pages/customer/Wishlist";
import Cart from "./pages/customer/Cart";
import Account from "./pages/customer/Account";
import Checkout from "./pages/customer/Checkout";
import Payment from "./pages/customer/Payment";
import PaymentSuccess from "./pages/customer/PaymentSuccess";
import PaymentFailure from "./pages/customer/PaymentFailure";
import Orders from "./pages/customer/Orders";
import OrderSuccess from "./pages/customer/OrderSuccess";
import OrderTracking from "./pages/customer/OrderTracking";
import VerificationResult from "./pages/customer/VerificationResult";
import Notifications from "./pages/customer/Notifications";
import SupportPage from "./pages/customer/SupportPage";
import CustomerServiceWidget from "./components/customer/CustomerServiceWidget";
import ToastContainer from "./components/common/Toast";
import "./utils/theme";


// ============================================================
// ADMIN AUTH
// ============================================================

function AdminRoute({ children }) {

    const isAdminLoggedIn =
        localStorage.getItem("adminLoggedIn") === "true";
    const adminAccess =
        localStorage.getItem("adminAccess") === "admin";
    const adminToken =
        localStorage.getItem("shopkartAdminToken") || "";

    let role = "";
    try {
        const userObj = JSON.parse(localStorage.getItem("adminUser") || "{}");
        role = userObj?.role || "";
    } catch {
        // invalid JSON in adminUser
    }

    if (!isAdminLoggedIn || !adminAccess || !adminToken || role !== "admin") {

        return (
            <Navigate
                to="/admin/login"
                replace
            />
        );
    }

    return children;
}


// ============================================================
// APP
// ============================================================

function App() {

    return (

        <BrowserRouter>

            <Routes>

                {/* =================================================
                    CUSTOMER
                ================================================= */}

                <Route
                    path="/"
                    element={
                        <Navigate
                            to="/home"
                            replace
                        />
                    }
                />

                <Route
                    path="/home"
                    element={<Home />}
                />

                <Route
                    path="/login"
                    element={<Login />}
                />

                <Route
                    path="/register"
                    element={<Register />}
                />

                <Route
                    path="/register-otp"
                    element={<RegisterOtp />}
                />

                <Route
                    path="/forgot-password"
                    element={<ForgotPassword />}
                />

                <Route
                    path="/forgot-password-otp"
                    element={<ForgotPasswordOtp />}
                />

                <Route
                    path="/reset-password"
                    element={<ResetPassword />}
                />

                {/* =================================================
                    SEARCH
                ================================================= */}

                <Route
                    path="/search"
                    element={<Search />}
                />

                {/* IMPORTANT:
                    Filter page route.
                    Without this route React Router sends
                    /search/filters to the wildcard /home route.
                */}

                <Route
                    path="/search/filters"
                    element={<FilterProducts />}
                />

                <Route
                    path="/product/:id"
                    element={<ProductDetails />}
                />

                <Route
                    path="/wishlist"
                    element={<Wishlist />}
                />

                <Route
                    path="/cart"
                    element={<Cart />}
                />

                <Route
                    path="/account"
                    element={<Account />}
                />

                <Route
                    path="/notifications"
                    element={<Notifications />}
                />

                <Route
                    path="/checkout"
                    element={<Checkout />}
                />

                <Route
                    path="/payment"
                    element={<Payment />}
                />

                <Route
                    path="/payment-success"
                    element={<PaymentSuccess />}
                />

                <Route
                    path="/payment-failure"
                    element={<PaymentFailure />}
                />

                <Route
                    path="/orders"
                    element={<Orders />}
                />

                <Route
                    path="/orders/:orderId"
                    element={<OrderTracking />}
                />

                <Route
                    path="/order-success/:orderId"
                    element={<OrderSuccess />}
                />

                <Route
                    path="/track-order/:orderId"
                    element={<OrderTracking />}
                />

                <Route
                    path="/order-tracking/:orderId"
                    element={<OrderTracking />}
                />

                <Route
                    path="/verification-result"
                    element={<VerificationResult />}
                />

                <Route
                    path="/support"
                    element={<SupportPage />}
                />


                {/* =================================================
                    ADMIN LOGIN
                ================================================= */}

                <Route
                    path="/admin/login"
                    element={<AdminLogin />}
                />


                {/* =================================================
                    ADMIN
                ================================================= */}

                <Route
                    path="/admin"
                    element={
                        <AdminRoute>
                            <AdminLayout />
                        </AdminRoute>
                    }
                >

                    {/* DASHBOARD */}

                    <Route
                        index
                        element={<AdminDashboard />}
                    />


                    {/* PRODUCTS */}

                    <Route
                        path="products"
                        element={<AdminProducts />}
                    />


                    {/* CATEGORIES */}

                    <Route
                        path="categories"
                        element={<AdminCategories />}
                    />


                    {/* INVENTORY */}

                    <Route
                        path="inventory"
                        element={<AdminInventory />}
                    />


                    {/* ORDERS */}

                    <Route
                        path="orders"
                        element={<AdminOrders />}
                    />

                    <Route
                        path="orders/:orderId"
                        element={<AdminOrderDetails />}
                    />


                    {/* SHIPMENTS */}

                    <Route
                        path="shipments"
                        element={<AdminShipments />}
                    />

                    <Route
                        path="shipments/:orderId"
                        element={<AdminOrderDetails />}
                    />


                    {/* CUSTOMERS */}

                    <Route
                        path="customers"
                        element={<AdminCustomers />}
                    />


                    {/* CUSTOMER SUPPORT */}

                    <Route
                        path="support"
                        element={<AdminSupport />}
                    />

                    <Route
                        path="customer-support"
                        element={<AdminSupport />}
                    />


                    {/* PAYMENTS */}

                    <Route
                        path="payments"
                        element={<AdminPayments />}
                    />


                    {/* NOTIFICATIONS */}

                    <Route
                        path="notifications"
                        element={<AdminNotifications />}
                    />


                    {/* REVIEWS */}

                    <Route
                        path="reviews"
                        element={<AdminReviews />}
                    />


                    {/* COUPONS */}

                    <Route
                        path="coupons"
                        element={<AdminCoupons />}
                    />


                    {/* REPORTS */}

                    <Route
                        path="reports"
                        element={<AdminReports />}
                    />


                    {/* SETTINGS */}

                    <Route
                        path="settings"
                        element={<AdminSettings />}
                    />

                </Route>


                {/* =================================================
                    UNKNOWN PAGE
                ================================================= */}

                <Route
                    path="*"
                    element={
                        <Navigate
                            to="/home"
                            replace
                        />
                    }
                />

            </Routes>

            <CustomerServiceWidget />
            <ToastContainer />

        </BrowserRouter>
    );
}


export default App;