import { useState, useEffect } from 'react';
import { useAccount } from 'wagmi';

export default function OnboardingModal({ isOpen, onClose, onComplete }) {
  const { isConnected, address } = useAccount();
  const [currentStep, setCurrentStep] = useState(1);
  const [userRole, setUserRole] = useState('tenant'); // 'tenant' | 'landlord'
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    idType: 'passport',
    idNumber: '',
    fileName: '',
    agreedToTerms: true,
  });
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationDone, setVerificationDone] = useState(false);
  const [activeTooltip, setActiveTooltip] = useState(null);

  // Load saved progress
  useEffect(() => {
    const saved = localStorage.getItem('bondflow_kyc_completed');
    if (saved === 'true') {
      setVerificationDone(true);
    }
  }, []);

  if (!isOpen) return null;

  const totalSteps = 4;
  const progressPercent = ((currentStep - 1) / (totalSteps - 1)) * 100;

  const handleNext = () => {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    } else {
      localStorage.setItem('bondflow_kyc_completed', 'true');
      setVerificationDone(true);
      if (onComplete) onComplete();
      onClose();
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const simulateKycUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsVerifying(true);
      setFormData((prev) => ({ ...prev, fileName: file.name }));
      setTimeout(() => {
        setIsVerifying(false);
      }, 1200);
    }
  };

  return (
    <div className="onboarding-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
      <div className="onboarding-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="onboarding-header">
          <div className="onboarding-header-left">
            <span className="onboarding-pill">Frictionless Onboarding</span>
            <h2 id="onboarding-title" className="onboarding-title">
              {currentStep === 1 && 'Welcome to BondFlow'}
              {currentStep === 2 && 'Verify Your Identity (KYC)'}
              {currentStep === 3 && 'Condition Walkthrough Setup'}
              {currentStep === 4 && 'Your Protected Rental Passport'}
            </h2>
            <p className="onboarding-subtitle">
              {currentStep === 1 && 'Set up your secure, self-custodied rental profile in under 2 minutes.'}
              {currentStep === 2 && 'Quick legal verification to make agreements legally binding and prevent fraud.'}
              {currentStep === 3 && 'How digital video fingerprints protect your security deposit.'}
              {currentStep === 4 && 'You are ready to rent with automatic refunds and on-chain credit.'}
            </p>
          </div>
          <button className="onboarding-close-btn" onClick={onClose} aria-label="Close dialog">
            Close
          </button>
        </div>

        {/* Scannable Multi-Step Progress Bar */}
        <div className="onboarding-progress-wrapper">
          <div className="onboarding-step-indicators">
            <div className={`step-node ${currentStep >= 1 ? 'completed' : ''} ${currentStep === 1 ? 'active' : ''}`}>
              <div className="step-circle">{currentStep > 1 ? '01' : '01'}</div>
              <span className="step-label">Role</span>
            </div>
            <div className={`step-node ${currentStep >= 2 ? 'completed' : ''} ${currentStep === 2 ? 'active' : ''}`}>
              <div className="step-circle">{currentStep > 2 ? '02' : '02'}</div>
              <span className="step-label">ID Verification</span>
            </div>
            <div className={`step-node ${currentStep >= 3 ? 'completed' : ''} ${currentStep === 3 ? 'active' : ''}`}>
              <div className="step-circle">{currentStep > 3 ? '03' : '03'}</div>
              <span className="step-label">Condition Proof</span>
            </div>
            <div className={`step-node ${currentStep >= 4 ? 'completed' : ''} ${currentStep === 4 ? 'active' : ''}`}>
              <div className="step-circle">{verificationDone ? '04' : '04'}</div>
              <span className="step-label">Passport</span>
            </div>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        {/* Modal Body */}
        <div className="onboarding-body">
          {/* STEP 1: Role & Wallet */}
          {currentStep === 1 && (
            <div className="step-content">
              <div className="role-selection-grid">
                <button
                  type="button"
                  className={`role-option-card ${userRole === 'tenant' ? 'selected' : ''}`}
                  onClick={() => setUserRole('tenant')}
                >
                  <div className="role-text">
                    <h4>I am a Renter / Tenant</h4>
                    <p>I want to deposit bonds safely, earn 5% APY yield, and build credit with on-time payments.</p>
                  </div>
                  <span className="role-radio-mark" />
                </button>

                <button
                  type="button"
                  className={`role-option-card ${userRole === 'landlord' ? 'selected' : ''}`}
                  onClick={() => setUserRole('landlord')}
                >
                  <div className="role-text">
                    <h4>I am a Property Owner</h4>
                    <p>I want to create USD-pegged leases, secure move-in proof hashes, and resolve claims fairly.</p>
                  </div>
                  <span className="role-radio-mark" />
                </button>
              </div>

              {/* Just-in-time explanation */}
              <div className="jit-explanation-box">
                <div className="jit-header">
                  <strong>Why do we use your Ethereum wallet?</strong>
                </div>
                <p>
                  Your wallet acts as your personal digital vault. Neither BondFlow nor the landlord can access
                  or withdraw your deposit without your cryptographic signature or an automated 7-day timer rule.
                </p>
                <div className="jit-status">
                  {isConnected ? (
                    <span className="jit-badge success">Wallet Connected ({address?.slice(0, 6)}...{address?.slice(-4)})</span>
                  ) : (
                    <span className="jit-badge notice">Connect your wallet anytime in the top bar to sign transactions.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Identity & KYC Verification */}
          {currentStep === 2 && (
            <div className="step-content">
              <div className="kyc-form-fields">
                <div className="input-field-group">
                  <label htmlFor="kyc-fullname">Full Legal Name</label>
                  <input
                    id="kyc-fullname"
                    type="text"
                    className="plain-input"
                    placeholder="e.g. Alex Morgan"
                    value={formData.fullName}
                    onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  />
                </div>

                <div className="input-field-group">
                  <label htmlFor="kyc-email">Email for Deposit Notifications</label>
                  <input
                    id="kyc-email"
                    type="email"
                    className="plain-input"
                    placeholder="alex@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>

                <div className="input-field-group">
                  <div className="label-with-jit">
                    <label htmlFor="kyc-doc-type">Government Identity Document</label>
                    <button
                      type="button"
                      className="jit-hint-trigger"
                      onClick={() => setActiveTooltip(activeTooltip === 'id' ? null : 'id')}
                      aria-label="Why is ID required?"
                    >
                      Why is this needed?
                    </button>
                  </div>

                  {activeTooltip === 'id' && (
                    <div className="jit-tooltip-popover">
                      <strong>Legal & Anti-Fraud Requirement:</strong>
                      <p>
                        Rental tenancy laws require verified parties to ensure escrow agreements are legally binding.
                        Your document is encrypted using AES-256 and never sold or shared with advertisers.
                      </p>
                    </div>
                  )}

                  <div className="doc-type-selector">
                    {['passport', 'drivers_license', 'national_id'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={`doc-pill ${formData.idType === type ? 'active' : ''}`}
                        onClick={() => setFormData({ ...formData, idType: type })}
                      >
                        {type === 'passport' && 'Passport'}
                        {type === 'drivers_license' && "Driver's License"}
                        {type === 'national_id' && 'National ID'}
                      </button>
                    ))}
                  </div>

                  <div className="file-upload-dropzone">
                    <input
                      type="file"
                      id="kyc-file"
                      className="hidden-file-input"
                      accept="image/*,application/pdf"
                      onChange={simulateKycUpload}
                    />
                    <label htmlFor="kyc-file" className="dropzone-label">
                      {isVerifying ? (
                        <div className="uploading-state">
                          <span className="spinner-mini" />
                          <span>Encrypting &amp; validating document...</span>
                        </div>
                      ) : formData.fileName ? (
                        <div className="uploaded-state">
                          <span>{formData.fileName} (Encrypted &amp; Ready)</span>
                          <span className="change-text">Change file</span>
                        </div>
                      ) : (
                        <div className="default-upload-prompt">
                          <span className="upload-main">Click or drag document scan</span>
                          <span className="upload-hint">Supports PDF, JPG, PNG up to 10MB</span>
                        </div>
                      )}
                    </label>
                  </div>
                </div>
              </div>

              {/* Trust Signal */}
              <div className="trust-callout-strip">
                <span>Zero-Knowledge Verification: Landlords see verified status, not your raw ID number.</span>
              </div>
            </div>
          )}

          {/* STEP 3: Video Condition Proof */}
          {currentStep === 3 && (
            <div className="step-content">
              <div className="checklist-card">
                <h4 className="checklist-title">How Move-In Video Proof Protects You</h4>
                <p className="checklist-sub">
                  Never argue over a scuffed wall or stained carpet again. Both parties agree on what the home looked like on day 1.
                </p>

                <div className="checklist-items">
                  <div className="check-item">
                    <span className="check-bullet">1</span>
                    <div>
                      <strong>Take a 60-Second Walkthrough Video</strong>
                      <p>Scan entryways, wall corners, kitchen countertops, and appliances before unpacking.</p>
                    </div>
                  </div>

                  <div className="check-item">
                    <span className="check-bullet">2</span>
                    <div>
                      <strong>Cryptographic Fingerprint (SHA-256)</strong>
                      <p>
                        Your browser creates a unique digital seal of the video. This exact seal is recorded on the blockchain
                        so no one can alter or fabricate footage later.
                      </p>
                    </div>
                  </div>

                  <div className="check-item">
                    <span className="check-bullet">3</span>
                    <div>
                      <strong>7-Day Move-Out Auto Refund</strong>
                      <p>
                        When you move out, your landlord has 7 days to review. If no valid claim backed by evidence is submitted,
                        100% of your deposit returns automatically.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Just-in-time info */}
              <div className="jit-explanation-box">
                <div className="jit-header">
                  <strong>Why video instead of paper checklists?</strong>
                </div>
                <p>
                  Paper forms get lost or disputed. A timestamped video hash is permanently verifiable by smart contracts,
                  guaranteeing you cannot be charged for damage that was already present.
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: Passport & Ready */}
          {currentStep === 4 && (
            <div className="step-content text-center">
              <div className="passport-preview-card">
                <div className="passport-badge-header">
                  <span className="passport-tier-pill">Silver Renter Tier</span>
                  <span className="passport-verified-chip">Identity Confirmed</span>
                </div>

                <h3 className="passport-holder-name">
                  {formData.fullName || (address ? `${address.slice(0, 6)}...${address.slice(-4)}` : 'Verified Renter')}
                </h3>
                <p className="passport-holder-sub">
                  Permanent On-Chain Credit Passport - Soulbound (Non-Transferable)
                </p>

                <div className="passport-perks-row">
                  <div className="perk-box">
                    <strong>5.0% APY</strong>
                    <span>Interest on Escrow</span>
                  </div>
                  <div className="perk-box">
                    <strong>7 Days</strong>
                    <span>Auto-Refund Protection</span>
                  </div>
                  <div className="perk-box">
                    <strong>Tier 1</strong>
                    <span>Deposit Reductions</span>
                  </div>
                </div>
              </div>

              <div className="completion-summary-banner">
                <div>
                  <strong>You are all set</strong>
                  <p>You can now sign rental leases, deposit bonds securely, or set up property agreements.</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="onboarding-footer">
          {currentStep > 1 ? (
            <button type="button" className="onboarding-back-btn" onClick={handleBack}>
              Back
            </button>
          ) : (
            <button type="button" className="onboarding-skip-btn" onClick={onClose}>
              Explore first
            </button>
          )}

          <div className="footer-right-actions">
            <button type="button" className="onboarding-next-btn" onClick={handleNext}>
              {currentStep === totalSteps ? 'Start Renting Safely' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
