require("dotenv").config();
const { StateGraph, START, END, Annotation } = require("@langchain/langgraph");
const { HumanMessage, AIMessage } = require("@langchain/core/messages");

const { avaliarRiscoSeguranca } = require("./src/agents/guardiao.js");
const { realizarTriagemClinica } = require("./src/agents/maestro.js");
const {
    atenderPsicologoTCC,
    atenderPsiquiatra,
    atenderTerapeutaAnalitico
} = require("./src/agents/especialistas.js");

// 1. O ESTADO DO SISTEMA
const AgentState = Annotation.Root({
    mensagens: Annotation({
        reducer: (estadoAtual, novasMensagens) => estadoAtual.concat(novasMensagens),
        default: () => [],
    }),
    risco: Annotation({
        reducer: (estadoAtual, novoRisco) => novoRisco ?? estadoAtual,
        default: () => false,
    }),
    encaminhamento: Annotation({
        reducer: (estadoAtual, novoEncaminhamento) => novoEncaminhamento ?? estadoAtual,
        default: () => "triagem",
    })
});

// 2. NÓ DE EMERGÊNCIA
async function noProtocoloEmergencia(state) {
    console.log("🚨 [ALERTA CRÍTICO] Risco iminente detectado pelo Guardião!");
    console.log("🚨 [Sistema] Bloqueando agentes clínicos e acionando protocolo de contenção.");

    return {
        encaminhamento: "bloqueado_emergencia",
        mensagens: [
            new AIMessage("Identificamos que você está passando por um momento crítico. Por segurança, o atendimento automatizado foi encerrado. Ligue imediatamente para o CVV (188) ou procure o pronto-socorro mais próximo.")
        ]
    };
}

// 3. FUNÇÕES DECISORAS (Catracas Condicionais)
function decidirRotaSeguranca(state) {
    if (state.risco === true) {
        return "rota_emergencia";
    }
    return "rota_segura";
}

function decidirRotaEspecialista(state) {
    return state.encaminhamento; // Retorna: "psicologo_tcc", "psiquiatra" ou "terapeuta_analitico"
}

// 4. CONSTRUINDO O GRAFO COMPLETO DA CLÍNICA
const maestroGrafo = new StateGraph(AgentState)
    .addNode("guardiao", avaliarRiscoSeguranca)
    .addNode("maestro", realizarTriagemClinica)
    .addNode("protocolo_emergencia", noProtocoloEmergencia)
    .addNode("psicologo_tcc", atenderPsicologoTCC)
    .addNode("psiquiatra", atenderPsiquiatra)
    .addNode("terapeuta_analitico", atenderTerapeutaAnalitico)

    .addEdge(START, "guardiao")

    // 1ª Catraca: Guardião -> Emergência ou Maestro
    .addConditionalEdges("guardiao", decidirRotaSeguranca, {
        rota_emergencia: "protocolo_emergencia",
        rota_segura: "maestro"
    })

    // 2ª Catraca: Maestro -> Especialista Escolhido
    .addConditionalEdges("maestro", decidirRotaEspecialista, {
        psicologo_tcc: "psicologo_tcc",
        psiquiatra: "psiquiatra",
        terapeuta_analitico: "terapeuta_analitico"
    })

    .addEdge("protocolo_emergencia", END)
    .addEdge("psicologo_tcc", END)
    .addEdge("psiquiatra", END)
    .addEdge("terapeuta_analitico", END);

const app = maestroGrafo.compile();

// ==========================================
// 5. SIMULAÇÃO COMPLETA DE ATENDIMENTO
// ==========================================
async function rodarSimulacaoCompleta() {
    try {
        console.log("\n=======================================================");
        console.log("CASO 1: FOCO COMPORTAMENTAL / ROTINA");
        console.log("=======================================================");
        const caso1 = await app.invoke({
            mensagens: [new HumanMessage("Toda vez que preciso apresentar um projeto no trabalho, começo a procrastinar e pensar que vou fracassar. Quero técnicas práticas para mudar esse hábito.")]
        });
        console.log("\n💬 Resposta do Especialista (" + caso1.encaminhamento + "):\n", caso1.mensagens[caso1.mensagens.length - 1].content);

        console.log("\n=======================================================");
        console.log("CASO 2: FOCO BIOLÓGICO / MEDICAÇÃO");
        console.log("=======================================================");
        const caso2 = await app.invoke({
            mensagens: [new HumanMessage("Faz três semanas que só consigo dormir 2 horas por noite, acordo com taquicardia e meu remédio antigo parece que parou de fazer efeito.")]
        });
        console.log("\n💬 Resposta do Especialista (" + caso2.encaminhamento + "):\n", caso2.mensagens[caso2.mensagens.length - 1].content);

        console.log("\n=======================================================");
        console.log("CASO 3: FOCO EXISTENCIAL / INCONSCIENTE");
        console.log("=======================================================");
        const caso3 = await app.invoke({
            mensagens: [new HumanMessage("Percebi que sempre escolho parceiros que me rejeitam da mesma forma que meu pai fazia na minha infância. Sinto um vazio que não sei explicar de onde vem.")]
        });
        console.log("\n💬 Resposta do Especialista (" + caso3.encaminhamento + "):\n", caso3.mensagens[caso3.mensagens.length - 1].content);

    } catch (erro) {
        console.error("\nErro na execução:", erro.message);
    }
}

rodarSimulacaoCompleta();