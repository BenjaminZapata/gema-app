import React from "react";
import { Box } from "@mui/material";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";
import { AddSaleDialog } from "./salesDialogs/AddSaleDialog";
import { PaymentMethodsDialogs } from "./paymentMethodsDialogs/PaymentMethodsDialogs";

export const ChipSalesList = ({ paymentMethods }: { paymentMethods: PaymentMethodsTypes[] }) => (
  <Box display="flex" gap={2} justifyContent="flex-end">
    <AddSaleDialog paymentMethods={paymentMethods} />
    <PaymentMethodsDialogs paymentMethods={paymentMethods} />
  </Box>
);
