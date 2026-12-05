// Espera crescente entre tentativas de reconexão: 1 s, 2 s, 4 s e, depois, 5 s fixos.
export function nextRetryDelay(attempt) {
  return Math.min(1000 * 2 ** attempt, 5000);
}
