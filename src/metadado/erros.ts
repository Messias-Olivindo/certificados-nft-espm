// Traduz erro de MetaMask/fetch (vem em inglês) para português simples; nunca devolve e.message cru.
export function mensagemErro(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  const texto = e instanceof Error ? e.message : '';
  if (code === 4001 || code === 'ACTION_REJECTED' || /reject|denied|cancel/i.test(texto)) return 'Você recusou o pedido na MetaMask.';
  if (e instanceof TypeError || /fetch|network|timeout|timed out|failed to/i.test(texto)) return 'Não consegui falar com a rede. Tente de novo.';
  return 'Algo deu errado. Tente de novo.';
}
