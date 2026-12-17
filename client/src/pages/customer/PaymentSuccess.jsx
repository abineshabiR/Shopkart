import { useState, useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2, Package, Truck, ArrowRight, ShoppingBag, FlaskConical, ShieldCheck, Lock, FileDown } from "lucide-react";
import CustomerHeader from "./CustomerHeader";
import { downloadOrderInvoice } from "../../utils/invoiceDownloader";
import "./PaymentSuccess.css";
import "./HomeFooter.css";

export default function PaymentSuccess() {
    const location = useLocation();
    const state = location.state || {};

    const [downloadingInvoice, setDownloadingInvoice] = useState(false);

    const orderId = state.orderId || (state.order?.orderId) || "SK_RECENT";
    const amount = Number(state.amount || (state.order?.totalAmount) || 0);
    const paymentMethod = state.paymentMethod || "Online Payment";
    const transactionId = useMemo(
        () => state.transactionId || `TXN_SIM_${String(state.order?._id || "98765432").slice(-8)}`,
        [state.transactionId, state.order?._id]
    );
    const isSimulated = state.simulated !== false;
    const formattedDate = useMemo(() => new Date().toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
    }), []);

    const handleDownloadInvoice = async () => {
        if (!orderId) return;
        setDownloadingInvoice(true);
        const result = await downloadOrderInvoice({ orderId });
        if (!result.success) {
            alert(result.message || "Unable to download invoice right now. You can download it anytime from Order Tracking or Order History.");
        }
        setDownloadingInvoice(false);
    };

    return (
        <div className="payment-result-page">
            <CustomerHeader active="orders" />

            <main className="payment-result-container">
                <div className="payment-success-card">
                    {/* Animated Success Badge */}
                    <div className="success-icon-badge">
                        <CheckCircle2 size={42} />
                    </div>

                    <h1>Payment Successful</h1>
                    <p className="subtitle">
                        Your payment has been successfully authorized and your order is confirmed.
                    </p>

                    {/* Simulation Badge */}
                    {isSimulated && (
                        <div className="payment-simulation-banner">
                            <FlaskConical size={15} />
                            <span>Simulated Payment Demo — No real bank account was charged.</span>
                        </div>
                    )}

                    {/* Transaction Details Box */}
                    <div className="payment-receipt-grid">
                        <div className="receipt-row">
                            <span className="receipt-label">Order Number</span>
                            <span className="receipt-value">#{orderId}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Transaction Reference</span>
                            <span className="receipt-value" style={{ fontFamily: "monospace" }}>{transactionId}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Amount Paid</span>
                            <span className="receipt-value amount">₹{amount.toLocaleString("en-IN")}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Payment Method</span>
                            <span className="receipt-value">{paymentMethod}</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Payment Status</span>
                            <span className="receipt-status-pill">Paid</span>
                        </div>

                        <div className="receipt-row">
                            <span className="receipt-label">Date & Time</span>
                            <span className="receipt-value" style={{ fontSize: "12.5px" }}>{formattedDate}</span>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="payment-success-actions">
                        <Link
                            to={`/order-success/${orderId}`}
                            className="payment-action-primary"
                        >
                            <Package size={18} />
                            <span>View Full Order Confirmation</span>
                            <ArrowRight size={16} />
                        </Link>

                        <div className="payment-action-secondary-row">
                            <button
                                type="button"
                                onClick={handleDownloadInvoice}
                                disabled={downloadingInvoice}
                                className="payment-action-secondary"
                                style={{ cursor: "pointer", border: "1.5px solid var(--border-color, #cbd5e1)" }}
                            >
                                <FileDown size={16} />
                                <span>{downloadingInvoice ? "Downloading..." : "Tax Invoice (PDF)"}</span>
                            </button>

                            <Link
                                to={`/track-order/${orderId}`}
                                className="payment-action-secondary"
                            >
                                <Truck size={16} />
                                <span>Track Order</span>
                            </Link>
                        </div>

                        <Link
                            to="/home"
                            className="payment-action-secondary"
                            style={{ marginTop: "4px" }}
                        >
                            <ShoppingBag size={16} />
                            <span>Continue Shopping</span>
                        </Link>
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
