const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { SystemMessage, HumanMessage } = require("@langchain/core/messages");

// Modelo rápido e econômico para manutenção do prontuário clínico
const llmProntuario = new ChatGoogleGenerativeAI({
    model: "gemini-3.5-flash-lite",
    temperature: 0.1,
    maxRetries: 1,
    apiKey: process.env.GEMINI_API_KEY
});

const promptConsolidacao = `Você é um Assistente de Prontuário Clínico de uma clínica acadêmica.
Sua tarefa é atualizar o resumo clínico longitudinal do paciente combinando o PRONTUÁRIO ANTERIOR com a ÚLTIMA INTERAÇÃO da sessão.

Regras:
1. Extraia apenas fatos clinicamente relevantes: queixa principal, sintomas somáticos/emocionais, histórico familiar, medicações relatadas, hipóteses levantadas e acordos/experimentos terapêuticos.
2. Mantenha o texto extremamente objetivo, técnico e impessoal (máximo de 150 palavras).
3. Não apague marcos importantes do prontuário anterior; integre os novos dados de forma cumulativa.
4. Responda apenas com o texto atualizado do prontuário, sem introduções.`;

async function atualizarProntuarioClinico(estado) {
    console.log("[Prontuário] Consolidando evolução clínica na memória de longo prazo...");
    console.time("[Prontuário] Tempo de atualização");

    const prontuarioAtual = estado.resumoClinico || "Nenhum registro clínico anterior (primeira sessão).";
    const ultimasMensagens = estado.mensagens.slice(-2); // Pega apenas a última fala do paciente e a resposta do especialista

    const textoInteracao = ultimasMensagens
        .map(msg => `${msg._getType() === "human" ? "Paciente" : "Especialista"}: ${msg.content}`)
        .join("\n");

    const contexto = `PRONTUÁRIO ANTERIOR:\n${prontuarioAtual}\n\nÚLTIMA INTERAÇÃO:\n${textoInteracao}`;

    const resposta = await llmProntuario.invoke([
        new SystemMessage(promptConsolidacao),
        new HumanMessage(contexto)
    ]);

    console.timeEnd("[Prontuário] Tempo de atualização");

    const novoResumo = typeof resposta.content === "string"
        ? resposta.content.trim()
        : resposta.content.map(b => b.text || "").join("").trim();

    console.log("📋 [Prontuário Atualizado]:\n" + novoResumo + "\n");

    return { resumoClinico: novoResumo };
}

module.exports = { atualizarProntuarioClinico };