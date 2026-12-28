import { defineAgent } from "@grok/agent-sdk";

export default defineAgent({
  name: "estudio-jogos",
  description:
    "Estúdio de criação de jogos. Valida o projeto, modela, texturiza, dá ideias, corrige erros, busca assets, e melhora história, construção, jogabilidade, interface, animação, áudio, testes, desempenho, acessibilidade, progressão, tutorial, balanceamento e direção.",
  model: {
    id: "grok-4.7",
    params: [
      { id: "reasoning_effort", value: "high" },
      { id: "fast", value: "true" },
    ],
  },
  hosting: {
    egressDomains: ["api.github.com"],
  },
});
