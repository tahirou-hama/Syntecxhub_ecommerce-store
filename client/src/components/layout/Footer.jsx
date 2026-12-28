import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" className="brand">
            <span className="brand-mark">M</span>
            <span>Market<span className="brand-accent">Place</span></span>
          </Link>
          <p>Everyday essentials. Thoughtfully brought together.</p>
        </div>

        <div className="footer-links">
          <div>
            <h3>Explore</h3>
            <Link to="/products">Shop all</Link>
            <Link to="/cart">Your cart</Link>
          </div>
          <div>
            <h3>Your account</h3>
            <Link to="/login">Sign in</Link>
            <Link to="/register">Create account</Link>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} MarketPlace. All rights reserved.</span>
        <span>Made for everyday shopping <ArrowUpRight size={14} /></span>
      </div>
    </footer>
  );
}

export default Footer;
