import { afterEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { toast } from "sonner";
import { deletePaymentMethod } from "./salesSlice";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => vi.restoreAllMocks());

describe("deletePaymentMethod", () => {
  it("muestra el mensaje del servidor cuando el medio de pago tiene ventas", async () => {
    const respuesta = { status: 409, data: { error: "Ese medio de pago tiene ventas registradas" } } as AxiosResponse;
    vi.spyOn(axios, "delete").mockRejectedValue(new AxiosError("409", "ERR_BAD_REQUEST", undefined, undefined, respuesta));
    await deletePaymentMethod("3")(vi.fn(), () => ({}), undefined);
    expect(toast.error).toHaveBeenCalledWith("Ese medio de pago tiene ventas registradas");
  });
});
