import { Link } from 'react-router-dom'

const GITHUB = 'https://github.com/pechettijogendra/VEXORA'

export function Footer() {
  return (
    <footer className="footer" id="footer">
      <div className="footer-word" aria-hidden="true">
        VEXORA
      </div>
      <div className="footer-cols">
        <div>
          <p className="panel-label mono">PRODUCT</p>
          <Link to="/features">Features</Link>
          <Link to="/explore">Explore</Link>
          <a href="#studio">Studio</a>
        </div>
        <div>
          <p className="panel-label mono">RESOURCES</p>
          <a href={`${GITHUB}#readme`} target="_blank" rel="noreferrer">Documentation</a>
          <a href={`${GITHUB}/blob/main/README.md`} target="_blank" rel="noreferrer">README</a>
          <a href={GITHUB} target="_blank" rel="noreferrer">GitHub</a>
        </div>
        <div>
          <p className="panel-label mono">LEGAL</p>
          <a href={`${GITHUB}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License</a>
          <a href={`${GITHUB}/blob/main/SECURITY.md`} target="_blank" rel="noreferrer">Security</a>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </div>
      </div>
      <div className="footer-base mono">
        <span>© 2026 VEXORA</span>
        <span>OPEN SOURCE · THREE.JS · REACT</span>
      </div>
    </footer>
  )
}
