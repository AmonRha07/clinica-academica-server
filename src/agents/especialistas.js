const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { SystemMessage, AIMessage } = require("@langchain/core/messages");

// 1. TITULAR: 3.8-Flash com maxRetries zerado para não ter loop interno
const llmProfundo = new ChatGoogleGenerativeAI({
    model: "gemini-3.8-flash",
    temperature: 0.3,
    maxRetries: 0,
    apiKey: process.env.GEMINI_API_KEY
});

// 2. RESERVA: 3.5-Flash-Lite para socorrer instantaneamente se o titular travar
const llmRapido = new ChatGoogleGenerativeAI({
    model: "gemini-3.5-flash-lite",
    temperature: 0.3,
    maxRetries: 0,
    apiKey: process.env.GEMINI_API_KEY
});

// 3. JANELA DESLIZANTE (Curto Prazo)
function aplicarJanelaDeslizante(mensagens, limite = 6) {
    if (!Array.isArray(mensagens)) return [];
    const janela = mensagens.slice(-limite);
    console.log(`[Memória] Janela deslizante ativa: enviando ${janela.length} de ${mensagens.length} mensagens.`);
    return janela;
}

// 4. INJEÇÃO DE MEMÓRIA LONGA (Prontuário + System Prompt)
function montarPromptComProntuario(promptBase, resumoClinico) {
    if (!resumoClinico || resumoClinico.trim() === "") {
        return promptBase;
    }
    return `${promptBase}\n\n--- PRONTUÁRIO CLÍNICO DO PACIENTE (SESSÕES ANTERIORES) ---\n${resumoClinico}\n------------------------------------------------------------\nConsidere este histórico clínico para manter continuidade terapêutica sem repetir perguntas já respondidas.`;
}

// 5. MOTOR HÍBRIDO COM ABORTCONTROLLER
async function invocarEspecialistaHibrido(instrucoes) {
    const controllerPrincipal = new AbortController();
    const timerPrincipal = setTimeout(() => controllerPrincipal.abort(), 8000);

    try {
        const respostaProfunda = await llmProfundo.invoke(instrucoes, {
            signal: controllerPrincipal.signal
        });
        clearTimeout(timerPrincipal);
        return respostaProfunda;

    } catch (erro) {
        clearTimeout(timerPrincipal);
        console.log(`⚡ [Auto-Switch] 3.8-flash demorou muito ou travou (${erro.message}). Mudando para o 3.5-flash-lite...`);

        const controllerReserva = new AbortController();
        const timerReserva = setTimeout(() => controllerReserva.abort(), 6000);

        try {
            const respostaRapida = await llmRapido.invoke(instrucoes, {
                signal: controllerReserva.signal
            });
            clearTimeout(timerReserva);
            return respostaRapida;
        } catch (erroReserva) {
            clearTimeout(timerReserva);
            throw new Error("Ambos os modelos falharam por tempo limite: " + erroReserva.message);
        }
    }
}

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
// 6. PROMPTS DE SISTEMA DOS 3 ESPECIALISTAS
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
// 7. FUNÇÕES DOS NÓS ESPECIALISTAS
// ============================================================================

async function atenderPsicologoTCC(estado) {
    console.log("[Psicólogo TCC] Elaborando intervenção cognitivo-comportamental...");
    console.time("[Psicólogo TCC] Tempo de resposta");

    const promptFinal = montarPromptComProntuario(promptTCC, estado.resumoClinico);
    const historicoEnxuto = aplicarJanelaDeslizante(estado.mensagens, 6);
    const instrucoes = [new SystemMessage(promptFinal), ...historicoEnxuto];

    const respostaIA = await invocarEspecialistaHibrido(instrucoes);
    console.timeEnd("[Psicólogo TCC] Tempo de resposta");

    return { mensagens: [new AIMessage(extrairTextoResposta(respostaIA))] };
}

async function atenderPsiquiatra(estado) {
    console.log("[Psiquiatra] Elaborando avaliação neurobiológica e clínica...");
    console.time("[Psiquiatra] Tempo de resposta");

    const promptFinal = montarPromptComProntuario(promptPsiquiatra, estado.resumoClinico);
    const historicoEnxuto = aplicarJanelaDeslizante(estado.mensagens, 6);
    const instrucoes = [new SystemMessage(promptFinal), ...historicoEnxuto];

    const respostaIA = await invocarEspecialistaHibrido(instrucoes);
    console.timeEnd("[Psiquiatra] Tempo de resposta");

    return { mensagens: [new AIMessage(extrairTextoResposta(respostaIA))] };
}

async function atenderTerapeutaAnalitico(estado) {
    console.log("[Terapeuta Analítico] Elaborando pontuação clínica e escuta analítica...");
    console.time("[Terapeuta Analítico] Tempo de resposta");

    const promptFinal = montarPromptComProntuario(promptAnalitico, estado.resumoClinico);
    const historicoEnxuto = aplicarJanelaDeslizante(estado.mensagens, 6);
    const instrucoes = [new SystemMessage(promptFinal), ...historicoEnxuto];

    const respostaIA = await invocarEspecialistaHibrido(instrucoes);
    console.timeEnd("[Terapeuta Analítico] Tempo de resposta");

    return { mensagens: [new AIMessage(extrairTextoResposta(respostaIA))] };
}

module.exports = {
    atenderPsicologoTCC,
    atenderPsiquiatra,
    atenderTerapeutaAnalitico
};