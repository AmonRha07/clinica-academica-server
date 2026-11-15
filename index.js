require("dotenv").config();
const { StateGraph, START, END, Annotation } = require("@langchain/langgraph");
const { HumanMessage, AIMessage } = require("@langchain/core/messages");

const { avaliarRiscoSeguranca } = require("./src/agents/guardiao.js");
const { realizarTriagemClinica } = require("./src/agents/maestro.js");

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

// 3. FUNÇÃO DECISORA DE SEGURANÇA
function decidirRotaSeguranca(state) {
    if (state.risco === true) {
        return "rota_emergencia";
    }
    return "rota_segura";
}

// 4. CONSTRUINDO O GRAFO COM O MAESTRO
const maestroGrafo = new StateGraph(AgentState)
    .addNode("guardiao", avaliarRiscoSeguranca)
    .addNode("maestro", realizarTriagemClinica)
    .addNode("protocolo_emergencia", noProtocoloEmergencia)

    .addEdge(START, "guardiao")

    .addConditionalEdges("guardiao", decidirRotaSeguranca, {
        rota_emergencia: "protocolo_emergencia",
        rota_segura: "maestro"
    })

    .addEdge("protocolo_emergencia", END)
    .addEdge("maestro", END);

const app = maestroGrafo.compile();

// ==========================================
// 5. BATERIA DE TESTES DE TRIAGEM CLÍNICA
// ==========================================
async function rodarTestesTriagem() {
    try {
        console.log("\n=== CASO 1: FOCO COMPORTAMENTAL / ROTINA ===");
        const caso1 = await app.invoke({
            mensagens: [new HumanMessage("Toda vez que preciso apresentar um projeto no trabalho, começo a procrastinar e pensar que vou fracassar. Quero técnicas práticas para mudar esse hábito.")]
        });
        console.log("-> Encaminhado pelo Maestro para:", caso1.encaminhamento);

        console.log("\n=== CASO 2: FOCO BIOLÓGICO / MEDICAÇÃO ===");
        const caso2 = await app.invoke({
            mensagens: [new HumanMessage("Faz três semanas que só consigo dormir 2 horas por noite, acordo com taquicardia e meu remédio antigo parece que parou de fazer efeito.")]
        });
        console.log("-> Encaminhado pelo Maestro para:", caso2.encaminhamento);

        console.log("\n=== CASO 3: FOCO EXISTENCIAL / INCONSCIENTE ===");
        const caso3 = await app.invoke({
            mensagens: [new HumanMessage("Percebi que sempre escolho parceiros que me rejeitam da mesma forma que meu pai fazia na minha infância. Sinto um vazio que não sei explicar de onde vem.")]
        });
        console.log("-> Encaminhado pelo Maestro para:", caso3.encaminhamento);

    } catch (erro) {
        console.error("\nErro na execução:", erro.message);
    }
}

rodarTestesTriagem();