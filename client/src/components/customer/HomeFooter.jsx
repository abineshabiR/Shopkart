import { Link } from "react-router-dom";
import { Headphones, ArrowRight, ShieldCheck, Lock } from "lucide-react";
import "../../pages/customer/HomeFooter.css";

/**
 * Standard ShopKart Footer Component
 * Uses the approved .home-footer-wrapper layout across the application.
 */
export default function HomeFooter() {
    return (
        <footer className="home-footer-wrapper" role="contentinfo" aria-label="Site Footer">
            <div className="home-footer-inner">
                <div className="home-footer-grid">
                    {/* 1. Identity & Brand Column */}
                    <div className="home-footer-col home-footer-col--brand">
                        <Link to="/home" className="home-footer-brand" aria-label="ShopKart Homepage">
                            <span className="brand-shop">Shop</span>
                            <span className="brand-kart">Kart</span>
                            <span className="brand-dot">.</span>
                        </Link>

                        <p className="home-footer-description">
                            Your trusted online destination for authentic electronics, top-tier computing,
                            wearable tech, and lifestyle essentials. Fast delivery and secure payments across India.
                        </p>

                        <div className="home-footer-support-box">
                            <div className="home-footer-support-header">
                                <Headphones size={15} className="support-icon" aria-hidden="true" />
                                <span>Need Assistance?</span>
                            </div>
                            <p>Our customer support team and 24/7 AI assistant are ready to assist you.</p>
                            <Link to="/support" className="home-footer-support-link">
                                <span>Visit Help Center &amp; Live Chat</span>
                                <ArrowRight size={13} aria-hidden="true" />
                            </Link>
                        </div>
                    </div>

                    {/* 2. Shop & Discover Column */}
                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Shop &amp; Discover</h3>
                        <ul className="home-footer-links">
                            <li>
                                <Link to="/search" className="home-footer-link">
                                    All Products
                                </Link>
                            </li>
                            <li>
                                <Link to="/search?category=Smartphones" className="home-footer-link">
                                    Smartphones &amp; 5G
                                </Link>
                            </li>
                            <li>
                                <Link to="/search?category=Laptops" className="home-footer-link">
                                    Laptops &amp; PCs
                                </Link>
                            </li>
                            <li>
                                <Link to="/search?category=Audio" className="home-footer-link">
                                    Audio &amp; Headphones
                                </Link>
                            </li>
                            <li>
                                <Link to="/search?category=Smart%20Watches" className="home-footer-link">
                                    Smart Watches
                                </Link>
                            </li>
                            <li>
                                <Link to="/search?category=Fashion" className="home-footer-link">
                                    Fashion &amp; Apparel
                                </Link>
                            </li>
                            <li>
                                <Link to="/search/filters" className="home-footer-link">
                                    Advanced Search Filter
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* 3. Customer Care Column */}
                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Customer Care</h3>
                        <ul className="home-footer-links">
                            <li>
                                <Link to="/support" className="home-footer-link">
                                    Help Center &amp; FAQs
                                </Link>
                            </li>
                            <li>
                                <Link to="/orders" className="home-footer-link">
                                    Track Active Orders
                                </Link>
                            </li>
                            <li>
                                <Link to="/orders" className="home-footer-link">
                                    Order History &amp; Invoices
                                </Link>
                            </li>
                            <li>
                                <Link to="/support" className="home-footer-link">
                                    Returns &amp; Refund Policy
                                </Link>
                            </li>
                            <li>
                                <Link to="/support" className="home-footer-link">
                                    Shipping &amp; Delivery Rates
                                </Link>
                            </li>
                            <li>
                                <Link to="/support" className="home-footer-link">
                                    Payment Security &amp; FAQ
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* 4. Account & Shortcuts Column */}
                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Account &amp; Services</h3>
                        <ul className="home-footer-links">
                            <li>
                                <Link to="/account" className="home-footer-link">
                                    My Profile &amp; Addresses
                                </Link>
                            </li>
                            <li>
                                <Link to="/wishlist" className="home-footer-link">
                                    Saved Wishlist
                                </Link>
                            </li>
                            <li>
                                <Link to="/cart" className="home-footer-link">
                                    Shopping Cart
                                </Link>
                            </li>
                            <li>
                                <Link to="/notifications" className="home-footer-link">
                                    Notifications &amp; Alerts
                                </Link>
                            </li>
                            <li>
                                <Link to="/login" className="home-footer-link">
                                    Sign In / Register
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>

                <hr className="home-footer-divider" />

                {/* Bottom Information Row */}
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
                        <span className="home-footer-payment-label">Supported Payments:</span>
                        <div className="home-footer-payment-chips">
                            <span className="home-footer-payment-chip">UPI</span>
                            <span className="home-footer-payment-chip">Visa</span>
                            <span className="home-footer-payment-chip">Mastercard</span>
                            <span className="home-footer-payment-chip">RuPay</span>
                            <span className="home-footer-payment-chip">Cash on Delivery</span>
                        </div>
                    </div>
                </div>
            </div>
        </footer>
    );
}
