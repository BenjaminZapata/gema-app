import { afterEach, describe, expect, it, vi } from "vitest";
import axios, { AxiosError, type AxiosResponse } from "axios";
import { toast } from "sonner";
import { addProduct } from "./productsSlice";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => vi.restoreAllMocks());

describe("addProduct", () => {
  it("muestra el motivo del servidor y rechaza (para no cerrar el formulario)", async () => {
    const respuesta = { status: 409, data: { error: "Ya existe un producto con ese código" } } as AxiosResponse;
    vi.spyOn(axios, "post").mockRejectedValue(new AxiosError("409", "ERR_BAD_REQUEST", undefined, undefined, respuesta));
    const r = await addProduct({ id: "1" } as never)(vi.fn(), () => ({}), undefined);
    expect(r.meta.requestStatus).toBe("rejected");
    expect(toast.error).toHaveBeenCalledWith("Ya existe un producto con ese código");
  });
});
