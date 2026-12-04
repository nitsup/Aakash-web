export function SiteHeader() {
  return (
    <header className="site-header">
      <a className="wordmark" href="/" aria-label="Aakash Dixit home">
        AAKASH DIXIT
      </a>
      <div className="header-actions">
        <span className="header-note">A new chapter is in progress</span>
        <a className="header-link" href="/login">
          Sign in
        </a>
      </div>
    </header>
  );
}
