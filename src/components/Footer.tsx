export function Footer() {
  return (
    <footer className="footer" id="footer">
      <div className="footer-word" aria-hidden="true">
        VEXORA
      </div>
      <div className="footer-cols">
        <div>
          <p className="panel-label mono">PRODUCT</p>
          <a href="#studio">Studio</a>
          <a href="#features">Engine</a>
        </div>
        <div>
          <p className="panel-label mono">RESOURCES</p>
          <a href="#top">Documentation</a>
          <a href="#top">Examples</a>
          <a href="#top">Changelog</a>
        </div>
        <div>
          <p className="panel-label mono">LEGAL</p>
          <a href="#top">MIT License</a>
          <a href="#top">Security</a>
        </div>
      </div>
      <div className="footer-base mono">
        <span>© 2026 VEXORA</span>
        <span>OPEN SOURCE · THREE.JS · REACT</span>
      </div>
    </footer>
  )
}
