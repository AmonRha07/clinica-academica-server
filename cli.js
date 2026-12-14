const readline = require("readline/promises");
const { stdin: input, stdout: output } = require("process");
const { processarMensagemPaciente } = require("./index.js");
const { obterPaciente } = require("./src/storage/pacientesStore.js");

async function iniciarChatCLI() {
    const rl = readline.createInterface({ input, output });

    console.log("\n=======================================================");
    console.log("🏥 CLÍNICA ACADÊMICA MULTI-AGENTE — TERMINAL INTERATIVO");
    console.log("=======================================================");

    const idDigitado = await rl.question("Informe o ID do paciente (Enter para 'paciente_padrao'): ");
    const pacienteId = idDigitado.trim() || "paciente_padrao";

    const registro = obterPaciente(pacienteId);
    console.log(`\n✅ Paciente carregado: ${pacienteId}`);
    console.log(`📊 Interações registradas: ${registro.totalInteracoes}`);
    if (registro.resumoClinico) {
        console.log(`📋 Prontuário existente encontrado (${registro.resumoClinico.length} caracteres).`);
    } else {
        console.log("📋 Novo paciente (sem prontuário anterior).");
    }

    console.log("\nComandos disponíveis:");
    console.log("  /prontuario  -> Exibe o resumo clínico atual do paciente");
    console.log("  /sair        -> Encerra o atendimento\n");
    console.log("-------------------------------------------------------\n");

    let historicoSessao = [];

    while (true) {
        const mensagemUsuario = await rl.question("Você: ");
        const texto = mensagemUsuario.trim();

        if (!texto) continue;

        if (texto.toLowerCase() === "/sair" || texto.toLowerCase() === "sair") {
            console.log("\n👋 Encerrando sessão clínica. Até logo!\n");
            rl.close();
            break;
        }

        if (texto.toLowerCase() === "/prontuario") {
            const atual = obterPaciente(pacienteId);
            console.log("\n📋 [PRONTUÁRIO CLÍNICO ATUAL]:");
            console.log(atual.resumoClinico || "Nenhum registro clínico consolidado ainda.");
            console.log("\n-------------------------------------------------------\n");
            continue;
        }

        try {
            console.log(""); // respiro visual antes dos logs dos agentes
            const resultado = await processarMensagemPaciente({
                pacienteId,
                mensagem: texto,
                mensagensAnteriores: historicoSessao
            });

            historicoSessao = resultado.mensagens;

            console.log(`\n🩺 [${resultado.encaminhamento.toUpperCase()}] (Interações: ${resultado.totalInteracoes}):`);
            console.log(`${resultado.resposta}\n`);
            console.log("-------------------------------------------------------\n");

            if (resultado.risco) {
                console.log("🚨 Sessão encerrada automaticamente por protocolo de segurança.\n");
                rl.close();
                break;
            }
        } catch (erro) {
            console.error("\n❌ Erro ao processar mensagem:", erro.message, "\n");
        }
    }
}

iniciarChatCLI();