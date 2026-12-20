import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, RotateCcw, ArrowLeft, ShoppingCart, FlaskConical, ShieldCheck, Lock } from "lucide-react";
import CustomerHeader from "./CustomerHeader";
import "./PaymentSuccess.css";
import "./PaymentFailure.css";
import "./HomeFooter.css";

export default function PaymentFailure() {
    const location = useLocation();
    const navigate = useNavigate();
    const state = location.state || {};

    const orderId = state.orderId || state.orderData?.orderId || "SK_REF";
    const attemptedAmount = Number(state.attemptedAmount || state.orderData?.totalAmount || 0);
    const paymentMethod = state.paymentMethod || "Online Payment";
    const outcomeStatus = state.status || "Failed";
    const isCancelled = outcomeStatus === "Cancelled";
    const errorReason = state.errorReason || (isCancelled ? "You cancelled the payment before authorization." : "The transaction was declined by the gateway or bank server.");
    const transactionId = state.transactionId || "";
    const paymentId = state.paymentId || "";
    const isSimulated = state.simulated !== false;
    const formattedDate = new Date().toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    });

    const handleRetryPayment = () => {
        // Guard against retrying an order that is already paid (account-scoped)
        try {
            const savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
            const currentEmail = String(savedUser?.email || "").trim().toLowerCase();
            const localOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const existingPaid = localOrders.find((o) => {
                if ((o.orderId !== orderId && o.id !== orderId) || o.paymentStatus !== "Paid") return false;
                const ordEmail = String(o?.customer?.email || o?.customerEmail || o?.email || "").trim().toLowerCase();
                return currentEmail ? ordEmail === currentEmail : !ordEmail;
            });
            if (existingPaid) {
                navigate(`/order-success/${orderId}`, { replace: true });
                return;
            }
        } catch (err) {
            console.warn("Local order check error:", err);
        }

        // Return to payment form with preserved checkout information
        navigate("/payment", {
            state: {
                orderData: state.orderData,
                preferredMethod: paymentMethod.toLowerCase().includes("upi") ? "upi" : "card",
            },
        });
    };

    return (
        <div className="payment-result-page">
            <CustomerHeader active="checkout" />

            <main className="payment-result-container">
                <div className="payment-failure-card">
                    {/* Failure Icon Badge */}
                    <div className="failure-icon-badge">
                        <AlertCircle size={42} />
                    </div>

                    <h1>{isCancelled ? "Payment Cancelled" : "Payment Failed"}</h1>
                    <p className="subtitle">
                        {isCancelled
                            ? "Your payment was cancelled safely. No funds were charged."
                            : "We could not process your transaction. No funds were debited from your account."}
                    </p>

                    {/* Failure Reason */}
                    <div className="payment-failure-reason-box">
                        <AlertCircle size={20} style={{ flexShrink: 0 }} />
                        <span><strong>Reason:</strong> {errorReason}</span>
                    </div>

                    {/* Simulation Banner */}
                    {isSimulated && (
                        <div className="payment-simulation-banner">
                            <FlaskConical size={15} />
                            <span>Simulated Failure Test — Your cart and shipping details are safe.</span>
                        </div>
                    )}

                    {/* Attempt Details */}
                    <div className="payment-receipt-grid">
                        <div className="receipt-row">
                            <span className="receipt-label">Order Reference</span>
                            <span className="receipt-value">#{orderId}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Attempted Amount</span>
                            <span className="receipt-value amount" style={{ color: "#dc2626" }}>
                                ₹{attemptedAmount.toLocaleString("en-IN")}
                            </span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Attempted Method</span>
                            <span className="receipt-value">{paymentMethod}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Payment Status</span>
                            <span className="receipt-status-pill failed">{outcomeStatus}</span>
                        </div>
                        {(paymentId || transactionId) && (
                            <div className="receipt-row">
                                <span className="receipt-label">Reference ID</span>
                                <span className="receipt-value" style={{ fontFamily: "monospace" }}>
                                    {transactionId || paymentId}
                                </span>
                            </div>
                        )}

                        <div className="receipt-row">
                            <span className="receipt-label">Date & Time</span>
                            <span className="receipt-value" style={{ fontSize: "12.5px" }}>{formattedDate}</span>
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="payment-success-actions">
                        <button
                            type="button"
                            className="payment-action-retry"
                            onClick={handleRetryPayment}
                        >
                            <RotateCcw size={18} />
                            <span>Retry Payment (Choose UPI or Card)</span>
                        </button>

                        <div className="payment-action-secondary-row">
                            <Link
                                to="/checkout"
                                className="payment-action-secondary"
                            >
                                <ArrowLeft size={16} />
                                <span>Return to Checkout</span>
                            </Link>

                            <Link
                                to="/cart"
                                className="payment-action-secondary"
                            >
                                <ShoppingCart size={16} />
                                <span>Back to Cart</span>
                            </Link>
                        </div>
                    </div>

                    {/* Customer Support link */}
                    <div className="payment-support-link-row">
                        Need assistance? <Link to="/support">Contact Customer Support</Link> or start a live chat.
                    </div>
                </div>
            </main>

            <footer className="home-footer">
                <div className="home-footer-inner">
                    <div className="home-footer-grid">
                        <div className="home-footer-col">
                            <h2 className="home-footer-brand">ShopKart</h2>
                            <p className="home-footer-tagline">
                                India&apos;s trusted e-commerce destination for genuine electronics,
                                lifestyle essentials, and premium accessories.
                            </p>
                            <div className="home-footer-contact">
                                <p><strong>Email:</strong> support@shopkart.in</p>
                                <p><strong>Helpline:</strong> 1800-202-9898 (Toll Free)</p>
                                <p><strong>Hours:</strong> Mon - Sat: 9:00 AM - 9:00 PM IST</p>
                            </div>
                        </div>

                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Shop by Category</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/search?category=Smartphones" className="home-footer-link">Smartphones &amp; 5G</Link></li>
                                <li><Link to="/search?category=Laptops" className="home-footer-link">Laptops &amp; Computers</Link></li>
                                <li><Link to="/search?category=Audio" className="home-footer-link">Audio &amp; Headphones</Link></li>
                                <li><Link to="/search?category=Smart Watches" className="home-footer-link">Smart Watches</Link></li>
                                <li><Link to="/search?category=Accessories" className="home-footer-link">Accessories &amp; Bags</Link></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Customer Care</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/orders" className="home-footer-link">Order History &amp; Invoices</Link></li>
                                <li><Link to="/support" className="home-footer-link">Returns &amp; Refund Policy</Link></li>
                                <li><Link to="/support" className="home-footer-link">Shipping &amp; Delivery Rates</Link></li>
                                <li><Link to="/support" className="home-footer-link">Payment Security &amp; FAQ</Link></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Account &amp; Services</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/account" className="home-footer-link">My Profile &amp; Addresses</Link></li>
                                <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
                                <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                                <li><Link to="/notifications" className="home-footer-link">Notifications &amp; Alerts</Link></li>
                                <li><Link to="/login" className="home-footer-link">Sign In / Register</Link></li>
                            </ul>
                        </div>
                    </div>

                    <hr className="home-footer-divider" />

                    <div className="home-footer-bottom">
                        <div className="home-footer-bottom-left">
                            <p className="home-footer-copyright">
                                &copy; 2026 ShopKart. All rights reserved.
                            </p>
                            <div className="home-footer-security-badges">
                                <span className="home-footer-badge">
                                    <ShieldCheck size={13} aria-hidden="true" />
                                    <span>100% Genuine Products</span>
                                </span>
                                <span className="home-footer-badge">
                                    <Lock size={13} aria-hidden="true" />
                                    <span>256-Bit SSL Encrypted</span>
                                </span>
                            </div>
                        </div>

                        <div className="home-footer-bottom-right">
                            <p className="home-footer-tagline">
                                Designed for modern Indian shoppers
                            </p>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
