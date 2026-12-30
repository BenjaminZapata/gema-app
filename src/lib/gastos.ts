// La fecha de un gasto es un día, guardado como medianoche UTC. Leída como hora local argentina caería el día anterior:
// se toma el día y se arma la medianoche local, para mostrarla y agruparla por mes.
export function fechaDeGasto(fecha: string): Date {
  return new Date(`${fecha.slice(0, 10)}T00:00:00`);
}
