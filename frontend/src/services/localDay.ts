/** La date du jour sur l'appareil (AAAA-MM-JJ) : le défi du jour suit la journée de l'enfant, pas celle du serveur. */
export function localDay(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
