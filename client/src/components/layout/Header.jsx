import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, ShoppingBag, X } from "lucide-react";
import { useAuth } from "../../context/useAuth";
import { useCart } from "../../context/useCart";

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const { itemCount } = useCart();

  const closeMenu = () => setMenuOpen(false);

  const navClass = ({ isActive }) =>
    isActive ? "nav-link nav-link-active" : "nav-link";

  const handleLogout = async () => {
    setLogoutError("");

    try {
      await logout();
      closeMenu();
    } catch {
      setLogoutError("Unable to sign out. Please try again.");
    }
  };

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand" onClick={closeMenu}>
          <span className="brand-mark">M</span>
          <span>Market<span className="brand-accent">Place</span></span>
        </Link>

        <button
          type="button"
          className="mobile-menu-button"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>

        <nav
          id="main-navigation"
          className={`main-navigation${menuOpen ? " navigation-open" : ""}`}
          aria-label="Main navigation"
        >
          <NavLink to="/products" className={navClass} onClick={closeMenu}>
            Shop
          </NavLink>

          {!isLoading && isAuthenticated && user?.role === "customer" && (
            <NavLink to="/orders" className={navClass} onClick={closeMenu}>
              My Orders
            </NavLink>
          )}

          {!isLoading &&
            isAuthenticated &&
            ["staff", "admin"].includes(user?.role) && (
              <>
                <NavLink
                  to="/manage/orders"
                  className={navClass}
                  onClick={closeMenu}
                >
                  Manage Orders
                </NavLink>

                <NavLink
                  to="/manage/products"
                  className={navClass}
                  onClick={closeMenu}
                >
                  Manage Products
                </NavLink>

                <NavLink
                  to="/manage/categories"
                  className={navClass}
                  onClick={closeMenu}
                >
                  Manage Categories
                </NavLink>
              </>
            )}

          {!isLoading && !isAuthenticated && (
            <>
              <NavLink to="/login" className={navClass} onClick={closeMenu}>
                Sign in
              </NavLink>
              <NavLink to="/register" className={navClass} onClick={closeMenu}>
                Create account
              </NavLink>
            </>
          )}

          {!isLoading && isAuthenticated && (
            <>
              <span className="nav-link nav-user">
                Hello, {user?.firstName || "Customer"}
              </span>
              <button
                type="button"
                className="nav-link nav-button"
                onClick={handleLogout}
              >
                Sign out
              </button>
            </>
          )}

          <NavLink
            to="/cart"
            className="cart-link"
            onClick={closeMenu}
            aria-label={`Shopping cart, ${itemCount} items`}
          >
            <ShoppingBag size={19} />
            <span>Cart</span>
            {itemCount > 0 && (
              <span className="cart-count" aria-hidden="true">
                {itemCount}
              </span>
            )}
          </NavLink>

          {logoutError && (
            <span className="nav-feedback" role="alert">
              {logoutError}
            </span>
          )}
        </nav>
      </div>
    </header>
  );
}

export default Header;
