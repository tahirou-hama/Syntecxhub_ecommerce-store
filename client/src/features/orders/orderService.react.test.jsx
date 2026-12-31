import { beforeEach, describe, expect, it, vi } from "vitest";

import api from "../../api/axios";
import orderService from "./orderService";

vi.mock("../../api/axios", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

describe("orderService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("checks out with a shipping address and idempotency key", async () => {
    const shippingAddress = {
      fullName: "Test Customer",
      addressLine1: "123 Test Street",
      city: "Niamey",
      country: "Niger",
    };
    const idempotencyKey = "checkout-request-123";
    const result = { order: { id: "order-1" } };

    api.post.mockResolvedValue({ data: { data: result } });

    await expect(
      orderService.checkout(shippingAddress, idempotencyKey),
    ).resolves.toEqual(result);

    expect(api.post).toHaveBeenCalledWith(
      "/orders/checkout",
      { shippingAddress },
      {
        headers: { "Idempotency-Key": idempotencyKey },
      },
    );
  });

  it("gets customer orders with default pagination", async () => {
    const orders = [{ id: "order-1" }];
    const pagination = { page: 1, limit: 10, total: 1 };

    api.get.mockResolvedValue({
      data: { data: orders, pagination },
    });

    await expect(orderService.getCustomerOrders()).resolves.toEqual({
      orders,
      pagination,
    });

    expect(api.get).toHaveBeenCalledWith("/orders", {
      params: { page: 1, limit: 10 },
    });
  });

  it("gets customer orders with custom pagination", async () => {
    const orders = [{ id: "order-2" }];
    const pagination = { page: 2, limit: 5, total: 8 };

    api.get.mockResolvedValue({
      data: { data: orders, pagination },
    });

    await expect(
      orderService.getCustomerOrders(2, 5),
    ).resolves.toEqual({ orders, pagination });

    expect(api.get).toHaveBeenCalledWith("/orders", {
      params: { page: 2, limit: 5 },
    });
  });

  it("gets an individual customer order using an encoded ID", async () => {
    const order = { id: "order/1" };

    api.get.mockResolvedValue({ data: { data: order } });

    await expect(
      orderService.getCustomerOrder("order/1"),
    ).resolves.toEqual(order);

    expect(api.get).toHaveBeenCalledWith("/orders/order%2F1");
  });

  it("cancels a customer order", async () => {
    const order = { id: "order-1", status: "cancelled" };

    api.patch.mockResolvedValue({ data: { data: order } });

    await expect(
      orderService.cancelCustomerOrder("order-1"),
    ).resolves.toEqual(order);

    expect(api.patch).toHaveBeenCalledWith(
      "/orders/order-1/cancel",
    );
  });

  it("gets managed orders with default pagination and no status filter", async () => {
    const orders = [{ id: "order-1" }];
    const pagination = { page: 1, limit: 10, total: 1 };

    api.get.mockResolvedValue({
      data: { data: orders, pagination },
    });

    await expect(orderService.getManagedOrders()).resolves.toEqual({
      orders,
      pagination,
    });

    expect(api.get).toHaveBeenCalledWith("/orders/manage", {
      params: { page: 1, limit: 10 },
    });
  });

  it("gets managed orders with pagination and status filtering", async () => {
    const orders = [{ id: "order-2", status: "processing" }];
    const pagination = { page: 2, limit: 5, total: 6 };

    api.get.mockResolvedValue({
      data: { data: orders, pagination },
    });

    await expect(
      orderService.getManagedOrders(2, 5, "processing"),
    ).resolves.toEqual({ orders, pagination });

    expect(api.get).toHaveBeenCalledWith("/orders/manage", {
      params: { page: 2, limit: 5, status: "processing" },
    });
  });

  it("gets a managed order using an encoded ID", async () => {
    const order = { id: "order/1", customer: { email: "test@example.com" } };

    api.get.mockResolvedValue({ data: { data: order } });

    await expect(
      orderService.getManagedOrder("order/1"),
    ).resolves.toEqual(order);

    expect(api.get).toHaveBeenCalledWith("/orders/manage/order%2F1");
  });

  it("updates a managed order status", async () => {
    const order = { id: "order-1", status: "shipped" };

    api.patch.mockResolvedValue({ data: { data: order } });

    await expect(
      orderService.updateManagedOrderStatus("order-1", "shipped"),
    ).resolves.toEqual(order);

    expect(api.patch).toHaveBeenCalledWith(
      "/orders/manage/order-1/status",
      { status: "shipped" },
    );
  });

  it("cancels a managed order", async () => {
    const order = { id: "order-1", status: "cancelled" };

    api.patch.mockResolvedValue({ data: { data: order } });

    await expect(
      orderService.cancelManagedOrder("order-1"),
    ).resolves.toEqual(order);

    expect(api.patch).toHaveBeenCalledWith(
      "/orders/manage/order-1/cancel",
    );
  });

  it("propagates API errors to the caller", async () => {
    const error = new Error("Order request failed");

    api.get.mockRejectedValue(error);

    await expect(orderService.getCustomerOrders()).rejects.toBe(error);
  });
});
