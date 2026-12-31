import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

import LoginPage from "./LoginPage.jsx";

const { mockLogin } = vi.hoisted(() => ({
  mockLogin: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: () => ({
    login: mockLogin,
  }),
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mockLogin.mockReset();
  mockLogin.mockResolvedValue({
    user: {
      id: "customer-123",
      role: "customer",
    },
  });
});

function LocationDisplay() {
  const location = useLocation();

  return (
    <p data-testid="current-location">
      {location.pathname}
    </p>
  );
}

function renderLoginPage(initialEntries = ["/login"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<p>Home destination</p>} />
        <Route path="/register" element={<p>Registration destination</p>} />
      </Routes>
      <LocationDisplay />
    </MemoryRouter>,
  );
}

describe("LoginPage", () => {
  it("displays the login heading and introduction", () => {
    renderLoginPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /sign in to your account/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/sign in to continue shopping and manage your orders/i),
    ).toBeInTheDocument();
  });

  it("renders accessible email and password fields", () => {
    renderLoginPage();

    expect(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
    ).toHaveAttribute("type", "email");

    expect(
      screen.getByLabelText(/password/i),
    ).toHaveAttribute("type", "password");

    expect(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    ).toBeInTheDocument();
  });

  it("prefills the email from navigation state", () => {
    renderLoginPage([
      {
        pathname: "/login",
        state: {
          email: "customer@example.com",
        },
      },
    ]);

    expect(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
    ).toHaveValue("customer@example.com");
  });

  it("displays a success message from navigation state", () => {
    renderLoginPage([
      {
        pathname: "/login",
        state: {
          message: "Your account was created successfully.",
        },
      },
    ]);

    expect(
      screen.getByRole("status"),
    ).toHaveTextContent("Your account was created successfully.");
  });

  it("submits normalized email and password credentials", async () => {
    const user = userEvent.setup();

    renderLoginPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "  CUSTOMER@EXAMPLE.COM  ",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: "customer@example.com",
        password: "SecurePassword123!",
      });
    });
  });

  it("redirects to the homepage after successful login", async () => {
    const user = userEvent.setup();

    renderLoginPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "customer@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      await screen.findByText("Home destination"),
    ).toBeInTheDocument();

    expect(
      screen.getByTestId("current-location"),
    ).toHaveTextContent("/");
  });

  it("displays the API error message when login fails", async () => {
    const user = userEvent.setup();

    mockLogin.mockRejectedValueOnce({
      response: {
        data: {
          message: "Invalid email or password.",
        },
      },
    });

    renderLoginPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "customer@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "WrongPassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Invalid email or password.");
  });

  it("displays a fallback error when the API provides no message", async () => {
    const user = userEvent.setup();

    mockLogin.mockRejectedValueOnce(new Error("Network error"));

    renderLoginPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "customer@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We could not sign you in. Please check your details and try again.",
    );
  });

  it("clears the error when the user edits the email field", async () => {
    const user = userEvent.setup();

    mockLogin.mockRejectedValueOnce({
      response: {
        data: {
          message: "Invalid email or password.",
        },
      },
    });

    renderLoginPage();

    const emailInput = screen.getByRole("textbox", {
      name: /email address/i,
    });

    await user.type(emailInput, "customer@example.com");

    await user.type(
      screen.getByLabelText(/password/i),
      "WrongPassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toBeInTheDocument();

    await user.type(emailInput, "x");

    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();
  });

  it("requires email and password fields", () => {
    renderLoginPage();

    expect(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
    ).toBeRequired();

    expect(
      screen.getByLabelText(/password/i),
    ).toBeRequired();
  });

  it("disables the submit button while login is pending", async () => {
    const user = userEvent.setup();

    let resolveLogin;

    mockLogin.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveLogin = resolve;
      }),
    );

    renderLoginPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "customer@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Sign in",
      }),
    );

    expect(
      screen.getByRole("button", {
        name: "Signing in...",
      }),
    ).toBeDisabled();

    resolveLogin({
      user: {
        id: "customer-123",
        role: "customer",
      },
    });

    expect(
      await screen.findByText("Home destination"),
    ).toBeInTheDocument();
  });

  it("provides a link to the registration page", () => {
    renderLoginPage();

    expect(
      screen.getByRole("link", {
        name: "Create one",
      }),
    ).toHaveAttribute("href", "/register");
  });
});
