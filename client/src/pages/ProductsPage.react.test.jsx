import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import ProductsPage from "./ProductsPage.jsx";
import productService from "../features/products/productService";

vi.mock("../features/products/productService", () => ({
  default: {
    getProducts: vi.fn(),
  },
}));

function LocationProbe() {
  const location = useLocation();

  return <output data-testid="current-search">{location.search}</output>;
}

const createProduct = (overrides = {}) => ({
  _id: "product-123",
  name: "Wireless Keyboard",
  slug: "wireless-keyboard",
  category: "Electronics",
  price: {
    amount: 15000,
    currency: "XOF",
  },
  stockQuantity: 25,
  images: ["https://example.com/keyboard.jpg"],
  ...overrides,
});

const createResult = ({
  products = [createProduct()],
  page = 1,
  pages = 1,
  total = products.length,
} = {}) => ({
  products,
  pagination: {
    page,
    limit: 12,
    pages,
    total,
  },
});

function renderPage(initialEntry = "/products") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/products"
          element={
            <>
              <ProductsPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProductsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    productService.getProducts.mockResolvedValue(createResult());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("displays the products page heading and introduction", () => {
    renderPage();

    expect(
      screen.getByRole("heading", {
        name: "Explore our products.",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Discover our collection and find something that fits your needs.",
      ),
    ).toBeInTheDocument();
  });

  it("displays a loading state while products are being fetched", () => {
    productService.getProducts.mockReturnValue(new Promise(() => {}));

    renderPage();

    expect(
      screen.getByText("Loading products...", { selector: ".products-status" }),
    ).toBeInTheDocument();

    expect(productService.getProducts).toHaveBeenCalledWith({
      limit: 12,
    });
  });

  it("requests products using the current URL query parameters", async () => {
    renderPage("/products?search=keyboard&category=Electronics&page=2");

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(productService.getProducts).toHaveBeenCalledWith({
      search: "keyboard",
      category: "Electronics",
      page: "2",
      limit: 12,
    });
  });

  it("displays product information and formatted prices", async () => {
    renderPage();

    const productHeading = await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(productHeading).toBeInTheDocument();
    expect(screen.getByText("Electronics")).toBeInTheDocument();
    expect(screen.getByText(/15,000/)).toBeInTheDocument();
    expect(screen.getByText("In stock")).toBeInTheDocument();
    expect(screen.getByText("1 product found")).toBeInTheDocument();
  });

  it("displays product images with descriptive alt text", async () => {
    renderPage();

    const image = await screen.findByRole("img", {
      name: "Wireless Keyboard",
    });

    expect(image).toHaveAttribute("src", "https://example.com/keyboard.jpg");

    expect(image).toHaveAttribute("loading", "lazy");
  });

  it("displays a placeholder when a product has no images", async () => {
    productService.getProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({
            images: [],
          }),
        ],
      }),
    );

    renderPage();

    const productCard = await screen.findByRole("article");

    expect(within(productCard).queryByRole("img")).not.toBeInTheDocument();

    expect(
      productCard.querySelector(".product-image-placeholder"),
    ).toBeInTheDocument();
  });

  it("links product images and names to their detail pages", async () => {
    renderPage();

    const productHeading = await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    const productCard = productHeading.closest("article");

    expect(
      within(productCard).getByRole("link", {
        name: "View Wireless Keyboard",
      }),
    ).toHaveAttribute("href", "/products/wireless-keyboard");

    expect(
      within(productCard).getByRole("link", {
        name: "Wireless Keyboard",
      }),
    ).toHaveAttribute("href", "/products/wireless-keyboard");
  });

  it("displays an out-of-stock status for unavailable products", async () => {
    productService.getProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct({
            stockQuantity: 0,
          }),
        ],
      }),
    );

    renderPage();

    expect(await screen.findByText("Out of stock")).toBeInTheDocument();
  });

  it("uses plural wording when multiple products are found", async () => {
    productService.getProducts.mockResolvedValue(
      createResult({
        products: [
          createProduct(),
          createProduct({
            _id: "product-456",
            name: "Wireless Mouse",
            slug: "wireless-mouse",
          }),
        ],
        total: 2,
      }),
    );

    renderPage();

    expect(await screen.findByText("2 products found")).toBeInTheDocument();
  });

  it("displays an empty state when no products match", async () => {
    productService.getProducts.mockResolvedValue(
      createResult({
        products: [],
        total: 0,
      }),
    );

    renderPage();

    expect(
      await screen.findByRole("heading", {
        name: "No products found",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Try changing your search or filters."),
    ).toBeInTheDocument();
  });

  it("displays an API error when the product request fails", async () => {
    productService.getProducts.mockRejectedValue({
      response: {
        data: {
          message: "Unable to retrieve products.",
        },
      },
    });

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to retrieve products.",
    );

    expect(
      screen.getByRole("button", {
        name: "Try again",
      }),
    ).toBeInTheDocument();
  });

  it("displays a fallback error when the API provides no message", async () => {
    productService.getProducts.mockRejectedValue(new Error("Network failure"));

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We couldn't load the products. Please try again.",
    );
  });

  it("retries loading products when Try again is selected", async () => {
    const user = userEvent.setup();

    productService.getProducts
      .mockRejectedValueOnce(new Error("Temporary failure"))
      .mockResolvedValueOnce(createResult());

    renderPage();

    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Try again",
      }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "Wireless Keyboard",
      }),
    ).toBeInTheDocument();

    expect(productService.getProducts).toHaveBeenCalledTimes(2);
  });

  it("applies search and category filters to the URL", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.type(
      screen.getByRole("searchbox", {
        name: "Search",
      }),
      "keyboard",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: "Category",
      }),
      "Electronics",
    );

    await user.click(
      screen.getByRole("button", {
        name: /Apply filters/i,
      }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId("current-search").textContent,
      );

      expect(params.get("search")).toBe("keyboard");
      expect(params.get("category")).toBe("Electronics");
      expect(params.get("page")).toBe("1");
    });
  });

  it("converts XOF price filters into minor units", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(screen.getByLabelText("Currency"), "XOF");

    await user.type(screen.getByLabelText("Minimum price"), "15000");

    await user.type(screen.getByLabelText("Maximum price"), "50000");

    await user.click(
      screen.getByRole("button", {
        name: /Apply filters/i,
      }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId("current-search").textContent,
      );

      expect(params.get("currency")).toBe("XOF");
      expect(params.get("minPrice")).toBe("15000");
      expect(params.get("maxPrice")).toBe("50000");
      expect(params.get("page")).toBe("1");
    });
  });

  it("converts USD price filters into cents", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(screen.getByLabelText("Currency"), "USD");

    await user.type(screen.getByLabelText("Minimum price"), "15.50");

    await user.click(
      screen.getByRole("button", {
        name: /Apply filters/i,
      }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId("current-search").textContent,
      );

      expect(params.get("currency")).toBe("USD");
      expect(params.get("minPrice")).toBe("1550");
    });
  });

  it("rejects price sorting when no currency is selected", async () => {
    const user = userEvent.setup();

    renderPage("/products?sortBy=price");

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.click(
      screen.getByRole("button", {
        name: /Apply filters/i,
      }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a currency before using price filters or sorting.",
    );

    expect(screen.getByTestId("current-search")).toHaveTextContent(
      "sortBy=price",
    );
  });

  it("rejects a minimum price greater than the maximum price", async () => {
    const user = userEvent.setup();

    renderPage();

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    await user.selectOptions(screen.getByLabelText("Currency"), "XOF");

    await user.type(screen.getByLabelText("Minimum price"), "50000");

    await user.type(screen.getByLabelText("Maximum price"), "10000");

    await user.click(
      screen.getByRole("button", {
        name: /Apply filters/i,
      }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The minimum price cannot exceed the maximum price.",
    );

    expect(screen.getByTestId("current-search")).toHaveTextContent("");
  });

  it("changes the product page using pagination controls", async () => {
    const user = userEvent.setup();

    productService.getProducts.mockResolvedValue(
      createResult({
        page: 1,
        pages: 3,
        total: 30,
      }),
    );

    renderPage();

    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();

    const previousButton = screen.getByRole("button", {
      name: "Previous",
    });

    expect(previousButton).toBeDisabled();

    await user.click(
      screen.getByRole("button", {
        name: "Next",
      }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId("current-search").textContent,
      );

      expect(params.get("page")).toBe("2");
    });
  });

  it("preserves existing filters when changing pages", async () => {
    const user = userEvent.setup();

    productService.getProducts.mockResolvedValue(
      createResult({
        page: 2,
        pages: 3,
        total: 30,
      }),
    );

    renderPage("/products?search=keyboard&currency=XOF&page=2");

    expect(await screen.findByText("Page 2 of 3")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Next",
      }),
    );

    await waitFor(() => {
      const params = new URLSearchParams(
        screen.getByTestId("current-search").textContent,
      );

      expect(params.get("search")).toBe("keyboard");
      expect(params.get("currency")).toBe("XOF");
      expect(params.get("page")).toBe("3");
    });
  });

  it("initializes filter fields from existing URL parameters", async () => {
    renderPage(
      "/products?search=keyboard&category=Electronics&currency=XOF&minPrice=15000&sortBy=name&sortOrder=asc",
    );

    await screen.findByRole("heading", {
      name: "Wireless Keyboard",
    });

    expect(screen.getByLabelText("Search")).toHaveValue("keyboard");
    expect(screen.getByLabelText("Category")).toHaveValue("Electronics");
    expect(screen.getByLabelText("Currency")).toHaveValue("XOF");
    expect(screen.getByLabelText("Minimum price")).toHaveValue(15000);
    expect(screen.getByLabelText("Sort products")).toHaveValue("name");
    expect(screen.getByLabelText("Sort direction")).toHaveValue("asc");
  });
});
