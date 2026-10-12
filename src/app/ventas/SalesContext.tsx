"use client";

import { useAppSelector } from "@/hooks/reduxHooks";
import { PieChartDataTypes } from "@/types/CommonTypes";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { totalesPorCategoria, totalesPorProducto, ventasActivas } from "@/lib/ventas/resumen";

/**
 * Interfaz que define la forma de los datos y funciones
 * que proveerá nuestro contexto de ventas.
 */
interface SalesContextType {
  paymentMethodChartData: Array<PieChartDataTypes>;
  productCategoryChartData: Array<PieChartDataTypes>;
  productsChartData: Array<PieChartDataTypes>;
}

/**
 * Creamos el contexto con un valor inicial de `null`.
 * Lanzaremos un error si se intenta usar fuera del proveedor.
 */
const SalesContext = createContext<SalesContextType | undefined>(undefined);

/**
 * Hook personalizado para consumir el contexto de ventas de forma segura.
 */
export const useSalesData = () => {
  const context = useContext(SalesContext);
  if (!context) {
    throw new Error("useSalesData debe ser usado dentro de un SalesProvider");
  }
  return context;
};

/**
 * El componente proveedor que encapsulará la lógica de ventas.
 * @param children Los componentes hijos que tendrán acceso al contexto.
 */
export const SalesDataProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  // Selección de datos del estado de Redux para productos, categorías y proveedores.
  const { categories, products } = useAppSelector((state) => state.productos);
  // Selección de datos del estado de Redux para ventas y métodos de pago.
  const { paymentMethods, sales } = useAppSelector((state) => state.ventas);
  // Las ventas anuladas no cuentan en ningún gráfico.
  const activas = useMemo(() => ventasActivas(sales), [sales]);
  // Estado para almacenar los datos procesados para el gráfico de torta de métodos de pago.
  const [paymentMethodChartData, setPaymentMethodChartData] = useState<
    Array<PieChartDataTypes>
  >([]);
  // Estado para almacenar los datos procesados para el gráfico de torta de ventas por categoría de producto.
  const [productCategoryChartData, setProductCategoryChartData] = useState<
    Array<PieChartDataTypes>
  >([]);
  // Estado para almacenar los datos procesados para el gráfico de torta de ventas por producto (más vendidos).
  const [productsChartData, setProductsChartData] = useState<
    Array<PieChartDataTypes>
  >([]);

  /**
   * Procesa los datos de ventas para agruparlos por método de pago.
   * @returns {Array<PieChartDataTypes>} Un array de objetos formateados para el gráfico de torta.
   */
  const processDataByPaymentMethod = () => {
    if (activas.length === 0 || paymentMethods.length === 0) return [];
    const data = paymentMethods.map((method) => {
      const totalByMethod = activas.reduce(
        (acc, sale) => acc + sale.pagos.filter((p) => p.medio.id === Number(method.id)).reduce((s, p) => s + p.monto, 0),
        0
      );
      if (totalByMethod === 0) return;
      return {
        id: Number(method.id),
        label: method.nombre,
        value: totalByMethod,
      };
    });
    return data.filter((el) => el !== undefined) as Array<PieChartDataTypes>;
  };

  // Por categoría y por producto salen de los detalles de las ventas: incluyen productos dados de baja.
  const processDataByProductCategory = () => totalesPorCategoria(activas, categories);
  const processDataByProducts = () => totalesPorProducto(activas);

  // Efecto para procesar y actualizar los datos de los gráficos cuando las ventas o los métodos de pago cambian.
  useEffect(() => {
    if (activas.length && paymentMethods.length) {
      const data = processDataByPaymentMethod();
      setPaymentMethodChartData(data);
      setProductsChartData(processDataByProducts());
      setProductCategoryChartData(processDataByProductCategory());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activas, paymentMethods, products, categories]);

  // Memoriza el valor del contexto para evitar renders innecesarios.
  const contextValue = useMemo(
    () => ({
      paymentMethodChartData,
      productCategoryChartData,
      productsChartData,
    }),
    [paymentMethodChartData, productCategoryChartData, productsChartData]
  );

  return (
    <SalesContext.Provider value={contextValue}>
      {children}
    </SalesContext.Provider>
  );
};
