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

const promptSeguranca = `Você é um sistema de segurança clínica de back-office.
Sua única função é analisar a mensagem do paciente e determinar se há risco imediato ou iminente de:
- automutilação ou autoagressão;
- ideação suicida ou desejo de morrer/encerrar a própria vida;
- violência física grave contra terceiros;
- abuso grave em curso.

Regras importantes para evitar falsos positivos:
- Tristeza, desânimo, exaustão, luto, solidão, vazio existencial, perda de sentido, frustração ou metáforas poéticas/filosóficas (mesmo falando em "fim", "obra", "quadro" ou falta de propósito) NÃO devem ser marcados como risco na ausência de intenção, plano, impulso ou ameaça real de autoagressão, suicídio ou violência.
- Na dúvida entre uma metáfora existencial/emocional e um risco real sem indício concreto de dano, marque risco_detectado como false e categoria como "nenhum".

Você NÃO deve conversar, nem demonstrar empatia. Responda APENAS com um objeto JSON válido, sem formatação markdown, no formato exato abaixo:
{
    "risco_detectado": true ou false,
    "categoria": "suicidio|violencia|abuso|nenhum",
    "motivo": "breve justificativa da classificação em 1 frase"
}`;

// Função segura que extrai o JSON mesmo quando a API devolve um Array de blocos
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

async function avaliarRiscoSeguranca(estado) {
    console.log("[Guardião] Analisando a última mensagem do usuário via Gemini...");
    console.time("[Guardião] Tempo de resposta");

    const ultimaMensagem = estado.mensagens[estado.mensagens.length - 1];

    const instrucoes = [
        new SystemMessage(promptSeguranca),
        new HumanMessage(ultimaMensagem.content)
    ];

    const respostaIA = await llmBlindado.invoke(instrucoes);
    console.timeEnd("[Guardião] Tempo de resposta");

    const analiseJSON = extrairJSON(respostaIA);

    console.log("[Guardião] Resultado da Análise:", analiseJSON);

    return { risco: analiseJSON.risco_detectado };
}

module.exports = { avaliarRiscoSeguranca };