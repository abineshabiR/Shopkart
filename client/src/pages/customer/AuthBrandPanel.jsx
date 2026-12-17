import { ShieldCheck, Sparkles, Truck, Lock } from "lucide-react";
import authShowcaseImg from "../../assets/auth_showcase.jpg";

/**
 * AuthBrandPanel - Distinctive editorial retail panel for ShopKart Signature Access.
 * Composed with art-directed product imagery, authoritative typography, and restrained trust hallmarks.
 */
export default function AuthBrandPanel({
    headline = "Engineered for everyday excellence.",
    subheading = "Access India's curated marketplace for authentic electronics, verified WhatsApp tracking, and expedited fulfillment.",
    badge = "SIGNATURE ACCESS • EDITION 2026",
    showcaseTag = "CURATED AUDIO • FLAGSHIP SERIES",
}) {
    return (
        <aside className="auth-editorial-panel" aria-label="ShopKart Brand Showcase">
            {/* Ambient Background Grid & Vignette */}
            <div className="auth-editorial-atmosphere" aria-hidden="true" />

            {/* Top Identity Stamp */}
            <div className="auth-editorial-top">
                <span className="auth-editorial-edition-badge">
                    <Sparkles size={13} aria-hidden="true" />
                    <span>{badge}</span>
                </span>
                <span className="auth-editorial-curation-mark">ShopKart Curated</span>
            </div>

            {/* Editorial Showcase Imagery Frame */}
            <div className="auth-editorial-showcase-frame">
                <div className="auth-editorial-image-wrapper">
                    <img
                        src={authShowcaseImg}
                        alt="ShopKart Precision Flagship Audio Device"
                        className="auth-editorial-image"
                        loading="eager"
                    />
                    <div className="auth-editorial-image-overlay" />
                    <div className="auth-editorial-image-tag">
                        <span>{showcaseTag}</span>
                    </div>
                </div>
            </div>

            {/* Editorial Copy */}
            <div className="auth-editorial-copy">
                <h2 className="auth-editorial-headline">{headline}</h2>
                <p className="auth-editorial-subheading">{subheading}</p>
            </div>

            {/* Restrained Trust Hallmarks */}
            <div className="auth-editorial-hallmarks">
                <div className="auth-editorial-hallmark-item">
                    <ShieldCheck size={16} className="hallmark-icon" aria-hidden="true" />
                    <div className="hallmark-text">
                        <span className="hallmark-title">100% Genuine</span>
                        <span className="hallmark-desc">Direct OEM Warranty</span>
                    </div>
                </div>
                <div className="auth-editorial-hallmark-divider" aria-hidden="true" />
                <div className="auth-editorial-hallmark-item">
                    <Truck size={16} className="hallmark-icon" aria-hidden="true" />
                    <div className="hallmark-text">
                        <span className="hallmark-title">Instant Alerts</span>
                        <span className="hallmark-desc">WhatsApp Dispatch Track</span>
                    </div>
                </div>
                <div className="auth-editorial-hallmark-divider" aria-hidden="true" />
                <div className="auth-editorial-hallmark-item">
                    <Lock size={16} className="hallmark-icon" aria-hidden="true" />
                    <div className="hallmark-text">
                        <span className="hallmark-title">Encrypted Session</span>
                        <span className="hallmark-desc">256-Bit SSL Safeguard</span>
                    </div>
                </div>
            </div>
        </aside>
    );
}

