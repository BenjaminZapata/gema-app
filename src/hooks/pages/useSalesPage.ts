import { useEffect, useMemo, useState } from "react";
import { getPaymentMethods, getSales } from "@/redux/slices/salesSlice";
import { getCategories, getProducts } from "@/redux/slices/productsSlice";
import { claveMes, resumenDelDia, totalesPorMesYMedio } from "@/lib/ventas/resumen";
import { formatearPesos } from "@/lib/ventas/calculos";
import { status } from "@/utils/Utils";
import { useAppDispatch, useAppSelector } from "../reduxHooks";
import { useEstadoCaja } from "../useEstadoCaja";

/**
 * Datos de la página de ventas: carga inicial, resumen del día y gráfico por medio de pago.
 * El formulario de venta tiene su propio estado (useCarritoVenta).
 */
export const useSalesPage = () => {
  const dispatch = useAppDispatch();
  const { estado: estadoCaja, color: colorCaja } = useEstadoCaja();
  const [monthsToShow, setMonthsToShow] = useState(3);
  // El resumen arranca siempre cerrado: la pantalla está junto al mostrador.
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [cargado, setCargado] = useState(false);

  const { products, statusProducts } = useAppSelector((state) => state.productos);
  const { paymentMethods, sales, statusSales, statusPaymentMethods } = useAppSelector((state) => state.ventas);

  useEffect(() => {
    dispatch(getPaymentMethods());
    dispatch(getCategories());
    dispatch(getProducts());
    dispatch(getSales());
  }, [dispatch]);

  // El spinner de página solo se muestra en la carga inicial; las recargas posteriores
  // (por ejemplo, stock después de vender) no desmontan los diálogos abiertos.
  useEffect(() => {
    const terminado = (s: string) => s === status.succeded || s === status.failed;
    if (!cargado && terminado(statusSales) && terminado(statusProducts) && terminado(statusPaymentMethods)) setCargado(true);
  }, [cargado, statusSales, statusProducts, statusPaymentMethods]);

  const resumenHoy = useMemo(
    () => resumenDelDia(sales, paymentMethods, new Date(), estadoCaja?.gastosHoyPorMedio ?? [], estadoCaja?.cobrosHoyPorMedio ?? []),
    [sales, paymentMethods, estadoCaja]
  );

  const { barChartData, barChartSeries, barChartMonthTotals } = useMemo(() => {
    const hoy = new Date();
    const meses = Array.from({ length: monthsToShow }, (_, i) => {
      const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - (monthsToShow - 1 - i), 1);
      return { key: claveMes(fecha), label: fecha.toLocaleString("es-ES", { month: "long", year: "numeric" }) };
    });
    const { porMes, porMesYMedio } = totalesPorMesYMedio(sales);

    const data = meses.map(({ key, label }) => ({
      month: label,
      ...paymentMethods.reduce<Record<string, unknown>>((fila, medio) => {
        fila[`pm_${medio.id}`] = porMesYMedio[key]?.[Number(medio.id)] ?? 0;
        return fila;
      }, {}),
    }));
    const series = paymentMethods.map((medio) => ({
      dataKey: `pm_${medio.id}`,
      label: medio.nombre,
      stack: "payments",
      valueFormatter: (value: number | string | null) => (typeof value === "number" ? formatearPesos(value) : ""),
    }));
    const totales = meses.reduce<Record<string, number>>((acc, { key, label }) => {
      acc[label] = porMes[key] ?? 0;
      return acc;
    }, {});
    return { barChartData: data, barChartSeries: series, barChartMonthTotals: totales };
  }, [sales, paymentMethods, monthsToShow]);

  return {
    loading: !cargado,
    paymentMethods,
    products,
    sales,
    statusSales,
    resumenAbierto,
    setResumenAbierto,
    resumenHoy,
    estadoCaja,
    colorCaja,
    barChartData,
    barChartSeries,
    barChartMonthTotals,
    monthsToShow,
    setMonthsToShow,
  };
};
