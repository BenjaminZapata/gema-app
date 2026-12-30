"use client";

import React, { use, useEffect, useState } from "react";
import { centesimosATexto, formatearPesos } from "@/lib/ventas/calculos";
import { DATOS_LOCAL } from "@/lib/ventas/local";
import type { SalesTypes } from "@/types/CommonTypes";

const ESTILOS = `
  @page { size: A5; margin: 10mm; }
  body { margin: 0; background: white; }
  .ticket { font-family: Arial, Helvetica, sans-serif; color: #000; width: 128mm; margin: 0 auto; font-size: 11pt; position: relative; }
  .ticket h1 { font-size: 15pt; margin: 0; text-align: center; }
  .ticket .centro { text-align: center; }
  .ticket table { width: 100%; border-collapse: collapse; margin-top: 4mm; }
  .ticket th, .ticket td { padding: 1mm 0; text-align: left; vertical-align: top; }
  .ticket th { border-bottom: 1px solid #000; font-size: 9pt; }
  .ticket .num { text-align: right; white-space: nowrap; }
  .ticket .total { border-top: 1px solid #000; font-weight: bold; font-size: 13pt; }
  .ticket .legal { font-size: 8.5px; text-align: center; margin-top: 6mm; color: #333; }
  .ticket .anulada { position: absolute; top: 40%; left: 0; right: 0; text-align: center; font-size: 48pt; color: rgba(200,0,0,0.25); transform: rotate(-25deg); pointer-events: none; }
  @media screen { body { background: #eee; } .ticket { background: white; padding: 10mm; margin-top: 10mm; box-shadow: 0 0 6px #999; } }
`;

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [venta, setVenta] = useState<SalesTypes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/sales/${id}`)
      .then(async (r) => {
        const datos = await r.json();
        if (!r.ok) throw new Error(datos.error ?? "No se pudo cargar la venta");
        setVenta(datos);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!venta) return;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [venta]);

  if (error) return <p style={{ padding: 24 }}>{error}</p>;
  if (!venta) return <p style={{ padding: 24 }}>Cargando ticket…</p>;

  const fecha = new Date(venta.fecha).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" });

  return (
    <>
      <style>{ESTILOS}</style>
      <div className="ticket">
        {venta.estado === "ANULADA" && <div className="anulada">ANULADA</div>}
        <h1>{DATOS_LOCAL.nombre}</h1>
        <div className="centro">
          {DATOS_LOCAL.direccion} · Tel. {DATOS_LOCAL.telefono}
        </div>
        <div className="centro">
          {fecha} · Venta N° {venta.id}
        </div>
        <div className="centro">Atendió: {venta.usuario?.nombre ?? "—"}</div>

        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num">Cant.</th>
              <th className="num">P. unit.</th>
              <th className="num">Desc.</th>
              <th className="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {venta.detalles.map((d) => (
              <tr key={d.productocodigo}>
                <td>{d.nombre}</td>
                <td className="num">{d.cantidad}</td>
                <td className="num">{formatearPesos(d.preciounitario)}</td>
                <td className="num">
                  {d.descuentoCentesimos > 0
                    ? `${centesimosATexto(d.descuentoCentesimos)} (−${formatearPesos(d.preciounitario * d.cantidad - d.subtotal)})`
                    : "—"}
                </td>
                <td className="num">{formatearPesos(d.subtotal)}</td>
              </tr>
            ))}
            <tr className="total">
              <td colSpan={4}>TOTAL</td>
              <td className="num">{formatearPesos(venta.total)}</td>
            </tr>
          </tbody>
        </table>

        <table>
          <thead>
            <tr>
              <th>Pagos</th>
              <th className="num">Monto</th>
            </tr>
          </thead>
          <tbody>
            {venta.pagos.map((p) => (
              <tr key={p.id}>
                <td>{p.medio.nombre}</td>
                <td className="num">{formatearPesos(p.monto)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="legal">Documento No Válido como Factura - Comprobante de uso interno / Resumen de venta</div>
      </div>
    </>
  );
}
