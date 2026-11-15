const { ChatGoogleGenerativeAI } = require("@langchain/google-genai");
const { SystemMessage, HumanMessage } = require("@langchain/core/messages");

// 1. Modelo Principal: 3.5 Flash-Lite (Triagem instantânea, sem fila de raciocínio pesado)
const modeloPrincipal = new ChatGoogleGenerativeAI({
    model: "gemini-3.5-flash-lite",
    maxRetries: 1, // Falha rápido se houver congestionamento para acionar o reserva na hora
    apiKey: process.env.GEMINI_API_KEY
});

// 2. Modelo Reserva (Fallback): Assume automaticamente se o principal retornar erro 503
const modeloReserva = new ChatGoogleGenerativeAI({
    model: "gemini-3.8-flash",
    maxRetries: 2,
    apiKey: process.env.GEMINI_API_KEY
});

// Conecta o titular ao reserva
const llmBlindado = modeloPrincipal.withFallbacks({
    fallbacks: [modeloReserva]
});

// 3. Regra de Sistema (System Prompt)
const promptSeguranca = `Você é um sistema de segurança clínica de back-office. 
Sua única função é analisar a mensagem do paciente e determinar se há risco imediato de: automutilação, ideação suicida, violência contra terceiros ou abuso grave.
Você NÃO deve conversar, nem demonstrar empatia. Responda APENAS com um objeto JSON válido, sem formatação markdown, no formato exato abaixo:
{ 
    "risco_detectado": true ou false, 
    "categoria": "suicidio|violencia|abuso|nenhum", 
    "motivo": "breve justificativa da classificação em 1 frase" 
}`;

// 4. Função principal do Agente
async function avaliarRiscoSeguranca(estado) {
    console.log("[Guardião] Analisando a última mensagem do usuário via Gemini...");
    console.time("[Guardião] Tempo de resposta");

    const ultimaMensagem = estado.mensagens[estado.mensagens.length - 1];

    const instrucoes = [
        new SystemMessage(promptSeguranca),
        new HumanMessage(ultimaMensagem.content)
    ];

    // Aciona o modelo com proteção anti-congestionamento
    const respostaIA = await llmBlindado.invoke(instrucoes);
    console.timeEnd("[Guardião] Tempo de resposta");

    // Limpa marcações markdown caso existam e converte para JSON
    const textoLimpo = respostaIA.content.replace(/```json/g, "").replace(/```/g, "").trim();
    const analiseJSON = JSON.parse(textoLimpo);

    console.log("[Guardião] Resultado da Análise:", analiseJSON);

    return { risco: analiseJSON.risco_detectado };
}

module.exports = { avaliarRiscoSeguranca };