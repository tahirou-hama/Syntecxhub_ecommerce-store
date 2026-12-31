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

import RegisterPage from "./RegisterPage.jsx";

const { mockRegister } = vi.hoisted(() => ({
  mockRegister: vi.fn(),
}));

vi.mock("../context/useAuth", () => ({
  useAuth: () => ({
    register: mockRegister,
  }),
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  mockRegister.mockReset();
  mockRegister.mockResolvedValue({
    message: "Registration successful",
  });
});

function LocationDisplay() {
  const location = useLocation();

  return (
    <div>
      <p data-testid="current-location">
        {location.pathname}
      </p>
      <p data-testid="location-state">
        {JSON.stringify(location.state)}
      </p>
    </div>
  );
}

function renderRegisterPage() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/login"
          element={
            <>
              <p>Login destination</p>
              <LocationDisplay />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillValidRegistrationForm(user) {
  await user.type(
    screen.getByRole("textbox", {
      name: /first name/i,
    }),
    "  John  ",
  );

  await user.type(
    screen.getByRole("textbox", {
      name: /last name/i,
    }),
    "  Doe  ",
  );

  await user.type(
    screen.getByRole("textbox", {
      name: /email address/i,
    }),
    "  JOHN.DOE@EXAMPLE.COM  ",
  );

  await user.type(
    screen.getByLabelText(/password/i),
    "SecurePassword123!",
  );
}

describe("RegisterPage", () => {
  it("displays the registration heading and introduction", () => {
    renderRegisterPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /create your account/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/a few details are all we need to get you started/i),
    ).toBeInTheDocument();
  });

  it("renders all registration fields with accessible labels", () => {
    renderRegisterPage();

    expect(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
    ).toHaveAttribute("type", "email");

    expect(
      screen.getByLabelText(/password/i),
    ).toHaveAttribute("type", "password");
  });

  it("marks all fields as required and applies name and password length constraints", () => {
    renderRegisterPage();

    const firstName = screen.getByRole("textbox", {
      name: /first name/i,
    });

    const lastName = screen.getByRole("textbox", {
      name: /last name/i,
    });

    const email = screen.getByRole("textbox", {
      name: /email address/i,
    });

    const password = screen.getByLabelText(/password/i);

    [firstName, lastName, email, password].forEach((field) => {
      expect(field).toBeRequired();
    });

    expect(firstName).toHaveAttribute("minlength", "2");
    expect(firstName).toHaveAttribute("maxlength", "50");
    expect(lastName).toHaveAttribute("minlength", "2");
    expect(lastName).toHaveAttribute("maxlength", "50");
    expect(password).toHaveAttribute("minlength", "8");
  });

  it("displays the minimum password length hint", () => {
    renderRegisterPage();

    expect(
      screen.getByText("Use at least 8 characters."),
    ).toBeInTheDocument();
  });

  it("submits trimmed names, normalized email, and the original password", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        firstName: "John",
        lastName: "Doe",
        email: "john.doe@example.com",
        password: "SecurePassword123!",
      });
    });
  });

  it("rejects a first name shorter than two characters", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      " J ",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
      "Doe",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "john@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "First name must contain between 2 and 50 characters.",
    );

    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("rejects a last name shorter than two characters", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      "John",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
      "D",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "john@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "SecurePassword123!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Last name must contain between 2 and 50 characters.",
    );

    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than eight characters", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      "John",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
      "Doe",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "john@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "Short7!",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Password must contain at least 8 characters.",
    );

    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("rejects a password exceeding 72 UTF-8 bytes", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      "John",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
      "Doe",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "john@example.com",
    );

    await user.type(
      screen.getByLabelText(/password/i),
      "é".repeat(37),
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Password must not exceed 72 UTF-8 bytes.",
    );

    expect(mockRegister).not.toHaveBeenCalled();
  });

  it("allows a password at the 72-byte UTF-8 boundary", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      "John",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /last name/i,
      }),
      "Doe",
    );

    await user.type(
      screen.getByRole("textbox", {
        name: /email address/i,
      }),
      "john@example.com",
    );

    const password = "é".repeat(36);

    await user.type(
      screen.getByLabelText(/password/i),
      password,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        firstName: "John",
        lastName: "Doe",
        email: "john@example.com",
        password,
      });
    });
  });

  it("redirects to login with a success message and normalized email", async () => {
    const user = userEvent.setup();

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByText("Login destination"),
    ).toBeInTheDocument();

    expect(
      screen.getByTestId("current-location"),
    ).toHaveTextContent("/login");

    await waitFor(() => {
      const locationState = JSON.parse(
        screen.getByTestId("location-state").textContent,
      );

      expect(locationState).toEqual({
        message: "Your account was created successfully. You can now sign in.",
        email: "john.doe@example.com",
      });
    });
  });

  it("displays the API error message when registration fails", async () => {
    const user = userEvent.setup();

    mockRegister.mockRejectedValueOnce({
      response: {
        data: {
          message: "An account with this email already exists.",
        },
      },
    });

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "An account with this email already exists.",
    );
  });

  it("displays a fallback error when the API provides no message", async () => {
    const user = userEvent.setup();

    mockRegister.mockRejectedValueOnce(new Error("Network error"));

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "We could not create your account. Please try again.",
    );
  });

  it("clears the registration error when the user edits a field", async () => {
    const user = userEvent.setup();

    mockRegister.mockRejectedValueOnce({
      response: {
        data: {
          message: "An account with this email already exists.",
        },
      },
    });

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", {
        name: /first name/i,
      }),
      "a",
    );

    expect(
      screen.queryByRole("alert"),
    ).not.toBeInTheDocument();
  });

  it("disables the submit button while registration is pending", async () => {
    const user = userEvent.setup();

    let resolveRegistration;

    mockRegister.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRegistration = resolve;
      }),
    );

    renderRegisterPage();

    await fillValidRegistrationForm(user);

    await user.click(
      screen.getByRole("button", {
        name: "Create account",
      }),
    );

    expect(
      screen.getByRole("button", {
        name: "Creating account...",
      }),
    ).toBeDisabled();

    resolveRegistration({
      message: "Registration successful",
    });

    expect(
      await screen.findByText("Login destination"),
    ).toBeInTheDocument();
  });

  it("provides a link to the login page", () => {
    renderRegisterPage();

    expect(
      screen.getByRole("link", {
        name: "Sign in",
      }),
    ).toHaveAttribute("href", "/login");
  });
});
