// Frame-buster (compensação anti-framing — baseline A7/A39).
//
// O painel não é publicado no Pages e não há header HTTP; `frame-ancestors`
// só vale por header (por `<meta>` o navegador ignora a diretiva e ainda
// avisa no console — foi a mensagem que originou o A39; removido do
// `<meta>` CSP em `panel/index.html` na auditoria 11/12, pass 4).
// Sem header, a proteção contra framing é este frame-buster: se a página
// estiver dentro de um iframe, ela sai dele e assume o topo. A comparação
// e a escrita de `location` são seguras cross-origin; o try/catch mantém
// o console silencioso caso o iframe esteja sandboxed sem
// allow-top-navigation (a escrita lançaria SecurityError sem ele).
try {
  const topo = window.top;
  if (topo !== null && topo !== window.self) {
    topo.location.href = window.self.location.href;
  }
} catch {
  // Sem acesso ao topo (iframe sandboxed): nada a fazer. O conteúdo
  // continua visível, mas a página não tem login nem ação que mude
  // estado — o risco residual está registrado no THREAT-MODEL.
}

import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Estado carregando (A95): inicialização concluída — remove o skeleton
// inicial do HTML (sem ele, a tela nunca fica presa em "Carregando…").
document.querySelector('[data-estado="carregando"]')?.remove();
