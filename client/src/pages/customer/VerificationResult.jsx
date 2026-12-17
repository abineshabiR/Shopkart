import { Link, useLocation } from "react-router-dom";

function VerificationResult() {
  const location = useLocation();

  const {
    success = false,
    email = "",
  } = location.state || {};


  return (
    <div className="auth-page">

      <div className="auth-card verification-card">


        {/* ================= SUCCESS ================= */}

        {success ? (

          <>
            <div className="verification-icon success">
              ✓
            </div>

            <h1>
              Answer Verified
            </h1>

            <p>
              Your security answer was correct.
            </p>

            <p className="verification-description">
              Your password reset request has been
              sent to the admin for approval.
            </p>

            <div className="verification-status">
              <strong>Status:</strong>{" "}
              Pending Admin Approval
            </div>

            <Link
              to="/login"
              className="verification-button"
            >
              Back to Login
            </Link>
          </>

        ) : (

          /* ================= ERROR ================= */

          <>
            <div className="verification-icon error">
              ✕
            </div>

            <h1>
              Incorrect Answer
            </h1>

            <p>
              The security answer you entered
              is incorrect.
            </p>

            <p className="verification-description">
              Please check your answer and try again.
            </p>

            <Link
              to="/forgot-password"
              className="verification-button"
              state={{ email }}
            >
              Try Again
            </Link>
          </>

        )}

      </div>

    </div>
  );
}

export default VerificationResult;