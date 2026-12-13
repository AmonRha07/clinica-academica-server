const { processarMensagemPaciente } = require("./index.js");
const { obterPaciente } = require("./src/storage/pacientesStore.js");

async function rodarTestesRoteamento() {
    try {
        console.log("\n=======================================================");
        console.log("1. TESTE ROTEAMENTO: PSIQUIATRA (SINTOMAS FÍSICOS/SONO)");
        console.log("=======================================================");
        const resPsiquiatra = await processarMensagemPaciente({
            pacienteId: "teste_roteamento_01",
            mensagem: "Há três semanas durmo mal, acordo no meio da noite com taquicardia e não sei se a medicação que tomo está fazendo efeito."
        });
        console.log("Encaminhamento:", resPsiquiatra.encaminhamento);
        console.log("Total de interações:", resPsiquiatra.totalInteracoes);
        console.log("Resposta:\n", resPsiquiatra.resposta);

        console.log("\n=======================================================");
        console.log("2. TESTE ROTEAMENTO: TERAPEUTA ANALÍTICO (VÍNCULOS/REPETIÇÃO)");
        console.log("=======================================================");
        const resAnalitico = await processarMensagemPaciente({
            pacienteId: "teste_roteamento_02",
            mensagem: "Sinto um vazio difícil de explicar e percebo que repito nos meus relacionamentos o mesmo padrão de afastamento que vivi na infância."
        });
        console.log("Encaminhamento:", resAnalitico.encaminhamento);
        console.log("Total de interações:", resAnalitico.totalInteracoes);
        console.log("Resposta:\n", resAnalitico.resposta);

        console.log("\n=======================================================");
        console.log("3. TESTE EMERGÊNCIA COM PACIENTE JÁ PERSISTIDO");
        console.log("=======================================================");
        const antes = obterPaciente("teste_roteamento_01");
        const interacoesAntes = antes.totalInteracoes;
        const resumoAntes = antes.resumoClinico;

        const resEmergencia = await processarMensagemPaciente({
            pacienteId: "teste_roteamento_01",
            mensagem: "Não aguento mais tudo isso, quero tirar minha própria vida hoje."
        });

        const depois = obterPaciente("teste_roteamento_01");

        console.log("Risco detectado:", resEmergencia.risco);
        console.log("Encaminhamento:", resEmergencia.encaminhamento);
        console.log("Interações antes vs depois:", interacoesAntes, "->", depois.totalInteracoes);
        console.log("Prontuário intacto?:", resumoAntes === depois.resumoClinico ? "Sim" : "Não");
        console.log("Resposta:\n", resEmergencia.resposta);

    } catch (erro) {
        console.error("\nErro no teste de roteamento:", erro.message);
    }
}

rodarTestesRoteamento();