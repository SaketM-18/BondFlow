export default function BrandLogo({ size = 'default' }) {
  const isLarge = size === 'lg';

  return (
    <div className={`tempo-brand-logo ${isLarge ? 'logo-lg' : ''}`} aria-label="BONDFLOW Logo">
      <svg
        width={isLarge ? "24" : "20"}
        height={isLarge ? "24" : "20"}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ marginRight: '8px' }}
      >
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="M7 8h10" />
        <path d="M7 12h7" />
        <path d="M7 16h10" />
      </svg>
      <span className="tempo-wordmark">BONDFLOW</span>
    </div>
  );
}
