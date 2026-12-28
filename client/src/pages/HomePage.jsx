import { ArrowRight, CheckCircle2, Package, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

function HomePage() {
  return (
    <main>
      <section className="hero-section">
        <div className="hero-content">
          <span className="eyebrow">A BETTER WAY TO SHOP</span>
          <h1>Good finds.<br /><span>Better everyday.</span></h1>
          <p className="hero-description">
            Discover useful products for everyday life, all in one convenient place.
            Browse our collection and find something you'll love.
          </p>
          <div className="hero-actions">
            <Link to="/products" className="button button-primary">
              Explore the store <ArrowRight size={18} />
            </Link>
            <span className="hero-note">Simple shopping, made convenient.</span>
          </div>
          <div className="hero-benefits">
            <span><CheckCircle2 size={17} /> Curated products</span>
            <span><ShieldCheck size={17} /> Secure accounts</span>
            <span><Package size={17} /> Order tracking</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Shopping illustration">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="visual-card visual-card-main">
            <div className="visual-sun" />
            <div className="visual-bag">
              <div className="bag-handle" />
              <div className="bag-body">M</div>
            </div>
            <span className="visual-card-label">YOUR NEXT GREAT FIND</span>
          </div>
          <div className="visual-tag tag-top">Thoughtful choices</div>
          <div className="visual-tag tag-bottom">Everyday essentials</div>
        </div>
      </section>

      <section className="intro-section">
        <div>
          <span className="eyebrow">WELCOME TO MARKETPLACE</span>
          <h2>Shopping that feels<br />a little more <span>simple.</span></h2>
        </div>
        <div className="intro-copy">
          <p>
            From discovering products to placing an order, we're building a
            straightforward shopping experience designed around you.
          </p>
          <Link to="/products" className="text-link">
            Browse all products <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      <section className="discovery-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">START EXPLORING</span>
            <h2>Find what you need.</h2>
          </div>
          <Link to="/products" className="text-link">
            View the store <ArrowRight size={17} />
          </Link>
        </div>

        <Link to="/products" className="discovery-card">
          <div>
            <span className="discovery-number">01 / DISCOVER</span>
            <h3>Explore our collection</h3>
            <p>Browse available products and discover your next favourite.</p>
          </div>
          <span className="discovery-arrow"><ArrowRight size={23} /></span>
        </Link>
      </section>
    </main>
  );
}

export default HomePage;
