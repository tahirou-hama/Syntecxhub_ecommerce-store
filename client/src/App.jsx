import { Route, Routes } from "react-router-dom";
import Header from "./components/layout/Header";
import Footer from "./components/layout/Footer";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import NotFoundPage from "./pages/NotFoundPage";
import "./App.css";

function ComingSoonPage({ title, description }) {
  return (
    <main className="coming-soon-page">
      <span className="eyebrow">COMING NEXT</span>
      <h1>{title}</h1>
      <p>{description}</p>
      <p className="coming-soon-note">
        This section will become available as we build the storefront.
      </p>
    </main>
  );
}

function App() {
  return (
    <div className="app-shell">
      <Header />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route
          path="/products"
          element={
            <ComingSoonPage
              title="Explore our products."
              description="The product catalogue is coming next."
            />
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/cart"
          element={
            <ComingSoonPage
              title="Your shopping cart."
              description="Your cart experience is coming soon."
            />
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      <Footer />
    </div>
  );
}

export default App;