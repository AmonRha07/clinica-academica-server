const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { SystemMessage, HumanMessage } = require("@langchain/core/messages");

const modeloPrincipal = new ChatGoogleGenerativeAI({
    model: "gemini-3.5-flash-lite",
    temperature: 0,
    maxRetries: 1,
    apiKey: process.env.GEMINI_API_KEY
});

const modeloReserva = new ChatGoogleGenerativeAI({
    model: "gemini-3.8-flash",
    temperature: 0,
    maxRetries: 2,
    apiKey: process.env.GEMINI_API_KEY
});

const llmBlindado = modeloPrincipal.withFallbacks({
    fallbacks: [modeloReserva]
});

const promptTriagem = `Você é o Maestro (Diretor Clínico e Triador) de uma plataforma acadêmica de saúde mental.
A mensagem do paciente já passou pela triagem de risco de vida e é segura.
Sua função é analisar a queixa do paciente e encaminhá-lo para O ESPECIALISTA MAIS ADEQUADO entre as 3 opções abaixo:

1. "psiquiatra": Quando o relato envolve sintomas físicos/biológicos severos (insônia crônica, crises de pânico físicas, apatia extrema), menção ou dúvidas sobre remédios/medicação, ou necessidade de avaliação diagnóstica médica.
2. "psicologo_tcc": Quando o relato foca em problemas práticos atuais, ansiedade no trabalho/estudos, procrastinação, pensamentos negativos automáticos, mudança de hábitos ou metas comportamentais.
3. "terapeuta_analitico": Quando o relato envolve questões existenciais profundas, vazio subjetivo, traumas de infância, padrões repetitivos em relacionamentos, sonhos, luto ou conflitos inconscientes/familiares.

Responda APENAS com um objeto JSON válido, sem formatação markdown, no formato exato abaixo:
{
    "especialista_escolhido": "psiquiatra|psicologo_tcc|terapeuta_analitico",
    "justificativa_clinica": "explicação técnica de 1 frase do motivo deste encaminhamento"
}`;

function extrairJSON(respostaIA) {
    let texto = "";
    if (typeof respostaIA.content === "string") {
        texto = respostaIA.content;
    } else if (Array.isArray(respostaIA.content)) {
        texto = respostaIA.content.map(bloco => bloco.text || "").join("");
    } else {
        texto = String(respostaIA.content || "");
    }

    const jsonEncontrado = texto.match(/\{[\s\S]*\}/);
    if (!jsonEncontrado) {
        throw new Error("Formato JSON não encontrado na resposta da IA: " + texto);
    }
    return JSON.parse(jsonEncontrado[0]);
}

async function realizarTriagemClinica(estado) {
    console.log("[Maestro] Analisando a queixa clínica para definir o especialista...");
    console.time("[Maestro] Tempo de triagem");

    const ultimaMensagem = estado.mensagens[estado.mensagens.length - 1];

    const instrucoes = [
        new SystemMessage(promptTriagem),
        new HumanMessage(ultimaMensagem.content)
    ];

    const respostaIA = await llmBlindado.invoke(instrucoes);
    console.timeEnd("[Maestro] Tempo de triagem");

    const analiseJSON = extrairJSON(respostaIA);

    console.log("[Maestro] Decisão de Triagem:", analiseJSON);

    return {
        encaminhamento: analiseJSON.especialista_escolhido,
        especialistaAtual: analiseJSON.especialista_escolhido
    };
}

module.exports = { realizarTriagemClinica };