import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

function NotFoundPage() {
  return (
    <main className="not-found-page">
      <span className="eyebrow">404 — PAGE NOT FOUND</span>
      <h1>Looks like this page is out of stock.</h1>
      <p>The page you're looking for doesn't exist or may have moved.</p>
      <Link to="/" className="button button-primary">
        <ArrowLeft size={18} /> Back to home
      </Link>
    </main>
  );
}

export default NotFoundPage;
