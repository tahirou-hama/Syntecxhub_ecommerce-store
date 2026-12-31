import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";

import HomePage from "./HomePage.jsx";

afterEach(() => {
  cleanup();
});

function renderHomePage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

describe("HomePage", () => {
  it("displays the main hero heading", () => {
    renderHomePage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /good finds\.\s*better everyday\./i,
      }),
    ).toBeInTheDocument();
  });

  it("displays the hero introduction", () => {
    renderHomePage();

    expect(
      screen.getByText(/discover useful products for everyday life/i),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/simple shopping, made convenient/i),
    ).toBeInTheDocument();
  });

  it("displays the three shopping benefits", () => {
    renderHomePage();

    expect(screen.getByText("Curated products")).toBeInTheDocument();
    expect(screen.getByText("Secure accounts")).toBeInTheDocument();
    expect(screen.getByText("Order tracking")).toBeInTheDocument();
  });

  it("displays the shopping illustration with an accessible label", () => {
    renderHomePage();

    expect(
      screen.getByLabelText("Shopping illustration"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("YOUR NEXT GREAT FIND"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Thoughtful choices"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Everyday essentials"),
    ).toBeInTheDocument();
  });

  it("displays the introductory shopping section", () => {
    renderHomePage();

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /shopping that feels\s*a little more simple/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/straightforward shopping experience/i),
    ).toBeInTheDocument();
  });

  it("displays the discovery section", () => {
    renderHomePage();

    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Find what you need.",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Explore our collection",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/browse available products and discover your next favourite/i),
    ).toBeInTheDocument();
  });

  it("provides an Explore the store link to the products page", () => {
    renderHomePage();

    expect(
      screen.getByRole("link", {
        name: /explore the store/i,
      }),
    ).toHaveAttribute("href", "/products");
  });

  it("provides a Browse all products link to the products page", () => {
    renderHomePage();

    expect(
      screen.getByRole("link", {
        name: /browse all products/i,
      }),
    ).toHaveAttribute("href", "/products");
  });

  it("provides a View the store link to the products page", () => {
    renderHomePage();

    expect(
      screen.getByRole("link", {
        name: /view the store/i,
      }),
    ).toHaveAttribute("href", "/products");
  });

  it("provides a discovery card linking to the products page", () => {
    renderHomePage();

    const discoveryCard = screen.getByRole("link", {
      name: /explore our collection/i,
    });

    expect(discoveryCard).toHaveAttribute("href", "/products");

    expect(
      within(discoveryCard).getByRole("heading", {
        name: "Explore our collection",
      }),
    ).toBeInTheDocument();
  });

  it("renders exactly four links to the products page", () => {
    renderHomePage();

    const productLinks = screen.getAllByRole("link", {
      name: /explore the store|browse all products|view the store|explore our collection/i,
    });

    expect(productLinks).toHaveLength(4);

    productLinks.forEach((link) => {
      expect(link).toHaveAttribute("href", "/products");
    });
  });
});
