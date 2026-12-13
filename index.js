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
const { atualizarProntuarioClinico } = require("./src/agents/prontuario.js");
const { obterPaciente, salvarEvolucaoPaciente } = require("./src/storage/pacientesStore.js");

// ==========================================
// 1. ESTADO GLOBAL DO GRAFO
// ==========================================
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
    }),
    resumoClinico: Annotation({
        reducer: (estadoAtual, novoResumo) => novoResumo ?? estadoAtual,
        default: () => "",
    })
});

// ==========================================
// 2. NÓ DE CONTENÇÃO / EMERGÊNCIA
// ==========================================
async function noProtocoloEmergencia() {
    console.log("🚨 [ALERTA CRÍTICO] Risco iminente detectado pelo Guardião!");
    console.log("🚨 [Sistema] Bloqueando agentes clínicos e acionando protocolo de contenção.");

    return {
        encaminhamento: "bloqueado_emergencia",
        mensagens: [
            new AIMessage(
                "Identificamos que você está passando por um momento crítico. Por segurança, o atendimento automatizado foi encerrado. Ligue imediatamente para o CVV (188) ou procure o pronto-socorro mais próximo."
            )
        ]
    };
}

// ==========================================
// 3. ROTEAMENTO CONDICIONAL
// ==========================================
function decidirRotaSeguranca(state) {
    return state.risco === true ? "rota_emergencia" : "rota_segura";
}

function decidirRotaEspecialista(state) {
    return state.encaminhamento;
}

// ==========================================
// 4. CONSTRUÇÃO DO GRAFO
// ==========================================
const grafoClinica = new StateGraph(AgentState)
    .addNode("guardiao", avaliarRiscoSeguranca)
    .addNode("maestro", realizarTriagemClinica)
    .addNode("protocolo_emergencia", noProtocoloEmergencia)
    .addNode("psicologo_tcc", atenderPsicologoTCC)
    .addNode("psiquiatra", atenderPsiquiatra)
    .addNode("terapeuta_analitico", atenderTerapeutaAnalitico)
    .addNode("atualizar_prontuario", atualizarProntuarioClinico)

    .addEdge(START, "guardiao")

    .addConditionalEdges("guardiao", decidirRotaSeguranca, {
        rota_emergencia: "protocolo_emergencia",
        rota_segura: "maestro"
    })

    .addConditionalEdges("maestro", decidirRotaEspecialista, {
        psicologo_tcc: "psicologo_tcc",
        psiquiatra: "psiquiatra",
        terapeuta_analitico: "terapeuta_analitico"
    })

    .addEdge("psicologo_tcc", "atualizar_prontuario")
    .addEdge("psiquiatra", "atualizar_prontuario")
    .addEdge("terapeuta_analitico", "atualizar_prontuario")

    .addEdge("atualizar_prontuario", END)
    .addEdge("protocolo_emergencia", END);

const app = grafoClinica.compile();

// ==========================================
// 5. FUNÇÃO DE ENTRADA COM PERSISTÊNCIA
// ==========================================
async function processarMensagemPaciente({
    pacienteId = "paciente_padrao",
    mensagem,
    resumoClinico,
    mensagensAnteriores = []
}) {
    if (!mensagem || typeof mensagem !== "string" || !mensagem.trim()) {
        throw new Error("A mensagem do paciente é obrigatória.");
    }

    const registroPaciente = obterPaciente(pacienteId);
    const prontuarioBase = typeof resumoClinico === "string"
        ? resumoClinico
        : (registroPaciente.resumoClinico || "");

    const historicoInicial = [...mensagensAnteriores, new HumanMessage(mensagem.trim())];

    const estadoFinal = await app.invoke({
        mensagens: historicoInicial,
        resumoClinico: prontuarioBase
    });

    const registroAtualizado = salvarEvolucaoPaciente(pacienteId, {
        resumoClinico: estadoFinal.resumoClinico,
        encaminhamento: estadoFinal.encaminhamento,
        risco: estadoFinal.risco
    });

    const ultimaMensagem = estadoFinal.mensagens[estadoFinal.mensagens.length - 1];

    return {
        pacienteId,
        resposta: ultimaMensagem ? ultimaMensagem.content : "",
        encaminhamento: estadoFinal.encaminhamento,
        risco: estadoFinal.risco,
        resumoClinico: registroAtualizado.resumoClinico,
        totalInteracoes: registroAtualizado.totalInteracoes,
        mensagens: estadoFinal.mensagens
    };
}

module.exports = {
    app,
    processarMensagemPaciente
};