"use client";

import React, { useState } from "react";
import { Box, FormControlLabel, Switch } from "@mui/material";
import { ProductList } from "@/components/products/ProductList";
import { ProductosDadosDeBaja } from "@/components/products/ProductosDadosDeBaja";
import { useProductsPage } from "@/hooks/pages/useProductsPage";
import { ChipProductList } from "@/components/products/ChipProductList/ChipProductList";
import { PageSpinner } from "@/components/commons/PageSpinner";

export default function ProductsPage() {
  const { activeFilters, applyFilters, handlePageChange, loading, nameInput, page, productList, reloadData, setNameInput } =
    useProductsPage();
  const [verBajas, setVerBajas] = useState(false);

  if (loading) return <PageSpinner />;

  return (
    <>
      <ChipProductList
        activeFilters={activeFilters}
        applyFilters={applyFilters}
        nameInput={nameInput}
        reloadData={reloadData}
        setNameInput={setNameInput}
      />
      <Box display="flex" justifyContent="flex-end" mt={1}>
        <FormControlLabel control={<Switch checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} />} label="Ver dados de baja" />
      </Box>
      {verBajas ? (
        <ProductosDadosDeBaja />
      ) : (
        <ProductList products={productList} nameInput={nameInput} page={page} handlePageChange={handlePageChange} />
      )}
    </>
  );
}
