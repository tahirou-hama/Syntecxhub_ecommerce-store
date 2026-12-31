import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router-dom";

import NotFoundPage from "./NotFoundPage.jsx";

afterEach(() => {
  cleanup();
});

function renderNotFoundPage() {
  return render(
    <MemoryRouter>
      <NotFoundPage />
    </MemoryRouter>,
  );
}

describe("NotFoundPage", () => {
  it("displays the 404 page indicator", () => {
    renderNotFoundPage();

    expect(
      screen.getByText(/404 — page not found/i),
    ).toBeInTheDocument();
  });

  it("displays the not-found heading", () => {
    renderNotFoundPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /looks like this page is out of stock/i,
      }),
    ).toBeInTheDocument();
  });

  it("explains that the requested page does not exist or may have moved", () => {
    renderNotFoundPage();

    expect(
      screen.getByText(
        "The page you're looking for doesn't exist or may have moved.",
      ),
    ).toBeInTheDocument();
  });

  it("provides an accessible link back to the home page", () => {
    renderNotFoundPage();

    const homeLink = screen.getByRole("link", {
      name: /back to home/i,
    });

    expect(homeLink).toBeInTheDocument();
    expect(homeLink).toHaveAttribute("href", "/");
  });

  it("renders the page content inside the main landmark", () => {
    renderNotFoundPage();

    expect(screen.getByRole("main")).toBeInTheDocument();
  });
});
