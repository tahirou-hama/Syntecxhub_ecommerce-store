import { StrictMode } from "react";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";

import authService from "../features/auth/authService";
import { AuthProvider } from "./AuthContext.jsx";
import { useAuth } from "./useAuth";




function AuthConsumer() {
  const {
    user,
    sessionExpiresAt,
    isLoading,
    isAuthenticated,
    register,
    login,
    refreshSession,
    logout,
  } = useAuth();

  return (
    <div>
      <p data-testid="loading">{String(isLoading)}</p>
      <p data-testid="authenticated">{String(isAuthenticated)}</p>
      <p data-testid="user">{user?.email ?? "No user"}</p>
      <p data-testid="expires-at">{sessionExpiresAt ?? "No expiry"}</p>

      <button onClick={() => register({ email: "new@example.com" })}>
        Register
      </button>

      <button
        onClick={() => login({
          email: "customer@example.com",
          password: "password123",
        })}
      >
        Login
      </button>

      <button onClick={refreshSession}>
        Refresh session
      </button>

      <button onClick={logout}>
        Logout
      </button>
    </div>
  );
}

function renderAuthProvider() {

  return render(
    <AuthProvider>
      <AuthConsumer />
    </AuthProvider>,
  );
}

describe("AuthProvider", () => {
  afterEach(async () => {
    const logoutButton = screen.queryByRole("button", { name: "Logout" });

    if (logoutButton) {
      const user = userEvent.setup();
      await user.click(logoutButton);
    }

    cleanup();
  });
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(authService, "refreshSession").mockResolvedValue(null);
    vi.spyOn(authService, "login").mockResolvedValue(null);
    vi.spyOn(authService, "register").mockResolvedValue(null);
    vi.spyOn(authService, "logout").mockResolvedValue({});
  });

  it("restores an existing authenticated session", async () => {
    const session = {
      user: {
        id: "customer-1",
        email: "customer@example.com",
        role: "customer",
      },
      sessionExpiresAt: "2027-01-01T12:00:00.000Z",
    };

    authService.refreshSession.mockResolvedValue(session);

    renderAuthProvider();

    expect(screen.getByTestId("loading")).toHaveTextContent("true");

    expect(await screen.findByTestId("user")).toHaveTextContent(
      "customer@example.com",
    );

    expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
    expect(screen.getByTestId("loading")).toHaveTextContent("false");
    expect(screen.getByTestId("expires-at")).toHaveTextContent(
      session.sessionExpiresAt,
    );

    expect(authService.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("starts unauthenticated when session restoration fails", async () => {
    authService.refreshSession.mockRejectedValue(
      new Error("Session expired"),
    );

    renderAuthProvider();

    expect(await screen.findByTestId("loading")).toHaveTextContent("false");

    expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
    expect(screen.getByTestId("user")).toHaveTextContent("No user");
    expect(screen.getByTestId("expires-at")).toHaveTextContent("No expiry");
  });

  it("updates the context after a successful login", async () => {
    const session = {
      user: {
        id: "customer-2",
        email: "customer@example.com",
        role: "customer",
      },
      sessionExpiresAt: "2027-01-02T12:00:00.000Z",
    };

    authService.login.mockResolvedValue(session);

    const user = userEvent.setup();

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    await user.click(screen.getByRole("button", { name: "Login" }));

    expect(await screen.findByTestId("authenticated")).toHaveTextContent(
      "true",
    );

    expect(screen.getByTestId("user")).toHaveTextContent(
      "customer@example.com",
    );

    expect(authService.login).toHaveBeenCalledWith({
      email: "customer@example.com",
      password: "password123",
    });
  });

  it("clears the session after a successful logout", async () => {
    const session = {
      user: {
        id: "customer-3",
        email: "customer@example.com",
        role: "customer",
      },
    };

    authService.refreshSession.mockResolvedValue(session);
    authService.logout.mockResolvedValue({ success: true });

    const user = userEvent.setup();

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("authenticated")).toHaveTextContent("true");
    });

    await user.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(screen.getByTestId("authenticated")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("user")).toHaveTextContent("No user");
    expect(authService.logout).toHaveBeenCalledTimes(1);
  });

  it("delegates registration to the authentication service", async () => {
    authService.register.mockResolvedValue({
      user: { email: "new@example.com" },
    });

    const user = userEvent.setup();

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    await user.click(screen.getByRole("button", { name: "Register" }));

    await waitFor(() => {
      expect(authService.register).toHaveBeenCalledWith({
        email: "new@example.com",
      });
    });
  });

  it("refreshes the session and updates the context", async () => {
    const session = {
      user: {
        id: "customer-4",
        email: "refreshed@example.com",
        role: "customer",
      },
      sessionExpiresAt: "2027-01-03T12:00:00.000Z",
    };

    authService.refreshSession
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(session);

    const user = userEvent.setup();

    renderAuthProvider();

    await waitFor(() => {
      expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    await user.click(
      screen.getByRole("button", { name: "Refresh session" }),
    );

    expect(await screen.findByTestId("user")).toHaveTextContent(
      "refreshed@example.com",
    );

    expect(screen.getByTestId("expires-at")).toHaveTextContent(
      session.sessionExpiresAt,
    );

    expect(authService.refreshSession).toHaveBeenCalledTimes(2);
  });

  it("shares the initial refresh request across StrictMode effect runs", async () => {
    let resolveSession;

    const sessionPromise = new Promise((resolve) => {
      resolveSession = resolve;
    });

    authService.refreshSession.mockReturnValue(sessionPromise);

    render(
      <StrictMode>
        <AuthProvider>
          <AuthConsumer />
        </AuthProvider>
      </StrictMode>,
    );

    expect(authService.refreshSession).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSession({
        user: {
          id: "customer-5",
          email: "strictmode@example.com",
          role: "customer",
        },
      });

      await sessionPromise;
    });

    expect(await screen.findByTestId("user")).toHaveTextContent(
      "strictmode@example.com",
    );
  });
});
