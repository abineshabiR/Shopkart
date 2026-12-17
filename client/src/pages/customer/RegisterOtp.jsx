import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import API_BASE_URL from "../../config/api";

function RegisterOtp() {

    const navigate = useNavigate();
    const location = useLocation();


    const [otp, setOtp] =
        useState("");


    const [timer, setTimer] =
        useState(60);


    const [loading, setLoading] =
        useState(false);


    const [resendLoading, setResendLoading] =
        useState(false);


    const [error, setError] =
        useState("");


    const [success, setSuccess] =
        useState("");


    const [name, setName] =
        useState("");


    const [email, setEmail] =
        useState("");


    const [password, setPassword] =
        useState("");

    const [phone, setPhone] =
        useState("");

    const [address, setAddress] =
        useState("");

    const [city, setCity] =
        useState("");

    const [district, setDistrict] =
        useState("");

    const [state, setState] =
        useState("");

    const [pincode, setPincode] =
        useState("");


    // ========================================
    // LOAD REGISTRATION DATA
    // ========================================

    useEffect(() => {

        const savedName =
            localStorage.getItem(
                "shopkartRegisterName"
            );


        const savedEmail =
            localStorage.getItem(
                "shopkartRegisterEmail"
            );


        const savedPassword =
            localStorage.getItem(
                "shopkartRegisterPassword"
            );

        const savedPhone =
            localStorage.getItem(
                "shopkartRegisterPhone"
            );

        const savedAddress =
            localStorage.getItem(
                "shopkartRegisterAddress"
            );

        const savedCity =
            localStorage.getItem(
                "shopkartRegisterCity"
            );

        const savedState =
            localStorage.getItem(
                "shopkartRegisterState"
            );

        const savedDistrict =
            localStorage.getItem(
                "shopkartRegisterDistrict"
            );

        const savedPincode =
            localStorage.getItem(
                "shopkartRegisterPincode"
            );


        if (!savedEmail) {

            navigate(
                "/register",
                {
                    replace: true
                }
            );

            return;
        }


        setName(
            savedName || ""
        );


        setEmail(
            savedEmail || ""
        );


        setPassword(
            savedPassword || ""
        );

        setPhone(savedPhone || "");
        setAddress(savedAddress || "");
        setCity(savedCity || "");
        setDistrict(savedDistrict || "");
        setState(savedState || "");
        setPincode(savedPincode || "");
    }, [navigate]);


    // ========================================
    // COUNTDOWN
    // ========================================

    useEffect(() => {

        if (timer <= 0) {
            return;
        }


        const interval =
            setInterval(() => {

                setTimer(
                    (previous) =>
                        previous - 1
                );

            }, 1000);


        return () => {
            clearInterval(interval);
        };

    }, [timer]);


    // ========================================
    // FORMAT TIMER
    // ========================================

    const formattedTimer =
        `00:${timer
            .toString()
            .padStart(2, "0")}`;


    // ========================================
    // VERIFY OTP
    // ========================================

    const handleVerifyOtp =
        async (e) => {

            e.preventDefault();

            setError("");

            setSuccess("");


            if (
                otp.length !== 6
            ) {

                setError(
                    "Please enter the 6-digit OTP"
                );

                return;
            }


            setLoading(true);


            try {

                const response =
                    await fetch(
                        `${API_BASE_URL}/api/auth/verify-register-otp`,
                        {
                            method:
                                "POST",

                            headers: {
                                "Content-Type":
                                    "application/json"
                            },

                            body:
                                JSON.stringify({

                                    name:
                                        name,

                                    email:
                                        email,

                                    password:
                                        password,

                                    phone:
                                        phone,

                                    address:
                                        address,

                                    city:
                                        city,

                                    district:
                                        district,

                                    state:
                                        state,

                                    pincode:
                                        pincode,

                                    otp:
                                        otp
                                })
                        }
                    );


                const data =
                    await response.json();


                if (!response.ok) {

                    throw new Error(
                        data.message ||
                        "OTP verification failed"
                    );
                }


                setSuccess(
                    "Account created successfully!"
                );

                // Keep a non-sensitive customer summary for the local Admin customer list.
                // The password is never stored here.
                try {
                    const customerList = JSON.parse(
                        localStorage.getItem("shopkartCustomers") || "[]"
                    );
                    const customerEmail = localStorage.getItem("shopkartRegisterEmail") || "";
                    const existingIndex = customerList.findIndex(
                        (customer) =>
                            String(customer.email || "").toLowerCase() ===
                            customerEmail.toLowerCase()
                    );
                    const customer = {
                        id: `local-${Date.now()}`,
                        name: localStorage.getItem("shopkartRegisterName") || "Customer",
                        email: customerEmail,
                        phone: localStorage.getItem("shopkartRegisterPhone") || "",
                        address: localStorage.getItem("shopkartRegisterAddress") || "",
                        city: localStorage.getItem("shopkartRegisterCity") || "",
                        district: localStorage.getItem("shopkartRegisterDistrict") || "",
                        state: localStorage.getItem("shopkartRegisterState") || "",
                        pincode: localStorage.getItem("shopkartRegisterPincode") || "",
                        joinDate: new Date().toISOString(),
                        status: "Active"
                    };
                    if (existingIndex >= 0) {
                        customer.id = customerList[existingIndex].id || customer.id;
                        customerList[existingIndex] = { ...customerList[existingIndex], ...customer };
                    } else {
                        customerList.push(customer);
                    }
                    localStorage.setItem("shopkartCustomers", JSON.stringify(customerList));
                    window.dispatchEvent(new Event("shopkart-customers-updated"));
                } catch (storageError) {
                    console.error("Unable to update local customer list:", storageError);
                }

                // Remove temporary data

                localStorage.removeItem(
                    "shopkartRegisterName"
                );

                localStorage.removeItem(
                    "shopkartRegisterEmail"
                );

                localStorage.removeItem(
                    "shopkartRegisterPassword"
                );

                localStorage.removeItem("shopkartRegisterPhone");
                localStorage.removeItem("shopkartRegisterAddress");
                localStorage.removeItem("shopkartRegisterCity");
                localStorage.removeItem("shopkartRegisterDistrict");
                localStorage.removeItem("shopkartRegisterState");
                localStorage.removeItem("shopkartRegisterPincode");


                // Go to login

                setTimeout(() => {

                    navigate(
                        "/login",
                        {
                            replace: true,
                            state: { from: location.state?.from || "/checkout" },
                        }
                    );

                }, 1200);


            } catch (error) {

                console.error(
                    "OTP verification error:",
                    error
                );


                setError(
                    error.message ||
                    "Unable to verify OTP"
                );

            } finally {

                setLoading(false);
            }
        };


    // ========================================
    // RESEND OTP
    // ========================================

    const handleResend =
        async () => {

            if (timer > 0) {
                return;
            }


            setError("");

            setSuccess("");

            setResendLoading(true);


            try {

                const response =
                    await fetch(
                        `${API_BASE_URL}/api/auth/resend-register-otp`,
                        {
                            method:
                                "POST",

                            headers: {
                                "Content-Type":
                                    "application/json"
                            },

                            body:
                                JSON.stringify({

                                    name:
                                        name,

                                    email:
                                        email,

                                    password:
                                        password,

                                    phone:
                                        phone,

                                    address:
                                        address,

                                    city:
                                        city,

                                    district:
                                        district,

                                    state:
                                        state,

                                    pincode:
                                        pincode
                                })
                        }
                    );


                const data =
                    await response.json();


                if (!response.ok) {

                    throw new Error(
                        data.message ||
                        "Unable to resend OTP"
                    );
                }


                // Reset timer

                setTimer(60);


                setOtp("");


                setSuccess(
                    "New OTP generated successfully."
                );


            } catch (error) {

                console.error(
                    "Resend OTP error:",
                    error
                );


                setError(
                    error.message ||
                    "Unable to resend OTP"
                );

            } finally {

                setResendLoading(false);
            }
        };


    return (
        <div className="auth-page">

            <div className="auth-card otp-card">

                {/* TITLE */}

                <h1>
                    Verify OTP
                </h1>


                <p>
                    Enter the 6-digit OTP sent
                    for your ShopKart account.
                </p>


                {/* EMAIL */}

                <div className="otp-email">
                    {email}
                </div>

                {/* WHATSAPP NOTICE */}
                <div
                    style={{
                        margin: "12px 0 16px",
                        padding: "10px 14px",
                        background: "#e8f8ee",
                        border: "1px solid #b7ebd0",
                        borderRadius: "10px",
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        color: "#0f5132",
                        fontSize: "13px",
                        textAlign: "left",
                    }}
                >
                    <span style={{ fontSize: "20px", flexShrink: 0 }}>📱</span>
                    <div>
                        <strong style={{ display: "block", color: "#198754", fontSize: "13px" }}>
                            OTP Sent via WhatsApp
                        </strong>
                        <span style={{ color: "#3d5a49" }}>
                            Code sent to WhatsApp number:{" "}
                            <strong>{phone ? `+91 ${phone}` : "your registered phone"}</strong>
                        </span>
                    </div>
                </div>





                {/* ERROR */}

                {error && (

                    <div className="auth-error">
                        {error}
                    </div>

                )}


                {/* SUCCESS */}

                {success && (

                    <div className="auth-success">
                        {success}
                    </div>

                )}


                {/* FORM */}

                <form
                    onSubmit={
                        handleVerifyOtp
                    }
                >

                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={otp}
                        onChange={(e) => {

                            const value =
                                e.target.value
                                    .replace(
                                        /\D/g,
                                        ""
                                    )
                                    .slice(
                                        0,
                                        6
                                    );

                            setOtp(value);

                        }}
                        autoComplete="one-time-code"
                        required
                    />


                    {/* TIMER */}

                    <div className="otp-timer">

                        {timer > 0 ? (

                            <>
                                OTP expires in{" "}

                                <strong>
                                    {formattedTimer}
                                </strong>
                            </>

                        ) : (

                            <span>
                                OTP expired
                            </span>

                        )}

                    </div>


                    {/* VERIFY */}

                    <button
                        type="submit"
                        disabled={
                            loading ||
                            otp.length !== 6
                        }
                    >

                        {loading
                            ? "Verifying..."
                            : "Verify OTP"}

                    </button>


                </form>


                {/* RESEND */}

                <div className="resend-section">

                    {timer > 0 ? (

                        <p>
                            Resend OTP available
                            in{" "}

                            <strong>
                                {timer}s
                            </strong>
                        </p>

                    ) : (

                        <button
                            type="button"
                            className="resend-button"
                            onClick={
                                handleResend
                            }
                            disabled={
                                resendLoading
                            }
                        >

                            {resendLoading
                                ? "Generating OTP..."
                                : "Resend OTP"}

                        </button>

                    )}

                </div>


                {/* BACK */}

                <p className="auth-link">

                    Wrong email?{" "}

                    <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                            navigate(
                                "/register"
                            )
                        }
                    >
                        Go Back
                    </button>

                </p>

            </div>

        </div>
    );
}


export default RegisterOtp;