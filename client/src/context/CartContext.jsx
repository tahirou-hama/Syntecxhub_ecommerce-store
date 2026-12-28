import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import cartService from "../features/cart/cartService";
import CartContext from "./cartContext";
import { useAuth } from "./useAuth";

const EMPTY_CART = {
  items: [],
  subtotals: [],
};

export const CartProvider = ({ children }) => {
  const { user, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const isCustomer =
    isAuthenticated && user?.role === "customer";

  const customerId = isCustomer
    ? user?.id || user?._id
    : null;

  const requestVersionRef = useRef(0);
  const activeCustomerRef = useRef(null);

  const [cartState, setCartState] = useState({
    customerId: null,
    data: EMPTY_CART,
  });
  const [loadingCustomerId, setLoadingCustomerId] = useState(null);
  const [errorState, setErrorState] = useState({
    customerId: null,
    message: "",
  });

  const cart = cartState.customerId === customerId
    ? cartState.data
    : EMPTY_CART;

  const isLoading = Boolean(
    customerId && loadingCustomerId === customerId,
  );

  const error = errorState.customerId === customerId
    ? errorState.message
    : "";

  const refreshCart = useCallback(async () => {
    if (!customerId) {
      return EMPTY_CART;
    }

    const requestedCustomerId = customerId;
    const requestVersion = requestVersionRef.current;

    setLoadingCustomerId(requestedCustomerId);
    setErrorState({ customerId: requestedCustomerId, message: "" });

    try {
      const cartData = await cartService.getCart();

      if (
        activeCustomerRef.current === requestedCustomerId &&
        requestVersionRef.current === requestVersion
      ) {
        setCartState({
          customerId: requestedCustomerId,
          data: cartData,
        });
      }

      return cartData;
    } catch (requestError) {
      if (
        activeCustomerRef.current === requestedCustomerId &&
        requestVersionRef.current === requestVersion
      ) {
        setErrorState({
          customerId: requestedCustomerId,
          message:
            requestError.response?.data?.message ||
            "Unable to load your shopping cart.",
        });
      }

      throw requestError;
    } finally {
      if (
        activeCustomerRef.current === requestedCustomerId &&
        requestVersionRef.current === requestVersion
      ) {
        setLoadingCustomerId(null);
      }
    }
  }, [customerId]);

  useEffect(() => {
    requestVersionRef.current += 1;
    const requestVersion = requestVersionRef.current;

    activeCustomerRef.current = customerId;

    if (isAuthLoading || !customerId) {
      return undefined;
    }

    let isCurrent = true;

    const loadCart = async () => {
      setLoadingCustomerId(customerId);
      setErrorState({ customerId, message: "" });

      try {
        const cartData = await cartService.getCart();

        if (
          isCurrent &&
          activeCustomerRef.current === customerId &&
          requestVersionRef.current === requestVersion
        ) {
          setCartState({ customerId, data: cartData });
        }
      } catch (requestError) {
        if (
          isCurrent &&
          activeCustomerRef.current === customerId &&
          requestVersionRef.current === requestVersion
        ) {
          setErrorState({
            customerId,
            message:
              requestError.response?.data?.message ||
              "Unable to load your shopping cart.",
          });
        }
      } finally {
        if (
          isCurrent &&
          activeCustomerRef.current === customerId &&
          requestVersionRef.current === requestVersion
        ) {
          setLoadingCustomerId(null);
        }
      }
    };

    loadCart();

    return () => {
      isCurrent = false;
    };
  }, [customerId, isAuthLoading]);

  const runCartOperation = useCallback(async (operation) => {
    if (!customerId) {
      throw new Error(
        "Please sign in with a customer account to use your cart.",
      );
    }

    const requestedCustomerId = customerId;
    const requestVersion = requestVersionRef.current;

    setErrorState({ customerId: requestedCustomerId, message: "" });

    try {
      const updatedCart = await operation();

      if (
        activeCustomerRef.current === requestedCustomerId &&
        requestVersionRef.current === requestVersion
      ) {
        setCartState({
          customerId: requestedCustomerId,
          data: updatedCart,
        });
      }

      return updatedCart;
    } catch (requestError) {
      if (
        activeCustomerRef.current === requestedCustomerId &&
        requestVersionRef.current === requestVersion
      ) {
        setErrorState({
          customerId: requestedCustomerId,
          message:
            requestError.response?.data?.message ||
            "Unable to update your shopping cart.",
        });

        if (requestError.response?.status === 409) {
          try {
            await refreshCart();
          } catch {
            // Keep the original operation error.
          }
        }
      }

      throw requestError;
    }
  }, [customerId, refreshCart]);

  const addItem = useCallback((productId, quantity = 1) => (
    runCartOperation(() => cartService.addItem(productId, quantity))
  ), [runCartOperation]);

  const updateItem = useCallback((productId, quantity) => (
    runCartOperation(() => cartService.updateItem(productId, quantity))
  ), [runCartOperation]);

  const removeItem = useCallback((productId) => (
    runCartOperation(() => cartService.removeItem(productId))
  ), [runCartOperation]);

  const clearCart = useCallback(() => (
    runCartOperation(() => cartService.clearCart())
  ), [runCartOperation]);

  const itemCount = useMemo(
    () => cart.items.reduce((total, item) => total + item.quantity, 0),
    [cart.items],
  );

  const value = useMemo(() => ({
    cart,
    itemCount,
    isLoading,
    error,
    refreshCart,
    addItem,
    updateItem,
    removeItem,
    clearCart,
  }), [
    cart,
    itemCount,
    isLoading,
    error,
    refreshCart,
    addItem,
    updateItem,
    removeItem,
    clearCart,
  ]);

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
};