"use client";

import React from "react";
import { Box, Button } from "@mui/material";
import { Visibility, VisibilityOff } from "@mui/icons-material";
import { ChipSalesList } from "@/components/sales/ChipSalesList";
import { PanelResumen } from "@/components/sales/PanelResumen";
import { RecuadroCaja } from "@/components/caja/RecuadroCaja";
import { PageSpinner } from "@/components/commons/PageSpinner";
import { SalesDetailsList } from "@/components/sales/SalesDetailsList";
import { useSalesPage } from "@/hooks/pages/useSalesPage";

export default function SalesPage() {
  const {
    loading,
    paymentMethods,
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
  } = useSalesPage();

  if (loading) return <PageSpinner />;

  return (
    <Box mt={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center">
        <Button
          variant={resumenAbierto ? "contained" : "outlined"}
          startIcon={resumenAbierto ? <VisibilityOff /> : <Visibility />}
          onClick={() => setResumenAbierto(!resumenAbierto)}
        >
          Resumen
        </Button>
        <RecuadroCaja estado={estadoCaja} color={colorCaja} />
        <ChipSalesList paymentMethods={paymentMethods} />
      </Box>
      <SalesDetailsList paymentMethods={paymentMethods} sales={sales} statusSales={statusSales} />
      <PanelResumen
        abierto={resumenAbierto}
        onClose={() => setResumenAbierto(false)}
        resumenHoy={resumenHoy}
        caja={estadoCaja}
        monthsToShow={monthsToShow}
        setMonthsToShow={setMonthsToShow}
        barChartData={barChartData}
        barChartSeries={barChartSeries}
        barChartMonthTotals={barChartMonthTotals}
      />
    </Box>
  );
}
