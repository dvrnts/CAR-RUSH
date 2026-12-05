// Descobre o endereço que o celular deve abrir para usar o controle.
// Se a página já foi aberta por um endereço da rede, usa-o; se foi por localhost, pede ao
// servidor os endereços da máquina na rede local. Devolve null se não houver nenhum.

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '::1' || hostname === '[::1]' || /^127\./.test(hostname);
}

export function buildControllerUrl({ location, info }) {
  if (!isLocalHost(location.hostname)) return new URL('controller.html', location.origin + '/').href;
  const address = info?.addresses?.[0];
  if (!address) return null;
  const scheme = info.secure ? 'https:' : 'http:';
  const port = info.port ? `:${info.port}` : '';
  return `${scheme}//${address}${port}/controller.html`;
}

export async function loadControllerUrl() {
  let info = null;
  try {
    const response = await fetch('/api/info', { cache: 'no-store' });
    if (response.ok) info = await response.json();
  } catch {
    // sem servidor: o painel mostra o aviso de indisponibilidade
  }
  return buildControllerUrl({ location: window.location, info });
}
