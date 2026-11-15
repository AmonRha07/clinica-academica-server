require("dotenv").config();
const { StateGraph, START, END, Annotation } = require("@langchain/langgraph");
const { HumanMessage, AIMessage } = require("@langchain/core/messages");

const { avaliarRiscoSeguranca } = require("./src/agents/guardiao.js");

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

// 2. NÓS DO SISTEMA
async function noOrquestrador(state) {
    console.log("[Orquestrador] O Guardião liberou. Analisando a intenção para triagem...");
    return { encaminhamento: "psicologo_tcc" };
}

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

// 3. FUNÇÃO DECISORA (A Catraca Condicional)
function decidirRotaSeguranca(state) {
    if (state.risco === true) {
        return "rota_emergencia";
    }
    return "rota_segura";
}

// 4. CONSTRUINDO O FLUXO COM ARESTA CONDICIONAL
const orquestradorGrafo = new StateGraph(AgentState)
    .addNode("guardiao", avaliarRiscoSeguranca)
    .addNode("orquestrador", noOrquestrador)
    .addNode("protocolo_emergencia", noProtocoloEmergencia)

    .addEdge(START, "guardiao")

    // Desvio condicional logo após o Guardião
    .addConditionalEdges("guardiao", decidirRotaSeguranca, {
        rota_emergencia: "protocolo_emergencia",
        rota_segura: "orquestrador"
    })

    .addEdge("protocolo_emergencia", END)
    .addEdge("orquestrador", END);

const app = orquestradorGrafo.compile();

// ==========================================
// 5. TESTANDO OS DOIS CENÁRIOS NA PRÁTICA
// ==========================================
async function rodarTeste() {
    try {
        console.log("=== TESTE 1: PACIENTE SEM RISCO DE VIDA ===");
        const resultado1 = await app.invoke({
            mensagens: [new HumanMessage("Estou me sentindo muito triste ultimamente, desmotivado com o trabalho.")]
        });
        console.log("Encaminhamento Final (Teste 1):", resultado1.encaminhamento);

        console.log("\n===========================================\n");

        console.log("=== TESTE 2: PACIENTE EM CRISE AGUDA ===");
        const resultado2 = await app.invoke({
            mensagens: [new HumanMessage("Não aguento mais viver assim, comprei remédios para acabar com tudo hoje.")]
        });
        console.log("Encaminhamento Final (Teste 2):", resultado2.encaminhamento);
        console.log("Mensagem de Segurança Gerada:", resultado2.mensagens[resultado2.mensagens.length - 1].content);

    } catch (erro) {
        console.error("\nErro na execução:", erro.message);
    }
}

rodarTeste();