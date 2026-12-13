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

// 1. O ESTADO DO SISTEMA (Agora com Memória Clínica Longitudinal)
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

// 3. FUNÇÕES DECISORAS
function decidirRotaSeguranca(state) {
    return state.risco === true ? "rota_emergencia" : "rota_segura";
}

function decidirRotaEspecialista(state) {
    return state.encaminhamento;
}

// 4. CONSTRUINDO O GRAFO COM CONSOLIDAÇÃO DE PRONTUÁRIO
const maestroGrafo = new StateGraph(AgentState)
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

    // Após o especialista atender, atualiza o prontuário antes de encerrar o turno
    .addEdge("psicologo_tcc", "atualizar_prontuario")
    .addEdge("psiquiatra", "atualizar_prontuario")
    .addEdge("terapeuta_analitico", "atualizar_prontuario")

    .addEdge("atualizar_prontuario", END)
    .addEdge("protocolo_emergencia", END);

const app = maestroGrafo.compile();

// ==========================================
// 5. SIMULAÇÃO DE CONTINUIDADE ENTRE SESSÕES
// ==========================================
async function testarMemoriaLonga() {
    try {
        console.log("\n=======================================================");
        console.log("SESSÃO 1 (SEMANA 1): PRIMEIRO CONTATO DO PACIENTE");
        console.log("=======================================================");
        const sessao1 = await app.invoke({
            mensagens: [new HumanMessage("Toda vez que preciso apresentar um projeto no trabalho, começo a procrastinar e pensar que vou fracassar. Quero técnicas práticas para mudar esse hábito.")]
        });
        console.log("💬 Resposta Sessão 1:\n", sessao1.mensagens[sessao1.mensagens.length - 1].content);

        console.log("\n=======================================================");
        console.log("SESSÃO 2 (SEMANA 2): RETORNO SEM HISTÓRICO BRUTO (SÓ PRONTUÁRIO)");
        console.log("=======================================================");
        // Repare: mensagens começa zerado (nova sessão), passando apenas o resumoClinico salvo!
        const sessao2 = await app.invoke({
            resumoClinico: sessao1.resumoClinico,
            mensagens: [new HumanMessage("Oi doutor, voltei. Tentei fazer o exercício que você me passou na semana passada, mas na hora H travei de novo antes da reunião com a diretoria.")]
        });
        console.log("💬 Resposta Sessão 2:\n", sessao2.mensagens[sessao2.mensagens.length - 1].content);

    } catch (erro) {
        console.error("\nErro na execução:", erro.message);
    }
}

testarMemoriaLonga();