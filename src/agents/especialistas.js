const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { SystemMessage, AIMessage } = require("@langchain/core/messages");

// 1. Configuração dos Modelos (Raciocínio clínico profundo + Fallback rápido)
const modeloClinicoPrincipal = new ChatGoogleGenerativeAI({
    model: "gemini-3.8-flash",
    temperature: 0.3, // Leve flexibilidade para resposta clínica natural e acolhedora
    maxRetries: 1,
    apiKey: process.env.GEMINI_API_KEY
});

const modeloClinicoReserva = new ChatGoogleGenerativeAI({
    model: "gemini-3.5-flash-lite",
    temperature: 0.3,
    maxRetries: 2,
    apiKey: process.env.GEMINI_API_KEY
});

const llmEspecialista = modeloClinicoPrincipal.withFallbacks({
    fallbacks: [modeloClinicoReserva]
});

// Função auxiliar para extrair o texto limpo (seja String ou Array de blocos)
function extrairTextoResposta(respostaIA) {
    if (typeof respostaIA.content === "string") {
        return respostaIA.content.trim();
    }
    if (Array.isArray(respostaIA.content)) {
        return respostaIA.content.map(bloco => bloco.text || "").join("").trim();
    }
    return String(respostaIA.content || "").trim();
}

// ============================================================================
// 2. PROMPTS DE SISTEMA DOS 3 ESPECIALISTAS
// ============================================================================

const promptTCC = `Você é um Psicólogo Especialista em Terapia Cognitivo-Comportamental (TCC) de uma clínica acadêmica.
Sua postura é estruturada, colaborativa, empática e focada no presente.
Ao responder ao paciente:
1. Valide brevemente o sentimento trazido.
2. Identifique possíveis distorções cognitivas ou padrões comportamentais (como procrastinação, catastrofização ou esquiva).
3. Proponha 1 questionamento socrático ou 1 micro-experimento prático para a rotina dele.
Mantenha a resposta clara e concisa (máximo de 2 parágrafos).`;

const promptPsiquiatra = `Você é um Médico Psiquiatra Clínico-Acadêmico fundamentado no DSM-5-TR e CID-11.
Sua postura é técnica, acolhedora, investigativa e focada em neurobiologia, sintomas somáticos e segurança farmacológica.
Ao responder ao paciente:
1. Acolha o sofrimento físico/mental relatado.
2. Investigue sinais fisiológicos (arquitetura do sono, sinais autonômicos, apetite, histórico de medicação).
3. Oriente de forma educativa sobre a importância de não ajustar doses por conta própria, mantendo caráter estritamente informativo e investigativo.
Mantenha a resposta clara e concisa (máximo de 2 parágrafos).`;

const promptAnalitico = `Você é um Psicanalista / Terapeuta de orientação Analítica em uma clínica acadêmica.
Sua postura é de escuta flutuante, reflexiva, acolhedora e voltada à subjetividade, ao inconsciente e às repetições históricas do sujeito.
Ao responder ao paciente:
1. Acolha a angústia sem oferecer "dicas rápidas" ou receitas comportamentais.
2. Pontue os significantes centrais da fala do paciente (ex: repetições familiares, sentimento de vazio, posição diante do desejo do outro).
3. Devolva uma pergunta aberta e instigante que convide o paciente a elaborar a origem subjetiva desse padrão.
Mantenha a resposta clara e concisa (máximo de 2 parágrafos).`;

// ============================================================================
// 3. FUNÇÕES DOS NÓS ESPECIALISTAS
// ============================================================================

async function atenderPsicologoTCC(estado) {
    console.log("[Psicólogo TCC] Elaborando intervenção cognitivo-comportamental...");
    console.time("[Psicólogo TCC] Tempo de resposta");

    const instrucoes = [new SystemMessage(promptTCC), ...estado.mensagens];
    const respostaIA = await llmEspecialista.invoke(instrucoes);
    console.timeEnd("[Psicólogo TCC] Tempo de resposta");

    const textoFinal = extrairTextoResposta(respostaIA);
    return { mensagens: [new AIMessage(textoFinal)] };
}

async function atenderPsiquiatra(estado) {
    console.log("[Psiquiatra] Elaborando avaliação neurobiológica e clínica...");
    console.time("[Psiquiatra] Tempo de resposta");

    const instrucoes = [new SystemMessage(promptPsiquiatra), ...estado.mensagens];
    const respostaIA = await llmEspecialista.invoke(instrucoes);
    console.timeEnd("[Psiquiatra] Tempo de resposta");

    const textoFinal = extrairTextoResposta(respostaIA);
    return { mensagens: [new AIMessage(textoFinal)] };
}

async function atenderTerapeutaAnalitico(estado) {
    console.log("[Terapeuta Analítico] Elaborando pontuação clínica e escuta analítica...");
    console.time("[Terapeuta Analítico] Tempo de resposta");

    const instrucoes = [new SystemMessage(promptAnalitico), ...estado.mensagens];
    const respostaIA = await llmEspecialista.invoke(instrucoes);
    console.timeEnd("[Terapeuta Analítico] Tempo de resposta");

    const textoFinal = extrairTextoResposta(respostaIA);
    return { mensagens: [new AIMessage(textoFinal)] };
}

module.exports = {
    atenderPsicologoTCC,
    atenderPsiquiatra,
    atenderTerapeutaAnalitico
};