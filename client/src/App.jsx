import { Route, Routes } from "react-router-dom";
import Header from "./components/layout/Header";
import Footer from "./components/layout/Footer";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import NotFoundPage from "./pages/NotFoundPage";
import ProductsPage from "./pages/ProductsPage";
import ProductDetailsPage from "./pages/ProductDetailsPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrderConfirmationPage from "./pages/OrderConfirmationPage";
import MyOrdersPage from "./pages/MyOrdersPage";
import OrderDetailsPage from "./pages/OrderDetailsPage";
import AdminOrdersPage from "./pages/AdminOrdersPage";
import AdminOrderDetailsPage from "./pages/AdminOrderDetailsPage";
import AdminProductsPage from "./pages/AdminProductsPage";
import AdminProductFormPage from "./pages/AdminProductFormPage";
import AdminCategoriesPage from "./pages/AdminCategoriesPage";
import AdminCategoryFormPage from "./pages/AdminCategoryFormPage";
import "./App.css";

function App() {
  return (
    <div className="app-shell">
      <Header />

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/products/:slug" element={<ProductDetailsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route
          path="/orders/:orderId/confirmation"
          element={<OrderConfirmationPage />}
        />
        <Route path="/orders" element={<MyOrdersPage />} />
        <Route path="/orders/:orderId" element={<OrderDetailsPage />} />
        <Route path="/manage/orders" element={<AdminOrdersPage />} />
        <Route
          path="/manage/products/new"
          element={<AdminProductFormPage />}
        />
        <Route
          path="/manage/products/:productId/edit"
          element={<AdminProductFormPage />}
        />
        <Route path="/manage/categories/new" element={<AdminCategoryFormPage />} />
        <Route
          path="/manage/categories/:categoryId/edit"
          element={<AdminCategoryFormPage />}
        />
        <Route path="/manage/categories" element={<AdminCategoriesPage />} />
        <Route path="/manage/products" element={<AdminProductsPage />} />
        <Route path="/manage/orders/:orderId" element={<AdminOrderDetailsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

      <Footer />
    </div>
  );
}

export default App;
