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

const ESPECIALISTAS_VALIDOS = new Set([
    "psicologo_tcc",
    "psiquiatra",
    "terapeuta_analitico"
]);

function usuarioSolicitouTrocaEspecialista(texto = "") {
    const normalizado = texto.toLowerCase();
    const padroesTroca = [
        /\btrocar\b.*\b(especialista|profissional|psic[oó]logo|psiquiatra|terapeuta|m[eé]dico|abordagem)\b/i,
        /\bmudar\b.*\b(especialista|profissional|psic[oó]logo|psiquiatra|terapeuta|m[eé]dico|abordagem)\b/i,
        /\b(falar|conversar|passar|ser atendido)\b.*\b(com|pelo|pela)\b.*\b(psic[oó]logo|psiquiatra|terapeuta|m[eé]dico|tcc|anal[ií]tic[oa])\b/i,
        /\boutro\b.*\b(especialista|profissional|psic[oó]logo|psiquiatra|terapeuta|m[eé]dico)\b/i
    ];
    return padroesTroca.some((regex) => regex.test(normalizado));
}

function aplicarContextoAnamnese(prontuarioBase, totalInteracoes) {
    const semProntuario = !prontuarioBase || !prontuarioBase.trim();
    if (totalInteracoes >= 2 && !semProntuario) {
        return prontuarioBase;
    }

    const notaAnamnese = [
        "[ORIENTAÇÃO DE ANAMNESE INICIAL]",
        "Esta é uma das primeiras interações deste paciente e o prontuário inicial ainda está em construção.",
        "Acolha com empatia e convide de forma natural e acolhedora a compartilhar informações básicas iniciais (como o nome ou como prefere ser chamado, idade aproximada e o que o trouxe até aqui hoje), sem parecer um formulário rígido."
    ].join(" ");

    return prontuarioBase
        ? `${prontuarioBase}\n\n${notaAnamnese}`
        : notaAnamnese;
}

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
    especialistaAtual: Annotation({
        reducer: (estadoAtual, novoEspecialista) => novoEspecialista ?? estadoAtual,
        default: () => null,
    }),
    resumoClinico: Annotation({
        reducer: (estadoAtual, novoResumo) => novoResumo ?? estadoAtual,
        default: () => "",
    })
});

// ==========================================
// 2. NÓ MAESTRO COM CONTINUIDADE
// ==========================================
async function noMaestroComContinuidade(state) {
    const ultimaMensagemHumana = [...(state.mensagens || [])]
        .reverse()
        .find((msg) => msg instanceof HumanMessage || msg?._getType?.() === "human");

    const textoUsuario = typeof ultimaMensagemHumana?.content === "string"
        ? ultimaMensagemHumana.content
        : "";

    const temEspecialistaAtivo = ESPECIALISTAS_VALIDOS.has(state.especialistaAtual);
    const pediuTroca = usuarioSolicitouTrocaEspecialista(textoUsuario);

    if (temEspecialistaAtivo && !pediuTroca) {
        console.log(
            `🔁 [Maestro] Continuidade ativa: mantendo especialista '${state.especialistaAtual}'.`
        );
        return {
            encaminhamento: state.especialistaAtual,
            especialistaAtual: state.especialistaAtual
        };
    }

    if (temEspecialistaAtivo && pediuTroca) {
        console.log(
            `🔄 [Maestro] Solicitação de troca detectada (anterior: '${state.especialistaAtual}'). Reavaliando triagem...`
        );
    }

    const decisao = await realizarTriagemClinica(state);
    const especialistaEscolhido = decisao?.encaminhamento || decisao?.especialistaAtual || state.encaminhamento;

    return {
        ...decisao,
        encaminhamento: especialistaEscolhido,
        especialistaAtual: ESPECIALISTAS_VALIDOS.has(especialistaEscolhido)
            ? especialistaEscolhido
            : state.especialistaAtual
    };
}

// ==========================================
// 3. NÓ DE CONTENÇÃO / EMERGÊNCIA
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
// 4. ROTEAMENTO CONDICIONAL
// ==========================================
function decidirRotaSeguranca(state) {
    return state.risco === true ? "rota_emergencia" : "rota_segura";
}

function decidirRotaEspecialista(state) {
    return state.encaminhamento;
}

// ==========================================
// 5. CONSTRUÇÃO DO GRAFO
// ==========================================
const grafoClinica = new StateGraph(AgentState)
    .addNode("guardiao", avaliarRiscoSeguranca)
    .addNode("maestro", noMaestroComContinuidade)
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
// 6. FUNÇÃO DE ENTRADA COM PERSISTÊNCIA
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

    const prontuarioComAnamnese = aplicarContextoAnamnese(
        prontuarioBase,
        registroPaciente.totalInteracoes || 0
    );

    const especialistaBruto = registroPaciente.ultimoEncaminhamento || registroPaciente.ultimo_encaminhamento;
    const especialistaSalvo = ESPECIALISTAS_VALIDOS.has(especialistaBruto)
        ? especialistaBruto
        : null;

    const historicoInicial = [
        ...mensagensAnteriores,
        new HumanMessage(mensagem.trim())
    ];

    const estadoFinal = await app.invoke({
        mensagens: historicoInicial,
        resumoClinico: prontuarioComAnamnese,
        especialistaAtual: especialistaSalvo
    });

    const encaminhamentoParaSalvar = ESPECIALISTAS_VALIDOS.has(estadoFinal.encaminhamento)
        ? estadoFinal.encaminhamento
        : (especialistaSalvo || estadoFinal.encaminhamento);

    const registroAtualizado = salvarEvolucaoPaciente(pacienteId, {
        resumoClinico: estadoFinal.resumoClinico,
        encaminhamento: encaminhamentoParaSalvar,
        ultimoEncaminhamento: encaminhamentoParaSalvar,
        risco: estadoFinal.risco
    });

    const ultimaMensagem = estadoFinal.mensagens[estadoFinal.mensagens.length - 1];

    return {
        pacienteId,
        resposta: ultimaMensagem ? ultimaMensagem.content : "",
        encaminhamento: encaminhamentoParaSalvar,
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