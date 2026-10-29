export default function BrandLogo({ size = 'default' }) {
  const isLarge = size === 'lg';

  return (
    <div className={`tempo-brand-logo ${isLarge ? 'logo-lg' : ''}`} aria-label="BONDFLOW Logo">
      <span className="tempo-wordmark">BONDFLOW</span>
    </div>
  );
}
